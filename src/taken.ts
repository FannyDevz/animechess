// Bidak yang sudah dimakan tiap pihak dan siapa yang unggul, untuk mode Normal.
import type { Chess, Color, PieceSymbol } from 'chess.js';

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export function taken(game: Chess): { by: Record<Color, PieceSymbol[]>; lead: number } {
  const by: Record<Color, PieceSymbol[]> = { w: [], b: [] };
  for (const move of game.history({ verbose: true })) if (move.captured) by[move.color].push(move.captured);
  for (const side of [by.w, by.b]) side.sort((a, b) => VALUE[a] - VALUE[b] || a.localeCompare(b));
  // Selisih dihitung dari papan, supaya Pion yang naik pangkat ikut terhitung. Positif: Putih unggul.
  const lead = game.board().flat().reduce((sum, p) => sum + (p ? VALUE[p.type] * (p.color === 'w' ? 1 : -1) : 0), 0);
  return { by, lead };
}
