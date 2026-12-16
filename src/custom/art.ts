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
  Object.entries(import.meta.glob<string>('../assets/characters/*.{png,webp,jpg}', { eager: true, query: '?url', import: 'default' })).map(
    ([file, url]) => [file.slice(file.lastIndexOf('/') + 1, file.lastIndexOf('.')), url],
  ),
);

/** Karakter tanpa bingkai, untuk tampilan besar. `shown` adalah nama gambar roster (lihat shownAs). */
export function figure(shown: string, round = false): string {
  const image = IMAGES[shown];
  if (!image) return '';
  return round
    ? `<image href="${image}" width="100" height="100" preserveAspectRatio="xMidYMin slice" style="clip-path: circle(50%)"/>`
    : `<image href="${image}" width="100" height="100" preserveAspectRatio="xMidYMax meet"/>`;
}

/** URL gambar roster, atau '' kalau tidak ada. */
export const imageOf = (shown: string) => IMAGES[shown] ?? '';

/** Gambar besar sebagai <img> (memenuhi bingkainya), untuk panggung dan galeri. */
export const poster = (shown: string, alt = '') =>
  IMAGES[shown] ? `<img src="${IMAGES[shown]}" alt="${alt}" loading="lazy" decoding="async" />` : '';

const svg = (viewBox: string, inner: string) => `<svg viewBox="${viewBox}" aria-hidden="true" focusable="false">${inner}</svg>`;

export const bust = (shown: string) => svg('-6 -4 112 104', figure(shown));

export function portrait(shown: string, color: Color): string {
  const [back, ring] = color === 'w' ? ['#fff4cc', '#ffd12e'] : ['#3a1f5c', '#ff4d6d'];
  return svg('-4 -4 108 108', `<circle cx="50" cy="50" r="50" fill="${back}" stroke="${ring}" stroke-width="7"/>` + figure(shown, true));
}

/** Tembok hasil transmutasi: pilar batu bersisi dengan urat cahaya biru, serasi dengan efek skill Raja. */
export const WALL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="2.6,21 4.4,12.8 7.3,15.6 8,21" fill="#8e867a"/><polygon points="16.3,21 17,14.9 20.3,12.2 21.7,21" fill="#4c4740"/><polygon points="5.9,21 7.7,10.5 11.3,4 12.4,13.9 10.9,21" fill="#b0a698"/><polygon points="10.9,21 12.4,13.9 11.3,4 16,9.4 18.5,21" fill="#5c564e"/><polyline points="5.9,21 7.7,10.5 11.3,4 16,9.4 18.5,21" fill="none" stroke="#e0dacc" stroke-width="0.8" stroke-linejoin="round"/><polyline points="10.9,21 12.4,13.9 11.3,4" fill="none" stroke="#3ef2ff" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/></svg>';
