// Papan pajangan di beranda: bidaknya bermain sendiri dengan langkah catur acak yang sah.
import type { Chess, Move } from 'chess.js';
import { soundOn } from './custom/sound-prefs';

const STEP_MS = 1500;
const MAX_MOVES = 80; // lalu mulai lagi, supaya papan tidak berakhir kosong

const indexOf = (square: string) => (8 - Number(square[1])) * 8 + 'abcdefgh'.indexOf(square[0]);

/** Bidak yang hilang dan yang berpindah pada satu langkah, sebagai nomor petak (0 = a8). */
export function shifts({ from, to, flags, color }: Pick<Move, 'from' | 'to' | 'flags' | 'color'>): { gone: number; moved: [number, number][] } {
  const row = color === 'w' ? '1' : '8';
  const moved: [number, number][] = [[indexOf(from), indexOf(to)]];
  if (flags.includes('k')) moved.push([indexOf(`h${row}`), indexOf(`f${row}`)]);
  if (flags.includes('q')) moved.push([indexOf(`a${row}`), indexOf(`d${row}`)]);
  // En passant: yang dimakan berdiri di samping petak asal, bukan di petak tujuan.
  return { gone: indexOf(flags.includes('e') ? to[0] + from[1] : to), moved };
}

/** Langkah acak, atau null kalau sudah waktunya mulai lagi. Naik pangkat dilewati karena pajangan tidak punya gambarnya. */
export function randomMove(game: Chess): Move | null {
  const moves = game.isGameOver() || game.history().length >= MAX_MOVES ? [] : game.moves({ verbose: true }).filter((m) => !m.promotion);
  return moves[Math.floor(Math.random() * moves.length)] ?? null;
}

const still = matchMedia('(prefers-reduced-motion: reduce)');
let timer = 0;

/** Menjalankan papan di `stage`, mulai dari posisi awal. Dipanggil lagi setiap papannya digambar ulang. */
export function playBoard(stage: HTMLElement) {
  clearInterval(timer);
  const board = stage.querySelector<HTMLElement>('.show-board')!;
  const first = board.innerHTML;
  let game: Chess | undefined;
  let loading = false;
  timer = window.setInterval(async () => {
    // Diam saat papannya tersembunyi (HP, halaman lain), saat mencari lawan, atau saat dimatikan di Pengaturan.
    if (document.hidden || loading || still.matches || !soundOn('board') || !board.offsetParent || board.closest('[data-view="search"]')) return;
    if (!game) {
      loading = true; // chess.js baru diunduh kalau papannya memang terlihat
      const { Chess } = await import('chess.js').finally(() => (loading = false));
      game = new Chess();
      return;
    }
    const move = randomMove(game);
    if (!move) {
      game.reset();
      board.innerHTML = first;
      board.animate([{ opacity: 0 }, { opacity: 1 }], 400);
      return;
    }
    game.move(move);
    const { gone, moved } = shifts(move);
    board.children[gone].replaceChildren();
    for (const [from, to] of moved) {
      const piece = board.children[from].firstElementChild as HTMLElement;
      const start = board.children[from].getBoundingClientRect();
      const end = board.children[to].getBoundingClientRect();
      board.children[to].append(piece);
      // Di atas petak lain selama meluncur.
      piece.style.position = 'relative';
      piece.animate([{ translate: `${start.x - end.x}px ${start.y - end.y}px`, zIndex: 2 }, { translate: '0 0', zIndex: 2 }], { duration: 420, easing: 'ease-in-out' });
    }
    for (const cell of board.children) cell.classList.remove('last');
    for (const square of moved[0]) board.children[square].classList.add('last');
  }, STEP_MS);
}
