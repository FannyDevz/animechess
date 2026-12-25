import { describe, expect, it } from 'vitest';
import { type PieceType } from '../characters';
import { actionsFor, apply, newGame, pieceAt, type Action, type Color, type Piece, type State } from '../engine';

function setup(list: string[], extra: Partial<State> = {}): State {
  const state = newGame();
  state.pieces = list.map((item, id) => {
    const [code, square, hero] = item.split(' ');
    const piece: Piece = { id, color: code[0] as Color, type: code[1] as PieceType, square, home: square, shielded: false, frozen: false, revived: false };
    if (hero) piece.hero = hero;
    return piece;
  });
  state.energy = { w: 10, b: 10 };
  return Object.assign(state, extra);
}
const move = (from: string, to: string): Action => ({ kind: 'move', from, to });
const at = (state: State, square: string) => pieceAt(state, square);
const can = (state: State, from: string, to: string) => actionsFor(state, from).some((a) => a.kind === 'move' && a.to === to);
const KINGS = ['wk a1', 'bk h8'];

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
    for (let i = 0; i < 6; i++) state = apply(state, state.turn === 'w' ? move(i % 4 < 2 ? 'a1' : 'b1', i % 4 < 2 ? 'b1' : 'a1') : move(i % 4 < 2 ? 'h8' : 'g8', i % 4 < 2 ? 'g8' : 'h8'));
    expect(state.pieces.some((p) => p.hero === 'kirito')).toBe(true);
  });

  it('Minato kembali ke petak bertanda', () => {
    let state = setup([...KINGS, 'wn b1 minato']);
    state = apply(state, move('b1', 'c3'));
    state = apply(state, move('h8', 'g8'));
    state = apply(state, move('c3', 'e4'));
    state = apply(state, move('g8', 'h8'));
    expect(can(state, 'e4', 'b1')).toBe(true);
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
    let state = setup([...KINGS, 'wp d4 rem', 'wr a5', 'br a8', 'br d8'], { turn: 'b' });
    state.pieces[2].evolved = true;
    state = apply(state, move('a8', 'a5'));
    state = apply(state, move('a1', 'b1'));
    expect(can(state, 'd8', 'd4')).toBe(false);
    state = apply(state, move('h8', 'g8'));
    state = apply(state, move('b1', 'a1'));
    expect(can(state, 'd8', 'd4')).toBe(true);
  });
});
