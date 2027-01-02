// Gambar karakter anime dari src/assets/characters/, dibingkai sebagai potret atau ditampilkan besar.
import type { Hero, PieceType } from './characters';
import type { Color } from './engine';

/** Warna khas tiap jenis bidak (dan tiap jurus Ratu), dipakai di panggung, kartu, dan cut-in. */
export const HERO_COLOR: Record<Exclude<PieceType, 'q'> | Hero, string> = {
  p: '#3ddcb0', n: '#8be05a', b: '#c79bff', r: '#b9c4dc', k: '#ff8a66', penyihir: '#9d8cff', bangkit: '#ffa62b', waktu: '#56dcff',
};

export const lookKey = (type: PieceType, hero: Hero) => (type === 'q' ? hero : type);

// Nama file (tanpa ekstensi) → URL gambar.
const IMAGES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../assets/characters/*.{png,webp,jpg,svg}', { eager: true, query: '?url', import: 'default' })).map(
    ([file, url]) => [file.slice(file.lastIndexOf('/') + 1, file.lastIndexOf('.')), url],
  ),
);

/** Karakter tanpa bingkai, untuk tampilan besar. `shown` adalah nama gambar roster (lihat shownAs). */
export function figure(shown: string, round = false): string {
  const image = IMAGES[shown];
  if (!image) return '';
  return round
    ? `<image href="${image}" width="100" height="100" preserveAspectRatio="xMidYMin slice" style="clip-path: circle(50px at 50px 50px)"/>`
    : `<image href="${image}" width="100" height="100" preserveAspectRatio="xMidYMax meet"/>`;
}

/** URL gambar roster, atau '' kalau tidak ada. */
export const imageOf = (shown: string) => IMAGES[shown] ?? '';

/** Gambar besar sebagai <img> (memenuhi bingkainya), untuk panggung dan galeri. */
export const poster = (shown: string, alt = '') =>
  IMAGES[shown] ? `<img src="${IMAGES[shown]}" alt="${alt}" loading="lazy" decoding="async" />` : '';

const svg = (viewBox: string, inner: string) => `<svg viewBox="${viewBox}" aria-hidden="true" focusable="false">${inner}</svg>`;

export function portrait(shown: string, color: Color): string {
  // Bingkai gading untuk Putih dan tinta untuk Hitam, dengan garis tepi supaya terlihat di kedua warna petak.
  const [ring, edge] = color === 'w' ? ['#fffaf2', '#3a1d86'] : ['#0d041e', '#c9aef0'];
  const circle = 'cx="50" cy="50" r="50"';
  return svg('-7 -7 114 114', `<circle ${circle} fill="${edge}" stroke="${edge}" stroke-width="13"/><circle ${circle} fill="${ring}" stroke="${ring}" stroke-width="8"/>` + figure(shown, true));
}

/** Tembok hasil transmutasi: pilar batu bersisi dengan urat cahaya biru, serasi dengan efek skill Raja. */
export const WALL_SVG = '<svg viewBox="0 0 48 48" aria-hidden="true"><ellipse cx="24" cy="43" rx="22" ry="4.5" fill="#000" opacity=".28"/><polygon points="9,42 8,22 13,13 18,20 19,42" fill="#6f675c"/><polygon points="13,13 18,20 19,42 14,42 13,24" fill="#57514a"/><polygon points="9,42 8,22 13,13 13,24 14,42" fill="#8d8474"/><polygon points="30,42 29,21 35,10 40,19 39,42" fill="#6f675c"/><polygon points="35,10 40,19 39,42 34,42 34,22" fill="#4f4942"/><polygon points="30,42 29,21 35,10 34,22 34,42" fill="#958b7a"/><polygon points="15,43 16,17 24,3 32,15 33,43" fill="#8a8172"/><polygon points="15,43 16,17 24,3 23,19 21,43" fill="#b9af9c"/><polygon points="24,3 32,15 33,43 27,43 27,19 23,19" fill="#655e54"/><polygon points="16,17 24,3 23,19" fill="#d6ccb8"/><polygon points="24,3 32,15 27,19 23,19" fill="#a09684"/><polyline points="16,30 21,28 27,31 33,28" fill="none" stroke="#4a443d" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/><polyline points="17,37 22,39" fill="none" stroke="#4a443d" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round"/><polygon points="2,44 5,35 11,33 15,39 14,44" fill="#a89e8c"/><polygon points="11,33 15,39 14,44 9,44" fill="#6b645a"/><polygon points="33,44 35,37 41,34 46,40 45,44" fill="#958b7a"/><polygon points="41,34 46,40 45,44 39,44" fill="#59534b"/><polygon points="18,45 21,40 27,39 30,45" fill="#c2b8a4"/><polyline points="24,4 23,19 26,25 22,33 25,43" fill="none" stroke="#3ef2ff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><polyline points="26,25 31,27" fill="none" stroke="#3ef2ff" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/><polyline points="22,33 17,35" fill="none" stroke="#3ef2ff" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/><polyline points="24,4 23,19 26,25" fill="none" stroke="#eaffff" stroke-width=".6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
