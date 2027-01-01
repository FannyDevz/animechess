// Garis dari tiap penyerang ke Raja yang terskak, digambar di atas papan.
const NS = 'http://www.w3.org/2000/svg';

export function drawCheckPath(board: HTMLElement, from: readonly string[], king: string, flipped: boolean) {
  const center = (s: string) => {
    const x = s.charCodeAt(0) - 97, y = 8 - Number(s[1]);
    return flipped ? [7.5 - x, 7.5 - y] : [x + 0.5, y + 0.5];
  };
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'check-path');
  svg.setAttribute('viewBox', '0 0 8 8');
  svg.setAttribute('aria-hidden', 'true'); // teks di panel sudah menyebutkannya
  const [kx, ky] = center(king);
  for (const square of from) {
    const [x, y] = center(square);
    const length = Math.hypot(kx - x, ky - y);
    const [dx, dy] = [(kx - x) / length, (ky - y) / length];
    // Berhenti di tepi bidak supaya wajahnya tidak tertutup.
    const [sx, sy, ex, ey] = [x + dx * 0.36, y + dy * 0.36, kx - dx * 0.36, ky - dy * 0.36];
    const head = (back: number, side: number) => `${ex - dx * back - dy * side} ${ey - dy * back + dx * side}`;
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', `M${sx} ${sy}L${ex} ${ey}M${head(0.2, 0.16)}L${ex} ${ey}L${head(0.2, -0.16)}`);
    svg.append(path.cloneNode(), path); // salinan pertama menjadi tepi gelap
  }
  board.append(svg);
}
