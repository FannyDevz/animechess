import { toEnglish, tr } from './i18n';
import { checkPath } from './check-path';
import { localizePage } from './i18n-dom';
import { mountTopbar } from './topbar';
import { mountMusic } from './custom/music';
import { playMove } from './custom/move-sound';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { chooseMove } from './bot';
import { confirmNewGame, confirmResign } from './confirm';
import { banner } from './custom/cutin';
import { createEngine } from './engine';
import { LEVELS } from './levels';
import { online, type RoomState } from './online';
import { loadPrefs } from './prefs';
import { statusText } from './status';
import { applyTheme } from './theme';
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

const prefs = loadPrefs();
const invited = new URLSearchParams(location.search).get('room');
const isOnline = Boolean(invited) || prefs.opponent === 'friend';
const level = LEVELS.find((l) => l.id === prefs.level)!;
const search = createEngine();
const game = new Chess();
let player: Color = 'w';
let selected: Square | null = null;
let lastMove: { from: string; to: string } | null = null;
let round = 0; // naik setiap permainan baru, untuk membuang jawaban bot yang sudah basi
let error = '';
let resignedBy: Color | null = null; // pemain yang menyerah
let room: RoomState | null = null;
let stopWatching = () => {};
let sending = false; // langkah sedang dikirim ke server
let redos: Move[][] = []; // langkah yang dibatalkan lewat Undo, per giliran pemain

/** Undo/redo hanya lawan bot; setelah menyerah tidak bisa dibatalkan. */
const canUndo = () => !isOnline && !resignedBy && game.history({ verbose: true }).some((m) => m.color === player);
const canRedo = () => !isOnline && !resignedBy && redos.length > 0;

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

/** Mundur sampai giliran pemain sebelumnya (balasan bot ikut dibatalkan). */
function undo() {
  if (!canUndo() || promotionEl.open) return;
  round++; // buang jawaban bot yang masih berjalan
  const group: Move[] = [];
  do {
    const move = game.undo();
    if (!move) break;
    group.unshift(move);
  } while (game.turn() !== player);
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

/** Pita besar untuk skak, skakmat, dan seri. */
function announceEvent() {
  if (resignedBy) {
    const key = `resign:${resignedBy}`;
    if (key === announced) return;
    announced = key;
    const rival = isOnline ? 'Your friend' : 'Bot';
    return banner('resign', 'RESIGNED', resignedBy === player ? `${rival} wins` : 'You win!', resignedBy === 'w' ? 'b' : 'w');
  }
  const kind = game.isCheckmate() ? 'mate' : game.isGameOver() ? 'draw' : game.isCheck() ? 'check' : '';
  const key = kind && `${game.history().length}:${kind}`;
  if (!kind || key === announced) return void (announced = key || announced);
  announced = key;
  const loser = game.turn();
  const winnerName = loser === player ? (isOnline ? 'Your friend wins' : 'Bot wins') : 'You win!';
  const by = `By ${checkers().map((s) => `${toEnglish(NAMES[game.get(s)!.type])} ${s}`).join(' + ')}`;
  if (kind === 'check') banner('check', 'CHECK!', `${game.turn() === player ? 'Your King is in danger' : 'Enemy King is in danger'} · ${by}`, loser === 'w' ? 'b' : 'w');
  else if (kind === 'mate') banner('mate', 'CHECKMATE!', `${winnerName} · ${by}`, loser === 'w' ? 'b' : 'w');
  else banner('draw', 'DRAW', game.isStalemate() ? 'Stalemate: no legal moves' : 'Nobody wins');
}

function render() {
  soundMove();
  announceEvent();
  const files = player === 'w' ? 'abcdefgh' : 'hgfedcba';
  const ranks = player === 'w' ? '87654321' : '12345678';
  const targets = new Set(selected ? game.moves({ square: selected, verbose: true }).map((m) => m.to) : []);
  const king = checkedKing();
  const attackers = checkers();
  const path = king ? checkPath(attackers, king) : [];
  // Saat skak, hanya bidak ini yang bisa menyelamatkan Raja.
  const rescuers = king && game.turn() === player && !resignedBy && !game.isGameOver() ? new Set(game.moves({ verbose: true }).map((m) => m.from)) : null;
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

  const rival = isOnline ? 'Your friend' : 'Bot';
  let status = resignedBy
    ? resignedBy === player ? tr(`You resigned. ${rival} wins.`, `Anda menyerah. ${rival} menang.`) : tr(`${rival} resigned. You win!`, `${rival} menyerah. Anda menang!`)
    : statusText(game, player, isOnline ? 'friend' : 'bot');
  if (king && !resignedBy) {
    const by = attackers.map((s) => `${NAMES[game.get(s)!.type]} ${s}`).join(' + ');
    if (game.isCheckmate()) status += ` ${tr('Mated by', 'Skakmat oleh')} ${by}.`;
    else status = status.replace(tr('Check!', 'Skak!'), `${tr('Check by', 'Skak oleh')} ${by}!`);
    if (rescuers) status += ` ${selected && !rescuers.has(selected) ? tr('That piece cannot save the King. Pick a glowing one.', 'Bidak itu tidak bisa menyelamatkan Raja. Pilih yang menyala.') : tr('Pick a glowing piece.', 'Pilih bidak yang menyala.')}`;
  }
  byId('resign').hidden = Boolean(resignedBy) || game.isGameOver() || (isOnline && !room?.opponentJoined);
  byId('undo').hidden = byId('redo').hidden = isOnline;
  byId<HTMLButtonElement>('undo').disabled = !canUndo();
  byId<HTMLButtonElement>('redo').disabled = !canRedo();
  if (isOnline && !room) status = online ? tr('Create a room, then send the link to your friend.', 'Buat ruangan, lalu kirim linknya ke teman.') : tr('Online mode is not set up. See the README.', 'Mode online belum diatur. Lihat README.');
  else if (room && !room.opponentJoined) status = tr('Waiting for your friend to join…', 'Menunggu teman bergabung…');
  statusEl.textContent = error || status;

  const colorName = (isOnline ? player : prefs.color) === 'w' ? tr('White', 'Putih') : tr('Black', 'Hitam');
  byId('summary').textContent = isOnline
    ? tr(`Playing a friend (online) · You are ${colorName}`, `Lawan teman (online) · Anda ${colorName}`)
    : tr(`Bot level ${level.id}. ${level.name} · You are ${colorName}`, `Lawan bot level ${level.id}. ${level.name} · Anda ${colorName}`);
  newGameEl.textContent = isOnline ? tr('Create new room', 'Buat ruangan baru') : tr('New game', 'Permainan baru');
  newGameEl.disabled = isOnline && !online;
  shareEl.hidden = !room;
  if (room) linkEl.value = roomUrl(room.id);
  const moves = game.history();
  historyEl.replaceChildren();
  for (let i = 0; i < moves.length; i += 2) {
    const li = document.createElement('li');
    li.textContent = `${moves[i]}  ${moves[i + 1] ?? ''}`;
    historyEl.append(li);
  }
  historyEl.scrollTop = historyEl.scrollHeight;
}

/** Petak Benteng yang ikut pada langkah rokade; undefined untuk langkah lain. */
function castlingRook(move: { flags: string; to: string }): string | undefined {
  if (move.flags.includes('k')) return `h${move.to[1]}`;
  if (move.flags.includes('q')) return `a${move.to[1]}`;
}

async function onSquare(square: Square) {
  if (resignedBy || game.turn() !== player || game.isGameOver() || promotionEl.open) return;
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
  if (resignedBy || game.isGameOver() || game.turn() === player) return;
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
  resignedBy = null;
  game.reset();
  selected = null;
  lastMove = null;
  redos = [];
  error = '';
}

function newGame() {
  if (isOnline) return void createRoom();
  resetBoard();
  player = prefs.color;
  render();
  void botTurn();
}

// ----- Lawan teman (online) -----

const roomUrl = (id: string) => `${location.origin}${location.pathname}?room=${id}`;

function leaveRoom() {
  stopWatching();
  stopWatching = () => {};
  room = null;
  sending = false;
  history.replaceState(null, '', location.pathname);
}

function enterRoom(state: RoomState) {
  room = state;
  player = state.color;
  history.replaceState(null, '', roomUrl(state.id));
  showRoom(state);
  stopWatching = online!.watch(state.id, () => void refresh(), () => !!resignedBy || game.isGameOver());
}

function showRoom(state: RoomState) {
  room = state;
  resignedBy = state.resigned;
  const known = game.history();
  if (state.moves.join() !== known.join()) {
    // Dialog promosi yang masih terbuka jadi tidak berlaku lagi.
    resetBoard();
    for (const san of state.moves) lastMove = game.move(san);
  }
  render();
}

async function refresh() {
  const id = room?.id;
  if (!id || sending) return;
  try {
    const state = await online!.get(id);
    // Abaikan jawaban lama yang datang terlambat.
    if (room?.id !== id || sending || state.version < room.version) return;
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

function createRoom() {
  if (online) void openRoom(() => online!.create(prefs.color));
}

// Jendela promosi harus dijawab, tidak bisa ditutup dengan Esc.
promotionEl.addEventListener('cancel', (event) => event.preventDefault());
newGameEl.addEventListener('click', async () => {
  if (await confirmNewGame(isOnline)) newGame();
});
byId('resign').addEventListener('click', async () => {
  if (resignedBy || game.isGameOver() || !(await confirmResign())) return;
  if (resignedBy || game.isGameOver()) return; // berakhir selagi modal terbuka
  if (isOnline) {
    if (!room?.opponentJoined || sending) return;
    const id = room.id;
    sending = true;
    online!.resign(id).then(
      (state) => { sending = false; if (room?.id === id) showRoom(state); },
      (e: Error) => { sending = false; error = e.message; render(); },
    );
    return;
  }
  round++; // buang jawaban bot yang masih berjalan
  resignedBy = player;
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
applyTheme();
localizePage();
mountTopbar();
mountMusic('normal');

player = prefs.color;
if (invited && online) void openRoom(() => online!.join(invited));
else if (isOnline) render();
else newGame();
