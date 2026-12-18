// Lapisan status di atas petak: bongkahan es untuk Beku, kobaran api untuk Bakar (hitam untuk Amaterasu), kubah untuk Full Counter, zirah/kristal/kubah untuk Perisai.
// Gambar buatan sendiri; muncul dan bergeraknya diatur kelas petak (.frozen, .burning, .blackfire) di style.css.
import type { Piece } from './engine';

const ICE = `<svg viewBox="0 0 100 100" preserveAspectRatio="none">
  <polygon points="10,96 5,44 17,16 38,4 66,7 87,20 96,50 91,96" fill="#9fdcff" fill-opacity=".3" stroke="#eafaff" stroke-width="2.5"/>
  <polygon points="17,16 38,4 34,40 5,44" fill="#fff" fill-opacity=".34"/>
  <polygon points="66,7 87,20 96,50 70,38" fill="#5cb8f0" fill-opacity=".34"/>
  <polygon points="10,96 5,44 34,40 28,96" fill="#5cb8f0" fill-opacity=".24"/>
  <path d="M38 4 34 40 28 96M66 7 70 38 76 96M5 44 34 40 70 38 96 50" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.4"/>
  <path d="M13 36 27 17M20 40 29 28" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>
  <path d="M1 99 7 72 14 90 21 66 29 92 34 99ZM66 99 73 78 79 93 88 62 93 88 99 76 99 99Z" fill="#cdefff" stroke="#fff" stroke-width="1.5"/>
</svg>`;

/** Genjutsu: pusaran merah dengan tiga tomoe mengurung bidaknya; wajah tetap terlihat. */
const GENJUTSU = `<svg viewBox="0 0 100 100">
  <rect x="1" y="1" width="98" height="98" fill="#7a0614" fill-opacity=".3"/>
  <path d="M0 22q25-12 50 0t50 0M0 80q25 12 50 0t50 0" fill="none" stroke="#1a0206" stroke-opacity=".7" stroke-width="3"/>
  <g class="spin" fill="#14020a">
    <circle cx="50" cy="50" r="43" fill="none" stroke="#e0142c" stroke-width="3.5"/>
    <circle cx="50" cy="50" r="36" fill="none" stroke="#14020a" stroke-width="1.6"/>
    ${[0, 120, 240].map((a) => `<path transform="rotate(${a} 50 50)" stroke="#e0142c" stroke-width="1.2" d="M50 1a8 8 0 1 1-8 8c5 2 9 1 10-3 1-2 0-4-2-5z"/>`).join('')}
  </g>
</svg>`;

/** Kubah Full Counter: segi enam pantul dengan kilau, dan sisa gilirannya. */
const COUNTER = `<svg viewBox="0 0 100 100">
  <polygon points="50,3 91,26 91,74 50,97 9,74 9,26" fill="#3dffa0" fill-opacity=".16" stroke="#3dffa0" stroke-width="5" stroke-linejoin="round"/>
  <polygon points="50,12 83,31 83,69 50,88 17,69 17,31" fill="none" stroke="#eafff4" stroke-width="1.6" stroke-dasharray="14 7"/>
  <path d="M22 35 48 20M20 46 30 40" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
</svg>`;

/** Zirah tulang Reiner: helm di atas, pelat bahu di sisi, pelat dada di bawah; wajah tetap terlihat. */
const ARMOR = `<svg viewBox="0 0 100 100" stroke="#7a5a2c" stroke-width="2.5" stroke-linejoin="round">
  <rect x="2" y="2" width="96" height="96" rx="10" fill="#c9a86a" fill-opacity=".16" stroke="#e6d2ae" stroke-width="3"/>
  <g fill="#e9d8b4">
    <path d="M14 4h72l4 16-22-7-10 8-8-9-8 9-10-8-22 7z"/>
    <path d="M2 40 24 52 27 74 10 80 2 66z"/><path d="M98 40 76 52 73 74 90 80 98 66z"/>
    <path d="M12 82 46 74 46 97 18 97z"/><path d="M88 82 54 74 54 97 82 97z"/>
  </g>
  <path d="M10 52 22 60M90 52 78 60M22 86 40 82M78 86 60 82M30 10 36 15M70 10 64 15" fill="none"/>
</svg>`;

/** Kristal Hardening Eren: permata bersegi menutupi petak. */
const CRYSTAL = `<svg viewBox="0 0 100 100" stroke="#e8fbff" stroke-linejoin="round">
  <path d="M50 3 92 24 96 74 68 97H32L4 74 8 24z" fill="#7fd0f2" fill-opacity=".3" stroke-width="3"/>
  <path d="M50 3 30 22 8 24M50 3 70 22 92 24M4 74 26 66 32 97M96 74 74 66 68 97M30 22 26 66M70 22 74 66" fill="none" stroke-width="1.4" stroke-opacity=".8"/>
  <g fill="#bdeeff" fill-opacity=".75" stroke="#4aa8d8" stroke-width="1.5"><path d="M6 98 12 66 22 98zM22 98 30 78 37 98zM66 98 76 72 82 98zM82 98 90 62 96 98z"/></g>
  <path d="M20 38 40 18M18 50 26 42" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
</svg>`;

/** Perisai dari sumber lain: kubah cahaya biru keemasan. */
const WARD = `<svg viewBox="0 0 100 100" fill="none">
  <circle cx="50" cy="50" r="46" fill="#ffd97a" fill-opacity=".13" stroke="#ffd45a" stroke-width="4"/>
  <circle cx="50" cy="50" r="39" stroke="#fff3c8" stroke-width="1.5" stroke-dasharray="10 8"/>
  <path d="M18 40Q24 20 46 14" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
</svg>`;

/** Satu barisan lidah api; `h` = tinggi relatif. Warnanya dari variabel CSS agar api hitam bisa berbagi bentuk. */
const flame = (kind: string, path: string) => `<svg class="${kind}" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${path}"/></svg>`;
const FIRE =
  flame('back', 'M2 100C-2 76 10 66 8 44C20 56 20 64 24 68C22 44 40 34 38 6C56 24 52 44 62 56C66 46 64 38 70 26C80 46 76 58 82 66C86 58 90 54 92 42C104 66 100 88 96 100Z') +
  flame('mid', 'M8 100C6 84 16 78 14 62C24 70 26 78 30 80C28 62 46 54 45 34C58 50 56 62 64 72C68 66 68 60 74 52C82 68 78 76 84 80L90 66C96 80 94 92 92 100Z') +
  flame('core', 'M20 100C20 90 28 86 28 76C36 84 38 88 42 90C40 78 52 72 52 58C62 72 58 80 66 88L74 76C80 86 80 94 78 100Z');

const layer = (className: string, svg: string) => {
  const el = document.createElement('span');
  el.className = className;
  el.setAttribute('aria-hidden', 'true'); // label petak sudah menyebut statusnya
  el.innerHTML = svg; // markup buatan sendiri
  return el;
};

/** Kelas petak dan lapisan untuk status bidak di atasnya. */
export function addStatus(cell: HTMLElement, piece: Piece) {
  if (piece.frozen) {
    cell.classList.add('frozen');
    if (piece.chained) cell.classList.add('chained');
    else if (piece.illusion) {
      cell.classList.add('genjutsu');
      cell.append(layer('st-genjutsu', GENJUTSU));
    } else cell.append(layer('st-ice', ICE));
  }
  if (piece.shielded) {
    cell.classList.add('shielded');
    cell.append(layer('st-shield', piece.shieldSkin === 'reiner' ? ARMOR : piece.shieldSkin === 'eren' ? CRYSTAL : WARD));
  }
  if (piece.counterLeft) {
    cell.classList.add('countering');
    const dome = layer('st-counter', COUNTER);
    const left = document.createElement('b');
    left.textContent = String(piece.counterLeft);
    dome.append(left);
    cell.append(dome);
  }
  if (piece.burnLeft) {
    cell.classList.add('burning');
    if (piece.blackFire) cell.classList.add('blackfire');
    cell.append(layer('st-fire', FIRE));
  }
}
