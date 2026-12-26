import { describe, expect, it } from 'vitest';
import { DEFAULT_LINEUPS, variantFrom } from '../characters';
import { attackOptions, apply, legalActions, newGame, pieceAt, type State } from '../engine';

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

  it('Absolute Zero tercatat atas nama Rukia, bukan korbannya', () => {
    let state = newGame(heroes, DEFAULT_LINEUPS);
    state.turn = 'b';
    state.pieces = ([['wk', 'a1'], ['bk', 'h8'], ['wn', 'd4', 'rukia'], ['bn', 'd5', 'killua']] as const).map(([code, square, hero], id) => ({
      id, color: code[0] as 'w', type: code[1] as 'r', square, home: square, hero, shielded: false, frozen: false, revived: false,
    }));
    Object.assign(state.pieces[3], { frozen: true, freezeLeft: 3, iced: 1 });
    state = apply(state, { kind: 'move', from: 'h8', to: 'h7' });
    expect(state.pieces.some((p) => p.hero === 'killua')).toBe(false);
    expect(state.procs).toEqual([{ square: 'd4', hero: 'rukia', evolved: false }]);
  });
});

describe('aturan catur tambahan', () => {
  const move = (state: State, from: string, to: string) => apply(state, { kind: 'move', from, to });
  const play = (moves: string[], state = newGame(heroes, DEFAULT_LINEUPS, 'basic')) =>
    moves.reduce((s, m) => move(s, m.slice(0, 2), m.slice(2)), state);

  it('en passant hanya tepat sesudah Pion lawan melompat dua', () => {
    const state = play(['e2e4', 'a7a6', 'e4e5', 'd7d5']);
    const taken = move(state, 'e5', 'd6');
    expect(pieceAt(taken, 'd5')).toBeUndefined();
    expect(pieceAt(taken, 'd6')?.type).toBe('p');
    expect(() => move(play(['h2h3', 'a6a5'], state), 'e5', 'd6')).toThrow();
  });

  it('posisi yang sama tiga kali = seri', () => {
    const loop = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    expect(play([...loop, ...loop.slice(0, 3)]).winner).toBeNull();
    expect(play([...loop, ...loop])).toMatchObject({ winner: 'draw', drawBy: 'repetition' });
  });

  it('50 langkah tanpa tangkapan dan gerak Pion = seri', () => {
    const state = newGame(heroes, DEFAULT_LINEUPS, 'basic');
    state.quiet = 99;
    expect(move(state, 'g1', 'f3')).toMatchObject({ winner: 'draw', drawBy: 'fifty' });
    expect(move(state, 'e2', 'e4').winner).toBeNull();
  });
});
