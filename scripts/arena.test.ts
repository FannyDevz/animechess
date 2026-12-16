// Adu bot antar level: ARENA=1 npx vitest run scripts/arena.test.ts
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { BOT_LEVELS, chooseAction } from '../src/custom/bot';
import { advance, newGame, type Color } from '../src/custom/engine';

it.skipIf(!process.env.ARENA)('adu level', () => {
  const lines: string[] = [];
  let seed = 11;
  const rng = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const [low, high] of [[1, 2], [2, 3], [3, 4], [4, 5], [1, 5]]) {
    const score = { high: 0, low: 0, draw: 0 };
    for (let g = 0; g < 6; g++) {
      const highColor: Color = g % 2 ? 'w' : 'b';
      let state = newGame();
      while (!state.winner && state.ply < 150) {
        const id = state.turn === highColor ? high : low;
        const level = { ...BOT_LEVELS[id - 1], maxMs: Math.min(BOT_LEVELS[id - 1].maxMs, 700) };
        state = advance(state, chooseAction(state, level, rng));
      }
      score[!state.winner || state.winner === 'draw' ? 'draw' : state.winner === highColor ? 'high' : 'low']++;
    }
    lines.push(`level ${high} vs ${low}: menang ${score.high}, kalah ${score.low}, seri ${score.draw}`);
    writeFileSync('arena.txt', lines.join('\n'));
  }
}, 1_800_000);
