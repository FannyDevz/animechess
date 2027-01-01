// Petak di antara tiap penyerang dan Raja yang terskak. Lompatan (misalnya Kuda) tidak punya petak jalur.
export function checkPath(from: readonly string[], king: string): string[] {
  return from.flatMap((square) => {
    const dx = king.charCodeAt(0) - square.charCodeAt(0), dy = Number(king[1]) - Number(square[1]);
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    if (dx && dy && Math.abs(dx) !== Math.abs(dy)) return [];
    return Array.from({ length: Math.max(steps - 1, 0) }, (_, i) =>
      String.fromCharCode(square.charCodeAt(0) + Math.sign(dx) * (i + 1)) + (Number(square[1]) + Math.sign(dy) * (i + 1)));
  });
}
