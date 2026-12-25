import { describe, expect, it } from 'vitest';
import { DEFAULT_LINEUPS, variantFrom } from '../characters';
import { attackOptions, apply, legalActions, newGame, pieceAt } from '../engine';

const heroes = { w: 'penyihir', b: 'penyihir' } as const;

describe('varian Custom', () => {
  it('catur biasa hanya punya langkah, tanpa jurus dan pasif', () => {
    let state = newGame(heroes, DEFAULT_LINEUPS, 'basic');
    state.energy = { w: 50, b: 50 };
    state.ply = 60;
    for (let i = 0; i < 40 && !state.winner; i++) {
      const actions = legalActions(state);
      expect(actions.every((a) => a.kind === 'move')).toBe(true);
      state = apply(state, actions[(i * 7) % actions.length]!);
    }
    expect(state.pieces.every((p) => attackOptions(state, p).length === 0)).toBe(true);
  });

  it('per jenis menyamakan karakter, bebas tidak', () => {
    const mixed = { w: { ...DEFAULT_LINEUPS.w, n: ['levi', 'killua'] }, b: DEFAULT_LINEUPS.b };
    expect(pieceAt(newGame(heroes, mixed, 'role'), 'g1')?.hero).toBe('levi');
    expect(pieceAt(newGame(heroes, mixed, 'free'), 'g1')?.hero).toBe('killua');
    expect(variantFrom('x')).toBe('free');
  });
});
