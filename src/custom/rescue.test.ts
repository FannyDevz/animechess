import { expect, it } from 'vitest';
import { apply, newGame, type State } from './engine';
import { choicesOf } from './rescue';

/** Papan: kode, petak, karakter; hitam sedang diskak Benteng e1. */
function setup(list: string[]): State {
  const state = newGame();
  state.pieces = list.map((item, id) => {
    const [code, square, hero] = item.split(' ');
    return { id, color: code[0] as 'w' | 'b', type: code[1] as 'k', square, home: square, shielded: false, frozen: false, revived: false, ...(hero && { hero }) };
  });
  return Object.assign(state, { energy: { w: 50, b: 50 }, ply: 41, turn: 'b' });
}

it('skak yang hanya bisa ditolong Kemampuan Raja: hanya jurus Edward yang ditawarkan', () => {
  const state = setup(['wk a1', 'wr e1', 'wr d1', 'wr f1', 'bk e8 edward', 'bp a7 naruto']);
  expect(choicesOf(state)).toEqual([{ from: 'e8', use: 'skill', to: [] }]);
});

it('bidak yang tidak menolong Raja tidak ditawarkan, dan tiap petak yang ditawarkan sah', () => {
  const state = setup(['wk a1', 'wr e1', 'bk e8', 'bb c8 itachi', 'bp a7 naruto']);
  const choices = choicesOf(state);
  expect(choices.find((c) => c.from === 'c8' && c.use === 'move')?.to).toEqual(['e6']);
  expect(choices.some((c) => c.from === 'a7')).toBe(false);
  for (const c of choices) if (c.use === 'move') for (const to of c.to) expect(() => apply(state, { kind: 'move', from: c.from, to })).not.toThrow();
});
