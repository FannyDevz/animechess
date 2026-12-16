import type { Chess } from 'chess.js';
import type { Level } from './levels';

export interface BotMove {
  from: string;
  to: string;
  promotion?: string;
}

export type Search = (fen: string, level: Level) => Promise<BotMove>;

export function parseBestMove(line: string): BotMove | null {
  const match = /^bestmove ([a-h][1-8])([a-h][1-8])([qrbn])?/.exec(line);
  if (!match) return null;
  return { from: match[1], to: match[2], promotion: match[3] };
}

export async function chooseMove(
  game: Chess,
  level: Level,
  search: Search,
  rng: () => number = Math.random,
): Promise<BotMove> {
  if (rng() < level.random) {
    const moves = game.moves({ verbose: true });
    const { from, to, promotion } = moves[Math.floor(rng() * moves.length)];
    return { from, to, promotion };
  }
  return search(game.fen(), level);
}
