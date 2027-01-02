// "Cut-in" ala manga: panel berisi potret, label, nama jurus, dan nama karakter saat jurus pamungkas dipakai.
import { FLAG } from '../confirm';
import { toEnglish, tr } from '../i18n';
import { HERO_COLOR, lookKey, poster } from './art';
import { characterOf, type Hero, type PieceType } from './characters';

/** `tag`: label untuk Skill Raja; pita dengan `tag` ditahan lebih lama dan bergaris emas. `who` = nama karakter. */
/** Lama pita tampil (sama dengan durasi CSS .cutin dan .cutin-king); efek jurus menunggu selama ini. */
export const cutInMs = (tag?: string) => (tag ? 1900 : 1300);

export function cutIn(type: PieceType, hero: Hero, color: 'w' | 'b', shown = '', title?: string, tag?: string, who = '') {
  document.querySelector('.cutin')?.remove();
  const el = document.createElement('div');
  el.className = `cutin ${color === 'w' ? 'from-left' : 'from-right'}`;
  el.style.setProperty('--hero', HERO_COLOR[lookKey(type, hero)]);
  el.setAttribute('aria-hidden', 'true'); // riwayat sudah mencatat jurusnya
  const name = document.createElement('strong');
  name.textContent = toEnglish(title ?? characterOf(type, hero).skillName);
  if (name.textContent.length > 14) name.classList.add('long'); // judul panjang mengecil supaya muat di pita
  el.innerHTML = `<div class="band"><div class="band-art">${poster(shown)}</div><div class="band-text"></div></div>`; // gambar roster sendiri
  const label = document.createElement('small');
  label.className = 'band-tag';
  label.textContent = tag ?? tr('Ultimate', 'Jurus Pamungkas');
  const owner = document.createElement('span');
  owner.className = 'band-who';
  owner.textContent = who;
  el.querySelector('.band-text')!.append(label, name, owner);
  if (tag) el.classList.add('cutin-king');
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
  glyph.innerHTML = tone === 'draw' ? '⚖' : tone === 'resign' ? FLAG : '♚';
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
