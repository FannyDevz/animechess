import { Chess } from 'chess.js';
import { expect, it } from 'vitest';
import { taken } from './taken';

const after = (...moves: string[]) => {
  const game = new Chess();
  for (const move of moves) game.move(move);
  return taken(game);
};

it('mencatat bidak yang dimakan tiap pihak', () => {
  expect(after('e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qe5', 'Be2', 'Qxe2')).toEqual({ by: { w: ['p'], b: ['p', 'b'] }, lead: -3 });
});

it('naik pangkat menambah keunggulan, dan en passant terhitung', () => {
  expect(after('a4', 'b5', 'axb5', 'a6', 'bxa6', 'Nf6', 'a7', 'Ng8', 'axb8=Q').lead).toBe(1 + 1 + 3 + 8);
  expect(after('e4', 'a6', 'e5', 'd5', 'exd6').by.w).toEqual(['p']);
});
