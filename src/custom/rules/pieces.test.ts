import { describe, expect, it } from 'vitest';
import { lineupOf, ROSTER, type PieceType } from '../characters';
import { actionsFor, apply, legalActions, newGame, pieceAt, type Action, type Color, type Piece, type State } from '../engine';
import { sheetOf } from './describe';
import { PIECE_RULES } from './pieces';

/** Papan berisi bidak tertentu, misalnya ['wk a1', 'wn d4 levi', 'bp e6']. */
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
const attack = (from: string, ...targets: string[]): Action => ({ kind: 'attack', from, targets });
const KINGS = ['wk a1', 'bk h8'];
const wait = (state: State) => apply(state, move(pieceAt(state, 'h8') ? 'h8' : 'h7', pieceAt(state, 'h8') ? 'h7' : 'h8'));
const at = (state: State, square: string) => pieceAt(state, square);
const moves = (state: State, from: string) => actionsFor(state, from).filter((a) => a.kind === 'move').map((a) => (a as { to: string }).to);
const IDS = { n: ROSTER.n.map((c) => c.id), b: ROSTER.b.map((c) => c.id), r: ROSTER.r.map((c) => c.id), q: ROSTER.q.map((c) => c.id) };

describe('aturan Kuda, Gajah, Benteng roster', () => {
  it('semua Kuda, Gajah, dan Benteng roster punya aturan dan teks kartu lengkap', () => {
    const ids = [...IDS.n, ...IDS.b, ...IDS.r, ...IDS.q];
    expect(ids.filter((id) => !PIECE_RULES[id])).toEqual([]);
    for (const id of ids) {
      const sheet = sheetOf(id, false)!;
      expect(JSON.stringify(sheet)).not.toMatch(/undefined|NaN|\[object/);
      expect(sheet.attacks).toHaveLength(3);
      expect(sheet.attacks.every((a) => a.name && a.text)).toBe(true);
    }
  });

  it('Levi boleh lompat L lagi setelah menangkap', () => {
    let state = setup([...KINGS, 'wn d4 levi', 'bp e6']);
    state = apply(state, move('d4', 'e6'));
    expect(state.turn).toBe('w');
    expect(state.bonus).toBeTruthy();
    expect(moves(state, 'e6')).toContain('d4');
  });

  it('Saitama tidak mau menangkap Pion, tapi menangkap Kuda', () => {
    const state = setup([...KINGS, 'wr e1 saitama', 'bp e4', 'bn c1']);
    expect(moves(state, 'e1')).not.toContain('e4');
    expect(moves(state, 'e1')).toContain('c1');
  });

  it('Explosion Megumin mengenai sekutu juga, lalu Megumin Beku dan harus menunggu', () => {
    let state = setup([...KINGS, 'wb c1 megumin', 'wp d3', 'bn e3', 'bp e2']);
    expect(moves(state, 'c1')).not.toContain('e3');
    state = apply(state, attack('c1', 'd2'));
    expect(at(state, 'd3')).toBeUndefined();
    expect(at(state, 'e3')).toBeUndefined();
    expect(at(state, 'e2')).toBeUndefined();
    expect(at(state, 'c1')?.frozen).toBe(true);
  });

  it('Tatsumaki kebal Tembak', () => {
    const state = setup([...KINGS, 'wb c1 tatsumaki', 'br c5 vegeta']);
    expect(actionsFor({ ...state, turn: 'b' }, 'c5').some((a) => a.kind === 'attack' && a.targets[0] === 'c1')).toBe(false);
  });

  it('Escanor: siang maks 4 petak, malam 1 petak', () => {
    let state = setup([...KINGS, 'wr a3 escanor']);
    expect(moves(state, 'a3')).toContain('a7');
    state = wait(apply(state, move('a3', 'b3')));
    expect(moves(state, 'b3')).not.toContain('b5');
    expect(moves(state, 'b3')).toContain('b4');
  });

  it('Goku bisa teleport ke sebelah sekutu, lalu harus menunggu', () => {
    let state = setup([...KINGS, 'wr a3 goku', 'wp g5']);
    expect(moves(state, 'a3')).toContain('h6');
    state = wait(apply(state, move('a3', 'h6')));
    expect(moves(state, 'h6')).not.toContain('f4');
  });

  it('Mikasa membalas penyerang sekutu sejauh lompatan Kuda', () => {
    let state = setup([...KINGS, 'wn d4 mikasa', 'wp e6', 'br e8'], { turn: 'b' });
    state = apply(state, move('e8', 'e6'));
    expect(at(state, 'e6')).toBeUndefined();
    expect(state.pieces.some((p) => p.color === 'b' && p.type === 'r')).toBe(false);
  });

  it('Judgment Chain Kurapika membuat target tidak bisa menangkap', () => {
    let state = setup([...KINGS, 'wb c1 kurapika', 'bn e3', 'wp d1']);
    state.pieces[2].tier = 2;
    state = apply(state, attack('c1', 'e3'));
    expect(at(state, 'e3')?.disarmed).toBe(true);
    expect(moves(state, 'e3')).not.toContain('d1');
  });

  it('Ratu roster memakai aturannya sendiri, bukan jurus Ratu bawaan', () => {
    const state = setup([...KINGS, 'wq d4 luffy', 'bn d8']);
    // Karet: melar 5 petak lurus untuk menangkap.
    expect(actionsFor(state, 'd4').some((a) => a.kind === 'move' && a.to === 'd8')).toBe(true);
    expect(actionsFor(state, 'd4').some((a) => a.kind === 'skill')).toBe(false);
  });

  it('Return by Death Subaru selalu membatalkan langkah pembunuhnya', () => {
    let state = setup([...KINGS, 'wq d4 subaru', 'br d8'], { turn: 'b' });
    for (let i = 0; i < 6; i++) {
      state = apply(state, move('d8', 'd4'));
      expect(at(state, 'd4')?.hero).toBe('subaru');
      expect(at(state, 'd8')?.type).toBe('r');
      state = apply(state, move(i % 2 ? 'a2' : 'a1', i % 2 ? 'a1' : 'a2'));
    }
  });

  it('Iris Kebangkitan Anos menghidupkan sekutu gugur yang dipilih', () => {
    let state = setup([...KINGS, 'wq d4 anos']);
    state.pieces[2].tier = 1;
    state.fallen = [
      { id: 90, color: 'w', type: 'r', square: 'a3', home: 'a1', hero: 'saitama', shielded: false, frozen: false, revived: false },
      { id: 91, color: 'w', type: 'n', square: 'b3', home: 'b1', hero: 'kakashi', shielded: false, frozen: false, revived: false },
    ];
    expect(actionsFor(state, 'd4').filter((a) => a.kind === 'attack').length).toBe(2);
    state = apply(state, attack('d4', 'dead:90'));
    expect(state.pieces.some((p) => p.id === 90)).toBe(true);
    expect(state.fallen.map((p) => p.id)).toEqual([91]);
  });

  it('rantai Enkidu bertahan 3 giliran musuh lalu lepas', () => {
    let state = setup([...KINGS, 'wq d4 gilgamesh', 'br d6']);
    state.pieces[2].tier = 1;
    state = apply(state, attack('d4', 'd6'));
    for (let i = 0; i < 3; i++) {
      expect(at(state, 'd6')?.chained && at(state, 'd6')?.frozen).toBe(true);
      state = wait(state);
      state = apply(state, move(i % 2 ? 'a2' : 'a1', i % 2 ? 'a1' : 'a2'));
    }
    expect(at(state, 'd6')?.frozen).toBe(false);
    expect(at(state, 'd6')?.chained).toBeUndefined();
  });

  it('Amaterasu Sasuke meninggalkan api hitam pada target sebelahnya', () => {
    let state = setup([...KINGS, 'wq d4 sasuke', 'br d6', 'bn e6']);
    state.pieces[2].tier = 1;
    state = apply(state, attack('d4', 'd6'));
    expect(at(state, 'e6')?.burnLeft).toBeTruthy();
    expect(at(state, 'e6')?.blackFire).toBe(true);
  });

  it('Full Counter Meliodas memantulkan serangan selama 3 giliran lawan', () => {
    let state = setup([...KINGS, 'wq d4 meliodas', 'br d8', 'bn f5']);
    state.pieces[2].tier = 1;
    state = apply(state, attack('d4', 'd4'));
    expect(at(state, 'd4')?.counterLeft).toBe(3);
    state = apply(state, move('d8', 'd4'));
    expect(at(state, 'd4')?.hero).toBe('meliodas');
    expect(state.pieces.some((p) => p.type === 'r')).toBe(false);
    state = apply(state, move('a1', 'a2'));
    for (let i = 0; i < 2; i++) {
      state = wait(state);
      state = apply(state, move(i ? 'a1' : 'a2', i ? 'a2' : 'a1'));
    }
    expect(at(state, 'd4')?.counterLeft).toBeUndefined();
  });

  it('Kontrak Makima membuat musuh di sebelahnya pindah pihak', () => {
    let state = setup([...KINGS, 'wq d4 makima', 'bn e5']);
    state.pieces[2].tier = 2;
    state = apply(state, attack('d4', 'e5'));
    expect(at(state, 'e5')?.color).toBe('w');
  });

  it('Kontrak Pemerintah: tangkapan pertama ke Makima membunuh Pion sekutu', () => {
    let state = setup([...KINGS, 'wq d4 makima', 'wp b2', 'br d8'], { turn: 'b' });
    state = apply(state, move('d8', 'd4'));
    expect(at(state, 'd4')?.hero).toBe('makima');
    expect(at(state, 'b2')).toBeUndefined();
  });

  it('Malevolent Shrine Sukuna membunuh musuh di 5×5, tapi bukan Raja', () => {
    let state = setup(['wk a1', 'wq d4 sukuna', 'bp f6', 'bn b2', 'bk e5']);
    state.pieces[1].tier = 2;
    state = apply(state, attack('d4', 'd4'));
    expect(at(state, 'f6')).toBeUndefined();
    expect(at(state, 'b2')).toBeUndefined();
    expect(at(state, 'e5')?.type).toBe('k');
  });

  it('permainan acak dengan susunan roster lengkap selalu sah sampai selesai', () => {
    const pawns = ROSTER.p.map((p) => p.id);
    let seed = 11;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const pick = (list: string[], n: number, shift: number) => Array.from({ length: n }, (_, i) => list[(shift + i * 3) % list.length]);
    for (let game = 0; game < 60; game++) {
      const lineup = (shift: number) => ({
        ...lineupOf({ p: '', n: '', b: '', r: '', q: 'penyihir', k: '' }),
        p: pick(pawns, 8, game + shift),
        n: pick(IDS.n, 2, game + shift),
        b: pick(IDS.b, 2, game * 2 + shift),
        r: pick(IDS.r, 2, game * 3 + shift),
        q: IDS.q[(game + shift) % IDS.q.length],
      });
      let state = newGame({ w: 'penyihir', b: 'bangkit' }, { w: lineup(0), b: lineup(5) });
      state.energy = { w: 5, b: 5 };
      while (!state.winner) {
        const actions = legalActions(state);
        expect(actions.length).toBeGreaterThan(0);
        const attacks = actions.filter((a) => a.kind === 'attack');
        const pool = attacks.length && rand() < 0.5 ? attacks : actions;
        state = apply(state, pool[Math.floor(rand() * pool.length)]);
      }
    }
  });
});
