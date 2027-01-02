import { toEnglish, tr } from './i18n';
import { checkPath } from './check-path';
import { localizePage, wasReloaded } from './i18n-dom';
import { hideLoader } from './loader';
import { mountTopbar } from './topbar';
import { mountMusic } from './custom/music';
import { playMove } from './custom/move-sound';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { chooseMove } from './bot';
import { botMatch, foundBotText, gamePrefs, localClock } from './bot-match';
import { confirmNewGame, confirmResign } from './confirm';
import { banner } from './custom/cutin';
import { createEngine } from './engine';
import { LEVELS } from './levels';
import { createMatch, asAdmin, endedText, nameSeats, paintClock, ratingNote, seatNote, watchedEnd } from './match';
import { online, type RoomState } from './online';
import { mountReplay } from './replay';
import { isEnded, showResult } from './result';
import { showTurn, statusText, turnText } from './status';
import { taken } from './taken';
import { toast } from './toast';
import './style.css';

const GLYPHS: Record<PieceSymbol, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const NAMES: Record<PieceSymbol, string> = {
  k: tr('king', 'raja'), q: tr('queen', 'ratu'), r: tr('rook', 'benteng'), b: tr('bishop', 'gajah'), n: tr('knight', 'kuda'), p: tr('pawn', 'pion'),
};
// U+FE0E memaksa tampilan teks, supaya ♟ tidak berubah jadi emoji.
const glyph = (type: PieceSymbol) => `${GLYPHS[type]}︎`;

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const boardEl = byId('board');
const statusEl = byId('status');
const historyEl = byId('history');
const promotionEl = byId<HTMLDialogElement>('promotion');
const newGameEl = byId<HTMLButtonElement>('new-game');
const shareEl = byId('share');
const linkEl = byId<HTMLInputElement>('link');

const prefs = gamePrefs();
const clock = botMatch && localClock(botMatch.clock);
const invited = new URLSearchParams(location.search).get('room');
const replayId = new URLSearchParams(location.search).get('replay');
const isOnline = Boolean(invited || replayId) || prefs.opponent === 'friend';
/** Dua pemain di satu layar: `player` mengikuti giliran, papan tetap dari sisi Putih. */
const isLocal = !isOnline && prefs.opponent === 'local';
const rivalKind = isOnline ? 'friend' : isLocal ? 'local' : 'bot';
const COLOR_NAME: Record<Color, string> = { w: tr('White', 'Putih'), b: tr('Black', 'Hitam') };
const level = LEVELS.find((l) => l.id === prefs.level)!;
const search = createEngine();
const game = new Chess();
let player: Color = 'w';
let selected: Square | null = null;
let lastMove: { from: string; to: string } | null = null;
let round = 0; // naik setiap permainan baru, untuk membuang jawaban bot yang sudah basi
let error = '';
/** Selesai bukan lewat langkah: menyerah, waktu habis, atau lawan pergi. */
let early: RoomState['ended'] = null;
let room: RoomState | null = null;
let line: ReturnType<NonNullable<typeof online>['watch']> | null = null;
let sending = Boolean(replayId); // langkah sedang dikirim ke server; saat putar ulang papannya selalu terkunci
let redos: Move[][] = []; // langkah yang dibatalkan lewat Undo, per giliran pemain

/** Undo/redo tidak ada di permainan online dan permainan berjam; setelah menyerah tidak bisa dibatalkan. */
const canUndo = () => !isOnline && !clock && !early && game.history({ verbose: true }).some((m) => isLocal || m.color === player);
const canRedo = () => !isOnline && !early && redos.length > 0;

/** Sesudah papan diubah oleh Undo/Redo. */
function travelled() {
  selected = null;
  const moves = game.history({ verbose: true });
  lastMove = moves.at(-1) ?? null;
  announced = '';
  error = '';
  document.querySelector('.cutin')?.remove();
  render();
  void botTurn();
}

/** Mundur sampai giliran pemain sebelumnya (balasan bot ikut dibatalkan); berdua di satu layar cukup satu langkah. */
function undo() {
  if (!canUndo() || promotionEl.open) return;
  round++; // buang jawaban bot yang masih berjalan
  const group: Move[] = [];
  do {
    const move = game.undo();
    if (!move) break;
    group.unshift(move);
  } while (!isLocal && game.turn() !== player);
  redos.push(group);
  travelled();
}

function redo() {
  if (!canRedo() || promotionEl.open) return;
  round++;
  for (const { from, to, promotion } of redos.pop()!) game.move({ from, to, promotion });
  travelled();
}


function coord(kind: 'rank' | 'file', text: string) {
  const span = document.createElement('span');
  span.className = `coord coord-${kind}`;
  span.ariaHidden = 'true';
  span.textContent = text;
  return span;
}

let announced = ''; // kejadian terakhir yang sudah diumumkan, supaya gambar ulang tidak mengulang pita

/** Bunyi langkah, hanya saat riwayat bertambah satu (bukan ketika memuat permainan yang sudah jalan). */
let heard = 0;
function soundMove() {
  const moves = game.history({ verbose: true });
  if (moves.length === heard + 1) playMove(!!moves[moves.length - 1].captured);
  heard = moves.length;
}

/** Petak Raja yang sedang terskak. */
const checkedKing = () => (game.isCheck() ? game.findPiece({ type: 'k', color: game.turn() })[0] : undefined);
/** Petak bidak yang menskak. */
const checkers = (): Square[] => {
  const king = checkedKing();
  return king ? game.attackers(king, game.turn() === 'w' ? 'b' : 'w') : [];
};

const END_TITLE: Record<string, string> = { resign: 'RESIGNED', time: 'TIME OUT', left: 'OPPONENT LEFT', draw: 'DRAW' };

/** Pita besar untuk skak, skakmat, dan seri. */
function announceEvent() {
  if (early) {
    const { by, winner } = early;
    if (by === announced) return;
    announced = by;
    const who = isLocal && winner !== 'draw' ? `${toEnglish(COLOR_NAME[winner])} wins!` : winner === 'draw' ? 'Nobody wins' : winner === player ? 'You win!' : `${isOnline ? 'Your opponent' : 'Bot'} wins`;
    return banner('resign', END_TITLE[by], who, winner === 'draw' ? 'w' : winner);
  }
  const kind = game.isCheckmate() ? 'mate' : game.isGameOver() ? 'draw' : game.isCheck() ? 'check' : '';
  const key = kind && `${game.history().length}:${kind}`;
  if (!kind || key === announced) return void (announced = key || announced);
  announced = key;
  const loser = game.turn();
  const winnerName = isLocal || asAdmin ? `${toEnglish(COLOR_NAME[loser === 'w' ? 'b' : 'w'])} wins!` : loser === player ? (isOnline ? 'Your opponent wins' : 'Bot wins') : 'You win!';
  const by = `By ${checkers().map((s) => `${toEnglish(NAMES[game.get(s)!.type])} ${s}`).join(' + ')}`;
  if (kind === 'check') banner('check', 'CHECK!', `${isLocal ? `${toEnglish(COLOR_NAME[loser])} King is in danger` : game.turn() === player ? 'Your King is in danger' : 'Enemy King is in danger'} · ${by}`, loser === 'w' ? 'b' : 'w');
  else if (kind === 'mate') banner('mate', 'CHECKMATE!', `${winnerName} · ${by}`, loser === 'w' ? 'b' : 'w');
  else banner('draw', 'DRAW', game.isStalemate() ? 'Stalemate: no legal moves' : 'Nobody wins');
}

function render() {
  if (isLocal) player = game.turn();
  const view = isLocal ? 'w' : player; // sisi yang ada di bawah papan
  soundMove();
  announceEvent();
  const files = view === 'w' ? 'abcdefgh' : 'hgfedcba';
  const ranks = view === 'w' ? '87654321' : '12345678';
  const targets = new Set(selected ? game.moves({ square: selected, verbose: true }).map((m) => m.to) : []);
  const king = checkedKing();
  const attackers = checkers();
  const path = king ? checkPath(attackers, king) : [];
  // Saat skak, hanya bidak ini yang bisa menyelamatkan Raja.
  const rescuers = king && game.turn() === player && !early && !game.isGameOver() ? new Set(game.moves({ verbose: true }).map((m) => m.from)) : null;
  const focused = (document.activeElement as HTMLElement | null)?.dataset.square;

  boardEl.replaceChildren();
  for (const rank of ranks) {
    for (const file of files) {
      const square = `${file}${rank}` as Square;
      const piece = game.get(square);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.dataset.square = square;
      cell.className = `square ${(file.charCodeAt(0) + Number(rank)) % 2 ? 'light' : 'dark'}`;
      cell.ariaLabel = piece ? `${square}, ${NAMES[piece.type]} ${piece.color === 'w' ? tr('white', 'putih') : tr('black', 'hitam')}` : square;
      if (square === selected) cell.classList.add('selected');
      if (lastMove && (square === lastMove.from || square === lastMove.to)) cell.classList.add('last');
      if (targets.has(square)) cell.classList.add(piece ? 'capture' : 'target');
      if (square === king) cell.classList.add('check');
      if (attackers.includes(square)) cell.classList.add('checker');
      if (path.includes(square)) cell.classList.add('check-path');
      if (rescuers && piece?.color === player) cell.classList.add(rescuers.has(square) ? 'can' : 'idle');
      if (piece) {
        const span = document.createElement('span');
        span.className = `piece ${piece.color === 'w' ? 'white' : 'black'}`;
        span.textContent = glyph(piece.type);
        cell.append(span);
      }
      if (file === files[0]) cell.append(coord('rank', rank));
      if (rank === ranks[7]) cell.append(coord('file', file));
      cell.addEventListener('click', () => onSquare(square));
      boardEl.append(cell);
      if (square === focused) cell.focus();
    }
  }

  const rival = isOnline ? tr('Your opponent', 'Lawan') : 'Bot';
  let status = early
    ? isLocal ? tr(`${COLOR_NAME[player]} resigned. ${COLOR_NAME[player === 'w' ? 'b' : 'w']} wins.`, `${COLOR_NAME[player]} menyerah. ${COLOR_NAME[player === 'w' ? 'b' : 'w']} menang.`)
    : early.by !== 'resign' ? endedText(early, player) : early.winner !== player ? tr(`You resigned. ${rival} wins.`, `Anda menyerah. ${rival} menang.`) : tr(`${rival} resigned. You win!`, `${rival} menyerah. Anda menang!`)
    : statusText(game, player, rivalKind);
  if (king && !early) {
    const by = attackers.map((s) => `${NAMES[game.get(s)!.type]} ${s}`).join(' + ');
    if (game.isCheckmate()) status += ` ${tr('Mated by', 'Skakmat oleh')} ${by}.`;
    else status = status.replace(tr('Check!', 'Skak!'), `${tr('Check by', 'Skak oleh')} ${by}!`);
    if (rescuers) status += ` ${selected && !rescuers.has(selected) ? tr('That piece cannot save the King. Pick a glowing one.', 'Bidak itu tidak bisa menyelamatkan Raja. Pilih yang menyala.') : tr('Pick a glowing piece.', 'Pilih bidak yang menyala.')}`;
  }
  newGameEl.hidden = Boolean(replayId);
  byId('resign').hidden = Boolean(replayId || early) || game.isGameOver() || (isOnline && !room?.opponentJoined);
  byId('undo').hidden = byId('redo').hidden = isOnline || !!clock;
  byId<HTMLButtonElement>('undo').disabled = !canUndo();
  byId<HTMLButtonElement>('redo').disabled = !canRedo();
  if (isOnline && !room) status = online ? tr('Create a room, then send the link to your friend.', 'Buat ruangan, lalu kirim linknya ke teman.') : tr('Online mode is not set up. See the README.', 'Mode online belum diatur. Lihat README.');
  else if (room && !room.opponentJoined) status = tr('Waiting for your friend to join…', 'Menunggu teman bergabung…');
  else if (replayId && !early && !game.isGameOver()) status = lastMove ? `${COLOR_NAME[game.turn() === 'w' ? 'b' : 'w']}: ${game.history().at(-1)}` : tr('Starting position', 'Posisi awal');
  else if (asAdmin && room?.ended) status = watchedEnd(room);
  statusEl.textContent = error || status + (replayId && !early && !game.isGameOver() ? '' : ratingNote(room));
  const playing = !replayId && !early && !game.isGameOver() && (!isOnline || !!room?.opponentJoined);
  clock?.sync(playing ? game.turn() : null);
  showTurn(game.turn(), playing ? turnText(game.turn(), player, rivalKind) : '');

  const colorName = COLOR_NAME[isOnline ? player : prefs.color];
  byId('summary').textContent = replayId ? asAdmin ? tr('Replay', 'Putar ulang') : tr(`Replay · You were ${colorName}`, `Putar ulang · Anda ${colorName}`)
    : isOnline
    ? tr(`Playing online · You are ${colorName}`, `Main online · Anda ${colorName}`) + (room?.rated ? ` · ${tr('Ranked', 'Peringkat')}` : '')
    : isLocal ? tr('2 players, 1 screen', '2 pemain 1 layar')
    : tr(`Bot level ${level.id} (${level.name}) · You are ${colorName}`, `Lawan bot level ${level.id} (${level.name}) · Anda ${colorName}`);
  for (const color of ['w', 'b'] as const) {
    const bar = byId(`bar-${color}`);
    bar.style.order = color === view ? '2' : '0'; // kita di bawah papan, lawan di atas
    bar.classList.toggle('to-move', playing && game.turn() === color);
    byId(`who-${color}`).textContent = seatNote(room, color, isLocal ? '' : color === player ? tr('(you)', '(Anda)') : isOnline ? tr('(opponent)', '(lawan)') : '(bot)');
  }
  if (!replayId) showResult(early ? early.winner : game.isCheckmate() ? (game.turn() === 'w' ? 'b' : 'w') : game.isGameOver() ? 'draw' : null, isLocal ? null : player, isOnline);
  newGameEl.disabled = isOnline && !online;
  shareEl.hidden = !room || room.opponentJoined;
  document.querySelector<HTMLElement>('.credit')!.hidden = rivalKind !== 'bot';
  byId('change').hidden = isOnline; // lawan online tidak diganti di tengah permainan
  if (room) linkEl.value = roomUrl(room.id);
  const moves = game.history();
  historyEl.replaceChildren();
  for (let i = 0; i < moves.length; i += 2) {
    const li = document.createElement('li');
    li.append(...[moves[i], moves[i + 1] ?? ''].map((san) => Object.assign(document.createElement('span'), { textContent: san })));
    historyEl.append(li);
  }
  historyEl.scrollTo(historyEl.scrollWidth, historyEl.scrollHeight); // di HP satu baris ke samping
  showTaken();
}

/** Dua baris: yang Anda makan, lalu yang lawan makan, dengan angka keunggulan di pihak yang unggul. */
function showTaken() {
  const { by, lead } = taken(game);
  const me: Color = isLocal ? 'w' : player;
  byId('taken').replaceChildren(...[me, me === 'w' ? 'b' as const : 'w' as const].map((side) => {
    const row = document.createElement('div');
    const label = Object.assign(document.createElement('dt'), { textContent: isLocal ? tr(`${COLOR_NAME[side]} took`, `${COLOR_NAME[side]} makan`) : side === player ? tr('You took', 'Anda makan') : isOnline ? tr('Opponent took', 'Lawan makan') : tr('Bot took', 'Bot makan') });
    const ahead = side === 'w' ? lead : -lead;
    if (ahead > 0) label.append(Object.assign(document.createElement('b'), { textContent: `+${ahead}` }));
    const pieces = document.createElement('dd');
    const icons = document.createElement('span');
    icons.role = 'img';
    icons.ariaLabel = by[side].map((type) => NAMES[type]).join(', ') || tr('nothing yet', 'belum ada');
    icons.className = by[side].length ? `taken-pieces ${side === 'w' ? 'black' : 'white'}` : '';
    icons.textContent = by[side].map(glyph).join('') || '–';
    pieces.append(icons);
    row.append(label, pieces);
    return row;
  }));
}

/** Petak Benteng yang ikut pada langkah rokade; undefined untuk langkah lain. */
function castlingRook(move: { flags: string; to: string }): string | undefined {
  if (move.flags.includes('k')) return `h${move.to[1]}`;
  if (move.flags.includes('q')) return `a${move.to[1]}`;
}

async function onSquare(square: Square) {
  if (early || game.turn() !== player || game.isGameOver() || promotionEl.open) return;
  if (isOnline && (!room?.opponentJoined || sending)) return;

  // Rokade bisa juga dengan klik Raja lalu Bentengnya sendiri.
  const move = selected && game.moves({ square: selected, verbose: true }).find((m) => m.to === square || castlingRook(m) === square);
  if (!move) {
    selected = game.get(square)?.color === player && square !== selected ? square : null;
    return render();
  }

  const thisRound = round;
  const promotion = move.promotion ? await askPromotion() : undefined;
  if (thisRound !== round) return;
  const chosen = { from: move.from, to: move.to, promotion };
  error = '';
  redos = [];
  play(chosen);
  if (room) void sendMove(chosen);
  else void botTurn();
}

function play(move: { from: string; to: string; promotion?: string }) {
  game.move(move);
  lastMove = move;
  selected = null;
  render();
}

function askPromotion(): Promise<PieceSymbol> {
  const buttons = byId('promotion-choices');
  buttons.replaceChildren();
  return new Promise((resolve) => {
    for (const type of ['q', 'r', 'b', 'n'] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = glyph(type);
      button.ariaLabel = NAMES[type];
      button.addEventListener('click', () => {
        promotionEl.close();
        resolve(type);
      });
      buttons.append(button);
    }
    promotionEl.showModal();
  });
}

async function botTurn() {
  if (early || game.isGameOver() || game.turn() === player) return;
  const thisRound = round;
  try {
    const [move] = await Promise.all([
      chooseMove(game, level, search),
      new Promise((done) => setTimeout(done, 1500)), // jeda supaya langkahmu sempat terlihat sebelum bot membalas
    ]);
    if (thisRound === round) play(move);
  } catch (e) {
    if (thisRound !== round) return;
    error = `${(e as Error).message} ${tr('Reload the page.', 'Muat ulang halaman.')}`;
    render();
  }
}

function resetBoard() {
  round++;
  early = null;
  game.reset();
  selected = null;
  lastMove = null;
  redos = [];
  error = '';
}

// Memuat ulang halaman (juga saat ganti bahasa) tidak membuang permainan lawan bot.
const SAVED = 'game:normal';
addEventListener('pagehide', () => {
  if (isOnline || !game.history().length || isEnded()) return sessionStorage.removeItem(SAVED);
  sessionStorage.setItem(SAVED, JSON.stringify({ color: prefs.color, local: isLocal, level: prefs.level, clock: clock?.save(), moves: game.history() }));
});
function resume(): boolean {
  const text = wasReloaded() ? sessionStorage.getItem(SAVED) : null;
  if (!text) return false;
  const saved = JSON.parse(text) as { color: Color; local?: boolean; level: number; clock?: Record<Color, number>; moves: string[] };
  if (!!saved.local !== isLocal || saved.color !== prefs.color || saved.level !== prefs.level) return false;
  for (const san of saved.moves) lastMove = game.move(san);
  heard = saved.moves.length;
  clock?.reset(saved.clock);
  render();
  void botTurn();
  return true;
}

function newGame() {
  // Setelah melawan seseorang, pilih lagi: cari lawan atau teman.
  if (room?.opponentJoined) return location.assign('/#vs/normal');
  if (isOnline) return void createRoom();
  resetBoard();
  clock?.reset();
  player = prefs.color;
  render();
  void botTurn();
}

// ----- Lawan teman (online) -----

const roomUrl = (id: string) => `${location.origin}${location.pathname}?room=${id}`;

function leaveRoom() {
  line?.();
  line = null;
  room = null;
  match?.sync(null);
  sending = false;
  history.replaceState(null, '', location.pathname);
}

function enterRoom(state: RoomState) {
  room = state;
  player = state.color;
  history.replaceState(null, '', roomUrl(state.id));
  showRoom(state);
  line = online!.watch(state.id, () => void refresh(), () => !!early || game.isGameOver(), match!);
}

/** Seri tanpa posisi akhir di papan berarti disetujui kedua pemain. */
const isEarly = (ended: RoomState['ended']) => !!ended && (['resign', 'time', 'left'].includes(ended.by) || (ended.by === 'draw' && !game.isGameOver()));

/** Menyerah atau mengambil kemenangan: satu permintaan, lalu papan mengikuti jawaban server. */
function settle(request: (id: string) => Promise<RoomState>) {
  const id = room?.id;
  if (!id || sending) return;
  sending = true;
  request(id).then(
    (state) => { sending = false; if (room?.id === id) showRoom(state); },
    (e: Error) => { sending = false; error = e.message; render(); },
  );
}

const match = isOnline && !replayId ? createMatch({ flag: () => void refresh(), settle, emote: (id) => line?.emote(id) }) : null;

function showRoom(state: RoomState) {
  room = state;
  match?.sync(state);
  const known = game.history();
  if (state.moves.join() !== known.join()) {
    // Dialog promosi yang masih terbuka jadi tidak berlaku lagi.
    resetBoard();
    for (const san of state.moves) lastMove = game.move(san);
  }
  early = isEarly(state.ended) ? state.ended : null;
  render();
}

async function refresh() {
  const id = room?.id;
  if (!id || sending) return;
  try {
    const state = await online!.get(id);
    // Abaikan jawaban lama yang datang terlambat.
    if (room?.id !== id || sending || state.version < room.version) return;
    match?.sync(state);
    // Tidak ada perubahan: jangan gambar ulang, supaya klik pemain tidak hilang.
    if (state.version === room.version && !error && state.moves.join() === game.history().join()) return;
    error = '';
    showRoom(state);
  } catch (e) {
    if (room?.id !== id) return;
    error = (e as Error).message;
    render();
  }
}

async function sendMove(move: { from: string; to: string; promotion?: string }) {
  const id = room!.id;
  sending = true;
  try {
    const state = await online!.move(id, move);
    if (room?.id !== id) return;
    sending = false;
    showRoom(state);
  } catch (e) {
    if (room?.id !== id) return;
    sending = false;
    // Kembalikan papan ke keadaan server.
    await refresh();
    error = (e as Error).message;
    render();
  }
}

async function openRoom(request: () => Promise<RoomState>) {
  leaveRoom();
  resetBoard();
  const thisRound = round;
  render();
  statusEl.textContent = tr('Connecting…', 'Menyambungkan…');
  statusEl.classList.remove('turn-only');
  newGameEl.disabled = true;
  try {
    const state = await request();
    if (thisRound !== round) return;
    if (state.mode === 'custom') return location.replace(`/custom.html?room=${state.id}`);
    enterRoom(state);
  } catch (e) {
    if (thisRound !== round) return;
    error = (e as Error).message;
    render();
  }
}

async function openReplay(id: string) {
  render();
  try {
    if (!online) return;
    const state = await online.replay(id);
    room = state;
    player = state.color;
    nameSeats(state);
    mountReplay(state.moves.length, (n, step) => {
      document.querySelector('.cutin')?.remove();
      resetBoard();
      announced = '';
      for (const san of state.moves.slice(0, n)) lastMove = game.move(san);
      heard = step ? n - 1 : n;
      early = n === state.moves.length && isEarly(state.ended) ? state.ended : null;
      render();
      return 1200;
    });
  } catch (e) {
    error = (e as Error).message;
    render();
  }
}

function createRoom() {
  if (online) void openRoom(() => online!.create(prefs.color));
}

// Jendela promosi harus dijawab, tidak bisa ditutup dengan Esc.
promotionEl.addEventListener('cancel', (event) => event.preventDefault());
newGameEl.addEventListener('click', async () => {
  if (isEnded() || (await confirmNewGame(isOnline))) newGame();
});
const changeEl = byId<HTMLAnchorElement>('change');
if (isLocal || clock) changeEl.href = '/#vs/normal'; // bukan daftar level bot
changeEl.addEventListener('click', async (event) => {
  if (isEnded() || !game.history().length) return;
  event.preventDefault();
  if (await confirmNewGame()) location.assign(changeEl.href);
});
byId('resign').addEventListener('click', async () => {
  if (early || game.isGameOver() || !(await confirmResign())) return;
  if (early || game.isGameOver()) return; // berakhir selagi modal terbuka
  if (isOnline) {
    if (!room?.opponentJoined || sending) return;
    return settle(online!.resign);
  }
  round++; // buang jawaban bot yang masih berjalan
  early = { winner: player === 'w' ? 'b' : 'w', by: 'resign' };
  redos = [];
  selected = null;
  render();
});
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
byId('copy').addEventListener('click', async () => {
  linkEl.select();
  await navigator.clipboard.writeText(linkEl.value);
  byId('copy').textContent = tr('Copied', 'Tersalin');
  setTimeout(() => (byId('copy').textContent = tr('Copy link', 'Salin link')), 1500);
});
if (clock) setInterval(() => {
  for (const side of ['w', 'b'] as const) paintClock(side, clock.left(side), clock.running === side);
  const late = clock.running;
  if (!late || clock.left(late) > 0) return;
  round++; // buang jawaban bot yang masih berjalan
  const winner = late === 'w' ? 'b' : 'w';
  const alone = game.board().flat().filter((p) => p?.color === winner).length === 1;
  early = { winner: alone ? 'draw' : winner, by: 'time' };
  selected = null;
  promotionEl.close();
  render();
}, 200);
localizePage();
mountTopbar();
mountMusic('normal');

player = prefs.color;
if (replayId) void openReplay(replayId);
else if (invited && online) void openRoom(() => online!.join(invited));
else if (isOnline) render();
else if (!resume()) {
  newGame();
  if (clock) toast(foundBotText(), 7000);
}
hideLoader();
