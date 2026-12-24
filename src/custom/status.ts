// Lapisan status di atas petak: bongkahan es untuk Beku, kobaran api untuk Bakar (hitam untuk Amaterasu), kubah untuk Full Counter, zirah/kristal/kubah untuk Perisai.
// Gambar buatan sendiri; muncul dan bergeraknya diatur kelas petak (.frozen, .burning, .blackfire, .poisoned) di style.css.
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

// Racun: gelembung beracun yang naik dan tetesan di dasar bidak.
const VENOM_MARK =
  '<svg viewBox="0 0 100 100"><path class="drip" d="M4 100C8 88 18 92 22 84C26 94 36 86 42 92C48 80 56 96 64 88C70 82 76 94 82 86C88 92 94 90 96 100Z"/>' +
  [[20, 70, 8], [78, 66, 10], [30, 42, 5], [72, 34, 7], [52, 20, 4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('') + '</svg>';

const layer = (className: string, svg: string) => {
  const el = document.createElement('span');
  el.className = className;
  el.setAttribute('aria-hidden', 'true'); // label petak sudah menyebut statusnya
  el.innerHTML = svg; // markup buatan sendiri
  return el;
};

/** Tiga bintang yang berputar di atas kepala bidak Bingung. */
const DIZZY = `<svg viewBox="0 0 100 100"><g fill="#ffe066" stroke="#5a2a8a" stroke-width="2"><path id="s" d="M50 2l4 9 10 1-8 7 2 10-8-5-8 5 2-10-8-7 10-1z"/><use href="#s" transform="rotate(120 50 34)"/><use href="#s" transform="rotate(240 50 34)"/></g></svg>`;

/** Rantai Penghakiman yang tetap membelit: dua untai menyilang dan hati merah bergembok. */
const CHAINS = `<svg viewBox="0 0 100 100" fill="none">
  <g stroke="#20242e" stroke-width="10" stroke-linecap="round" stroke-dasharray="7 9"><path d="M6 20 94 80M94 20 6 80"/></g>
  <g stroke="#e4e9f7" stroke-width="5" stroke-linecap="round" stroke-dasharray="7 9"><path d="M6 20 94 80M94 20 6 80"/></g>
  <path d="M50 68C32 56 30 40 41 37q6-1 9 6 3-7 9-6c11 3 9 19-9 31z" fill="#d0101c" stroke="#fff" stroke-width="3"/>
</svg>`;

/** Tanda terkunci mengikuti jurus yang membekukan: nama tanda dan warnanya. */
const SKIN_BY_HERO: Record<string, string> = {
  rukia: 'ice', rem: 'ice', 'rem+': 'ice', todoroki: 'ice', 'todoroki+': 'ice',
  kurapika: 'chain', gilgamesh: 'chain',
  hisoka: 'gum', robin: 'arms', 'usopp+': 'vine', yoruichi: 'thunder', killua: 'thunder', hinata: 'points', sakura: 'rock',
  'armin+': 'steam', 'megumi+': 'shadow', 'yuji+': 'shadow', 'yuno+': 'wind', 'mob+': 'psychic',
};
export const SKIN_COLOR: Record<string, string> = {
  ice: '#8fd4ff', chain: '#c8d0e8', gum: '#ff6ab4', arms: '#ff9ac4', vine: '#4ac45a', thunder: '#ffe04a', points: '#7ab8ff',
  rock: '#c0a070', steam: '#ffd8d0', shadow: '#4a2a70', wind: '#8affc0', psychic: '#c060ff', stun: '#ffd23a',
};
export const freezeSkinOf = (piece: Piece) => SKIN_BY_HERO[piece.freezeSkin ?? ''] ?? 'stun';

const art = (body: string) => `<svg viewBox="0 0 100 100" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
/** Garis bertepi gelap supaya terbaca di petak terang maupun gelap. */
const inked = (d: string, color: string, width: number, edge = '#1a1020') =>
  `<path d="${d}" stroke="${edge}" stroke-width="${width + 3}"/><path d="${d}" stroke="${color}" stroke-width="${width}"/>`;

const BIND: Record<string, string> = {
  gum: art(inked('M4 6Q40 40 50 62Q60 40 96 6M2 92Q32 62 50 62Q68 62 98 92M14 52Q50 82 86 52', '#ff6ab4', 6)),
  arms: art(inked('M2 78Q30 46 70 62M98 40Q68 74 30 58', '#f4c49c', 9, '#7a3a22') + inked('M70 62l8-6M70 62l10 1M70 62l7 8M30 58l-8 6M30 58l-10-1M30 58l-7-8', '#f4c49c', 4, '#7a3a22') +
    '<g fill="#ff9ac4"><circle cx="18" cy="24" r="5"/><circle cx="82" cy="82" r="4"/><circle cx="76" cy="18" r="3"/></g>'),
  vine: art(inked('M6 96C10 70 40 74 34 56S70 52 62 34S86 26 94 6M96 90C82 70 58 82 56 66S20 62 8 40', '#4ac45a', 6, '#0e3a18') + '<g fill="#8ae070" stroke="#0e3a18" stroke-width="2"><path d="M34 56q-18-2-18-16q16 0 18 16zM62 34q2-18 18-18q0 16-18 18zM56 66q18 2 20 16q-16 2-20-16z"/></g>'),
  thunder: art(inked('M10 10 32 34 22 42 46 62M90 14 70 36 82 44 56 66M16 88 34 72 28 68 46 62M84 90 66 74 74 70 56 66', '#ffe04a', 4, '#5a3a00')),
  points: art('<g fill="#eaf4ff" stroke="#2a6ad0" stroke-width="3"><circle cx="50" cy="22" r="5"/><circle cx="30" cy="40" r="5"/><circle cx="70" cy="40" r="5"/><circle cx="50" cy="52" r="6"/><circle cx="24" cy="66" r="4"/><circle cx="76" cy="66" r="4"/><circle cx="40" cy="78" r="4"/><circle cx="60" cy="78" r="4"/></g><path d="M50 22 30 40 50 52 70 40ZM24 66 40 78 50 52 60 78 76 66" stroke="#7ab8ff" stroke-width="1.5"/>'),
  rock: art('<g fill="#b89868" stroke="#3a2a14" stroke-width="3"><path d="M4 98 8 66 24 60 34 78 30 98zM30 98 40 80 56 76 62 98zM62 98 66 70 82 58 96 74 94 98z"/></g>'),
  steam: art('<g fill="#fff2ee" stroke="#d06a50" stroke-width="2.5" fill-opacity=".8"><circle cx="18" cy="72" r="13"/><circle cx="30" cy="84" r="12"/><circle cx="80" cy="70" r="14"/><circle cx="68" cy="86" r="11"/><circle cx="72" cy="22" r="9"/><circle cx="24" cy="28" r="8"/></g>'),
  shadow: art('<ellipse cx="50" cy="86" rx="46" ry="12" fill="#14081e" stroke="#7a4ab0" stroke-width="2"/>' + inked('M14 86C6 62 30 60 24 40M40 88C36 70 52 72 46 58M66 88C74 70 58 68 72 52M86 86C96 60 72 58 80 36', '#2a1040', 6, '#8a5ac0')),
  wind: art(inked('M10 34Q40 14 76 28Q92 36 80 44Q68 48 70 38M6 58Q44 44 84 58Q98 66 86 72Q76 74 78 66M16 80Q44 70 66 82', '#8affc0', 4, '#0e5a3a')),
  psychic: art('<g stroke="#c060ff" stroke-width="3.5"><ellipse cx="50" cy="50" rx="46" ry="16" transform="rotate(28 50 50)"/><ellipse cx="50" cy="50" rx="46" ry="16" transform="rotate(-28 50 50)"/><ellipse cx="50" cy="80" rx="34" ry="9"/></g>'),
  stun: art('<path d="M50 4 58 18 74 10 74 28 92 28 82 42 96 52 80 58 88 74 70 72 70 92 56 80 50 96 44 80 30 92 30 72 12 74 20 58 4 52 18 42 8 28 26 28 26 10 42 18Z" stroke="#5a3a00" stroke-width="6"/><path d="M50 4 58 18 74 10 74 28 92 28 82 42 96 52 80 58 88 74 70 72 70 92 56 80 50 96 44 80 30 92 30 72 12 74 20 58 4 52 18 42 8 28 26 28 26 10 42 18Z" stroke="#ffd23a" stroke-width="3"/>'),
};

/** Kelas petak dan lapisan untuk status bidak di atasnya. */
export function addStatus(cell: HTMLElement, piece: Piece) {
  if (piece.frozen) {
    cell.classList.add('frozen');
    const skin = freezeSkinOf(piece);
    if (piece.chained || (!piece.illusion && skin === 'chain')) cell.classList.add('chained');
    else if (piece.illusion) {
      cell.classList.add('genjutsu');
      cell.append(layer('st-genjutsu', GENJUTSU));
    } else if (skin === 'ice') {
      cell.classList.add('iced');
      cell.append(layer('st-ice', ICE));
    } else cell.append(layer('st-bind', BIND[skin]));
  }
  if (piece.disarmed) cell.classList.add('disarmed');
  // Judgment Chain: rantai menyilang di atas bidak.
  if (piece.sealed) cell.append(layer('st-sealed', CHAINS));
  if (piece.confused) {
    cell.classList.add('confused');
    cell.append(layer('st-dizzy', DIZZY));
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
  if (piece.escapeLeft) {
    const badge = layer('st-escape', '💨');
    const left = document.createElement('b');
    left.textContent = String(piece.escapeLeft);
    badge.append(left);
    cell.append(badge);
  }
  if (piece.burnLeft && piece.venom) {
    cell.classList.add('poisoned');
    cell.append(layer('st-venom', VENOM_MARK));
  } else if (piece.burnLeft) {
    cell.classList.add('burning');
    if (piece.blackFire) cell.classList.add('blackfire');
    cell.append(layer('st-fire', FIRE));
  }
}
