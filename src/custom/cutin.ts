// "Cut-in" ala anime: pita miring berisi karakter dan nama jurus saat jurus dipakai.
import { toEnglish } from '../i18n';
import { bust, HERO_COLOR, lookKey } from './art';
import { characterOf, type Hero, type PieceType } from './characters';

/** `tag`: label kecil di pita (mis. "♚ Skill Raja"); pita dengan label ditahan lebih lama dan berbingkai emas. */
/** Lama pita tampil (sama dengan durasi CSS .cutin dan .cutin-king); efek jurus menunggu selama ini. */
export const cutInMs = (tag?: string) => (tag ? 1900 : 1300);

export function cutIn(type: PieceType, hero: Hero, color: 'w' | 'b', shown = '', title?: string, tag?: string) {
  document.querySelector('.cutin')?.remove();
  const el = document.createElement('div');
  el.className = `cutin ${color === 'w' ? 'from-left' : 'from-right'}`;
  el.style.setProperty('--hero', HERO_COLOR[lookKey(type, hero)]);
  el.setAttribute('aria-hidden', 'true'); // riwayat sudah mencatat jurusnya
  const name = document.createElement('strong');
  name.textContent = toEnglish(title ?? characterOf(type, hero).skillName);
  if (name.textContent.length > 14) name.classList.add('long'); // judul panjang mengecil supaya muat di pita
  el.innerHTML = `<div class="band">${bust(shown)}</div>`; // SVG buatan sendiri
  el.firstElementChild!.append(name);
  if (tag) {
    el.classList.add('cutin-king');
    const label = document.createElement('small');
    label.className = 'band-tag';
    label.textContent = tag;
    el.firstElementChild!.append(label);
  }
  el.addEventListener('animationend', (event) => event.target === el && el.remove());
  document.body.append(el);
}

const TONE = { check: '#ff4d6d', mate: '#ffd12e', draw: '#7aa2ff', resign: '#b9a7ff' } as const;

/** Pita besar untuk kejadian papan: skak, skakmat, seri, atau menyerah. */
export function banner(tone: keyof typeof TONE, title: string, sub: string, side: 'w' | 'b' = 'w') {
  document.querySelector('.cutin')?.remove();
  const el = document.createElement('div');
  el.className = `cutin banner banner-${tone} ${side === 'w' ? 'from-left' : 'from-right'}`;
  el.style.setProperty('--hero', TONE[tone]);
  if (tone !== 'check') el.style.animationDuration = '2.6s'; // kejadian akhir permainan ditahan lebih lama
  el.setAttribute('aria-hidden', 'true'); // status di panel sudah membacakannya
  const glyph = document.createElement('span');
  glyph.className = 'banner-glyph';
  glyph.textContent = tone === 'draw' ? '⚖' : tone === 'resign' ? '🏳' : '♚';
  const text = document.createElement('div');
  text.className = 'banner-text';
  const strong = document.createElement('strong');
  strong.textContent = title;
  const small = document.createElement('small');
  small.textContent = sub;
  text.append(strong, small);
  const band = document.createElement('div');
  band.className = 'band';
  band.append(glyph, text);
  el.append(band);
  el.addEventListener('animationend', (event) => event.target === el && el.remove());
  document.body.append(el);
}
