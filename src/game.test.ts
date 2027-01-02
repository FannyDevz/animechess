import { Chess } from 'chess.js';
import { describe, expect, it, vi } from 'vitest';
import { chooseMove, parseBestMove } from './bot';
import { LEVELS } from './levels';
import { statusText } from './status';

describe('level', () => {
  it('ada 5 level dan makin ke atas makin kuat', () => {
    expect(LEVELS.map((l) => l.id)).toEqual([1, 2, 3, 4, 5]);
    for (let i = 1; i < LEVELS.length; i++) {
      expect(LEVELS[i].skill).toBeGreaterThan(LEVELS[i - 1].skill);
      expect(LEVELS[i].depth).toBeGreaterThan(LEVELS[i - 1].depth);
      expect(LEVELS[i].random).toBeLessThanOrEqual(LEVELS[i - 1].random);
    }
  });
});

describe('bot', () => {
  it('membaca jawaban engine', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toEqual({ from: 'e2', to: 'e4', promotion: undefined });
    expect(parseBestMove('bestmove a7a8q')).toEqual({ from: 'a7', to: 'a8', promotion: 'q' });
    expect(parseBestMove('bestmove (none)')).toBeNull();
  });

  it('jalan asal tetap memakai langkah sah, tanpa engine', async () => {
    const game = new Chess();
    const search = vi.fn();
    const move = await chooseMove(game, LEVELS[0], search, () => 0);
    expect(() => game.move(move)).not.toThrow();
    expect(search).not.toHaveBeenCalled();
  });

  it('level Master selalu bertanya ke engine', async () => {
    const search = vi.fn().mockResolvedValue({ from: 'e2', to: 'e4' });
    await chooseMove(new Chess(), LEVELS[4], search, () => 0);
    expect(search).toHaveBeenCalledOnce();
  });
});

describe('status', () => {
  it('mengenali skakmat', () => {
    const game = new Chess();
    for (const move of ['f3', 'e5', 'g4', 'Qh4#']) game.move(move);
    expect(statusText(game, 'w')).toBe('Checkmate. Bot wins.');
    expect(statusText(game, 'b')).toBe('Checkmate. You win!');
    expect(statusText(game, 'w', 'local')).toBe('Checkmate. Black wins.');
  });

  it('dua pemain satu layar: menyebut warna yang jalan', () => {
    const game = new Chess();
    expect(statusText(game, 'w', 'local')).toBe("White's turn.");
    game.move('e4');
    expect(statusText(game, 'b', 'local')).toBe("Black's turn.");
  });
});
