import { describe, expect, it } from 'vitest';
import { lineupOf } from '../characters';
import { actionsFor, apply, isShielded, newGame, pieceAt, type State } from '../engine';

describe('Frieren', () => {
  it('Pertahanan Sihir: kebal tepat 3 giliran lawan, tanpa bergerak', () => {
    const lineup = lineupOf({ p: 'naruto', n: 'levi', b: 'frieren', r: 'saitama', q: 'sasuke', k: 'lelouch' });
    let state: State = newGame(undefined, { w: lineup, b: lineup });
    state.energy.w = 10;
    const cast = actionsFor(state, 'c1').find((a) => a.kind === 'attack' && a.tier === 1)!;
    state = apply(state, cast);
    const frieren = () => pieceAt(state, 'c1')!;
    // Kuda dua warna bolak-balik sebagai gerakan pengisi.
    const idle = () => {
      const knight = state.pieces.find((p) => p.color === state.turn && p.type === 'n')!;
      state = apply(state, actionsFor(state, knight.square).find((a) => a.kind === 'move')!);
    };
    for (let turn = 0; turn < 3; turn++) {
      expect(isShielded(state, frieren())).toBe(true);
      expect(frieren().immuneLeft).toBeGreaterThan(0);
      idle(); // lawan
      if (turn < 2) idle(); // sendiri
    }
    expect(isShielded(state, frieren())).toBe(false);
  });
});
