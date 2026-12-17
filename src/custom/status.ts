// Lapisan status di atas petak: bongkahan es untuk Beku, kobaran api untuk Bakar (hitam untuk Amaterasu).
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
    else cell.append(layer('st-ice', ICE));
  }
  if (piece.burnLeft) {
    cell.classList.add('burning');
    if (piece.blackFire) cell.classList.add('blackfire');
    cell.append(layer('st-fire', FIRE));
  }
}
