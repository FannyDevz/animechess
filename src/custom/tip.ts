// Kotak info yang muncul saat karakter disorot (kursor atau fokus keyboard): jurus dan pasifnya.
// Di layar sentuh tidak dipakai: di sana mengetuk bidak sudah menampilkan kartunya.
import { tr } from '../i18n';
import { characterOf, shownAs, type Hero, type PieceType } from './characters';
import { rarityTag } from './rarity';
import { kingSheetOf, passiveName, sheetOf } from './rules/describe';

export interface TipSubject {
  type: PieceType;
  /** Jurus Ratu tim ini; dipakai untuk bidak tanpa karakter roster. */
  hero: Hero;
  /** Id karakter roster ('' = bawaan). */
  id: string;
  evolved?: boolean;
  /** Keterangan keadaan saat ini (beku, terbakar, dan sebagainya). */
  notes?: string[];
}

/** Isi kotak info. Semua teks berasal dari data aturan sendiri. */
export function tipFor({ type, hero, id, evolved = false, notes = [] }: TipSubject): string {
  const shown = shownAs(type, hero, id, evolved);
  const sheet = id ? sheetOf(id, evolved) : null;
  const king = id && type === 'k' ? kingSheetOf(id) : null;
  const skill = (name: string, cost: number | string | null, text: string) =>
    `<li><span><b>${name}</b>${cost === null ? '' : `<i>${typeof cost === 'number' ? `${cost} ${tr('energy', 'energi')}` : cost}</i>`}</span>${text}</li>`;
  const passive = (name: string, text: string) => `<p><b>${tr('Passive', 'Pasif')} — ${name}:</b> ${text}.</p>`;
  let body: string;
  if (king) {
    body = `<ul>${skill(king.ability.name, null, `${king.ability.text}. <em>${king.ability.when}.</em>`)}</ul>
      ${king.passives.map((p) => passive(passiveName(id, false), p)).join('')}`;
  } else if (sheet) {
    body = `<ul>${sheet.attacks.map((a, i) => skill(a.name, i === 0 ? tr('auto · free', 'otomatis · gratis') : a.cost, a.text)).join('')}</ul>
      ${sheet.passives.map((p) => passive(passiveName(id, evolved), p)).join('')}
      ${sheet.evolve ? `<p>${tr('Evolves', 'Evolusi')}: ${sheet.evolve}.</p>` : ''}`;
  } else {
    const c = characterOf(type, hero);
    body = `<ul>${skill(c.skillName, c.cost, c.description)}</ul>${c.passive ? `<p><b>${tr('Passive', 'Pasif')}:</b> ${c.passive}</p>` : ''}`;
  }
  return `<header><strong>${shown.name}</strong>${rarityTag(id)}<small>${shown.anime}</small></header>${body}
    ${notes.length ? `<p class="tip-note">${notes.join(' ')}</p>` : ''}`;
}

let box: HTMLElement | null = null;

export function hideTip() {
  box?.remove();
  box = null;
}

/** Di samping sasaran (kanan, kalau tidak muat kiri); di layar sempit di atas atau di bawahnya. */
function place(el: HTMLElement, at: DOMRect) {
  const gap = 10;
  const { offsetWidth: w, offsetHeight: h } = el;
  const clampX = (x: number) => Math.max(8, Math.min(x, innerWidth - w - 8));
  const clampY = (y: number) => Math.max(8, Math.min(y, innerHeight - h - 8));
  let x = at.right + gap;
  let y = clampY(at.top);
  if (x + w > innerWidth - 8) x = at.left - gap - w;
  if (x < 8) {
    x = clampX(at.left);
    y = clampY(at.bottom + gap + h < innerHeight ? at.bottom + gap : at.top - gap - h);
  }
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
}

/** Pasang kotak info pada semua `selector` di dalam `root`, termasuk yang digambar ulang belakangan. */
export function bindTips(root: HTMLElement, selector: string, content: (target: HTMLElement) => string | null) {
  const show = (event: Event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>(selector);
    if (!target) return;
    const html = content(target);
    hideTip();
    if (!html) return;
    box = document.createElement('div');
    box.className = 'tip';
    box.setAttribute('role', 'tooltip');
    box.innerHTML = html; // dari tipFor: data roster sendiri
    document.body.append(box);
    place(box, target.getBoundingClientRect());
  };
  const leave = (event: PointerEvent | FocusEvent) => {
    const target = (event.target as HTMLElement).closest(selector);
    if (target && !target.contains(event.relatedTarget as Node | null)) hideTip();
  };
  root.addEventListener('pointerover', (event) => event.pointerType !== 'touch' && show(event));
  root.addEventListener('focusin', (event) => (event.target as HTMLElement).matches(':focus-visible') && show(event));
  root.addEventListener('pointerout', leave);
  root.addEventListener('focusout', leave);
  root.addEventListener('pointerdown', hideTip);
  addEventListener('scroll', hideTip, { capture: true, passive: true });
}
