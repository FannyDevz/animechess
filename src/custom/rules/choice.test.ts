import { describe, expect, it } from 'vitest';
import type { PieceType } from '../characters';
import { actionsFor, apply, attackOptions, newGame, pieceAt, type Action, type Color, type Piece, type State } from '../engine';

function setup(list: string[], energy = 50): State {
  const state = newGame();
  state.pieces = list.map((item, id) => {
    const [code, square, hero] = item.split(' ');
    const piece: Piece = { id, color: code[0] as Color, type: code[1] as PieceType, square, home: square, shielded: false, frozen: false, revived: false };
    if (hero) piece.hero = hero;
    return piece;
  });
  state.energy = { w: energy, b: energy };
  return state;
}
// Ada bidak lain supaya Naruto tidak berevolusi sebagai bidak terakhir.
const KINGS = ['wk a1', 'bk h8', 'wn b1'];
const at = (s: State, sq: string) => pieceAt(s, sq);

describe('memilih jurus saat menangkap', () => {
  it('tangkapan biasa (-1) tidak memakai energi, tidak menambah tingkat, tanpa efek', () => {
    const s = setup([...KINGS, 'wp e3 naruto', 'bp f4', 'bp g5']);
    const next = apply(s, { kind: 'move', from: 'e3', to: 'f4', tier: -1 });
    expect(next.energy.w).toBe(50);
    expect(at(next, 'f4')?.tier ?? 0).toBe(0);
    expect(at(next, 'g5')).toBeDefined(); // tanpa jurus, jadi tidak ada dorongan
  });

  it('bebas memilih Serangan 3 langsung, biayanya 10 energi dan urutan lanjut ke 1', () => {
    const s = setup([...KINGS, 'wp e3 naruto', 'bp f4', 'bp g5', 'bp e5']);
    const next = apply(s, { kind: 'move', from: 'e3', to: 'f4', tier: 2 });
    expect(next.energy.w).toBe(40);
    expect(at(next, 'f4')?.tier ?? 0).toBe(0); // tidak lanjut ke tingkat berikutnya
  });

  it('Kage Bunshin memanggil klon; serangan pertama ke Naruto mengenai klon', () => {
    const s = setup([...KINGS, 'wp e3 naruto', 'br e8']);
    const next = apply(s, { kind: 'attack', from: 'e3', targets: ['e3'], tier: 1 });
    expect(next.energy.w).toBe(44);
    const clone = next.pieces.find((p) => p.clone)!;
    expect(clone.hero).toBe('naruto');
    expect(actionsFor({ ...next, turn: 'w' }, 'e3').some((a) => a.kind === 'attack' && a.tier === 1)).toBe(false); // satu klon saja
    const after = apply(next, { kind: 'move', from: 'e8', to: 'e3' });
    expect(after.pieces.filter((p) => p.hero === 'naruto')).toHaveLength(1);
    expect(at(after, 'e3')?.color).toBe('b');
    expect(at(after, clone.square)?.hero).toBe('naruto');
    expect(after.lost.w).toBe(0);
  });

  it('klon hilang sendiri setelah 2 giliran', () => {
    let s = setup([...KINGS, 'wp e3 naruto']);
    s = apply(s, { kind: 'attack', from: 'e3', targets: ['e3'], tier: 1 });
    for (let i = 0; i < 4 && s.pieces.some((p) => p.clone); i++) {
      const king = s.pieces.find((p) => p.type === 'k' && p.color === s.turn)!;
      s = apply(s, actionsFor(s, king.square)[0]!);
    }
    expect(s.pieces.filter((p) => p.hero === 'naruto')).toHaveLength(1);
  });

  it('tanpa tier selalu memakai Serangan 1 (otomatis, gratis)', () => {
    const s = setup([...KINGS, 'wp e3 naruto', 'bp f4'], 0);
    expect(apply(s, { kind: 'move', from: 'e3', to: 'f4' }).energy.w).toBe(0);
  });

  it('ditolak: energi kurang, tier di luar jangkauan, tier pada gerak biasa', () => {
    const poor = setup([...KINGS, 'wp e3 naruto', 'bp f4'], 3);
    expect(() => apply(poor, { kind: 'move', from: 'e3', to: 'f4', tier: 2 })).toThrow();
    const s = setup([...KINGS, 'wp e3 naruto', 'bp f4']);
    expect(() => apply(s, { kind: 'move', from: 'e3', to: 'f4', tier: 3 })).toThrow();
    expect(() => apply(s, { kind: 'move', from: 'e3', to: 'e3', tier: 0 } as Action)).toThrow();
    expect(() => apply(s, { kind: 'move', from: 'e3', to: 'd3', tier: 0 })).toThrow(); // tidak menangkap
  });

  it('serangan jarak jauh bisa dipilih langsung tanpa menunggu urutan', () => {
    const s = setup([...KINGS, 'wq d4 sasuke', 'bp d7']);
    expect(actionsFor(s, 'd4').filter((a) => a.kind === 'attack').map((a) => (a as { tier?: number }).tier)).toEqual([1, 2]); // Amaterasu dan Kirin siap, Serangan 1 adalah tangkapan
    const next = apply(s, { kind: 'attack', from: 'd4', targets: ['d7'], tier: 2 }); // Kirin
    expect(at(next, 'd7')).toBeUndefined();
    expect(next.energy.w).toBe(40); // Kirin: tembus seluruh garis = 10 energi
  });

  it('attackOptions memberi biaya dan kesiapan tiap serangan', () => {
    const s = setup([...KINGS, 'wp e3 naruto'], 2);
    const info = attackOptions(s, at(s, 'e3')!);
    expect(info.map((o) => [o.cost, o.ready])).toEqual([[0, true], [6, false], [10, false]]);
  });
});
