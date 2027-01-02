// Kotak info jurus dan pasif: muncul saat mouse diam 1 detik di karakter atau bidaknya,
// saat ditahan di layar sentuh, atau saat mendapat fokus keyboard.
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
  const passive = (name: string, text: string) => `<p class="tip-passive"><b>${tr('Passive', 'Pasif')} · ${name}</b> ${text}.</p>`;
  let body: string;
  if (king) {
    body = `<ul>${skill(king.ability.name, null, `${king.ability.text}. <em>${king.ability.when}.</em>`)}</ul>
      ${king.passives.map((p) => passive(passiveName(id, false), p)).join('')}`;
  } else if (sheet) {
    body = `<ul>${sheet.attacks.map((a, i) => skill(a.name, i === 0 ? tr('auto · free', 'otomatis · gratis') : a.cost, a.text)).join('')}</ul>
      ${sheet.passives.map((p) => passive(passiveName(id, evolved), p)).join('')}
      ${sheet.evolve ? `<p class="tip-evolve">${tr('Evolves', 'Evolusi')}: ${sheet.evolve}.</p>` : ''}`;
  } else {
    const c = characterOf(type, hero);
    body = `<ul>${skill(c.skillName, c.cost, c.description)}</ul>${c.passive ? `<p class="tip-passive"><b>${tr('Passive', 'Pasif')}</b> ${c.passive}</p>` : ''}`;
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


/** Cara membuka kotak info di perangkat ini, untuk kalimat petunjuk. */
export const howToRead = (thing: string) => (matchMedia('(hover: hover)').matches
  ? tr(`Rest the mouse on ${thing} for 1 second`, `Diamkan mouse di ${thing} selama 1 detik`)
  : tr(`Hold ${thing}`, `Tahan ${thing}`));

const HOVER_MS = 1000;
const HOLD_MS = 400;
const HOLD_SLACK = 10; // jari boleh bergeser sedikit; lebih dari ini berarti menggulir

/** Pasang kotak info pada semua `selector` di dalam `root`, termasuk yang digambar ulang belakangan. */
export function bindTips(root: HTMLElement, selector: string, content: (target: HTMLElement) => string | null) {
  const targetOf = (event: Event) => (event.target as HTMLElement).closest<HTMLElement>(selector);
  const show = (target: HTMLElement | null, className = 'tip') => {
    if (!target?.isConnected) return;
    const html = content(target);
    hideTip();
    if (!html) return;
    box = document.createElement('div');
    box.className = className;
    box.setAttribute('role', 'tooltip');
    box.innerHTML = html; // dari tipFor: data roster sendiri
    (target.closest('dialog') ?? document.body).append(box); // dialog menutupi sisa halaman
    place(box, target.getBoundingClientRect());
  };
  let timer = 0;
  const release = () => clearTimeout(timer);

  // Mouse: harus diam di satu karakter selama 1 detik, supaya tidak mengganggu saat kursor sekadar lewat.
  let hovered: HTMLElement | null = null;
  root.addEventListener('pointerover', (event) => {
    const target = targetOf(event);
    if (event.pointerType === 'touch' || target === hovered) return;
    hovered = target;
    release();
    if (target) timer = window.setTimeout(() => show(target), HOVER_MS);
  });
  const leave = (event: PointerEvent | FocusEvent) => {
    // Jari diangkat: kotaknya tetap terbuka supaya bisa dibaca, ditutup oleh sentuhan berikutnya.
    if ('pointerType' in event && event.pointerType === 'touch') return;
    const target = targetOf(event);
    if (!target || target.contains(event.relatedTarget as Node | null)) return;
    if (event.type === 'pointerout') {
      hovered = null;
      release();
    }
    hideTip();
  };
  root.addEventListener('pointerout', leave);
  root.addEventListener('focusin', (event) => (event.target as HTMLElement).matches(':focus-visible') && show(targetOf(event)));
  root.addEventListener('focusout', leave);
  addEventListener('scroll', (event) => {
    if (event.target === box) return;
    release();
    hideTip();
  }, { capture: true, passive: true });

  // Layar sentuh: tahan sebentar.
  let from = { x: 0, y: 0 };
  let touching = false;
  let held = false;
  addEventListener('pointerdown', (event) => {
    release(); // klik juga membatalkan hitungan 1 detik
    held = false;
    touching = event.pointerType === 'touch';
    if (box?.contains(event.target as Node)) return; // kotak yang panjang bisa digulir
    hideTip();
    if (!touching || !event.isPrimary || !root.contains(event.target as Node)) return;
    from = { x: event.clientX, y: event.clientY };
    timer = window.setTimeout(() => {
      show(targetOf(event), 'tip held');
      held = !!box;
    }, HOLD_MS);
  }, true);
  addEventListener('pointermove', (event) => touching && Math.hypot(event.clientX - from.x, event.clientY - from.y) > HOLD_SLACK && release());
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  // Mengangkat jari sesudah menahan bukan ketukan: bidak tidak ikut terpilih atau berjalan.
  addEventListener('click', (event) => {
    if (!held || !event.detail) return;
    held = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  // Menu bawaan browser saat menahan akan membatalkan sentuhannya.
  root.addEventListener('contextmenu', (event) => touching && targetOf(event) && event.preventDefault());
}
