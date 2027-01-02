// Katalog efek: papan uji untuk melihat dan mencoba serangan serta pasif setiap karakter roster.
import { addStatus } from './custom/status';
import { tr } from './i18n';
import { localizePage } from './i18n-dom';
import { hideLoader } from './loader';
import { mountTopbar } from './topbar';
import './style.css';
import { imageOf, portrait, WALL_SVG } from './custom/art';
import { cutIn, cutInMs } from './custom/cutin';
import { playFx } from './custom/fx';
import { RARITY_NAME, rarityOf, rarityTag, type Rarity } from './custom/rarity';
import { bindTips, howToRead, tipFor } from './custom/tip';
import { chooseDead, deadChoices } from './custom/donors';
import { playSkillSfx } from './custom/clips';
import { passiveDemo, playable } from './custom/passive-demo';
import { ROSTER, shownAs, type PieceType } from './custom/characters';
import { chooseDialog } from './confirm';
import { actionsFor, apply, confusedMove, attackerOf, attackOptions, formOf, immuneTo, kingRuleOf, MAX_ENERGY, newGame, pieceAt, type Action, type Color, type Piece, type State } from './custom/engine';
import { kingSheetOf, passiveName, sheetOf } from './custom/rules/describe';

type Kind = PieceType;
const KINDS: [Kind, string][] = [['p', tr('Pawns', 'Pion')], ['n', tr('Knights', 'Kuda')], ['b', tr('Bishops', 'Gajah')], ['r', tr('Rooks', 'Benteng')], ['q', tr('Queens', 'Ratu')], ['k', tr('Kings', 'Raja')]];
const GLYPHS: Record<PieceType, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const HOME = 'd4';

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const boardEl = byId('board');

let kind: Kind = 'p';
let hero = ROSTER.p[0].id;
let evolved = false;
let state: State;
let selected: string | null = null;
let aiming = false;
/** Jurus spesial yang sedang disimulasikan manual (0 = gerak biasa dengan Serangan 1). */
let armed = 0;
const tierOf = (a: Action): number => ('tier' in a ? a.tier ?? 0 : 0);
let rarity: Rarity | 'all' = 'all';
let picked: string[] = [];
let log: string[] = [];
/** Pesan di atas papan setelah sebuah simulasi; kosong = petunjuk biasa. */
let notice = '';
let tab = 'skills';
let autoPlaying = false;
/** Nomor simulasi yang berjalan; dinaikkan untuk membatalkan yang tertunda. */
let token = 0;
let replay: (() => void) | null = null;

/** Musuh dan sekutu di sekitar d4, supaya hampir semua pola punya sasaran. */
const ENEMIES: [PieceType, string][] = [
  ['p', 'c5'], ['n', 'e5'], ['b', 'd6'], ['p', 'd7'], ['p', 'b5'], ['r', 'c6'], ['p', 'e6'], ['n', 'f5'], ['p', 'f3'], ['b', 'g4'], ['p', 'b3'], ['p', 'f6'],
];
/** Untuk Pion biasa: c6 kosong, supaya gerak tambahan sesudah menangkap di c5 bisa dipakai. */
const PAWN_ENEMIES = ENEMIES.filter(([, square]) => square !== 'c6');
/** Untuk Raja: musuh tidak langsung mengancam d4 (Johan tidak bisa memakai kemampuannya saat terancam). */
const KING_ENEMIES: [PieceType, string][] = [['p', 'd7'], ['n', 'b8'], ['p', 'a7'], ['b', 'h6'], ['r', 'g7'], ['p', 'f7'], ['n', 'g6'], ['p', 'b6']];
let demoCount = 0;
const ALLIES: [PieceType, string][] = [['p', 'c3'], ['p', 'e3'], ['n', 'b2']];

function board(extra: [Color, PieceType, string][] = [], enemies = kind === 'k' ? KING_ENEMIES : kind === 'p' && !evolved ? PAWN_ENEMIES : ENEMIES): State {
  const next = newGame();
  const list: [Color, PieceType, string][] = [
    ...(kind === 'k' ? [] : [['w', 'k', 'a1'] as [Color, PieceType, string]]), ['b', 'k', 'h7'], ['w', kind, HOME],
    ...ALLIES.map(([t, s]): [Color, PieceType, string] => ['w', t, s]),
    // Sekutu di sebelah sasaran (c5 untuk Pion, d6 untuk yang lain): penerima Perisai dan gerak gratis.
    ...(kind === 'k' ? [] : [['w', 'p', kind === 'p' && !evolved ? 'b4' : 'c7'] as [Color, PieceType, string]]),
    ...enemies.map(([t, s]): [Color, PieceType, string] => ['b', t, s]),
    ...extra,
  ];
  next.pieces = list.map(([color, type, square], id) => {
    const piece: Piece = { id, color, type, square, home: square, shielded: false, frozen: false, revived: false };
    if (square === HOME) {
      piece.hero = hero;
      if (evolved) Object.assign(piece, { evolved: true, promoted: true });
    }
    // Venuzdonoa butuh musuh berpasif untuk dicoba: Kuda e5 jadi Levi.
    if (hero === 'anos' && color === 'b' && square === 'e5') piece.hero = 'levi';
    // Peniru butuh Gajah musuh berkarakter.
    if (hero === 'kakashi' && color === 'b' && type === 'b') piece.hero = 'mustang';
    // Anti-Magic butuh sesuatu untuk dihapus.
    if (hero === 'asta' && square === 'b5') Object.assign(piece, { shielded: true, shieldLeft: 3 });
    return piece;
  });
  // Musuh tanpa energi: jurusnya tidak boleh ikut mengancam Raja, karena aksi yang membiarkan skak dilarang.
  next.energy = { w: MAX_ENERGY, b: 0 };
  if (kind === 'k' || hero === 'anos' || hero === 'sakura') {
    // Kemampuan Raja langsung siap: anggap sudah giliran ke-21. Ada Pion gugur (dadu) dan musuh gugur berpasif (Predator).
    // Ply berbeda tiap demo supaya dadu Yumeko tidak selalu sama.
    next.ply = 40 + 2 * (demoCount++ % 12);
    next.fallenPawns.w = 2;
    next.fallen = [
      { id: 90, color: 'w', type: 'p', square: 'a2', home: 'a2', hero: 'naruto', shielded: false, frozen: false, revived: false },
      { id: 93, color: 'w', type: 'p', square: 'b2', home: 'b2', hero: 'deku', shielded: false, frozen: false, revived: false },
      { id: 91, color: 'b', type: 'p', square: 'g7', home: 'g7', hero: 'gon', shielded: false, frozen: false, revived: false },
      { id: 92, color: 'b', type: 'r', square: 'h8', home: 'h8', hero: 'vegeta', shielded: false, frozen: false, revived: false },
    ];
  }
  return next;
}

const heroPiece = () => state.pieces.find((p) => p.hero === hero && p.color === 'w');
const shownOf = (piece: Piece) => shownAs(piece.type, state.heroes[piece.color], piece.hero ?? '', !!piece.evolved);
/** Salinan Predator tampil sebagai karakter yang disalin. */
const faceOf = (piece: Piece) => (piece.copied && !piece.copied.once ? shownAs(piece.copied.type, state.heroes[piece.color], piece.copied.hero, piece.copied.evolved) : shownOf(piece));
const art = (piece: Piece) => portrait(faceOf(piece).image, piece.color);

/** Batalkan simulasi yang tertunda dan bersihkan sisa efeknya. */
function stop() {
  token++;
  autoPlaying = false;
  notice = '';
  document.querySelectorAll('.fx, .cutin').forEach((el) => el.remove());
}

function reset(message = '') {
  stop();
  state = board();
  selected = null;
  aiming = false;
  armed = 0;
  picked = [];
  log = message ? [message] : [];
  render();
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
function say(text: string) {
  notice = text;
  log.unshift(text);
  render();
}
/** Di layar sempit tombolnya ada di bawah papan: bawa papan ke layar sebelum efek diukur. */
function showBoard() {
  const box = boardEl.getBoundingClientRect();
  if (box.top < 0 || box.bottom > innerHeight) boardEl.scrollIntoView({ block: 'center' });
}
/** Animasi perubahan status/evolusi tanpa aksi permainan. */
const animate = (before: State) => playFx(boardEl, before, state, { kind: 'attack', from: HOME, targets: [] }, { power: -1, art: ghostArt(before) });

// ----- Ringkasan hasil aksi -----

function describe(before: State, after: State, none = tr('No visible effect.', 'Tidak ada efek terlihat.')): string {
  const now = new Map(after.pieces.map((p) => [p.id, p]));
  const name = (p: Piece) => (p.hero ? shownAs(p.type, before.heroes[p.color], p.hero, !!p.evolved).name.split(' ')[0] : `${GLYPHS[p.type]}︎`) + ` ${p.square}`;
  const parts: [string, string[]][] = [
    [tr('Killed', 'Mati'), before.pieces.filter((p) => !now.has(p.id)).map(name)],
    [tr('Revived', 'Bangkit'), before.pieces.filter((p) => now.get(p.id)?.revived && !p.revived).map(name)],
    [tr('Moved', 'Pindah'), before.pieces.filter((p) => { const n = now.get(p.id); return n && n.square !== p.square && !(n.revived && !p.revived); }).map((p) => `${name(p)}→${now.get(p.id)!.square}`)],
    [tr('Switched sides', 'Pindah pihak'), after.pieces.filter((p) => before.pieces.find((b) => b.id === p.id && b.color !== p.color)).map(name)],
    [tr('Ready to flee', 'Siap kabur'), after.pieces.filter((p) => p.escapeLeft && !before.pieces.find((b) => b.id === p.id)?.escapeLeft).map(name)],
    [tr('Confused', 'Bingung'), after.pieces.filter((p) => p.confused && !before.pieces.find((b) => b.id === p.id)?.confused).map(name)],
    [tr('Frozen', 'Beku'), after.pieces.filter((p) => p.frozen && !before.pieces.find((b) => b.id === p.id)?.frozen).map(name)],
    [tr('Poisoned', 'Racun'), after.pieces.filter((p) => p.venom && p.burnLeft && !before.pieces.find((b) => b.id === p.id)?.burnLeft).map(name)],
    [tr('Burning', 'Bakar'), after.pieces.filter((p) => !p.venom && p.burnLeft && !before.pieces.find((b) => b.id === p.id)?.burnLeft).map(name)],
    [tr('Shielded', 'Perisai'), after.pieces.filter((p) => p.shielded && !before.pieces.find((b) => b.id === p.id)?.shielded).map(name)],
    [tr('Statuses cleared', 'Status dihapus'), after.pieces.filter((p) => before.pieces.some((b) => b.id === p.id && ((b.shielded && !p.shielded) || (b.frozen && !p.frozen) || (b.burnLeft && !p.burnLeft)))).map(name)],
    [tr('Immune to effects', 'Kebal efek'), after.pieces.filter((p) => (p.immuneLeft ?? 0) > (before.pieces.find((b) => b.id === p.id)?.immuneLeft ?? 0)).map(name)],
    [tr('Reflects attacks', 'Memantulkan serangan'), after.pieces.filter((p) => (p.counterLeft ?? 0) > (before.pieces.find((b) => b.id === p.id)?.counterLeft ?? 0)).map(name)],
    [tr('Cannot capture', 'Tak bisa menangkap'), after.pieces.filter((p) => p.disarmed && !before.pieces.find((b) => b.id === p.id)?.disarmed).map(name)],
    [tr('Evolved', 'Berevolusi'), after.pieces.filter((p) => p.evolved && !before.pieces.find((b) => b.id === p.id)?.evolved).map(name)],
    [tr('Back to normal form', 'Kembali ke wujud biasa'), after.pieces.filter((p) => !p.evolved && before.pieces.find((b) => b.id === p.id)?.evolved).map(name)],
    [tr('Can never evolve', 'Tidak bisa berevolusi lagi'), after.pieces.filter((p) => p.noEvolve && !before.pieces.find((b) => b.id === p.id)?.noEvolve).map(name)],
    [tr('Next Attack 3 is free', 'Serangan 3 berikutnya gratis'), after.pieces.filter((p) => p.raging && !before.pieces.find((b) => b.id === p.id)?.raging).map(name)],
    [tr('May move 2 squares forward', 'Boleh maju 2 petak'), after.pieces.filter((p) => p.surge && !before.pieces.find((b) => b.id === p.id)?.surge).map(name)],
    [tr('Appeared', 'Muncul'), after.pieces.filter((p) => !before.pieces.some((b) => b.id === p.id)).map((p) => (p.wall ? `${tr('Wall', 'Tembok')} ${p.square}` : name(p)))],
    [tr('Name written (Death Note)', 'Nama tertulis (Death Note)'), after.pieces.filter((p) => p.doomLeft && !before.pieces.find((b) => b.id === p.id)?.doomLeft).map(name)],
    [tr('Passive removed', 'Pasif dihapus'), after.pieces.filter((p) => p.stripped && !before.pieces.find((b) => b.id === p.id)?.stripped).map(name)],
    [tr('Skills sealed', 'Jurus disegel'), after.pieces.filter((p) => p.sealed && !before.pieces.find((b) => b.id === p.id)?.sealed).map(name)],
    [tr('Copied an enemy', 'Menyalin musuh'), after.pieces.filter((p) => p.copied && !before.pieces.find((b) => b.id === p.id)?.copied).map(name)],
  ];
  const text = parts.filter(([, list]) => list.length).map(([label, list]) => `${label}: ${list.join(', ')}`);
  if (after.bonus) text.push(tr('Extra move!', 'Gerak tambahan!'));
  if (after.roll && after.roll !== before.roll) text.unshift(`🎲 ${after.roll.join(', ')}`);
  if (after.skipNext) text.push(after.skipNext === 'w' ? tr('You lose your next turn!', 'Kehilangan giliran berikutnya!') : tr('The enemy loses their next turn!', 'Lawan kehilangan giliran berikutnya!'));
  if (after.twice && !before.twice) text.push(tr('The next ally to move may move twice!', 'Sekutu yang bergerak berikutnya boleh bergerak dua kali!'));
  if (after.sage && !before.sage) text.push(tr('The next move can be undone!', 'Langkah berikutnya bisa dibatalkan!'));
  if ((after.banned?.length ?? 0) > (before.banned?.length ?? 0)) text.push(tr('The enemy action is taken back; they must choose another!', 'Aksi musuh dibatalkan; lawan harus memilih aksi lain!'));
  else if (after.turn === before.turn && after.ply === before.ply && !after.bonus) text.push(tr('Turn not used!', 'Giliran tidak terpakai!'));
  return text.join(' · ') || none;
}

// ----- Menjalankan aksi -----

function attackLabel(piece: Piece, tier = 0): string {
  const source = attackerOf(piece);
  const sheet = sheetOf(source.hero, source.evolved);
  return sheet?.attacks[tier]?.name ?? '';
}

function perform(action: Action, label: string) {
  const before = state;
  const piece = pieceAt(state, action.from)!;
  const used = tierOf(action);
  const info = formOf(piece) ? attackOptions(state, piece)[used] : undefined;
  const target = action.kind === 'move' ? pieceAt(state, action.to) : undefined;
  const powered = !!info?.ready && (action.kind === 'attack' || (action.kind === 'move' && !!target && target.color !== piece.color && info.attack.hit.kind === 'capture' && !state.bonus));
  const kingSkill = action.kind === 'skill' && kingRuleOf(piece) ? kingSheetOf(piece.hero!)!.ability.name : '';
  const power = kingSkill ? 2 : powered ? used : -1;
  if (power === 2) cutIn(piece.type, state.heroes[piece.color], piece.color, shownOf(piece).image, kingSkill || attackLabel(piece, used), kingSkill ? tr('♚ King skill', '♚ Skill Raja') : undefined, shownOf(piece).name);
  const name = piece.hero ? shownOf(piece).name.split(' ')[0] : `${GLYPHS[piece.type]}︎`;
  const what = kingSkill || (powered ? attackLabel(piece, used) : tr('move', 'gerak'));
  const real = confusedMove(state, action);
  state = apply(state, action);
  const landed = state.pieces.find((p) => p.color === 'b' && p.type === 'k');
  const result = describe(before, state);
  // Musuh diam: giliran hitam diisi langkah Raja bolak-balik supaya hitungan Beku/Bakar tetap berjalan.
  const applied = state;
  for (let i = 0; i < 3 && state.turn === 'b' && !state.winner; i++) state = idle(state);
  // Beku/Bingung 1 giliran habis oleh giliran musuh tiruan tadi: biarkan tandanya terlihat sampai aksi berikutnya.
  state = {
    ...state,
    pieces: state.pieces.map((p) => {
      const was = applied.pieces.find((a) => a.id === p.id);
      return was && ((was.frozen && !p.frozen) || (was.confused && !p.confused))
        ? { ...p, frozen: was.frozen, freezeLeft: was.freezeLeft, freezeSkin: was.freezeSkin, chained: was.chained, illusion: was.illusion, confused: was.confused }
        : p;
    }),
  };
  if (byId<HTMLInputElement>('infinite').checked) state.energy.w = MAX_ENERGY;
  notice = `${label || `${name} (${what})`}: ${result}`;
  log.unshift(notice);
  selected = state.bonus ? (state.pieces.find((p) => p.id === state.bonus!.ids[0])?.square ?? null) : null;
  aiming = false;
  armed = 0;
  picked = [];
  render();
  showBoard();
  playSkillSfx(attackerOf(piece).hero, action.kind, power);
  // Langkah Raja musuh di atas bukan bagian jurus: tanpa ini efek dorong ikut menyasar petak Raja.
  const seen = { ...state, procs: applied.procs, pieces: state.pieces.map((p) => (p.id === landed?.id ? { ...p, square: landed.square } : p)) };
  playFx(boardEl, before, seen, real, { power, delay: power === 2 ? cutInMs(kingSkill ? 'king' : undefined) : 0, art: ghostArt(before) });
}

/** Gambar "hantu" bidak yang mati: potret roster, atau simbol catur untuk bidak uji. */
const ghostArt = (before: State) => (p: Piece) =>
  p.hero ? portrait(shownAs(p.type, before.heroes[p.color], p.hero, !!p.evolved).image, p.color) : `<span class="piece ${p.color === 'w' ? 'white' : 'black'}">${GLYPHS[p.type]}\uFE0E</span>`;

/** Pihak yang mendapat giliran hanya melangkahkan Rajanya. */
function idle(s: State): State {
  const king = s.pieces.find((p) => p.color === s.turn && p.type === 'k');
  const step = king && actionsFor(s, king.square).find((a) => a.kind === 'move' && !pieceAt(s, a.to));
  if (step) return apply(s, step);
  return { ...s, turn: s.turn === 'w' ? 'b' : 'w', ply: s.ply + 1 };
}

/** Papan baru dengan jurus ke-`tier` siap pakai, beserta semua aksinya. */
function prepare(tier: number) {
  state = board();
  if (byId<HTMLInputElement>('infinite').checked) state.energy.w = MAX_ENERGY;
  const piece = heroPiece()!;
  // Penutup Mata sudah lepas: Serangan 2 Kenpachi baru terbuka sesudah ia selamat dari serangan.
  if (hero === 'kenpachi' && tier === 1) piece.used = { evade: 1 };
  armed = tier;
  const next = attackOptions(state, piece)[tier] ?? null;
  const all = actionsFor(state, HOME);
  const pool = !next ? all.filter((a) => a.kind === 'skill')
    : next.attack.hit.kind === 'capture'
    ? all.filter((a) => a.kind === 'move' && pieceAt(state, a.to)?.color === 'b' && tierOf(a) === tier)
    : all.filter((a) => a.kind === 'attack' && tierOf(a) === tier);
  selected = null;
  aiming = false;
  picked = [];
  const name = next ? sheetOf(hero, evolved)!.attacks[tier].name : kingSheetOf(hero)!.ability.name;
  return { next, pool, name };
}

const NO_TARGET = () => tr('No target for this skill on the test board.', 'Jurus ini tidak punya target di papan uji.');

/** Simulasi otomatis: susun ulang papan, lalu pakai aksi dengan efek terbanyak. */
async function demo(tier: number) {
  const mine = ++token;
  document.querySelectorAll('.fx, .cutin').forEach((el) => el.remove());
  replay = () => { stop(); void demo(tier); };
  const { pool, name } = prepare(tier);
  if (!pool.length) return say(`${name}: ${NO_TARGET()}`);
  const score = (a: Action) => {
    const after = apply(state, a);
    const now = new Map(after.pieces.map((p) => [p.id, p]));
    return state.pieces.reduce((sum, p) => {
      const n = now.get(p.id);
      if (!n) return sum + (p.color === 'b' ? 3 : 1);
      return sum + (n.color !== p.color ? 3 : 0) + (n.square !== p.square ? 1 : 0) + (n.frozen !== p.frozen ? 1 : 0) + (!!n.burnLeft !== !!p.burnLeft ? 1 : 0) + (n.shielded !== p.shielded ? 1 : 0) + (n.disarmed !== p.disarmed ? 1 : 0);
    }, (after.bonus ? 1 : 0) + (after.pieces.length > state.pieces.length ? 2 : 0) + after.pieces.filter((p) => p.doomLeft || p.copied).length * 2 + (after.skipNext === 'b' ? 3 : 0));
  };
  // Raja: di antara yang sama kuat, pilih petak terdekat (Tembok di tengah papan, bukan di pojok).
  const reach = (a: Action) => (a.kind === 'skill' ? Math.hypot(...[0, 1].map((i) => a.targets.at(-1)!.charCodeAt(i) - 'e5'.charCodeAt(i))) : 0);
  const best = pool.map((a) => [a, score(a)] as const).sort((a, b) => b[1] - a[1] || reach(a[0]) - reach(b[0]))[0][0];
  notice = `▶ ${name}`;
  render();
  await sleep(350);
  if (mine === token) perform(best, name);
}

/** Simulasi manual: susun ulang papan, pemain sendiri yang memilih target. */
function manual(tier: number) {
  stop();
  replay = () => manual(tier);
  const { next, pool, name } = prepare(tier);
  if (!pool.length) return say(`${name}: ${NO_TARGET()}`);
  // Jurus tanpa petak target langsung dijalankan.
  const instant = pool.find((a) => a.kind !== 'move' && a.kind !== 'pass' && !a.targets.length);
  if (instant) return perform(instant, name);
  selected = HOME;
  aiming = next?.attack.hit.kind !== 'capture';
  notice = `✋ ${name}: ${aiming ? tr('pick a target square.', 'pilih petak target.') : tr('pick an enemy to capture.', 'pilih musuh untuk ditangkap.')}`;
  render();
  showBoard();
  void pickFallen();
}

/** Semua jurus bergantian; "Ulang terus" memutarnya lagi sampai dihentikan. */
async function playAll() {
  if (autoPlaying) return reset();
  stop();
  autoPlaying = true;
  const total = kind === 'k' ? 1 : (sheetOf(hero, evolved)?.attacks.length ?? 0);
  do {
    for (let tier = 0; tier < total; tier++) {
      void demo(tier);
      const mine = token;
      await sleep(tier === total - 1 ? 5500 : 3800);
      if (mine !== token) return; // dihentikan atau diganti
    }
  } while (byId<HTMLInputElement>('loop').checked && autoPlaying);
  autoPlaying = false;
  render();
}

// ----- Status pada karakter -----

type StatusKind = 'burn' | 'blackfire' | 'freeze' | 'genjutsu' | 'chain' | 'shield' | 'counter';
const FROZEN_OFF = { frozen: false, freezeLeft: undefined, chained: undefined, illusion: undefined };
const BURN_OFF = { burnLeft: undefined, blackFire: undefined, venom: undefined };

const has: Record<StatusKind, (p: Piece) => boolean> = {
  burn: (p) => !!p.burnLeft && !p.blackFire,
  blackfire: (p) => !!p.burnLeft && !!p.blackFire,
  freeze: (p) => p.frozen && !p.chained && !p.illusion,
  genjutsu: (p) => p.frozen && !!p.illusion,
  chain: (p) => p.frozen && !!p.chained,
  shield: (p) => p.shielded,
  counter: (p) => !!p.counterLeft,
};
const STATUS_ON: Record<StatusKind, Partial<Piece>> = {
  burn: { burnLeft: 3, blackFire: undefined },
  blackfire: { burnLeft: 3, blackFire: true },
  freeze: { ...FROZEN_OFF, frozen: true, freezeLeft: 2 },
  genjutsu: { ...FROZEN_OFF, frozen: true, freezeLeft: 2, illusion: true },
  chain: { ...FROZEN_OFF, frozen: true, freezeLeft: 3, chained: true },
  shield: { shielded: true, shieldLeft: 2 },
  counter: { counterLeft: 3 },
};
const STATUS_OFF: Record<StatusKind, Partial<Piece>> = {
  burn: BURN_OFF, blackfire: BURN_OFF, freeze: FROZEN_OFF, genjutsu: FROZEN_OFF, chain: FROZEN_OFF,
  shield: { shielded: false, shieldLeft: undefined, shieldSkin: undefined }, counter: { counterLeft: undefined },
};
const statusName = (s: StatusKind) => document.querySelector(`[data-status="${s}"]`)!.textContent!;

function toggleStatus(status: StatusKind | 'clear') {
  stop();
  let piece = heroPiece();
  if (!piece) {
    state = board();
    piece = heroPiece()!;
  }
  replay = status === 'clear' ? replay : () => { reset(); toggleStatus(status); };
  selected = null;
  aiming = false;
  const before = state;
  const off = status !== 'clear' && has[status](piece);
  const change: Partial<Piece> = status === 'clear' ? { ...FROZEN_OFF, ...BURN_OFF, ...STATUS_OFF.shield, ...STATUS_OFF.counter }
    : off ? STATUS_OFF[status]
    : { ...STATUS_ON[status], ...(status === 'shield' ? { shieldSkin: hero } : {}) };
  const id = piece.id;
  state = { ...state, turn: 'w', pieces: state.pieces.map((p) => (p.id === id ? { ...p, ...change } : p)) };
  if (status === 'clear') return say(tr('All statuses removed.', 'Semua status dilepas.'));
  const resisted = !off && ((status === 'freeze' || status === 'chain') ? immuneTo(state, piece, 'freeze')
    : status === 'genjutsu' ? immuneTo(state, piece, 'illusion')
    : (status === 'burn' || status === 'blackfire') && immuneTo(state, piece, 'burn'));
  say(`${statusName(status)}: ${off ? tr('removed', 'dilepas') : tr('applied', 'dipasang')}${resisted ? tr(' (in a real game this hero is immune)', ' (di permainan asli karakter ini kebal)') : ''}`);
  showBoard();
  if (!off) animate(before);
}

// ----- Diserang musuh -----

type Attacker = Exclude<PieceType, 'k'> | 'shot';
/** Petak awal yang dicoba untuk tiap penyerang, sampai ada yang bisa mengenai d4. */
const FROM: Record<Attacker, string[]> = { p: ['e5', 'c5'], n: ['e6', 'c6', 'f5', 'b5'], b: ['f6', 'b6', 'g7'], r: ['d6', 'd7', 'd8'], q: ['d6', 'f6', 'd5'], shot: ['d8'] };

async function attacked(how: Attacker) {
  const keep = heroPiece();
  stop();
  const mine = token;
  replay = () => void attacked(how);
  let hit: Action | undefined;
  for (const square of FROM[how]) {
    state = board([], how === 'shot' ? [] : [[how, square]]);
    // Penembak roster hitam: Vegeta (Galick Gun).
    if (how === 'shot') state.pieces.push({ id: 99, color: 'b', type: 'r', square, home: square, hero: 'vegeta', shielded: false, frozen: false, revived: false });
    // Status yang sedang terpasang ikut dibawa.
    const piece = heroPiece()!;
    // Jatah pasif yang sudah terpakai tidak diisi ulang ("Susun ulang" yang mengisinya lagi).
    if (keep?.used) piece.used = { ...keep.used };
    if (keep) for (const status of Object.keys(has) as StatusKind[]) if (has[status](keep)) Object.assign(piece, STATUS_ON[status], status === 'shield' ? { shieldSkin: hero } : {});
    state.turn = 'b';
    state.energy.b = MAX_ENERGY;
    const all = state.pieces.filter((p) => p.color === 'b').flatMap((p) => actionsFor(state, p.square));
    hit = all.find((a) => (how === 'shot' ? a.kind === 'attack' && a.targets[0] === HOME : a.kind === 'move' && a.to === HOME));
    if (hit) break;
  }
  selected = null;
  aiming = false;
  picked = [];
  if (!hit) {
    state.turn = 'w';
    return say(tr('The enemy cannot attack this hero (shield, passive or immunity).', 'Musuh tidak bisa menyerang karakter ini (perisai, pasif, atau kekebalan).'));
  }
  notice = tr('The enemy attacks…', 'Musuh menyerang…');
  render();
  showBoard();
  await sleep(500);
  if (mine !== token) return;
  const before = state;
  state = apply(state, hit);
  const survived = state.pieces.some((p) => p.hero === hero && p.color === 'w');
  const result = describe(before, state);
  if (!state.winner) state = { ...state, turn: 'w' };
  say(survived
    ? tr('The hero survived (shield, evade or passive). Attack again to see it once the charge is spent.', 'Karakter selamat (perisai, mengelak, atau pasif). Serang lagi untuk melihat saat jatahnya habis.')
    : `${tr('The hero fell.', 'Karakter gugur.')} ${result}`);
  playFx(boardEl, before, state, hit, { power: hit.kind === 'attack' ? 0 : -1, art: ghostArt(before) });
}

/** Menyusun posisi yang memicu pasifnya, lalu memutar aksi yang memicunya. */
async function passiveTest() {
  stop();
  const mine = token;
  replay = () => void passiveTest();
  const found = passiveDemo(kind, hero, evolved);
  if (!found) return say(tr('No moment found for this passive on the test board.', 'Momen untuk pasif ini tidak ditemukan di papan uji.'));
  const { before, action, after } = found;
  const label = `${tr('Passive', 'Pasif')} · ${passiveName(hero, evolved)}`;
  state = before;
  selected = null;
  aiming = false;
  picked = [];
  notice = `▶ ${label}`;
  render();
  showBoard();
  await sleep(600);
  if (mine !== token) return;
  state = after.winner ? after : { ...after, turn: 'w' };
  const was = before.pieces.find((p) => p.hero === hero && p.color === 'w')!;
  const now = after.pieces.find((p) => p.id === was.id);
  // Aksi musuh yang tidak berhasil mengubah apa pun pada pemilik pasif.
  const safe = before.turn === 'b' && now?.square === was.square && !now.revived && now.shielded === was.shielded;
  say(`${label}: ${[safe && `${shownOf(was).name.split(' ')[0]} ${tr('is unharmed', 'selamat')}`, describe(before, after, '')].filter(Boolean).join(' · ')}`);
  const power = action.kind === 'skill' ? 2 : action.kind === 'attack' ? tierOf(action) : tierOf(action) || -1;
  playFx(boardEl, before, after, action, { power, art: ghostArt(before) });
  // Bangkit tertunda (Kirito, Anos): lewati giliran demi giliran sampai ia kembali.
  if (!after.later?.length) return;
  await sleep(2200);
  while (mine === token && !heroPiece() && state.ply < after.ply + 12) {
    const last = state;
    state = idle(idle(state));
    if (!heroPiece()) say(`${label}: ${tr('waiting to return…', 'menunggu bangkit…')}`);
    else {
      say(`${label}: ${shownOf(heroPiece()!).name.split(' ')[0]} ${tr('returns at', 'bangkit di')} ${heroPiece()!.square}`);
      state.procs = [{ square: heroPiece()!.square, hero, evolved }];
      playFx(boardEl, last, state, { kind: 'attack', from: state.pieces.find((p) => p.color === 'w' && p.type === 'k')!.square, targets: [] }, { power: -1, art: ghostArt(last) });
    }
    await sleep(700);
  }
}

/** Animasi berubah ke wujud evolusi (khusus Pion). */
async function evolveDemo() {
  stop();
  const mine = token;
  replay = () => void evolveDemo();
  evolved = false;
  state = board();
  selected = null;
  aiming = false;
  render();
  showBoard();
  await sleep(350);
  if (mine !== token) return;
  const before = state;
  evolved = true;
  state = board();
  say(tr('Evolved!', 'Berevolusi!'));
  animate(before);
}

// ----- Klik papan -----

function options(): Action[] {
  if (!selected || state.winner) return [];
  return actionsFor(state, selected).filter((a) => (aiming ? a.kind === 'attack' || a.kind === 'skill' : a.kind === 'move' || a.kind === 'pass'))
    .filter((a) => a.kind === 'pass' || tierOf(a) === armed || a.kind === 'skill')
    .filter((a) => a.kind === 'move' || a.kind === 'pass' || picked.every((s, i) => a.targets[i] === s));
}
const nextSquare = (a: Action) => (a.kind === 'move' ? a.to : a.kind === 'pass' ? '' : a.targets[picked.length]);

function onSquare(square: string) {
  if (autoPlaying) return reset();
  const piece = pieceAt(state, square);
  const choice = options().filter((a) => nextSquare(a) === square);
  if (choice.length) {
    const done = choice.find((a) => a.kind === 'move' || a.kind === 'pass' || a.targets.length === picked.length + 1);
    const strip = choice.find((a) => a.kind === 'attack' && a.targets[1] === 'strip');
    if (done && strip) return void chooseStrip(done, strip);
    if (done) return perform(done, '');
    picked.push(square);
    return render();
  }
  if (piece?.color === 'w' && !state.bonus) {
    selected = square;
    aiming = false;
    picked = [];
  } else if (!state.bonus) selected = null;
  render();
}

async function chooseStrip(shoot: Action, strip: Action) {
  const at = state;
  const choice = await chooseDialog('Venuzdonoa', tr('What should it erase?', 'Apa yang dihapus?'), [
    { value: shoot, label: tr('The piece', 'Bidaknya'), detail: tr('It leaves the board.', 'Musuh hilang dari papan.') },
    { value: strip, label: tr('Its passive', 'Pasifnya'), detail: tr('It stays, without its passive for good.', 'Musuh tetap ada, tanpa Pasif selamanya.') },
  ]);
  if (choice && at === state) perform(choice, '');
}

// ----- Tampilan -----

function render() {
  const targets = new Set(options().map(nextSquare));
  boardEl.replaceChildren();
  for (const rank of '87654321') {
    for (const file of 'abcdefgh') {
      const square = `${file}${rank}`;
      const piece = pieceAt(state, square);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.dataset.square = square;
      cell.className = `square ${(file.charCodeAt(0) + Number(rank)) % 2 ? 'light' : 'dark'}`;
      if (square === selected || picked.includes(square)) cell.classList.add('selected');
      if (targets.has(square)) cell.classList.add(aiming ? 'aim' : piece ? 'capture' : 'target');
      let label = square;
      if (piece) {
        const span = document.createElement('span');
        span.className = `portrait ${piece.color === 'w' ? 'white-team' : 'black-team'}`;
        if (piece.wall) {
          span.className = 'wall';
          span.innerHTML = WALL_SVG; // SVG buatan sendiri
          label += `, ${tr('Wall', 'Tembok')}`;
        } else if (piece.hero || piece.copied) {
          if (piece.copied) span.classList.add('copied');
          label += `, ${faceOf(piece).name}${piece.copied ? tr(' (copied)', ' (salinan)') : ''}`;
          span.innerHTML = art(piece); // gambar roster sendiri
          const badge = Object.assign(document.createElement('span'), { className: 'badge', textContent: `${GLYPHS[piece.type]}︎` });
          span.append(badge);
        } else {
          span.className = `piece ${piece.color === 'w' ? 'white' : 'black'}`;
          span.textContent = `${GLYPHS[piece.type]}︎`;
          label += `, ${piece.color === 'w' ? tr('White', 'Putih') : tr('Black', 'Hitam')} ${GLYPHS[piece.type]}`;
        }
        cell.append(span);
        addStatus(cell, piece);
        if (piece.color === state.timeStop) cell.classList.add('timestop');
      }
      cell.ariaLabel = label;
      cell.addEventListener('click', () => onSquare(square));
      boardEl.append(cell);
    }
  }

  const piece = heroPiece();
  const sheet = sheetOf(hero, evolved);
  const kingSheet = kind === 'k' ? kingSheetOf(hero) : null;
  const shown = shownAs(kind, 'penyihir', hero, evolved);
  byId('card-art').innerHTML = portrait(shown.image, 'w');
  byId('card-name').textContent = `${shown.name} (${shown.anime})`;
  byId('card-name').insertAdjacentHTML('beforeend', ` ${rarityTag(hero)}`);
  byId('evolve-row').hidden = kind !== 'p';
  byId<HTMLInputElement>('evolve').checked = evolved;
  byId('card-move').textContent = sheet ? `${tr('Moves', 'Gerak')}: ${sheet.move}.` : kingSheet ? `${tr('Moves', 'Gerak')}: ${kingSheet.move}.` : '';
  const rows = kingSheet ? [{ name: kingSheet.ability.name, cost: -1, text: `${kingSheet.ability.text}. ${kingSheet.ability.when}.` }] : (sheet?.attacks ?? []);
  byId('attacks').replaceChildren(...rows.map((a, i) => {
    const li = document.createElement('li');
    if (i === 0) li.className = 'next';
    // Teks dari rules/describe.ts, bukan masukan pengguna.
    li.innerHTML = `<div class="skill-head"><strong>${a.name}</strong>${a.cost >= 0 ? `<i>${i === 0 ? tr('free · auto on capture', 'gratis · otomatis saat menangkap') : `${a.cost} ${tr('energy', 'energi')}`}</i>` : ''}</div><p>${a.text}</p>
      <div class="skill-actions">
        <button type="button" data-auto="${i}">▶ ${tr('Auto', 'Otomatis')}</button>
        <button type="button" data-manual="${i}">✋ Manual</button>
      </div>`;
    return li;
  }));
  const passives = sheet?.passives ?? kingSheet?.passives ?? [];
  if (passives.length) {
    const li = document.createElement('li');
    li.innerHTML = `<div class="skill-head"><strong>${passiveName(hero, evolved)}</strong><i>${tr('passive', 'pasif')}</i></div><p>${passives.join('. ')}.</p>
      ${playable(hero, evolved) ? `<div class="skill-actions"><button type="button" data-passive>▶ ${tr('Test passive', 'Uji pasif')}</button></div>`
        : `<p class="hint">${tr('Always active, so there is no moment to play.', 'Selalu aktif, jadi tidak ada momen untuk diputar.')}</p>`}`;
    byId('attacks').append(li);
  }
  allyRows();
  byId('play-all').textContent = autoPlaying ? tr('■ Stop', '■ Hentikan') : tr('▶ Play every skill', '▶ Putar semua jurus');
  const move = sheet?.move ?? kingSheet?.move;
  const fact = (label: string, text: string, kind = '') => `<div class="${kind}"><dt>${label}</dt><dd>${text}.</dd></div>`;
  byId('passives').innerHTML = (move ? fact(tr('Moves', 'Gerak'), move, 'narrow-only') : '')
    + (passives.map((p) => fact(`${tr('Passive', 'Pasif')} · ${passiveName(hero, evolved)}`, p, 'passive')).join('') || fact(tr('Passive', 'Pasif'), tr('None', 'Tidak ada')))
    + (sheet?.evolve ? fact(tr('Evolves', 'Evolusi'), sheet.evolve) : '');

  document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  document.querySelectorAll<HTMLElement>('[data-panel]').forEach((el) => (el.hidden = el.dataset.panel !== tab));
  document.querySelectorAll<HTMLButtonElement>('[data-status]').forEach((b) => {
    const s = b.dataset.status as StatusKind | 'clear';
    if (s !== 'clear') b.setAttribute('aria-pressed', String(!!piece && has[s](piece)));
  });
  byId<HTMLButtonElement>('replay').disabled = !replay;

  byId('status').textContent = state.winner ? tr('A King fell. Press Reset board.', 'Raja jatuh. Tekan Susun ulang.')
    : state.bonus ? `${notice ? `${notice} ` : ''}${tr('Pick a square, or Skip 1 turn.', 'Pilih petak, atau Lewati 1 giliran.')}`
    : notice ? notice
    : aiming ? tr('Pick a target square.', 'Pilih petak target.')
    : selected ? tr('Pick a square to move or capture.', 'Pilih petak untuk gerak atau menangkap.')
    : tr('Pick a simulation, or tap your hero (d4) to play freely.', 'Pilih simulasi, atau ketuk karakter (d4) untuk bermain bebas.');
  byId('history').replaceChildren(...log.map((text) => Object.assign(document.createElement('li'), { textContent: text })));

  byId('heroes').querySelectorAll<HTMLButtonElement>('[data-hero]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hero === hero)));
}

/** Sekutu yang mendapat karakter di tengah demo: salinan Predator, atau yang dihidupkan kembali. */
const gainedAllies = () => state.pieces.filter((p) => p.color === 'w' && (p.copied || (p.hero && p.hero !== hero)));

/** Jurus milik sekutu tersebut, bisa langsung dicoba. */
function allyRows() {
  for (const ally of gainedAllies()) {
    const { hero: who, evolved: form } = attackerOf(ally);
    const sheet = sheetOf(who, form, !!ally.copied);
    if (!sheet) continue;
    // Jurus pinjaman Kakashi: ditaruh paling atas, hanya Serangan 2 dan 3 (1× pakai).
    const borrowed = !!ally.copied?.once;
    const title = Object.assign(document.createElement('li'), {
      textContent: borrowed ? `${tr('Borrowed skills (one use), from', 'Jurus pinjaman (1× pakai), dari')} ${shownAs(ally.copied!.type, state.heroes.w, who, form).name}` : `${ally.copied ? tr('Copied to', 'Disalin ke') : tr('Revived at', 'Bangkit di')} ${ally.square}: ${faceOf(ally).name} · ${tr('Moves', 'Gerak')}: ${sheetOf(ally.hero ?? '', !!ally.evolved)?.move ?? tr('as its own piece', 'seperti bidaknya sendiri')}`,
    });
    const rows = sheet.attacks.map((a, i) => {
      const li = document.createElement('li');
      // Teks dari rules/describe.ts, bukan masukan pengguna.
      li.innerHTML = `<div class="skill-head"><strong>${a.name}</strong><i>${i === 0 ? tr('free · auto on capture', 'gratis · otomatis saat menangkap') : `${a.cost} ${tr('energy', 'energi')}`}</i></div><p>${a.text}</p>
        <div class="skill-actions"><button type="button" data-ally="${ally.id}:${i}">✋ ${tr('Try it', 'Coba')}</button></div>`;
      return li;
    });
    if (borrowed) {
      byId('attacks').prepend(title, ...rows.slice(1));
      title.scrollIntoView({ block: 'nearest' });
    } else byId('attacks').append(title, ...rows);
  }
}

/** Coba jurus sekutu itu dari papan yang sedang berjalan (papan tidak disusun ulang). */
function tryAlly(id: number, tier: number) {
  stop();
  const ally = state.pieces.find((p) => p.id === id);
  if (!ally) return;
  if (byId<HTMLInputElement>('infinite').checked) state.energy.w = MAX_ENERGY;
  const capture = attackOptions(state, ally)[tier]?.attack.hit.kind === 'capture';
  selected = ally.square;
  armed = tier;
  aiming = !capture;
  picked = [];
  const find = () => options().filter((a) => a.kind !== 'pass' && (!capture || (a.kind === 'move' && pieceAt(state, a.to)?.color === 'b')));
  let pool = find();
  // Tak ada musuh dalam jangkauan: taruh satu Pion lawan di petak pertama yang bisa dikenai.
  if (!pool.length) {
    const id = Math.max(...state.pieces.map((p) => p.id)) + 1;
    for (const square of [...'abcdefgh'].flatMap((f) => [...'12345678'].map((r) => f + r))) {
      if (pieceAt(state, square)) continue;
      state.pieces.push({ id, color: 'b', type: 'p', square, home: square, shielded: false, frozen: false, revived: false });
      pool = find();
      if (pool.length) break;
      state.pieces.pop();
    }
  }
  if (!pool.length) return say(NO_TARGET());
  const instant = pool.find((a) => a.kind === 'attack' && a.targets[0] === ally.square);
  if (instant) return perform(instant, '');
  notice = capture ? tr('Pick an enemy to capture.', 'Pilih musuh untuk ditangkap.') : tr('Pick a target square.', 'Pilih petak target.');
  render();
  showBoard();
}

function heroList() {
  const query = byId<HTMLInputElement>('search').value.trim().toLowerCase();
  byId('tabs').innerHTML = KINDS.map(([k, label]) => `<button type="button" role="tab" data-kind="${k}" aria-selected="${k === kind}" aria-label="${label}" title="${label}">${GLYPHS[k]}\uFE0E</button>`).join('');
  const found = (ROSTER[kind] as readonly { id: string; name: string; anime: string }[])
    .filter((c) => !query || `${c.name} ${c.anime}`.toLowerCase().includes(query));
  // Saringan rarity, lengkap dengan jumlahnya.
  byId('rarity').innerHTML = (['all', 'legendary', 'unique', 'rare'] as const).map((r) => `
    <button type="button" data-filter="${r}" aria-pressed="${r === rarity}">
      ${r === 'all' ? tr('All', 'Semua') : RARITY_NAME[r]} <b>${found.filter((c) => r === 'all' || rarityOf(c.id) === r).length}</b>
    </button>`).join('');
  const order = { legendary: 0, unique: 1, rare: 2 };
  const list = found.filter((c) => rarity === 'all' || rarityOf(c.id) === rarity)
    .sort((a, b) => order[rarityOf(a.id)!] - order[rarityOf(b.id)!]);
  // Nama dan gambar dari data roster sendiri.
  byId('heroes').innerHTML = list.map((c) => `
    <button type="button" class="choice" data-hero="${c.id}" data-rarity="${rarityOf(c.id)}" aria-pressed="${c.id === hero}">
      <img src="${imageOf(c.id)}" alt="" loading="lazy" decoding="async" />
      <span class="hero-info"><strong>${c.name}</strong><span>${c.anime}</span></span>
      ${rarityTag(c.id)}
    </button>`).join('') || `<p class="hero-empty">${tr('No hero matches.', 'Tidak ada karakter yang cocok.')}</p>`;
}

/** Kolom kiri bergantian: daftar karakter, atau detail karakter yang dipilih. */
let listScroll = 0;
let pageScroll = 0;
function showView(view: 'list' | 'detail') {
  const main = document.querySelector<HTMLElement>('main.catalog')!;
  if (view === 'detail') listScroll = byId('heroes').scrollTop;
  main.dataset.view = view;
  if (view === 'list') byId('heroes').scrollTop = listScroll;
  else main.querySelector('aside')!.scrollTop = 0;
  // Di HP seluruh halaman yang bergulir, bukan daftarnya.
  if (view === 'detail') pageScroll = scrollY;
  scrollTo(0, view === 'list' ? pageScroll : 0);
}
function backToList() {
  replay = null;
  reset();
  showView('list');
  byId('heroes').querySelector<HTMLElement>(`[data-hero="${hero}"]`)?.focus({ preventScroll: true });
}

function pick(id: string) {
  hero = id;
  evolved = false;
  reset();
  // Tes cepat: karakter ini benar punya aturan roster.
  if (!formOf(heroPiece()!) && !kingRuleOf(heroPiece()!)) log.push(tr('This hero has no rules yet.', 'Karakter ini belum punya aturan.'));
}

byId('tabs').addEventListener('click', (event) => {
  const k = (event.target as HTMLElement).closest<HTMLElement>('[data-kind]')?.dataset.kind as Kind | undefined;
  if (!k || k === kind) return;
  kind = k;
  replay = null;
  heroList();
  pick(ROSTER[kind][0].id);
});
byId('heroes').addEventListener('click', (event) => {
  const id = (event.target as HTMLElement).closest<HTMLElement>('[data-hero]')?.dataset.hero;
  if (!id) return;
  replay = null;
  tab = 'skills';
  pick(id);
  showView('detail');
  // Tombol Back di HP kembali ke daftar, bukan keluar dari katalog.
  history.pushState('detail', '', `#${id}`);
  byId('back').focus({ preventScroll: true });
});
byId('back').addEventListener('click', () => {
  if (history.state === 'detail') return history.back();
  history.replaceState(null, '', location.pathname);
  backToList();
});
addEventListener('popstate', () => {
  const id = location.hash.slice(1);
  if (!id) return backToList();
  if (!(ROSTER[kind] as readonly { id: string }[]).some((c) => c.id === id)) return;
  pick(id);
  showView('detail');
});
byId('search').addEventListener('input', heroList);
document.querySelector('.touch-hint')!.textContent = `${howToRead(tr('a hero', 'karakter'))} ${tr('to see its skills and passive.', 'untuk melihat jurus dan pasifnya.')}`;
bindTips(byId('heroes'), '[data-hero]', (el) => tipFor({ type: kind, hero: 'penyihir', id: el.dataset.hero! }));
byId('rarity').addEventListener('click', (event) => {
  const r = (event.target as HTMLElement).closest<HTMLElement>('[data-filter]')?.dataset.filter as Rarity | 'all' | undefined;
  if (!r) return;
  rarity = r;
  heroList();
});
byId('panel-tabs').addEventListener('click', (event) => {
  const name = (event.target as HTMLElement).closest<HTMLElement>('[data-tab]')?.dataset.tab;
  if (!name) return;
  tab = name;
  render();
});
byId('attacks').addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>('button');
  if (!button) return;
  if (button.dataset.ally) {
    const [id, tier] = button.dataset.ally.split(':').map(Number);
    return tryAlly(id, tier);
  }
  if ('passive' in button.dataset) return void passiveTest();
  if (button.dataset.manual) return manual(Number(button.dataset.manual));
  stop();
  void demo(Number(button.dataset.auto));
});
byId('play-all').addEventListener('click', () => void playAll());
document.querySelector('[data-panel="status"]')!.addEventListener('click', (event) => {
  const status = (event.target as HTMLElement).closest<HTMLElement>('[data-status]')?.dataset.status as StatusKind | 'clear' | undefined;
  if (status) toggleStatus(status);
});
document.querySelector('[data-panel="hit"]')!.addEventListener('click', (event) => {
  const how = (event.target as HTMLElement).closest<HTMLElement>('[data-hit]')?.dataset.hit as Attacker | undefined;
  if (how) void attacked(how);
});
byId('evolve-demo').addEventListener('click', () => void evolveDemo());
byId('replay').addEventListener('click', () => replay?.());
byId('evolve').addEventListener('change', () => {
  evolved = byId<HTMLInputElement>('evolve').checked;
  reset();
});
/** Predator dan dadu Yumeko: pilih dulu yang gugur lewat modal, baru petaknya di papan. */
async function pickFallen() {
  const piece = aiming && selected ? pieceAt(state, selected) : undefined;
  const dead = piece ? deadChoices(state, piece.square, armed) : [];
  if (!piece || !dead.length) return;
  const at = state;
  const dice = kingRuleOf(piece)?.ability === 'dice';
  const revive = !kingRuleOf(piece);
  const id = await chooseDead(dead, state.heroes,
    revive ? tr('Revive which ally?', 'Bangkitkan siapa?') : dice ? tr('Revive which Pawn?', 'Hidupkan Pion yang mana?') : tr('Copy which fallen enemy?', 'Salin dari musuh gugur yang mana?'),
    revive ? tr('It returns near its home square.', 'Ia kembali di dekat petak awalnya.') : dice ? tr('Then pick an empty Pawn home square on the board.', 'Lalu pilih petak asal Pion yang kosong di papan.') : tr('Then pick the ally that receives it.', 'Lalu pilih sekutu penerimanya.'));
  if (at !== state) return;
  if (id) picked = [id];
  else aiming = false;
  const ready = id && revive ? options().find((a) => a.kind === 'attack') : undefined;
  if (ready) return perform(ready, '');
  render();
}
byId('wait').addEventListener('click', () => {
  stop();
  const before = state;
  if (state.bonus) {
    const piece = state.pieces.find((p) => p.id === state.bonus!.ids[0]);
    if (piece) state = apply(state, { kind: 'pass', from: piece.square });
  } else {
    // Langkah Raja putih bolak-balik.
    const king = state.pieces.find((p) => p.color === 'w' && p.type === 'k')!;
    const step = actionsFor(state, king.square).find((a) => a.kind === 'move' && !pieceAt(state, a.to));
    if (step) state = apply(state, step);
  }
  if (state.turn === 'b' && !state.winner) state = idle(state);
  selected = null;
  say(`${tr('Turn skipped', 'Giliran dilewati')}: ${describe(before, state)}`);
});
byId('reset').addEventListener('click', () => reset());

localizePage();
mountTopbar();
byId<HTMLInputElement>('search').placeholder = tr('Search heroes', 'Cari karakter');
const fromHash = location.hash.slice(1);
for (const [k] of KINDS) {
  if (!(ROSTER[k] as readonly { id: string }[]).some((c) => c.id === fromHash)) continue;
  [kind, hero] = [k, fromHash];
  showView('detail');
}
heroList();
reset();
hideLoader();
