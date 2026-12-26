import { describe, expect, it } from 'vitest';
import { ROSTER, type PieceType } from '../characters';
import { kingSheetOf, sheetOf } from './describe';
import { actionsFor, apply, pinnedSquares, newGame, pieceAt, type Action, type Color, type Piece, type State } from '../engine';

function setup(list: string[], extra: Partial<State> = {}): State {
  const state = newGame();
  state.pieces = list.map((item, id) => {
    const [code, square, hero] = item.split(' ');
    const piece: Piece = { id, color: code[0] as Color, type: code[1] as PieceType, square, home: square, shielded: false, frozen: false, revived: false };
    if (hero) piece.hero = hero;
    return piece;
  });
  state.energy = { w: 50, b: 50 };
  return Object.assign(state, extra);
}
const move = (from: string, to: string): Action => ({ kind: 'move', from, to });
const at = (state: State, square: string) => pieceAt(state, square);
const can = (state: State, from: string, to: string) => actionsFor(state, from).some((a) => a.kind === 'move' && a.to === to);
const KINGS = ['wk a1', 'bk h8'];

/** Gilirannya dilewatkan dengan langkah Raja yang aman. */
const idle = (state: State) => {
  const king = state.pieces.find((p) => p.color === state.turn && p.type === 'k')!.square;
  return apply(state, actionsFor(state, king).find((a) => a.kind === 'move')!);
};

describe('kemampuan yang dipakai dengan ketuk', () => {
  it('Usopp menahan Pion musuh satu giliran', () => {
    let state = setup([...KINGS, 'wp c2 usopp', 'bp f7']);
    state = apply(state, move('c2', 'c2'));
    expect(state.turn).toBe('b');
    expect(actionsFor(state, 'f7')).toEqual([]);
    state = apply(state, move('h8', 'g8'));
    state = apply(state, move('a1', 'b1'));
    expect(can(state, 'f7', 'f6')).toBe(true);
  });

  it('Yoruichi tidak bisa diincar dua giliran', () => {
    let state = setup([...KINGS, 'wn d4 yoruichi', 'br d8']);
    state = apply(state, move('d4', 'd4'));
    expect(can(state, 'd8', 'd4')).toBe(false);
  });

  it('Edward menukar Pion dengan sekutu yang gugur', () => {
    let state = setup(['wk e1 edward', 'bk e8', 'wp d2']);
    state.fallen = [{ id: 90, type: 'r', color: 'w', square: 'a4', home: 'a1', shielded: false, frozen: false, revived: false }];
    state = apply(state, move('e1', 'd2'));
    expect(at(state, 'a1')?.type).toBe('r');
    expect(at(state, 'd2')).toBeUndefined();
  });

  it('Great Sage membatalkan langkah', () => {
    let state = setup(['wk e1 rimuru', 'bk e8']);
    state = apply(state, move('e1', 'e1'));
    state = apply(state, move('e1', 'e2'));
    expect(state.turn).toBe('w');
    state = apply(state, move('e2', 'e2'));
    expect(at(state, 'e1')?.hero).toBe('rimuru');
    expect(can(state, 'e1', 'e1')).toBe(false);
  });

  it('Lelouch memberi sekutu gerak sekali lagi', () => {
    let state = setup(['wk e1 lelouch', 'bk e8', 'wr a1']);
    state = apply(state, move('e1', 'e1'));
    state = apply(state, move('a1', 'a4'));
    expect(state.turn).toBe('w');
    expect(can(state, 'a4', 'b4')).toBe(true);
  });
});

describe('pasif otomatis', () => {
  it('Kirito evolusi kembali sesudah 3 giliran, bukan langsung', () => {
    let state = setup([...KINGS, 'wp d4 kirito', 'br d8'], { turn: 'b' });
    state.pieces[2].evolved = true;
    state = apply(state, move('d8', 'd4'));
    expect(state.pieces.some((p) => p.hero === 'kirito')).toBe(false);
    for (let i = 0; i < 6; i++) state = idle(state);
    expect(state.pieces.some((p) => p.hero === 'kirito')).toBe(true);
  });

  it('Minato kembali ke petak bertanda', () => {
    let state = setup([...KINGS, 'wn b1 minato']);
    state = apply(state, move('b1', 'c3'));
    state = apply(state, move('h8', 'g8'));
    state = apply(state, move('c3', 'e4'));
    state = apply(state, move('g8', 'h8'));
    expect(can(state, 'e4', 'b1')).toBe(true);
    // Kembali ke c3 sejauh lompatan Kuda: jatah teleport tidak terpakai.
    const hop = idle(apply(state, move('e4', 'c3')));
    expect(hop.pieces[2].used?.marks).toBeUndefined();
    // Teleport hanya sekali; sesudahnya bergerak seperti Kuda biasa.
    state = idle(apply(state, move('e4', 'b1')));
    state = idle(apply(state, move('b1', 'a3')));
    state = idle(apply(state, move('a3', 'c4')));
    expect(at(state, 'c4')?.marks).toContain('b1');
    expect(can(state, 'c4', 'b1')).toBe(false);
  });

  it('setiap karakter dan wujud evolusinya punya pasif, dan gerak dari pasif selalu berbatas', () => {
    for (const [type, list] of Object.entries(ROSTER)) for (const { id } of list) {
      const sheets = type === 'k' ? [kingSheetOf(id)] : type === 'p' ? [sheetOf(id, false), sheetOf(id, true)] : [sheetOf(id, false)];
      for (const sheet of sheets) expect(sheet!.passives.length, id).toBeGreaterThan(0);
    }
    for (const id of ['megumi', 'kurapika', 'minato']) expect(sheetOf(id, false)!.passives.join(' ')).toMatch(/once/i);
  });

  it('Kurapika yang pasifnya dihapus kehilangan Emperor Time', () => {
    const state = setup([...KINGS, 'wb c1 kurapika']);
    expect(can(state, 'c1', 'c5')).toBe(true);
    state.pieces[2].stripped = true;
    expect(can(state, 'c1', 'c5')).toBe(false);
  });

  it('Rock Lee maju lebih jauh sesudah menangkap; Guy menambah 1 petak', () => {
    const state = setup([...KINGS, 'wp d2 lee']);
    state.pieces[2].momentum = 1;
    state.pieces[2].square = 'd3';
    expect(can(state, 'd3', 'd5')).toBe(true);
    expect(can(setup([...KINGS, 'wp d3 lee', 'wr f3 guy']), 'd3', 'd5')).toBe(true);
    expect(can(setup([...KINGS, 'wp d3 lee']), 'd3', 'd5')).toBe(false);
  });
});

describe('Perisai saat sekutu gugur', () => {
  it('Rem evolusi terlindung satu giliran lawan', () => {
    let state = setup(['wk b1', 'bk g8', 'wp d4 rem', 'wr a5', 'br a8', 'br d8'], { turn: 'b' });
    state.pieces[2].evolved = true;
    state = apply(state, move('a8', 'a5'));
    state = idle(state);
    expect(can(state, 'd8', 'd4')).toBe(false);
    state = idle(state);
    state = idle(state);
    expect(can(state, 'd8', 'd4')).toBe(true);
  });
});

describe('skak', () => {
  it('saat diskak hanya aksi yang menyelamatkan Raja yang boleh', () => {
    const state = setup(['wk e1', 'bk h8', 'br e8', 'wr a2', 'wn b1']);
    expect(can(state, 'a2', 'a3')).toBe(false); // tidak menolong
    expect(can(state, 'a2', 'e2')).toBe(true); // menghalangi
    expect(can(state, 'e1', 'e2')).toBe(false); // masih di garis Benteng
    expect(can(state, 'e1', 'd1')).toBe(true);
    expect(() => apply(state, move('a2', 'a3'))).toThrow();
  });

  it('skakmat langsung memenangkan penyerang', () => {
    const state = setup(['wk a1', 'bk h8', 'wp a2', 'wp b2', 'br h1', 'br e8'], { turn: 'b' });
    state.pieces = state.pieces.filter((p) => p.square !== 'h1');
    const next = apply(state, move('e8', 'e1'));
    expect(next.winner).toBe('b');
  });
});

describe('bidak terpaku', () => {
  it('tidak boleh bergeser dari depan Raja, tapi boleh menyusuri garisnya', () => {
    const state = setup(['wk e1', 'wq e2', 'br e8', 'bk a8']);
    expect(can(state, 'e2', 'd2')).toBe(false);
    expect(can(state, 'e2', 'e5')).toBe(true);
    expect(can(state, 'e2', 'e8')).toBe(true);
    expect(pinnedSquares(state)).toEqual(['e2']);
    expect(() => apply(state, move('e2', 'd2'))).toThrow();
  });
});
