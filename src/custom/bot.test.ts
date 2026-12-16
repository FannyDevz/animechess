import { describe, expect, it } from 'vitest';
import type { PieceType } from './characters';
import { BOT_LEVELS, chooseAction } from './bot';
import { apply, newGame, type Color, type State } from './engine';

function setup(list: string[], extra: Partial<State> = {}): State {
  const state = newGame();
  state.pieces = list.map((item, id) => {
    const [code, square] = item.split(' ');
    return { id, color: code[0] as Color, type: code[1] as PieceType, square, home: square, shielded: false, frozen: false, revived: false };
  });
  return Object.assign(state, extra);
}
const sure = (id: number) => ({ ...BOT_LEVELS[id - 1], random: 0, maxMs: 60_000 });

describe('bot custom', () => {
  it('ada 5 level', () => expect(BOT_LEVELS.map((l) => l.id)).toEqual([1, 2, 3, 4, 5]));

  it('semua level mengambil Raja kalau bisa', () => {
    const state = setup(['wk a1', 'wr h1', 'bk h5', 'bp a7']);
    for (const level of BOT_LEVELS) expect(apply(state, chooseAction(state, level, () => 0)).winner).toBe('w');
  });

  it('level Sedang menyelamatkan Rajanya dari serangan', () => {
    const state = setup(['wk a1', 'br a4', 'bk h8']);
    const next = apply(state, chooseAction(state, sure(3), () => 0));
    expect(apply(next, chooseAction(next, sure(1), () => 0)).winner).toBeNull();
  });

  it('tidak tergoda makan Ratu kalau Rajanya terancam', () => {
    const state = setup(['wk a1', 'br a4', 'wn d5', 'bq e7', 'bk h8']);
    for (const id of [3, 4, 5]) {
      const next = apply(state, chooseAction(state, sure(id), () => 0));
      expect(apply(next, chooseAction(next, sure(1), () => 0)).winner, `level ${id}`).toBeNull();
    }
  });

  it('memakai skill kalau menguntungkan', () => {
    const state = setup(['wk a1', 'wb c1', 'wp d2', 'bq f4', 'bk h8', 'bp g5'], { energy: { w: 6, b: 0 } });
    expect(chooseAction(state, sure(3), () => 0)).toEqual({ kind: 'skill', from: 'c1', targets: ['f4'] });
  });

  it('level Master menjawab dalam batas waktu', () => {
    const start = Date.now();
    const state = newGame();
    state.energy = { w: 10, b: 10 };
    expect(() => apply(state, chooseAction(state, BOT_LEVELS[4]))).not.toThrow();
    expect(Date.now() - start).toBeLessThan(7000);
  }, 20_000);
});
