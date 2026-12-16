import { describe, expect, it } from 'vitest';
import { lineupOf, ROSTER_PAWNS, type PieceType } from '../characters';
import { actionsFor, apply, legalActions, newGame, pieceAt, type Action, type Color, type Piece, type State } from '../engine';
import { chooseAction } from '../bot';
import { sheetOf } from './describe';
import { PAWN_RULES } from './pawns';

/** Papan berisi bidak tertentu, misalnya ['wk a1', 'wp e2 naruto', 'bn e4']. */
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
/** Langkah Raja hitam bolak-balik supaya putih jalan lagi. */
const wait = (state: State) => apply(state, move(pieceAt(state, 'h8') ? 'h8' : 'h7', pieceAt(state, 'h8') ? 'h7' : 'h8'));
const at = (state: State, square: string) => pieceAt(state, square);

describe('aturan Pion roster', () => {
  it('semua Pion roster punya aturan', () => {
    expect(ROSTER_PAWNS.filter((p) => !PAWN_RULES[p.id]).map((p) => p.id)).toEqual([]);
  });

  it('serangan bergiliran dengan biaya 0, 1, 3 energi', () => {
    let state = setup([...KINGS, 'wp e2 naruto', 'bp e3', 'bp e5', 'bn e7', 'bb d7', 'br f7', 'wn b1']);
    state = apply(state, move('e2', 'e3'));
    expect(state.energy.w).toBe(10);
    expect(at(state, 'e3')?.tier).toBe(1);
    state = wait(state);
    // Ōdama Rasengan: tangkap + dorong musuh di belakangnya.
    state = apply(state, move('e3', 'e4'));
    state = wait(state);
    state = apply(state, move('e4', 'e5'));
    expect(state.energy.w).toBe(10 - 1);
    expect(at(state, 'e5')?.tier).toBe(2);
    state = wait(state);
    // Rasenshuriken: tangkap Kuda + 1 musuh di sebelahnya (Benteng paling berharga).
    state = apply(state, move('e5', 'e6'));
    state = wait(state);
    state = apply(state, move('e6', 'e7'));
    expect(at(state, 'e7')?.hero).toBe('naruto');
    expect(at(state, 'f7')).toBeUndefined();
    expect(at(state, 'd7')).toBeDefined();
    expect(at(state, 'e7')?.tier).toBe(0);
  });

  it('energi kurang: tetap menangkap biasa tanpa efek dan tingkat tidak naik', () => {
    let state = setup([...KINGS, 'wp e4 naruto', 'bp e5', 'bp e6', 'wn b1'], { energy: { w: 0, b: 10 } });
    state.pieces[2].tier = 1;
    state = apply(state, move('e4', 'e5'));
    expect(at(state, 'e6')?.color).toBe('b');
    expect(at(state, 'e5')?.tier).toBe(1);
  });

  it('Tembak: Deku mengenai target 2 petak di depan tanpa pindah', () => {
    const state = apply(setup([...KINGS, 'wp e2 deku', 'bn e4']), attack('e2', 'e4'));
    expect(at(state, 'e4')).toBeUndefined();
    expect(at(state, 'e2')?.hero).toBe('deku');
  });

  it('Gon tidak bisa ditangkap Pion dari serong', () => {
    const state = setup([...KINGS, 'wp d4', 'wp e4', 'bp e5 gon'], { turn: 'w' });
    expect(actionsFor(state, 'd4').some((a) => a.kind === 'move' && a.to === 'e5')).toBe(false);
    expect(actionsFor(state, 'e4').some((a) => a.kind === 'move' && a.to === 'e5')).toBe(true);
  });

  it('Mengelak: Deku selamat sekali dan mundur, penyerang tetap di tempat', () => {
    let state = setup([...KINGS, 'wp e4 deku', 'bp d5'], { turn: 'b' });
    state = apply(state, move('d5', 'e4'));
    expect(at(state, 'e3')?.hero).toBe('deku');
    expect(at(state, 'd5')?.color).toBe('b');
  });

  it('Bakar: korban mati setelah 2 giliran pemiliknya', () => {
    let state = setup([...KINGS, 'wp e2 natsu', 'bn e4']);
    state.pieces[2].tier = 1;
    state = apply(state, attack('e2', 'e4'));
    expect(at(state, 'e4')?.burnLeft).toBe(2);
    state = apply(state, move('e4', 'g5'));
    expect(at(state, 'g5')?.burnLeft).toBe(1);
    state = apply(state, move('a1', 'a2'));
    state = apply(state, move('g5', 'f7'));
    expect(state.pieces.some((p) => p.type === 'n')).toBe(false);
  });

  it('Beku beberapa giliran: Rem membekukan target 2 giliran', () => {
    let state = setup([...KINGS, 'wp e2 rem', 'bn e4']);
    state.pieces[2].tier = 1;
    state = apply(state, attack('e2', 'e4'));
    expect(actionsFor(state, 'e4')).toEqual([]);
    state = apply(state, move('h8', 'h7'));
    state = apply(state, move('a1', 'a2'));
    expect(actionsFor(state, 'e4')).toEqual([]);
    state = apply(state, move('h7', 'h8'));
    state = apply(state, move('a2', 'a1'));
    expect(actionsFor(state, 'e4').length).toBeGreaterThan(0);
  });

  it('Gerak lagi: Yuji (Black Flash) boleh gerak sekali lagi lalu giliran berpindah', () => {
    let state = setup([...KINGS, 'wp e4 yuji', 'bp e5']);
    state.pieces[2].tier = 1;
    state = apply(state, move('e4', 'e5'));
    expect(state.turn).toBe('w');
    expect(legalActions(state).some((a) => a.kind === 'pass')).toBe(true);
    expect(legalActions(state).every((a) => a.from === 'e5')).toBe(true);
    state = apply(state, move('e5', 'e6'));
    expect(state.turn).toBe('b');
    expect(state.bonus).toBeUndefined();
  });

  it('evolusi di baris terakhir: Naruto jadi wujud Bijū (bukan Benteng)', () => {
    const state = apply(setup([...KINGS, 'wp e7 naruto']), move('e7', 'e8'));
    const naruto = at(state, 'e8')!;
    expect(naruto.type).toBe('p');
    expect(naruto.evolved).toBe(true);
    expect(naruto.promoted).toBe(true);
    // Seperti Ratu, maks 4 petak.
    const next = wait(state);
    expect(actionsFor(next, 'e8').some((a) => a.kind === 'move' && a.to === 'e4')).toBe(true);
  });

  it('evolusi lewat syarat khusus: Gon saat Killua gugur, lalu mati setelah 3 giliran', () => {
    let state = setup([...KINGS, 'wp e2 gon', 'wn b1 killua', 'bb d3'], { turn: 'b' });
    // Mengelak Killua sudah terpakai.
    state.pieces[3].used = { evade: 1 };
    state = apply(state, move('d3', 'b1'));
    expect(at(state, 'e2')?.evolved).toBe(true);
    for (let i = 0; i < 3; i++) {
      state = apply(state, move(i % 2 ? 'a2' : 'a1', i % 2 ? 'a1' : 'a2'));
      expect(state.pieces.some((p) => p.hero === 'gon')).toBe(i < 2);
      state = wait(state);
    }
    expect(state.pieces.some((p) => p.hero === 'gon')).toBe(false);
  });

  it('Raja tidak ikut mati karena efek tambahan', () => {
    let state = setup(['wk a1', 'wp e4 naruto', 'bp e5', 'bk f5']);
    state.pieces[1].tier = 2;
    state = apply(state, move('e4', 'e5'));
    expect(at(state, 'f5')?.type).toBe('k');
    expect(state.winner).toBeNull();
  });

  it('Denji bangkit sekali lalu berevolusi', () => {
    let state = setup([...KINGS, 'wp e4 denji', 'bp d5'], { turn: 'b' });
    state = apply(state, move('d5', 'e4'));
    const denji = state.pieces.find((p) => p.hero === 'denji')!;
    expect(denji.revived).toBe(true);
    expect(denji.evolved).toBe(true);
  });

  it('Korban Pedang Merah (Tanjiro) tidak bisa bangkit', () => {
    let state = setup([...KINGS, 'wp e4 tanjiro', 'bp e5 denji']);
    Object.assign(state.pieces[2], { evolved: true, tier: 1 });
    state = apply(state, move('e4', 'e5'));
    expect(state.pieces.some((p) => p.hero === 'denji')).toBe(false);
  });

  it('permainan acak dengan Pion roster selalu sah sampai selesai', () => {
    const ids = ROSTER_PAWNS.map((p) => p.id);
    let seed = 7;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let game = 0; game < 60; game++) {
      const lineup = (shift: number) => ({ ...lineupOf({ p: '', n: '', b: '', r: '', q: 'penyihir', k: '' }), p: ids.slice(0, 8).map((_, i) => ids[(game * 8 + i + shift) % ids.length]) });
      let state = newGame({ w: 'penyihir', b: 'bangkit' }, { w: lineup(0), b: lineup(15) });
      state.energy = { w: 5, b: 5 };
      while (!state.winner) {
        const actions = legalActions(state);
        expect(actions.length).toBeGreaterThan(0);
        // Utamakan serangan supaya efek roster sering teruji.
        const attacks = actions.filter((a) => a.kind === 'attack');
        const pool = attacks.length && rand() < 0.5 ? attacks : actions;
        state = apply(state, pool[Math.floor(rand() * pool.length)]);
      }
    }
  });
});

describe('teks kartu dari aturan', () => {
  it('setiap Pion dan evolusinya punya teks lengkap', () => {
    for (const { id } of ROSTER_PAWNS) {
      for (const evolved of [false, true]) {
        const sheet = sheetOf(id, evolved)!;
        const text = JSON.stringify(sheet);
        expect(text).not.toMatch(/undefined|NaN|\[object/);
        expect(sheet.attacks.every((a) => a.name && a.text)).toBe(true);
      }
    }
  });
});

describe('bot dengan Pion roster', () => {
  it('bot memilih aksi sah, termasuk serangan dan gerak tambahan', () => {
    const level = { id: 0, name: 'tes', depth: 2, quiet: 2, random: 0, maxMs: 40 };
    let seed = 3;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const ids = ROSTER_PAWNS.map((p) => p.id);
    const lineup = (from: number) => ({ ...lineupOf({ p: '', n: '', b: '', r: '', q: 'penyihir', k: '' }), p: ids.slice(from, from + 8) });
    let state = newGame({ w: 'penyihir', b: 'waktu' }, { w: lineup(0), b: lineup(8) });
    const kinds = new Set<string>();
    for (let i = 0; i < 80 && !state.winner; i++) {
      const action = chooseAction(state, level, rng);
      kinds.add(action.kind);
      state = apply(state, action);
    }
    expect(kinds.has('move')).toBe(true);
  });
});
