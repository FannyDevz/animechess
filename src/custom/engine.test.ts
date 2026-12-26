import { describe, expect, it } from 'vitest';
import type { Hero, PieceType } from './characters';
import { actionsFor, apply, legalActions, newGame, pieceAt, type Color, type State } from './engine';

/** Papan kosong berisi bidak tertentu, misalnya ['wk e1', 'bk e8']. */
function setup(list: string[], extra: Partial<State> = {}, hero: Hero = 'penyihir'): State {
  const state = newGame({ w: hero, b: hero });
  state.pieces = list.map((item, id) => {
    const [code, square] = item.split(' ');
    return { id, color: code[0] as Color, type: code[1] as PieceType, square, home: square, shielded: false, frozen: false, revived: false };
  });
  state.energy = { w: 50, b: 50 };
  return Object.assign(state, extra);
}
const skill = (from: string, ...targets: string[]) => ({ kind: 'skill' as const, from, targets });
const move = (from: string, to: string) => ({ kind: 'move' as const, from, to });
const KINGS = ['wk a1', 'bk h8'];

describe('aturan dasar', () => {
  it('posisi awal: 32 bidak, hanya gerakan biasa', () => {
    const state = newGame();
    expect(state.pieces).toHaveLength(32);
    expect(legalActions(state).every((a) => a.kind === 'move')).toBe(true);
  });

  it('energi lawan bertambah saat gilirannya, maksimal 50', () => {
    expect(apply(newGame(), move('e2', 'e3')).energy).toEqual({ w: 1, b: 1 });
    expect(apply(setup(KINGS), move('a1', 'a2')).energy.b).toBe(50);
  });

  it('gerak standar pion, benteng, ratu, gajah', () => {
    const state = setup([...KINGS, 'wp d2', 'wr h1', 'wq c4', 'wb f3']);
    const targets = (from: string) => actionsFor(state, from).flatMap((a) => (a.kind === 'move' ? [a.to] : []));
    // Gerak standar: Pion maju 1 atau 2 dari petak awal, Benteng/Ratu/Gajah sejauh mungkin.
    expect(targets('d2').sort()).toEqual(['d3', 'd4']);
    expect(targets('h1')).toContain('h8');
    expect(targets('c4')).toContain('c8');
    expect(targets('c4')).toContain('h4');
    expect(targets('f3')).toEqual(expect.arrayContaining(['g4', 'h5', 'e4']));
    expect(targets('f3')).not.toContain('f4'); // Gajah tidak jalan lurus
  });

  it('menang dengan mengalahkan Raja', () => {
    const next = apply(setup(['wk a1', 'bk a2']), move('a1', 'a2'));
    expect(next.winner).toBe('w');
    expect(legalActions(next)).toEqual([]);
  });

  it('pion di ujung papan jadi benteng', () => {
    expect(pieceAt(apply(setup([...KINGS, 'wp b7']), move('b7', 'b8')), 'b8')?.type).toBe('r');
    expect(pieceAt(apply(setup([...KINGS, 'wp b7']), move('b7', 'b8')), 'b8')?.promoted).toBe(true);
  });
});

describe('skill', () => {
  it('Bola Pusaran menghancurkan musuh di depan tanpa pindah', () => {
    const next = apply(setup([...KINGS, 'wp d4', 'bp d5']), skill('d4', 'd5'));
    expect(pieceAt(next, 'd5')).toBeUndefined();
    expect(pieceAt(next, 'd4')?.type).toBe('p');
    expect(next.energy.w).toBe(47);
    expect(next.fallenPawns.b).toBe(1);
  });

  it('skill butuh energi cukup', () => {
    const state = setup([...KINGS, 'wp d4', 'bp d5'], { energy: { w: 2, b: 0 } });
    expect(() => apply(state, skill('d4', 'd5'))).toThrow();
  });

  it('Lompat Kilat bergerak dua kali', () => {
    const next = apply(setup([...KINGS, 'wn b1']), skill('b1', 'c3', 'd5'));
    expect(pieceAt(next, 'd5')?.type).toBe('n');
    expect(next.turn).toBe('b');
  });

  it('Panah Tembus melewati sekutu dan kena musuh pertama', () => {
    const next = apply(setup([...KINGS, 'wb c1', 'wp d2', 'bp f4', 'bp g5']), skill('c1', 'f4'));
    expect(pieceAt(next, 'f4')).toBeUndefined();
    expect(pieceAt(next, 'g5')).toBeDefined();
  });

  it('Perisai melindungi satu giliran lawan saja', () => {
    let state = apply(setup(['wk b1', 'bk g8', 'wr h1', 'wp d4', 'bp d5']), skill('h1', 'd4'));
    expect(actionsFor(state, 'd5')).not.toContainEqual(move('d5', 'd4'));
    state = apply(state, move('g8', 'g7'));
    expect(pieceAt(state, 'd4')?.shielded).toBe(false);
  });

  it('Ruang Hampa membekukan musuh satu giliran', () => {
    let state = apply(setup([...KINGS, 'wq d1', 'bn d6', 'bp h7']), skill('d1', 'd6'));
    expect(actionsFor(state, 'd6')).toEqual([]);
    state = apply(state, move('h7', 'h6'));
    expect(pieceAt(state, 'd6')?.frozen).toBe(false);
  });

  it('giliran dilewati kalau semua bidak lawan beku', () => {
    const state = apply(setup(['wk a1', 'bk h8', 'wq d1']), skill('d1', 'h8'));
    expect(state.turn).toBe('w');
    expect(pieceAt(state, 'h8')?.frozen).toBe(false);
  });

  it('Panggil menghidupkan pion yang gugur', () => {
    const next = apply(setup(KINGS, { fallenPawns: { w: 1, b: 0 } }), skill('a1', 'b2'));
    expect(pieceAt(next, 'b2')?.type).toBe('p');
    expect(next.fallenPawns.w).toBe(0);
  });
});

describe('pasif', () => {
  it('petarung bangkit hidup lagi sekali', () => {
    let state = setup([...KINGS, 'wq d1', 'br d5'], { turn: 'b' }, 'bangkit');
    state = apply(state, move('d5', 'd1'));
    const queen = state.pieces.find((p) => p.type === 'q')!;
    expect(queen).toMatchObject({ revived: true });
    expect(queen.square).not.toBe('d1'); // petak awal ditempati penyerang
    state.pieces.find((p) => p.type === 'r')!.square = queen.square[0] === 'h' ? 'g5' : 'h5';
    state = setup([], {}, 'bangkit');
    state.pieces = [
      { id: 0, type: 'q', color: 'w', square: 'd4', home: 'd1', shielded: false, frozen: false, revived: true },
      { id: 1, type: 'r', color: 'b', square: 'd5', home: 'a8', shielded: false, frozen: false, revived: false },
      { id: 2, type: 'p', color: 'b', square: 'c4', home: 'c7', shielded: false, frozen: false, revived: false },
    ];
    const after = apply(state, skill('d4', 'd5'));
    expect(after.pieces).toHaveLength(1); // setelah bangkit, semua musuh di sebelah kena
  });

  it('pengulang waktu selalu kembali dan memberi energi ke penyerang', () => {
    const state = setup([...KINGS, 'wq d4', 'br d5'], { turn: 'b', energy: { w: 0, b: 2 } }, 'waktu');
    state.pieces[2].home = 'd1';
    const next = apply(state, move('d5', 'd4'));
    expect(pieceAt(next, 'd1')?.type).toBe('q');
    expect(next.energy.b).toBe(5);
  });
});

describe('permainan acak', () => {
  it('ratusan aksi acak tidak pernah menumpuk bidak', () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const heroes: Hero[] = ['penyihir', 'bangkit', 'waktu'];
    for (let game = 0; game < 30; game++) {
      let state = newGame({ w: heroes[game % 3], b: heroes[(game + 1) % 3] });
      while (!state.winner) {
        const actions = legalActions(state);
        state = apply(state, actions[random(actions.length)]);
        expect(new Set(state.pieces.map((p) => p.square)).size).toBe(state.pieces.length);
        expect(new Set(state.pieces.map((p) => p.id)).size).toBe(state.pieces.length);
        expect(Math.min(state.energy.w, state.energy.b)).toBeGreaterThanOrEqual(0);
      }
    }
  }, 60000);
});

describe('cheat unlimitedMove', () => {
  const board = ['wk a1', 'wp a2', 'bk h8', 'br e5', 'bp c6'];
  it('Raja bisa ke petak mana pun yang aman, tapi tidak memakan Raja lawan', () => {
    const tos = (extra: Partial<State>) => actionsFor(setup(board, extra), 'a1').flatMap((a) => (a.kind === 'move' ? [a.to] : []));
    expect(tos({})).not.toContain('g4');
    const free = tos({ freeKing: ['w'] });
    expect(free).toEqual(expect.arrayContaining(['g4', 'c6']));
    for (const square of ['a2', 'h8', 'g8', 'e2']) expect(free).not.toContain(square);
    expect(pieceAt(apply(setup(board, { freeKing: ['w'] }), move('a1', 'c6')), 'c6')?.type).toBe('k');
  });
  it('Lawan tidak ikut kena cheat dan tidak langsung skakmat', () => {
    const next = apply(setup(board, { freeKing: ['w'] }), move('a1', 'g4'));
    expect(next.winner ?? null).toBeNull();
    expect(actionsFor(next, 'h8').every((a) => a.kind !== 'move' || ['g8', 'g7', 'h7'].includes(a.to))).toBe(true);
  });
});
