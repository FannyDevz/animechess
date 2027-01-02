import { Chess } from 'chess.js';
import { expect, it, vi } from 'vitest';

vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { randomMove, shifts } = await import('./demo-board');

const cells = (game: Chess) => game.board().flat().map((p) => (p ? p.color + p.type : ''));
/** Papan pajangan hanya memindah bidak; hasilnya harus sama dengan papan chess.js. */
function follow(game: Chess, next: () => ReturnType<typeof randomMove>) {
  const shown = cells(game);
  for (let move = next(); move; move = next()) {
    game.move(move);
    const { gone, moved } = shifts(move);
    shown[gone] = '';
    for (const [from, to] of moved) [shown[to], shown[from]] = [shown[from], ''];
    expect(shown).toEqual(cells(game));
  }
}

it('mengikuti permainan acak sampai selesai', () => {
  for (let i = 0; i < 5; i++) {
    const game = new Chess();
    follow(game, () => randomMove(game));
    expect(game.history().length).toBeLessThanOrEqual(80);
  }
});

it.each([
  ['rokade pendek dan panjang', 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', ['O-O', 'O-O-O']],
  ['en passant', '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', ['exd6']],
])('%s', (_, fen, sans) => {
  const game = new Chess(fen);
  follow(game, () => {
    const san = sans.shift();
    return game.moves({ verbose: true }).find((m) => m.san.replace(/[+#]/, '') === san) ?? null;
  });
  expect(sans).toEqual([]);
});
