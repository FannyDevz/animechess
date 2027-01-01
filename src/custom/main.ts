import { addStatus } from './status';
import { tr, toEnglish } from '../i18n';
import { localizePage } from '../i18n-dom';
import { mountTopbar } from '../topbar';
import { mountMusic } from './music';
import { online, type RoomState } from '../online';
import { activeBans, loadPrefs } from '../prefs';
import { applyTheme } from '../theme';
import '../style.css';
import { portrait, WALL_SVG } from './art';
import { BOT_LEVELS } from './bot';
import { chooseDialog, confirmNewGame, confirmResign } from '../confirm';
import { banner, cutIn, cutInMs } from './cutin';
import { checkPath } from '../check-path';
import { choicesOf, type Choice } from './rescue';
import { chooseDead, deadChoices } from './donors';
import { rarityTag } from './rarity';
import { bindTips, hideTip, tipFor } from './tip';
import { playFx } from './fx';
import { playSkillSfx } from './clips';
import { ROSTER, characterOf, shownAs, type PieceType, heroOf, randomLineup } from './characters';
import { actionsFor, apply, area, explainMate, threats, pinnedSquares, attackOptions, attackerOf, confusedMove, formOf, ownForm, kingCooldown, kingRuleOf, legalActions, hasPassive, senses, MAX_ENERGY, newGame, nextAttack, pieceAt, type Action, type Color, type Piece, type State, type Threat } from './engine';
import { kingSheetOf, passiveName, sheetOf } from './rules/describe';

const GLYPHS: Record<PieceType, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const COLOR_NAME: Record<Color, string> = { w: tr('White', 'Putih'), b: tr('Black', 'Hitam') };

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const boardEl = byId('board');
const prefs = loadPrefs();

let state: State;
let selected: string | null = null;
let usingSkill = false;
let shownEnergy: Partial<Record<Color, number>> = {}; // energi yang terakhir digambar, untuk animasi pengurangan
let armedTier: number | null = null; // serangan roster yang dipilih lewat kartu (0–2)
let picked: string[] = []; // petak yang sudah dipilih untuk skill
let lastSquares: string[] = [];
let log: string[] = [];
let why: string[] = []; // penjelasan kemenangan (skakmat atau Raja gugur)

let round = 0; // naik setiap permainan baru, untuk membuang jawaban bot yang basi
/** Jeda (ms) sesudah efek selesai sebelum bot melangkah. */
const BOT_DELAY = 1500;
let worker: Worker | null = null;
let botError = '';

const invited = new URLSearchParams(location.search).get('room');
const isOnline = Boolean(invited) || prefs.opponent === 'friend';
let room: RoomState | null = null;
let sending = false; // aksi sedang dikirim ke server
let played: string[] = []; // aksi yang sudah ada di papan, sama bentuknya dengan di server
let roomError = '';

const vsBot = () => !isOnline && prefs.opponent !== 'local';
const myColor = (): Color => room?.color ?? prefs.color;
const botTurn = () => vsBot() && !state.winner && state.turn !== prefs.color;
/** Benar kalau pemain di layar ini belum boleh menjalankan bidak. */
const waiting = () => botTurn() || (isOnline && (!room?.opponentJoined || sending || state.turn !== myColor()));

/** Aksi bidak terpilih yang cocok dengan mode (gerak/skill) dan petak yang sudah dipilih. */
function options(): Action[] {
  if (!selected) return [];
  const piece = pieceAt(state, selected);
  const all = actionsFor(state, selected);
  // Jurus spesial roster yang dipilih lewat kartu: tangkapan bertenaga (gerak) atau serangan tersendiri.
  if (usingSkill && piece && formOf(piece) && armedTier !== null) {
    return all.filter((a) => (a.kind === 'attack' || a.kind === 'move') && tierOf(a) === armedTier && (a.kind === 'move' || picked.every((s, i) => a.targets[i] === s)));
  }
  return all.filter((a) =>
    usingSkill ? (a.kind === 'skill' || a.kind === 'attack') && picked.every((s, i) => a.targets[i] === s) : a.kind === 'move' && !tierOf(a),
  );
}

/** Tingkat jurus spesial sebuah aksi (1 atau 2); 0 untuk gerak biasa. */
const tierOf = (a: Action): number => ('tier' in a ? a.tier ?? 0 : 0);

/** Jurus spesial yang dipilih berupa tangkapan (sasarannya musuh yang dimakan lewat gerak). */
const armedCapture = () => {
  const piece = selected ? pieceAt(state, selected) : undefined;
  return !!piece && usingSkill && armedTier !== null && attackOptions(state, piece)[armedTier]?.attack.hit.kind === 'capture';
};

/** Tim yang duduk di depan layar ini; null kalau layarnya dipakai berdua (tidak ada yang disembunyikan). */
const viewer = (): Color | null => (isOnline ? myColor() : vsBot() ? prefs.color : null);
/** Benar kalau sesuatu milik `owner` di `square` disembunyikan dari pemain di layar ini. */
const concealed = (owner: Color, square: string) => {
  const me = viewer();
  return !!me && me !== owner && !state.winner && !senses(state, me, square);
};
const disguised = (piece: Piece) => hasPassive(piece, 'disguise') && !piece.captures && concealed(piece.color, piece.square);
/** Death Note Light: bidak mana yang ditulis tidak diperlihatkan ke korbannya. */
const secretDoom = (piece: Piece) =>
  state.pieces.some((k) => k.color !== piece.color && hasPassive(k, 'secret')) && concealed(piece.color === 'w' ? 'b' : 'w', piece.square);

/** Wajah samaran Frieren: Pion timnya sendiri di kolom yang sama, supaya tidak muncul karakter yang tidak ada di tim itu. */
const maskOf = (piece: Piece) =>
  [...state.pieces, ...state.fallen].find((p) => p.type === 'p' && p.color === piece.color && p.home[0] === piece.home[0])?.hero ?? '';
const shownOf = (piece: Piece) =>
  disguised(piece) ? shownAs('p', state.heroes[piece.color], maskOf(piece), false) : shownAs(piece.type, state.heroes[piece.color], piece.hero ?? '', !!piece.evolved);
/** Gambar yang dipakai bidak: salinan Predator tampil sebagai karakter yang disalin. */
const faceOf = (piece: Piece) => (piece.copied && !piece.copied.once ? shownAs(piece.copied.type, state.heroes[piece.color], piece.copied.hero, piece.copied.evolved) : shownOf(piece));

/** Nama serangan roster bidak ini: yang dipilih (0–2), atau yang berikutnya dalam urutan. */
function attackName(piece: Piece, tier = nextAttack(state, piece)?.tier ?? 0): string {
  const source = attackerOf(piece);
  return formOf(piece) ? (sheetOf(source.hero, source.evolved)?.attacks[tier]?.name ?? '') : '';
}

/** Nama jurus (skill) sebuah bidak: Kemampuan Raja roster, atau jurus bawaan. */
function skillName(piece: Piece): string {
  const king = kingRuleOf(piece) && kingSheetOf(piece.hero!);
  return king ? king.ability.name : characterOf(piece.type, state.heroes[piece.color]).skillName;
}

/** Benar kalau gerakan ini menangkap dan memakai serangan roster (dengan efeknya). */
function poweredCapture(action: Action): boolean {
  const piece = pieceAt(state, action.from);
  const next = piece && nextAttack(state, piece);
  const target = action.kind === 'move' ? pieceAt(state, action.to) : undefined;
  return !state.bonus && !!next?.ready && next.attack.hit.kind === 'capture' && !!target && target.color !== piece!.color;
}

const nextSquare = (a: Action) => (a.kind === 'move' ? a.to : a.kind === 'pass' ? '' : a.targets[picked.length]);

function select(square: string | null) {
  selected = square;
  usingSkill = false;
  armedTier = null;
  picked = [];
}

/** Petak Benteng yang ikut kalau langkah ini rokade. */
function castlingRook(action: Action): string | undefined {
  if (action.kind !== 'move' || action.from[0] !== 'e' || !'cg'.includes(action.to[0]) || action.from[1] !== action.to[1]) return;
  const corner = (action.to[0] === 'g' ? 'h' : 'a') + action.to[1];
  const rook = pieceAt(state, corner);
  if (pieceAt(state, action.from)?.type === 'k' && rook?.type === 'r' && !rook.moved) return corner;
}

function onSquare(square: string) {
  if (state.winner) return;
  if (waiting()) {
    // Saat menunggu, klik hanya untuk melihat kartu karakter.
    if (pieceAt(state, square)) inspected = square;
    return render();
  }
  // Rokade bisa juga dengan klik Raja lalu Bentengnya sendiri.
  const action = options().find((a) => nextSquare(a) === square || castlingRook(a) === square);
  if (!action) {
    const piece = pieceAt(state, square);
    select(piece?.color === state.turn && square !== selected ? square : null);
    return render();
  }
  if (action.kind === 'move' && pieceAt(state, action.to)?.color === pieceAt(state, action.from)!.color) return void choosePassive(action, square);
  // Venuzdonoa: musuh berpasif bisa dimusnahkan atau hanya dihapus Pasifnya.
  const strip = options().find((a) => a.kind === 'attack' && a.targets[0] === square && a.targets[1] === 'strip');
  if (strip) return void chooseStrip(action, strip);
  // Skill dua langkah (Lompat Kilat): tunggu petak kedua.
  if (action.kind === 'skill' && picked.length + 1 < action.targets.length) {
    picked.push(square);
    return render();
  }
  run(action);
}

/** Kemampuan pasif dipakai dengan mengetuk bidaknya sendiri atau sekutu sasarannya; selalu ditanya dulu. */
async function choosePassive(action: Action & { kind: 'move' }, square: string) {
  const at = state;
  const piece = pieceAt(state, action.from)!;
  const undo = !!state.sage?.before;
  const choice = await chooseDialog(shownOf(piece).name.split(',')[0], undo ? tr('Undo the move you just made?', 'Batalkan langkah barusan?') : tr('Use the passive ability?', 'Pakai kemampuan pasif?'), [
    { value: 'use', label: undo ? tr('Undo it', 'Batalkan') : tr('Use it', 'Pakai'), detail: ROSTER[piece.type].find((c) => c.id === piece.hero)?.passive ?? '' },
    { value: 'no', label: square === action.from ? tr('Cancel', 'Tidak jadi') : tr('Select that ally', 'Pilih sekutu itu'), detail: '' },
  ]);
  if (at !== state) return;
  if (choice === 'use') return run(action);
  select(square === action.from ? null : square);
  render();
}

async function chooseStrip(shoot: Action, strip: Action) {
  const at = state;
  const picked = await chooseDialog('Venuzdonoa', tr('What should it erase?', 'Apa yang dihapus?'), [
    { value: shoot, label: tr('The piece', 'Bidaknya'), detail: tr('It leaves the board.', 'Musuh hilang dari papan.') },
    { value: strip, label: tr('Its passive', 'Pasifnya'), detail: tr('It stays, without its passive for good.', 'Musuh tetap ada, tanpa Pasif selamanya.') },
  ]);
  if (picked && at === state) run(picked);
}

// ----- Undo / redo (hanya lawan bot) -----

/** Keadaan yang bisa dikembalikan. `state` tidak pernah diubah di tempat, jadi cukup disimpan acuannya. */
const snapshot = () => ({ state, lastSquares, why, log: [...log], played: [...played] });
let undos: ReturnType<typeof snapshot>[] = [];
let redos: ReturnType<typeof snapshot>[] = [];

function travel(from: typeof undos, to: typeof undos) {
  const saved = from.pop();
  if (!saved) return;
  to.push(snapshot());
  // Buang jawaban bot yang masih berjalan, beserta sisa efek dan pita.
  round++;
  worker?.terminate();
  worker = null;
  fxUntil = 0;
  document.querySelectorAll('.fx, .cutin').forEach((el) => el.remove());
  ({ state, lastSquares, why, log, played } = saved);
  shownEnergy = {};
  checkShown = '';
  resignedColor = null;
  inspected = null;
  select(null);
  if (state.bonus && !botTurn()) select(legalActions(state).find((a) => a.kind === 'move')?.from ?? null);
  render();
  askBot();
}
const undo = () => travel(undos, redos);
const redo = () => travel(redos, undos);

function run(action: Action) {
  const before = state;
  // Disimpan tiap aksi pemain, jadi Undo ikut membatalkan balasan bot sesudahnya.
  if (vsBot() && !botTurn()) {
    undos.push(snapshot());
    redos = [];
  }
  const real = confusedMove(state, action); // Bingung: cut-in dan animasi mengikuti gerak yang benar-benar terjadi
  const power = powerOf(real);
  const delay = announce(real);
  const secret = secretWrite(real);
  record(action);
  select(null);
  // Gerak tambahan: bidaknya langsung dipilih.
  const extra = state.bonus && !waiting() ? legalActions(state).find((a) => a.kind === 'move') : undefined;
  if (extra) select(extra.from);
  render();
  if (!secret) animate(before, real, power, delay);
  if (room) void send(action);
  else askBot();
}

/** Tingkat serangan yang dipakai aksi ini (0–2), atau -1 untuk gerak biasa. */
function powerOf(action: Action): number {
  const piece = pieceAt(state, action.from);
  if (!piece) return -1;
  if (action.kind === 'skill') return 2;
  if ('tier' in action && action.tier !== undefined) return action.tier;
  return action.kind === 'attack' || poweredCapture(action) ? (nextAttack(state, piece)?.tier ?? -1) : -1;
}

let fxUntil = 0; // jurus besar masih diputar sampai waktu ini

/** Menjalankan `fn` setelah `ms`, tapi tidak sebelum efek jurus besar selesai. */
const afterFx = (ms: number, fn: () => void) =>
  void setTimeout(() => setTimeout(fn, Math.max(0, fxUntil - performance.now())), ms);

/** Cut-in untuk jurus; dipanggil sebelum aksinya dijalankan. Mengembalikan lama cut-in (0 = tanpa). */
function announce(action: Action): number {
  const piece = pieceAt(state, action.from);
  if (!piece) return 0;
  const power = powerOf(action);
  const big = power === 2;
  const title = action.kind === 'skill' ? skillName(piece) : attackName(piece, power);
  // Skill Raja selalu diumumkan dengan pita ultimate berlabel, termasuk saat bot atau lawan online memakainya.
  const tag = kingRuleOf(piece) && action.kind === 'skill' ? tr('♚ King skill', '♚ Skill Raja') : undefined;
  if (big) cutIn(piece.type, state.heroes[piece.color], piece.color, shownOf(piece).image, title, tag, shownOf(piece).name);
  playSkillSfx(piece.hero ?? '', action.kind, power);
  return big ? cutInMs(tag) : 0;
}

/** Animasi serangan setelah papan digambar ulang. */
function animate(before: State, action: Action, power: number, delay: number) {
  if (delay) fxUntil = performance.now() + delay + 4600; // termasuk sisa efek yang memudar
  playFx(boardEl, before, state, action, {
    power,
    delay,
    art: (piece) => portrait(shownOf(piece).image, piece.color),
  });
  if (state !== before) showPassives(delay);
}

/** Efek pasif: cincin di petaknya dan nama pasif yang naik lalu memudar. */
function showPassives(delay: number) {
  for (const { square, hero, evolved } of state.procs ?? []) {
    const cell = boardEl.querySelector(`[data-square="${square}"]`);
    const piece = pieceAt(state, square);
    if (!cell || (piece && disguised(piece))) continue;
    const box = cell.getBoundingClientRect();
    const mark = Object.assign(document.createElement('div'), { className: 'passive-proc' });
    mark.setAttribute('role', 'status');
    mark.append(Object.assign(document.createElement('span'), { textContent: passiveName(hero, evolved) }));
    Object.assign(mark.style, { left: `${box.left + scrollX}px`, top: `${box.top + scrollY}px`, width: `${box.width}px`, height: `${box.height}px`, animationDelay: `${delay + 350}ms` });
    mark.addEventListener('animationend', (e) => e.target === mark && mark.remove());
    document.body.append(mark);
  }
}

/** Keterangan energi yang terpakai oleh serangan, untuk riwayat. */
const spent = (piece: Piece, tier: number) => {
  const cost = attackOptions(state, piece)[tier]?.cost ?? 0;
  return cost ? `, -${cost} ${tr('energy', 'energi')}` : '';
};

const nameOf = (piece: Piece) => shownAs(piece.type, state.heroes[piece.color], piece.hero ?? '', !!piece.evolved).name;

/** Target untuk riwayat: petak, atau nama musuh gugur yang disalin Predator. */
function targetName(target: string): string {
  const dead = state.fallen.find((p) => `dead:${p.id}` === target);
  return dead ? nameOf(dead) : target;
}

/** Death Note lawan: sasarannya tidak boleh ketahuan dari riwayat, sorotan, atau animasi. */
const secretWrite = (action: Action): boolean => {
  const piece = pieceAt(state, action.from);
  return action.kind === 'skill' && !!piece && hasPassive(piece, 'secret') && concealed(piece.color, action.targets[0]);
};

/** Nama pendek dan petak bidak, mengikuti samaran yang terlihat di layar ini. */
const labelOf = (piece: Piece) => `${shownOf(piece).name.split(',')[0]} (${piece.square})`;

/** "Nama (petak)" beserta jurusnya, kalau skaknya lewat jurus. */
function threatText({ piece, action }: Threat): string {
  const title = disguised(piece) ? '' : action.kind === 'skill' ? skillName(piece) : action.kind === 'attack' || tierOf(action) ? attackName(piece, tierOf(action)) : '';
  return title ? `${labelOf(piece)} ${tr('with', 'dengan')} ${title}` : labelOf(piece);
}

/** Skakmat: Raja yang kalah masih di papan. */
const mated = () => !!state.winner && state.winner !== 'draw' && !resignedColor && state.pieces.some((p) => p.type === 'k' && p.color !== state.winner);

/** Siapa yang mengalahkan Raja dan kenapa tidak bisa dihindari; kosong kalau belum ada pemenang. */
function explainEnd(before: State, action: Action): string[] {
  if (!state.winner || state.winner === 'draw') return [];
  if (!mated()) {
    const king = before.pieces.find((p) => p.type === 'k' && p.color !== state.winner)!;
    const name = labelOf(king);
    if (king.doomLeft === 1) return [tr(`${name} died from the Death Note.`, `${name} mati karena Death Note.`)];
    if (king.burnLeft === 1) return [king.venom ? tr(`${name} died from poison.`, `${name} mati karena racun.`) : tr(`${name} burned to death.`, `${name} mati terbakar.`)];
    const by = pieceAt(before, action.from)!;
    return by.color === state.winner ? [tr(`${name} was defeated by ${labelOf(by)}.`, `${name} dikalahkan ${labelOf(by)}.`)] : [tr(`${name} fell.`, `${name} gugur.`)];
  }
  const { checkers, guarded, saved, covered } = explainMate(state);
  const guards = new Map<string, string[]>();
  for (const { square, by } of guarded) guards.set(labelOf(by), [...(guards.get(labelOf(by)) ?? []), square]);
  return [
    `${tr('Checkmate by', 'Skakmat oleh')} ${checkers.map(threatText).join(' + ')}.`,
    ...saved.map(({ piece, hero, evolved }) => {
      const cause = hero ? `${tr('the passive', 'pasif')} ${passiveName(hero, evolved)}` : tr('its shield', 'perisainya');
      return tr(`${labelOf(piece)} can be hit, but ${cause} keeps it alive.`, `${labelOf(piece)} bisa diserang, tetapi ${cause} membuatnya tetap hidup.`);
    }),
    ...covered.map(({ piece, by }) => tr(`Removing ${labelOf(piece)} still leaves the King open to ${labelOf(by)}.`, `Kalau ${labelOf(piece)} disingkirkan, Raja tetap diserang ${labelOf(by)}.`)),
    guards.size
      ? `${tr('The King cannot flee', 'Raja tidak bisa kabur')}: ${[...guards].map(([by, squares]) => `${squares.join(', ')} ${tr('guarded by', 'dijaga')} ${by}`).join('; ')}.`
      : tr('The King has no free square to flee to.', 'Raja tidak punya petak untuk kabur.'),
    tr('No other action saves the King.', 'Tidak ada aksi lain yang menyelamatkan Raja.'),
  ];
}

/** Menjalankan aksi di papan dan mencatatnya di riwayat. */
function record(chosen: Action) {
  const action = confusedMove(state, chosen);
  const piece = pieceAt(state, action.from)!;
  const name = shownOf(piece).name.split(',')[0];
  const power = powerOf(action);
  const text =
    action.kind === 'pass' ? `${name} ${tr('skips the extra move', 'melewatkan gerak tambahan')}`
    : action.kind === 'move' ? `${name}${power >= 0 ? ` (${attackName(piece, power)}${spent(piece, power)})` : ''} ${action.from}→${action.to}`
    : `${name} ${tr('uses', 'memakai')} ${action.kind === 'attack' ? `${attackName(piece, power)}${spent(piece, power)}` : skillName(piece)} ${tr('on', 'di')} ${action.targets.map((t) => (t === 'strip' ? tr('(passive removed)', '(Pasif dihapus)') : targetName(t))).join(', ')}`;
  const victim = action.kind === 'move' && !state.bonus ? pieceAt(state, action.to) : undefined;
  const secret = secretWrite(action);
  const before = state;
  state = apply(state, chosen);
  why = explainEnd(before, action);
  // Target selamat (mengelak atau digantikan): penyerang tetap di tempat.
  const evaded = victim && victim.color !== piece.color && state.pieces.some((p) => p.id === victim.id) && action.kind === 'move' && pieceAt(state, action.to)?.id !== piece.id;
  const dice = action.kind === 'skill' && state.roll && kingRuleOf(piece)?.ability === 'dice' ? ` (${tr('dice', 'dadu')} ${state.roll.join(', ')})` : '';
  log.push(`${COLOR_NAME[piece.color]}: ${secret ? `${name} ${tr('has written a name', 'menuliskan sebuah nama')}` : text}${dice}${evaded ? tr(', evaded!', ', dielak!') : ''}`);
  lastSquares = action.kind === 'move' ? [action.from, action.to] : action.kind === 'pass' ? [] : secret ? [action.from] : [action.from, ...action.targets.filter((t) => t !== 'strip' && !t.startsWith('dead:'))];
  played.push(JSON.stringify(chosen));
}

function askBot() {
  if (!botTurn()) return;
  if (!worker) {
    worker = new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<{ action: Action; round: number }>) => {
      const { action, round: from } = event.data;
      // jeda supaya langkahmu sempat terlihat sebelum bot membalas
      afterFx(BOT_DELAY, () => from === round && botTurn() && run(action));
    };
    worker.onerror = () => {
      botError = tr('The bot failed to run. Reload the page.', 'Bot gagal dijalankan. Muat ulang halaman.');
      render();
    };
  }
  worker.postMessage({ state, level: prefs.level, round });
}

function status(): string {
  if (isOnline) {
    if (roomError) return roomError;
    if (!online) return tr('Online mode is not set up. See the README.', 'Mode online belum diatur. Lihat README.');
    if (!room) return tr('Connecting…', 'Menyambungkan…');
    if (!room.opponentJoined) return tr('Waiting for your friend to join…', 'Menunggu teman bergabung…');
  }
  if (state.winner === 'draw') {
    return state.drawBy === 'repetition' ? tr('Draw: the same position appeared three times.', 'Seri: posisi yang sama muncul tiga kali.')
      : state.drawBy === 'fifty' ? tr('Draw: 50 moves each without a capture or a Pawn move.', 'Seri: 50 langkah tiap pihak tanpa tangkapan atau gerak Pion.')
      : state.drawBy === 'stalemate' ? tr('Draw: no safe action left.', 'Seri: tidak ada aksi yang aman.') : tr('Draw.', 'Seri.');
  }
  if (state.winner) return `${mated() ? tr('Checkmate! ', 'Skakmat! ') : ''}${tr(`${COLOR_NAME[state.winner]} wins!`, `${COLOR_NAME[state.winner]} menang!`)}`;
  if (usingSkill && formOf(pieceAt(state, selected!)!)) {
    const piece = pieceAt(state, selected!)!;
    const kind = attackOptions(state, piece)[armedTier ?? piece.tier ?? 0]?.attack.hit.kind;
    return `${attackName(piece, armedTier ?? undefined)}: ${kind === 'self' ? tr('tap the piece itself.', 'ketuk bidak itu sendiri.') : kind === 'capture' ? tr('pick an enemy to capture.', 'pilih musuh untuk ditangkap.') : tr('pick a target square.', 'pilih petak target.')}`;
  }
  if (usingSkill && kingRuleOf(pieceAt(state, selected!)!)) {
    const piece = pieceAt(state, selected!)!;
    const rule = kingRuleOf(piece)!;
    if (deadChoices(state, piece.square).length) {
      const second = rule.ability === 'dice' ? tr('now pick an empty Pawn home square.', 'sekarang pilih petak asal Pion yang kosong.') : tr('now pick the ally that receives it.', 'sekarang pilih sekutu penerimanya.');
      return `${skillName(piece)}: ${second}`;
    }
    const two = rule.ability === 'geass' || rule.ability === 'swap' || rule.ability === 'relocate';
    const self = rule.ability === 'theWorld' || (rule.ability === 'dice' && actionsFor(state, piece.square).some((a) => a.kind === 'skill' && a.targets[0] === piece.square));
    return `${skillName(piece)}: ${self ? tr('tap the King itself.', 'ketuk Raja itu sendiri.') : two && picked.length ? tr('pick the second square.', 'pilih petak kedua.') : tr('pick a target square.', 'pilih petak target.')}`;
  }
  if (usingSkill) {
    const piece = pieceAt(state, selected!)!;
    const { skill, skillName } = characterOf(piece.type, state.heroes[piece.color]);
    if (skill === 'kilat') return `${skillName}: ${picked.length ? tr('pick the second leap.', 'pilih lompatan kedua.') : tr('pick the first leap.', 'pilih lompatan pertama.')}`;
    return `${skillName}: ${tr('pick a target square.', 'pilih petak target.')}`;
  }
  if (botError) return botError;
  if (botTurn()) return tr('Bot is thinking…', 'Bot sedang berpikir…');
  if (isOnline && state.turn !== myColor()) return tr("Friend's turn.", 'Giliran teman.');
  if (state.bonus) return tr('Extra move: pick an empty square, or skip.', 'Gerak tambahan: pilih petak kosong, atau lewati.');
  const stuck = stuckText();
  if (stuck) return stuck;
  if (rescues.length) return tr('Your King is in check! Pick a glowing piece.', 'Raja terskak! Pilih bidak yang menyala.');
  return vsBot() || isOnline ? tr('Your turn.', 'Giliran Anda.') : tr(`${COLOR_NAME[state.turn]}'s turn.`, `Giliran ${COLOR_NAME[state.turn]}.`);
}

/** Teks gerak catur biasa, untuk varian tanpa jurus. */
function standardMove(piece: Piece) {
  const role = piece.type === 'p' && piece.evolved ? 'q' : piece.type;
  return {
    p: tr('like a Pawn (forward 1, or 2 from its start square; captures diagonally). Evolves at the far end and then moves like a Queen.', 'seperti Pion (maju 1, atau 2 dari petak awal; menangkap diagonal). Berevolusi di ujung papan lalu bergerak seperti Ratu.'),
    n: tr('like a Knight (L-shaped jump).', 'seperti Kuda (lompat L).'),
    b: tr('like a Bishop (diagonally).', 'seperti Gajah (diagonal).'),
    r: tr('like a Rook (straight lines).', 'seperti Benteng (garis lurus).'),
    q: tr('like a Queen (any direction, any distance).', 'seperti Ratu (segala arah, sejauh apa pun).'),
    k: tr('1 square in any direction; may castle.', '1 petak segala arah; bisa rokade.'),
  }[role];
}

function card(piece: Piece) {
  const c = characterOf(piece.type, state.heroes[piece.color]);
  const shown = shownOf(piece);
  const own = ownForm(piece) ? sheetOf(piece.hero!, !!piece.evolved) : null;
  const source = attackerOf(piece);
  const sheet = formOf(piece) ? sheetOf(source.hero, source.evolved, !!piece.copied) : null;
  const kingSheet = kingRuleOf(piece) ? kingSheetOf(piece.hero!) : null;
  const next = nextAttack(state, piece);
  byId('card-art').innerHTML = portrait(faceOf(piece).image, piece.color);
  byId('card-name').textContent = shown.anime ? `${shown.name} (${shown.anime})` : shown.name;
  byId('card-name').insertAdjacentHTML('beforeend', ` ${rarityTag(disguised(piece) ? '' : piece.hero ?? '')}`);
  if (disguised(piece)) {
    byId('card-move').textContent = tr('Looks like an ordinary Pawn.', 'Terlihat seperti Pion biasa.');
    byId('card-skill').textContent = '';
    byId('card-passive').textContent = '';
    return;
  }
  if (piece.basic) {
    byId('card-move').textContent = `${tr('Moves', 'Gerak')}: ${standardMove(piece)}`;
    byId('card-skill').textContent = tr('Normal chess: no skills or passives.', 'Catur biasa: tanpa jurus dan pasif.');
    byId('card-passive').textContent = '';
  } else if (sheet && next) {
    byId('card-move').textContent = `${tr('Moves', 'Gerak')}: ${own ? `${own.move}.` : c.movement}`;
    // Teks dibuat dari aturan di rules/describe.ts, bukan masukan pengguna.
    const ownTurn = piece.color === state.turn && !state.winner && !waiting() && !state.bonus;
    const options = attackOptions(state, piece);
    const mineNow = ownTurn ? actionsFor(state, piece.square) : [];
    const rows = sheet.attacks.map((a, i) => {
      const info = options[i];
      let control: string;
      if (i === 0) control = `<span class="attack-hint">${tr('Automatic whenever you capture an enemy.', 'Otomatis setiap menangkap lawan.')}</span>`;
      else {
        const aimable = mineNow.some((x) => (x.kind === 'attack' || x.kind === 'move') && tierOf(x) === i);
        const why = !ownTurn ? '' : piece.sealed ? tr('Sealed', 'Disegel') : !info.ready ? tr('Not enough energy', 'Energi belum cukup') : !aimable ? tr('No target', 'Tidak ada target') : '';
        const on = usingSkill && armedTier === i;
        control = `<button type="button" class="attack-use" data-arm="${i}" aria-pressed="${on}" ${aimable || on ? '' : 'disabled'}>${on ? tr('Cancel', 'Batal') : why || tr('Use', 'Pakai')}</button>`;
      }
      return `<li${i === 0 ? ' class="next"' : ''}><strong>${a.name}</strong> (${i === 0 ? tr('free', 'gratis') : `${a.cost} ${tr('energy', 'energi')}`}): ${a.text}<br>${control}</li>`;
    });
    byId('card-skill').innerHTML = `<ol class="attacks">${rows.join('')}</ol>`;
    const line = (hero: string, evolved: boolean) => (p: string) => `${tr('Passive', 'Pasif')}: ${passiveName(hero, evolved)}. ${p}.`;
    const passives = [
      ...(own?.passives ?? []).map(line(piece.hero ?? '', !!piece.evolved)),
      ...(piece.copied && !piece.copied.once ? sheet.passives.map(line(source.hero, source.evolved)) : []),
    ];
    byId('card-passive').textContent = [...passives, own?.evolve && !piece.noEvolve ? `${tr('Evolves', 'Evolusi')}: ${own.evolve}.` : ''].join(' ');
  } else if (piece.wall) {
    byId('card-move').textContent = tr('Cannot be entered, passed or captured; only jumped over.', 'Tidak bisa ditempati, dilewati, atau ditangkap; hanya bisa dilompati.');
    byId('card-skill').textContent = tr(`Crumbles in ${Math.ceil((piece.wall - state.ply) / 2)} turn(s).`, `Runtuh dalam ${Math.ceil((piece.wall - state.ply) / 2)} giliran.`);
    byId('card-passive').textContent = '';
  } else if (kingSheet) {
    // Poker face: hitung mundurnya tidak ditunjukkan ke lawan.
    const wait = hasPassive(piece, 'poker') && concealed(piece.color, piece.square) ? 0 : kingCooldown(state, piece);
    byId('card-move').textContent = `${tr('Moves', 'Gerak')}: ${kingSheet.move}.`;
    // Teks dibuat dari aturan di rules/describe.ts, bukan masukan pengguna.
    byId('card-skill').innerHTML = `<strong>${kingSheet.ability.name}</strong>: ${kingSheet.ability.text}. <em>${kingSheet.ability.when}.</em> ${
      wait ? tr(`Ready in ${wait} turn(s).`, `Siap dalam ${wait} giliran.`) : `<strong>${tr('Ready!', 'Siap!')}</strong>`}`;
    byId('card-passive').textContent = kingSheet.passives.map((p) => `${tr('Passive', 'Pasif')}: ${passiveName(piece.hero!, false)}. ${p}.`).join(' ');
  } else {
    byId('card-move').textContent = `${tr('Moves', 'Gerak')}: ${c.movement}`;
    byId('card-skill').textContent = `${c.skillName} (${c.cost} ${tr('energy', 'energi')}): ${c.description}`;
    byId('card-passive').textContent = c.passive ? `${tr('Passive', 'Pasif')}: ${c.passive}` : '';
  }
  const notes = [
    !waiting() && pinnedSquares(state).includes(piece.square) && tr('Pinned: it may not leave the line that protects your King.', 'Terpaku: tidak boleh keluar dari garis yang melindungi Raja.'),
    piece.frozen && (piece.freezeLeft && piece.freezeLeft > 1 ? tr(`Frozen for ${piece.freezeLeft} turns.`, `Beku ${piece.freezeLeft} giliran.`) : tr('Frozen.', 'Sedang beku.')),
    piece.shielded && tr('Shielded.', 'Dilindungi perisai.'),
    piece.confused && tr('Confused: its moves go astray.', 'Bingung: geraknya nyasar.'),
    piece.escapeLeft && tr(`Flees when attacked for ${piece.escapeLeft} more turn(s).`, `Kabur saat diserang, ${piece.escapeLeft} giliran lagi.`),
    piece.counterLeft && tr(`Full Counter for ${piece.counterLeft} more turn(s).`, `Full Counter aktif ${piece.counterLeft} giliran lagi.`),
    piece.burnLeft && (piece.venom
      ? tr(`Poisoned: dies in ${piece.burnLeft} turn(s).`, `Keracunan: mati dalam ${piece.burnLeft} giliran.`)
      : tr(`Burning: dies in ${piece.burnLeft} turn(s).`, `Terbakar: mati dalam ${piece.burnLeft} giliran.`)),
    piece.immuneLeft && tr('Immune to enemy effects.', 'Kebal efek musuh.'),
    piece.stripped && tr('Passive removed.', 'Pasif sudah dihapus.'),
    piece.noEvolve && piece.type === 'p' && piece.hero && tr('Can no longer evolve.', 'Tidak bisa berevolusi lagi.'),
    piece.revived && tr('Already revived.', 'Sudah pernah bangkit.'),
    piece.disarmed && tr('Can no longer capture.', 'Tidak bisa menangkap lagi.'),
    piece.sealed && tr('Skills sealed.', 'Jurusnya disegel.'),
    piece.summonEnd && tr(`Vanishes in ${Math.ceil((piece.summonEnd - state.ply) / 2)} turn(s).`, `Hilang dalam ${Math.ceil((piece.summonEnd - state.ply) / 2)} giliran.`),
    piece.copied?.once && tr('Holding a borrowed skill (one use).', 'Sedang memegang jurus pinjaman (1× pakai).'),
    piece.copied && !piece.copied.once && tr(`Attacks and passive copied from ${shownAs(piece.copied.type, state.heroes[piece.color], piece.copied.hero, piece.copied.evolved).name}.`, `Serangan dan pasif salinan dari ${shownAs(piece.copied.type, state.heroes[piece.color], piece.copied.hero, piece.copied.evolved).name}.`),
  ];
  byId('card-note').textContent = notes.filter(Boolean).join(' ');


  const button = byId<HTMLButtonElement>('use-skill');
  const mine = piece.color === state.turn && !state.winner && !waiting() && !state.bonus;
  const available = mine && actionsFor(state, piece.square).some((a) => a.kind === 'skill' || a.kind === 'attack');
  button.hidden = !mine;
  button.disabled = !available;
  if (next) {
    // Serangan roster dipilih lewat daftar di kartu, bukan tombol ini.
    button.hidden = true;
    return;
  }
  button.textContent = usingSkill
    ? tr('Cancel', 'Batal')
    : available ? `${tr('Use', 'Pakai')} ${skillName(piece)}`
    : kingSheet && kingCooldown(state, piece) ? tr(`${kingSheet.ability.name}: ready in ${kingCooldown(state, piece)} turn(s)`, `${kingSheet.ability.name}: siap dalam ${kingCooldown(state, piece)} giliran`)
    : kingSheet ? `${kingSheet.ability.name}: ${tr('no target', 'tidak ada target')}`
    : state.energy[piece.color] < c.cost ? tr('Not enough energy', 'Energi belum cukup') : tr('No target', 'Tidak ada target');
}

let inspected: string | null = null; // bidak yang sedang ditampilkan di kartu

let resignedColor: 'w' | 'b' | null = null; // siapa yang menyerah di permainan ini
let endShown = ''; // akhir permainan yang sudah diumumkan

/** Pita besar saat permainan berakhir: Raja kalah, menyerah, atau seri. */
function announceEnd() {
  if (!state.winner) {
    endShown = '';
    resignedColor = null;
    return;
  }
  const key = `${state.winner}:${state.ply}:${resignedColor}`;
  if (key === endShown) return;
  endShown = key;
  const winner = state.winner;
  const mine = (vsBot() || isOnline) && winner === myColor();
  const who = winner === 'draw' ? '' : vsBot() || isOnline ? (mine ? 'You win!' : vsBot() ? 'Bot wins' : 'Your friend wins') : `${toEnglish(COLOR_NAME[winner])} wins!`;
  const side = winner === 'draw' ? 'w' : winner === 'w' ? 'w' : 'b';
  // Pukulan terakhir punya cut-in sendiri; tunggu sampai selesai.
  const from = round; // Undo sebelum pitanya muncul membatalkannya
  if (resignedColor) banner('resign', 'RESIGNED', who, side);
  else if (winner === 'draw') afterFx(1400, () => from === round && banner('draw', 'DRAW', 'Nobody wins'));
  else afterFx(1400, () => from === round && banner('mate', mated() ? 'CHECKMATE!' : 'VICTORY', mated() ? `${who} · ${bannerNames(threats(state, state.turn))}` : who, side));
}

/** Yang bisa menyelamatkan Raja; hanya diisi saat pemain di layar ini sedang diskak. */
let rescues: Choice[] = [];

function choiceText({ from, use, to }: Choice): string {
  const piece = pieceAt(state, from)!;
  const how = use === 'move' ? `${tr('move to', 'gerak ke')} ${to.join(', ')}`
    : use === 'passive' ? tr('use its passive', 'pakai pasifnya')
    : `${tr('use', 'pakai')} ${use === 'skill' ? skillName(piece) : attackName(piece, use)}`;
  return `${labelOf(piece)}: ${how}`;
}

/** Daftar jalan keluar dari skak; mengetuk satu baris langsung memilih bidak dan jurusnya. */
function rescueList() {
  const box = byId('rescue');
  box.hidden = !rescues.length;
  box.replaceChildren(
    Object.assign(document.createElement('strong'), { textContent: tr('Ways to save your King', 'Cara menyelamatkan Raja') }),
    ...rescues.map((choice) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: choiceText(choice) });
      button.addEventListener('click', () => {
        select(choice.from);
        usingSkill = choice.use !== 'move' && choice.use !== 'passive';
        armedTier = typeof choice.use === 'number' ? choice.use : null;
        render();
        boardEl.querySelector<HTMLElement>(`[data-square="${choice.from}"]`)?.focus({ preventScroll: true });
        showBoard();
        void pickFallen();
      });
      return button;
    }),
  );
}

/** Kenapa bidak terpilih tidak punya petak tujuan; kosong kalau bisa bergerak. */
function stuckText(): string {
  const piece = selected ? pieceAt(state, selected) : undefined;
  if (!piece) return '';
  const actions = actionsFor(state, piece.square);
  const name = labelOf(piece);
  if (actions.some((a) => a.kind === 'move' && !tierOf(a))) return '';
  if (actions.length) return tr(`${name} cannot move, but its skill can be used.`, `${name} tidak bisa bergerak, tetapi jurusnya bisa dipakai.`);
  if (piece.frozen) return tr(`${name} is frozen.`, `${name} sedang beku.`);
  if (rescues.length) return tr(`${name} cannot save the King. Pick a glowing piece.`, `${name} tidak bisa menyelamatkan Raja. Pilih bidak yang menyala.`);
  if (pinnedSquares(state).includes(piece.square)) return tr(`${name} is pinned: moving it exposes the King.`, `${name} terpaku: kalau pindah, Raja termakan.`);
  return tr(`${name} has no move right now.`, `${name} belum punya langkah.`);
}

let checkShown = ''; // skak yang sudah diumumkan

/** Penyerang untuk pita, yang selalu berbahasa Inggris. */
const bannerNames = (checkers: Threat[]) => `By ${checkers.map((c) => shownOf(c.piece).name.split(',')[0]).join(' + ')}`;

/** Mengumumkan skak dengan pita, sekali per giliran. */
function announceCheck(checkers: Threat[]) {
  if (state.winner || !checkers.length) return void (checkShown = '');
  const color = state.turn;
  const key = `${color}:${state.ply}`;
  if (key !== checkShown) {
    checkShown = key;
    const mine = (vsBot() || isOnline) && color === myColor();
    const sub = mine ? 'Your King is in danger' : vsBot() || isOnline ? 'Enemy King is in danger' : `${toEnglish(COLOR_NAME[color])} King is in danger`;
    // Beri waktu pukulan dan cut-in selesai; batal kalau keadaannya sudah berubah.
    afterFx(1100, () => checkShown === key && !state.winner && banner('check', 'CHECK!', `${sub} · ${bannerNames(checkers)}`, color === 'w' ? 'b' : 'w'));
  }
}

/** Info saat bidak disorot. Disembunyikan selagi membidik supaya petak sasaran tidak tertutup. */
function pieceTip(cell: HTMLElement): string | null {
  const piece = pieceAt(state, cell.dataset.square!);
  if (!piece || piece.wall || usingSkill) return null;
  const source = attackerOf(piece);
  return tipFor({
    type: piece.type, hero: state.heroes[piece.color], id: ownForm(piece) || kingRuleOf(piece) ? piece.hero! : source.hero, evolved: !!source.evolved,
    notes: [
      piece.frozen && tr('Frozen.', 'Sedang beku.'),
      piece.shielded && tr('Shielded.', 'Dilindungi perisai.'),
      piece.confused && tr('Confused: its moves go astray.', 'Bingung: geraknya nyasar.'),
      piece.escapeLeft && tr('Flees when attacked.', 'Kabur saat diserang.'),
      piece.counterLeft && tr('Full Counter active.', 'Full Counter aktif.'),
      piece.burnLeft && (piece.venom
      ? tr(`Poisoned: dies in ${piece.burnLeft} turn(s).`, `Keracunan: mati dalam ${piece.burnLeft} giliran.`)
      : tr(`Burning: dies in ${piece.burnLeft} turn(s).`, `Terbakar: mati dalam ${piece.burnLeft} giliran.`)),
      piece.stripped && tr('Passive removed.', 'Pasif sudah dihapus.'),
      piece.disarmed && tr('Can no longer capture.', 'Tidak bisa menangkap lagi.'),
      piece.sealed && tr('Skills sealed.', 'Jurusnya disegel.'),
    ].filter((n): n is string => !!n),
  });
}

/** Bar Kemampuan Raja di sidebar: terisi seiring giliran, bisa diklik saat penuh (boleh juga tidak dipakai). */
function kingBar() {
  const bar = byId<HTMLButtonElement>('king-bar');
  const color = vsBot() || isOnline ? myColor() : state.turn;
  const king = state.pieces.find((p) => p.type === 'k' && p.color === color);
  const rule = king && kingRuleOf(king);
  const sheet = king && rule ? kingSheetOf(king.hero!) : null;
  bar.hidden = !king || !rule || !sheet;
  if (!king || !rule || !sheet) return;
  const wait = kingCooldown(state, king);
  const period = king.used?.king ? rule.every : rule.start;
  const mine = color === state.turn && !state.winner && !waiting() && !state.bonus;
  const usable = mine && actionsFor(state, king.square).some((a) => a.kind === 'skill');
  byId('king-name').textContent = `♚ ${sheet.ability.name}`;
  byId('king-turns').textContent = wait ? tr(`${wait} turn(s) left`, `${wait} giliran lagi`) : usable ? tr('Ready: tap to use', 'Siap: ketuk untuk memakai') : mine ? tr('Ready, no target', 'Siap, tidak ada target') : tr('Ready', 'Siap');
  byId('king-fill').style.width = `${Math.round((1 - Math.min(1, wait / period)) * 100)}%`;
  bar.classList.toggle('ready', !wait);
  bar.classList.toggle('active', usingSkill && selected === king.square);
  bar.disabled = !usable && !(usingSkill && selected === king.square);
}

let freeEnergy = false;
let freeKing = false;
let freeRewind = false;

/** Menerapkan cheat yang aktif ke pemain (lawan bot: hanya timmu; 1 layar: kedua tim). */
function applyCheats() {
  const teams = (['w', 'b'] as const).filter((c) => !vsBot() || c === prefs.color);
  if (freeEnergy && teams.some((c) => state.energy[c] < MAX_ENERGY)) state = { ...state, energy: { ...state.energy, ...Object.fromEntries(teams.map((c) => [c, MAX_ENERGY])) } };
  // Undo bisa mengembalikan keadaan dari sebelum cheat diubah, jadi selalu disamakan.
  if (freeKing !== !!state.freeKing || freeRewind !== !!state.freeRewind) {
    state = { ...state, freeKing: freeKing ? teams : undefined, freeRewind: freeRewind ? teams : undefined };
  }
}

function toggleCheat(name: string, toggle: () => boolean) {
  // Online: server menghitung aturannya sendiri, jadi papan hanya akan berselisih.
  if (isOnline) return tr('Not available in online games.', 'Tidak tersedia di permainan online.');
  const on = toggle();
  // Bot yang sedang berpikir mengulang dengan keadaan yang baru.
  round++;
  worker?.terminate();
  worker = null;
  render();
  askBot();
  return `${name}: ${on ? tr('ON', 'AKTIF') : tr('OFF', 'MATI')}`;
}

// Diketik di konsol Inspect; ketik lagi untuk mematikan.
Object.assign(window, {
  unlimitedEnergy: () => toggleCheat(tr('Unlimited energy', 'Energi tak terbatas'), () => (freeEnergy = !freeEnergy)),
  unlimitedGiliran: () => toggleCheat(tr('King skill without waiting', 'Skill Raja tanpa menunggu giliran'), () => (freeKing = !freeKing)),
  unlimitedSubaru: () => toggleCheat(tr('Unlimited Return by Death', 'Return by Death tak terbatas'), () => (freeRewind = !freeRewind)),
});

function render() {
  applyCheats();
  hideTip();
  document.body.dataset.turn = state.turn; // menyalakan lampu tim yang mendapat giliran
  announceEnd();
  const checkers = state.winner && !mated() ? [] : threats(state, state.turn);
  const checked = checkers.length ? state.pieces.find((p) => p.type === 'k' && p.color === state.turn)!.square : undefined;
  const path = checked ? checkPath(checkers.map((c) => c.piece.square), checked) : [];
  rescues = checkers.length && !state.winner && !waiting() ? choicesOf(state) : [];
  announceCheck(checkers);
  const targets = new Set(options().map(nextSquare));
  const focused = (document.activeElement as HTMLElement | null)?.dataset.square;
  if (selected) inspected = selected;

  const flipped = (vsBot() || isOnline) && myColor() === 'b';
  const files = flipped ? 'hgfedcba' : 'abcdefgh';
  const ranks = flipped ? '12345678' : '87654321';

  boardEl.replaceChildren();
  for (const rank of ranks) {
    for (const file of files) {
      const square = `${file}${rank}`;
      const piece = pieceAt(state, square);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.dataset.square = square;
      cell.className = `square ${(file.charCodeAt(0) + Number(rank)) % 2 ? 'light' : 'dark'}`;
      if (square === selected || picked.includes(square)) cell.classList.add('selected');
      if (lastSquares.includes(square)) cell.classList.add('last');
      if (square === checked) cell.classList.add('check');
      if (checkers.some((c) => c.piece.square === square)) cell.classList.add('checker');
      if (path.includes(square)) cell.classList.add('check-path');
      if (rescues.length && piece?.color === state.turn && !piece.wall) cell.classList.add(rescues.some((c) => c.from === square) ? 'can' : 'idle');
      // Terpaku: kalau bidak ini pindah dari garisnya, Raja termakan.
      if (!waiting() && pinnedSquares(state).includes(square)) cell.classList.add('pinned');
      if (targets.has(square)) cell.classList.add(usingSkill && !armedCapture() ? 'aim' : piece ? 'capture' : 'target');
      let label = square;
      if (piece) {
        const shown = shownOf(piece);
        const name = shown.name;
        label += `, ${name}, ${COLOR_NAME[piece.color]}${piece.frozen ? tr(', frozen', ', beku') : ''}${piece.shielded ? tr(', shielded', ', perisai') : ''}${piece.counterLeft ? tr(', countering', ', memantulkan') : ''}${piece.burnLeft ? (piece.venom ? tr(', poisoned', ', keracunan') : tr(', burning', ', terbakar')) : ''}`;
        const span = document.createElement('span');
        if (piece.wall) {
          span.className = 'wall';
          span.innerHTML = WALL_SVG; // SVG buatan sendiri
        } else {
          span.className = `portrait ${piece.color === 'w' ? 'white-team' : 'black-team'}`;
          // SVG buatan sendiri dari art.ts, bukan masukan pengguna.
          span.innerHTML = portrait(faceOf(piece).image, piece.color);
          span.classList.toggle('copied', !!piece.copied);
          const badge = Object.assign(document.createElement('span'), { className: 'badge', textContent: `${GLYPHS[disguised(piece) ? 'p' : piece.type]}\uFE0E` });
          badge.ariaHidden = 'true';
          span.append(badge);
        }
        cell.append(span);
        addStatus(cell, secretDoom(piece) ? { ...piece, doomLeft: undefined } : piece);
        if (piece.color === state.timeStop) cell.classList.add('timestop');
      }
      cell.ariaLabel = label;
      if (file === files[0]) cell.append(coord('rank', rank));
      if (rank === ranks[7]) cell.append(coord('file', file));
      cell.addEventListener('click', () => onSquare(square));
      cell.addEventListener('pointerenter', () => previewArea(square, targets));
      boardEl.append(cell);
      if (square === focused) cell.focus();
    }
  }

  byId('status').textContent = status();
  const reasons = state.winner ? why : checkers.map((c) => `${tr('Check by', 'Skak oleh')} ${threatText(c)}.`);
  byId('why').hidden = !reasons.length;
  byId('why').replaceChildren(...reasons.map((text) => Object.assign(document.createElement('li'), { textContent: text })));
  rescueList();
  kingBar();
  byId('pass').hidden = !(state.bonus || state.sage?.before) || !!state.winner || waiting();
  for (const [id, stack] of [['undo', undos], ['redo', redos]] as const) {
    byId(id).hidden = !vsBot();
    byId<HTMLButtonElement>(id).disabled = !stack.length;
  }
  byId('resign').hidden = !!state.winner || (isOnline && !room?.opponentJoined);
  byId('share').hidden = !room;
  if (room) byId<HTMLInputElement>('link').value = `${location.origin}${location.pathname}?room=${room.id}`;
  if (isOnline) byId('summary').textContent = `${tr('Playing a friend (online)', 'Lawan teman (online)')} · ${tr('You are', 'Anda')} ${COLOR_NAME[myColor()]}`;
  for (const color of ['w', 'b'] as const) {
    byId<HTMLMeterElement>(`energy-${color}`).value = state.energy[color];
    // Catur biasa tidak memakai energi.
    byId(`energy-${color}`).parentElement!.style.visibility = state.pieces.some((p) => p.basic) ? 'hidden' : '';
    byId(`energy-${color}-text`).textContent = `${state.energy[color]}/${MAX_ENERGY}`;
    // Lawan di atas papan, kita di bawah.
    const bar = byId(`bar-${color}`);
    const was = shownEnergy[color];
    if (was !== undefined && state.energy[color] < was) {
      const pop = Object.assign(document.createElement('span'), { className: 'energy-pop', textContent: `-${was - state.energy[color]}` });
      pop.addEventListener('animationend', () => pop.remove());
      bar.append(pop);
      bar.classList.remove('spent');
      void bar.offsetWidth; // mulai ulang animasi kilat
      bar.classList.add('spent');
    }
    shownEnergy[color] = state.energy[color];
    bar.style.order = (color === 'w') !== flipped ? '2' : '0';
    bar.classList.toggle('to-move', !state.winner && state.turn === color);
    // Wajah Raja mewakili timnya; SVG buatan sendiri dari art.ts.
    const king = state.pieces.find((p) => p.type === 'k' && p.color === color);
    if (king) bar.querySelector('.player-dot')!.innerHTML = portrait(faceOf(king).image, color);
    const mine = (vsBot() || isOnline) && color === myColor();
    byId(`who-${color}`).textContent = mine ? tr('(you)', '(Anda)')
      : vsBot() ? tr('(bot)', '(bot)')
      : isOnline ? tr('(friend)', '(teman)')
      : '';
  }

  const shown = inspected ? pieceAt(state, inspected) : undefined;
  byId('card').hidden = !shown;
  if (shown) card(shown);
  else byId('use-skill').hidden = true;

  const list = byId('history');
  list.replaceChildren(...log.map((text) => Object.assign(document.createElement('li'), { textContent: text })));
  list.scrollTop = list.scrollHeight;
}

function coord(kind: 'rank' | 'file', text: string) {
  return Object.assign(document.createElement('span'), { className: `coord coord-${kind}`, ariaHidden: 'true', textContent: text });
}

// Ruang Hampa: tandai area 3×3 yang akan terkena saat kursor di atas petak target.
function previewArea(square: string, targets: Set<string>) {
  const piece = selected ? pieceAt(state, selected) : undefined;
  const isHampa = usingSkill && piece?.type === 'q' && state.heroes[piece.color] === 'penyihir';
  const zone = isHampa && targets.has(square) ? area(square) : [];
  for (const cell of boardEl.children as HTMLCollectionOf<HTMLElement>) cell.classList.toggle('zone', zone.includes(cell.dataset.square!));
}

function restart() {
  round++;
  botError = '';
  shownEnergy = {};
  // Bot yang masih berpikir dihentikan supaya permainan baru tidak menunggu.
  worker?.terminate();
  worker = null;
  if (room || isOnline) state = newGame({ ...(room?.heroes ?? prefs.heroes) }, room?.lineups, room?.variant);
  else {
    // Lawan bot: susunanmu (disimpan sebagai tim 'w') ikut ke warna mana pun, bot selalu acak.
    const lineups = !vsBot() ? prefs.lineups
      : prefs.color === 'w' ? { w: prefs.lineups.w, b: randomLineup(activeBans(prefs)) } : { w: randomLineup(activeBans(prefs)), b: prefs.lineups.w };
    state = newGame({ w: heroOf(lineups.w.q), b: heroOf(lineups.b.q) }, lineups, prefs.variant);
  }
  why = [];
  played = [];
  undos = [];
  redos = [];
  select(null);
  inspected = null;
  lastSquares = [];
  log = [];
  render();
  askBot();
}

byId('undo').addEventListener('click', undo);
byId('redo').addEventListener('click', redo);
for (const [id, name] of [['undo', 'Undo'], ['redo', 'Redo']] as const) byId(id).title = byId(id).ariaLabel = name;
document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (!(event.metaKey || event.ctrlKey) || (key !== 'z' && key !== 'y') || document.querySelector('dialog[open]')) return;
  event.preventDefault();
  if (key === 'y' || event.shiftKey) redo();
  else undo();
});
bindTips(boardEl, '.square', pieceTip);
/** Di HP kartu jurus ada di bawah papan: gulir balik supaya petak sasarannya terlihat. */
const showBoard = () => boardEl.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
byId('pass').addEventListener('click', () => {
  const pass = legalActions(state).find((a) => a.kind === 'pass');
  if (pass && !waiting()) run(pass);
});
byId('card-skill').addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-arm]');
  if (!button || !selected) return;
  const tier = Number(button.dataset.arm);
  const on = usingSkill && armedTier === tier;
  usingSkill = !on;
  armedTier = on ? null : tier;
  picked = [];
  render();
  if (usingSkill) showBoard();
  void pickFallen(); // Iris Kebangkitan Anos
});
byId('king-bar').addEventListener('click', () => {
  if (usingSkill) usingSkill = false;
  else {
    const king = state.pieces.find((p) => p.type === 'k' && p.color === state.turn);
    if (!king) return;
    selected = king.square;
    inspected = king.square;
    usingSkill = true;
  }
  picked = [];
  render();
  if (usingSkill) showBoard();
  void pickFallen();
});
byId('use-skill').addEventListener('click', () => {
  if (usingSkill) usingSkill = false;
  else if (inspected) {
    selected = inspected;
    usingSkill = true;
  }
  picked = [];
  render();
  if (usingSkill) showBoard();
  void pickFallen();
});

/** Predator dan dadu Yumeko: pilih dulu yang gugur lewat modal, baru petaknya di papan. */
async function pickFallen() {
  const piece = usingSkill && selected ? pieceAt(state, selected) : undefined;
  const dead = piece ? deadChoices(state, piece.square, armedTier ?? 0) : [];
  if (!piece || !dead.length) return;
  const at = state;
  const dice = kingRuleOf(piece)?.ability === 'dice';
  // Iris Kebangkitan cukup memilih yang gugur: aksinya langsung dijalankan.
  const revive = !kingRuleOf(piece);
  const id = await chooseDead(dead, state.heroes,
    revive ? tr('Revive which ally?', 'Bangkitkan siapa?') : dice ? tr('Revive which Pawn?', 'Hidupkan Pion yang mana?') : tr('Copy which fallen enemy?', 'Salin dari musuh gugur yang mana?'),
    revive ? tr('It returns near its home square.', 'Ia kembali di dekat petak awalnya.') : dice ? tr('Then pick an empty Pawn home square on the board.', 'Lalu pilih petak asal Pion yang kosong di papan.') : tr('Then pick the ally that receives it.', 'Lalu pilih sekutu penerimanya.'));
  if (at !== state) return; // papan sudah berubah selagi modal terbuka
  if (id) picked = [id];
  else usingSkill = false;
  const ready = id && revive ? options().find((a) => a.kind === 'attack') : undefined;
  if (ready) return run(ready);
  render();
}
// ----- Lawan teman (online) -----

/** Menyamakan papan dengan keadaan di server. */
function showRoom(next: RoomState) {
  const joined = !room?.opponentJoined && next.opponentJoined;
  room = next;
  roomError = '';
  const before = played.length;
  if (joined || next.moves.join() !== played.join()) {
    // Susun ulang dari awal; susunan karakter teman baru diketahui setelah bergabung.
    state = newGame({ ...next.heroes }, next.lineups, next.variant);
    played = [];
    log = [];
    lastSquares = [];
    select(null);
    const actions = next.moves.map((saved) => JSON.parse(saved) as Action);
    // Hanya aksi terbaru dari lawan yang diberi cut-in.
    let last: { before: State; action: Action; power: number; delay: number } | null = null;
    actions.forEach((action, i) => {
      const real = confusedMove(state, action);
      if (i === actions.length - 1 && actions.length === before + 1) last = { before: state, action: real, power: powerOf(real), delay: announce(real) };
      record(action);
    });
    applyResign(next);
    render();
    if (last) {
      const { before: prev, action, power, delay } = last;
      animate(prev, action, power, delay);
    }
    return;
  }
  applyResign(next);
  render();
}

/** Pemain yang menyerah di server: lawannya menang. */
function applyResign(next: RoomState) {
  // Pita pengumuman ditampilkan oleh render() lewat state.winner dan log.
  if (!next.resigned || state.winner) return;
  resignedColor = next.resigned;
  state = { ...state, winner: next.resigned === 'w' ? 'b' : 'w' };
  log.push(tr(`${COLOR_NAME[next.resigned]} resigned.`, `${COLOR_NAME[next.resigned]} menyerah.`));
}

async function refresh() {
  if (!room || sending) return;
  try {
    const next = await online!.get(room.id);
    if (sending || next.version < room.version) return; // jawaban lama
    // Tidak ada perubahan: jangan gambar ulang, supaya klik pemain tidak hilang.
    if (next.version === room.version && !roomError && next.moves.join() === played.join()) return;
    showRoom(next);
  } catch (e) {
    roomError = (e as Error).message;
    render();
  }
}

async function send(action: Action) {
  sending = true;
  render();
  try {
    const next = await online!.moveCustom(room!.id, action);
    sending = false;
    showRoom(next);
  } catch (e) {
    sending = false;
    await refresh(); // kembalikan papan ke keadaan server
    roomError = (e as Error).message;
    render();
  }
}

async function connect() {
  try {
    const next = invited ? await online!.join(invited) : await online!.create(prefs.color, 'custom');
    if (next.mode !== 'custom') return location.replace(`/normal.html?room=${next.id}`);
    history.replaceState(null, '', `${location.pathname}?room=${next.id}`);
    room = next;
    restart();
    showRoom(next);
    online!.watch(next.id, () => void refresh(), () => !!state.winner);
  } catch (e) {
    roomError = (e as Error).message;
    render();
  }
}

byId('new-game').addEventListener('click', async () => {
  if (!(await confirmNewGame(isOnline))) return;
  if (isOnline) location.assign('/#vs/custom');
  else restart();
});
byId('resign').addEventListener('click', async () => {
  if (state.winner || !(await confirmResign())) return;
  if (state.winner) return; // berakhir selagi modal terbuka
  if (isOnline) {
    if (!room?.opponentJoined || sending) return;
    sending = true;
    render();
    online!.resign(room.id).then(
      (next) => { sending = false; showRoom(next); },
      (e: Error) => { sending = false; roomError = e.message; render(); },
    );
    return;
  }
  const loser = vsBot() ? prefs.color : state.turn;
  // Menyerah tidak bisa dibatalkan.
  undos = [];
  redos = [];
  resignedColor = loser;
  state = { ...state, winner: loser === 'w' ? 'b' : 'w' };
  log.push(tr(`${COLOR_NAME[loser]} resigned.`, `${COLOR_NAME[loser]} menyerah.`));
  render();
});
byId('copy').addEventListener('click', async () => {
  const input = byId<HTMLInputElement>('link');
  input.select();
  await navigator.clipboard.writeText(input.value);
  byId('copy').textContent = tr('Copied', 'Tersalin');
});
const level = BOT_LEVELS.find((l) => l.id === prefs.level)!;
byId('summary').textContent = vsBot()
  ? tr(`Bot level ${level.id}. ${level.name} · You are ${COLOR_NAME[prefs.color]}`, `Lawan bot level ${level.id}. ${level.name} · Anda ${COLOR_NAME[prefs.color]}`)
  : tr('2 players, 1 screen', '2 pemain 1 layar');
applyTheme();
localizePage();
mountTopbar();
mountMusic('custom');
if (isOnline) byId('new-game').textContent = tr('New room', 'Ruangan baru');
restart();
if (isOnline && online) void connect();
