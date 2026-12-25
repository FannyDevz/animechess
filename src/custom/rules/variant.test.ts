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

describe('catatan pasif terpicu', () => {
  it('Mengelak Killua tercatat di petaknya, lalu bersih di aksi berikutnya', () => {
    let state = newGame(heroes, DEFAULT_LINEUPS);
    state.pieces = ([['wk', 'a1'], ['bk', 'h8'], ['wr', 'c1'], ['bn', 'c5', 'killua']] as const).map(([code, square, hero], id) => ({
      id, color: code[0] as 'w', type: code[1] as 'r', square, home: square, hero, shielded: false, frozen: false, revived: false,
    }));
    state = apply(state, { kind: 'move', from: 'c1', to: 'c5' });
    expect(state.procs).toEqual([{ square: 'c5', hero: 'killua', evolved: false }]);
    state = apply(state, { kind: 'move', from: 'h8', to: 'h7' });
    expect(state.procs).toBeUndefined();
  });
});
