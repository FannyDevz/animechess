// Bahan animasi untuk efek per karakter: bola, sinar, pusaran, shuriken, asap, aura, teks, dan getaran.
// Semua elemen ditaruh di satu lapisan di atas papan dan dihapus sendiri setelah selesai.
import type { Action, Piece, State } from '../engine';
import type { Stage } from './canvas';

export interface Point { x: number; y: number; size: number }

export interface FxContext {
  layer: HTMLElement;
  board: HTMLElement;
  before: State;
  after: State;
  action: Action;
  /** Bidak penyerang sebelum aksi, dan sesudahnya (kalau masih ada). */
  me: Piece;
  meAfter?: Piece;
  /** 0–2 = Serangan 1–3; -1 = gerak biasa. */
  power: number;
  /** Jeda awal (ms), mis. menunggu cut-in. */
  start: number;
  /** Petak tujuan atau target pertama. */
  target: string;
  /** Bidak lawan yang mati atau disingkirkan. */
  victims: Piece[];
  /** Bidak yang berpindah karena efek (bukan penyerang): [bidak lama, petak baru]. */
  shoved: [Piece, string][];
  spot(square: string): Point | null;
  /** HTML potret bidak (gambar roster), untuk bayangan dan klon. */
  art(piece: Piece): string;
  /** Kanvas efek (dibuat saat pertama dipakai) untuk animasi detail: cahaya, partikel, pusaran. */
  stage(): Stage;
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const motionOff = reduced;

/** Elemen di lapisan efek, berpusat di titik `at`, dengan ukuran `scale` × satu petak. */
export function put(ctx: FxContext, className: string, at: Point, scale = 1, html = ''): HTMLElement {
  const el = document.createElement('div');
  el.className = `fx-${className}`;
  const size = at.size * scale;
  Object.assign(el.style, { left: `${at.x - size / 2}px`, top: `${at.y - size / 2}px`, width: `${size}px`, height: `${size}px` });
  if (html) el.innerHTML = html; // hanya markup buatan sendiri
  ctx.layer.append(el);
  return el;
}

const play = (el: Element, frames: Keyframe[], ms: number, delay: number, easing = 'ease-out') =>
  el.animate(frames, { duration: ms, delay, easing, fill: 'both' });

/** Bola energi yang muncul di `from`, (opsional) terbang ke `to`, lalu meledak kecil. */
export function orb(ctx: FxContext, from: Point, to: Point | null, opt: { color: string; core?: string; scale?: number; delay?: number; travel?: number; spin?: boolean }) {
  const scale = opt.scale ?? 0.6;
  const el = put(ctx, 'orb', from, scale);
  el.style.setProperty('--c', opt.color);
  el.style.setProperty('--core', opt.core ?? '#fff');
  if (opt.spin) el.classList.add('spin');
  const delay = opt.delay ?? 0;
  const travel = opt.travel ?? 260;
  const dx = to ? to.x - from.x : 0;
  const dy = to ? to.y - from.y : 0;
  play(el, [
    { transform: 'translate(0,0) scale(0)', opacity: 0 },
    { transform: 'translate(0,0) scale(1.1)', opacity: 1, offset: 0.35 },
    { transform: 'translate(0,0) scale(1)', opacity: 1, offset: 0.55 },
    { transform: `translate(${dx}px,${dy}px) scale(1.15)`, opacity: 1, offset: 0.9 },
    { transform: `translate(${dx}px,${dy}px) scale(1.6)`, opacity: 0 },
  ], 380 + travel, delay);
  return delay + 380 * 0.55 + travel * 0.9;
}

/** Pusaran berputar (Rasengan, angin). */
export function swirl(ctx: FxContext, at: Point, opt: { color: string; scale?: number; delay?: number; ms?: number; turns?: number }) {
  const el = put(ctx, 'swirl', at, opt.scale ?? 1.2);
  el.style.setProperty('--c', opt.color);
  const turns = opt.turns ?? 2;
  play(el, [
    { transform: 'rotate(0) scale(.2)', opacity: 0 },
    { transform: `rotate(${turns * 120}deg) scale(1)`, opacity: 1, offset: 0.3 },
    { transform: `rotate(${turns * 360}deg) scale(1.3)`, opacity: 0 },
  ], opt.ms ?? 600, opt.delay ?? 0, 'linear');
}

/** Shuriken angin empat bilah yang berputar dan membesar. */
export function shuriken(ctx: FxContext, at: Point, opt: { color: string; edge?: string; scale?: number; delay?: number; ms?: number }) {
  const blade = (r: number) => `<path d="M50 50 Q ${50 + 6} ${50 - 20} 50 4 Q ${50 - 14} 30 50 50Z" transform="rotate(${r} 50 50)"/>`;
  const svg = `<svg viewBox="0 0 100 100"><g fill="var(--c)" stroke="var(--edge)" stroke-width="2">${[0, 90, 180, 270].map(blade).join('')}</g><circle cx="50" cy="50" r="12" fill="#fff"/><circle cx="50" cy="50" r="7" fill="var(--edge)"/></svg>`;
  const el = put(ctx, 'shuriken', at, opt.scale ?? 1.4, svg);
  el.style.setProperty('--c', opt.color);
  el.style.setProperty('--edge', opt.edge ?? '#7fd3ff');
  play(el, [
    { transform: 'rotate(0) scale(.1)', opacity: 0 },
    { transform: 'rotate(540deg) scale(1)', opacity: 1, offset: 0.4 },
    { transform: 'rotate(1260deg) scale(1.15)', opacity: 1, offset: 0.8 },
    { transform: 'rotate(1620deg) scale(2.2)', opacity: 0 },
  ], opt.ms ?? 900, opt.delay ?? 0, 'linear');
}

/** Cincin gelombang kejut. */
export function ring(ctx: FxContext, at: Point, opt: { color: string; scale?: number; delay?: number; ms?: number; width?: number }) {
  const el = put(ctx, 'ring2', at, opt.scale ?? 2);
  el.style.setProperty('--c', opt.color);
  el.style.borderWidth = `${opt.width ?? 4}px`;
  play(el, [{ transform: 'scale(.15)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }], opt.ms ?? 520, opt.delay ?? 0);
}

/** Percikan partikel ke segala arah. */
export function sparks(ctx: FxContext, at: Point, opt: { colors: string[]; count?: number; spread?: number; delay?: number; ms?: number; size?: number }) {
  const count = opt.count ?? 14;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const dist = at.size * (opt.spread ?? 0.9) * (0.6 + Math.random() * 0.6);
    const el = put(ctx, 'spark', at, opt.size ?? 0.12);
    el.style.background = opt.colors[i % opt.colors.length];
    play(el, [
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${Math.cos(angle) * dist}px, ${Math.sin(angle) * dist}px) scale(.2)`, opacity: 0 },
    ], (opt.ms ?? 520) * (0.8 + Math.random() * 0.4), opt.delay ?? 0, 'cubic-bezier(.1,.7,.3,1)');
  }
}

/** Ledakan bulat terang. */
export function blast(ctx: FxContext, at: Point, opt: { color: string; core?: string; scale?: number; delay?: number; ms?: number }) {
  const el = put(ctx, 'blast', at, opt.scale ?? 1.6);
  el.style.setProperty('--c', opt.color);
  el.style.setProperty('--core', opt.core ?? '#fff');
  play(el, [{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(1)', opacity: 0.9, offset: 0.4 }, { transform: 'scale(1.2)', opacity: 0 }], opt.ms ?? 560, opt.delay ?? 0);
}

/** Sinar atau lengan lurus dari `from` ke `to`. `tip` = ujung bulat (lengan chakra). */
export function beam(ctx: FxContext, from: Point, to: Point, opt: { color: string; thick?: number; delay?: number; ms?: number; tip?: boolean; retract?: boolean }) {
  const el = document.createElement('div');
  el.className = `fx-beam2${opt.tip ? ' tip' : ''}`;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const thick = from.size * (opt.thick ?? 0.18);
  Object.assign(el.style, { left: `${from.x}px`, top: `${from.y - thick / 2}px`, width: `${length}px`, height: `${thick}px`, transform: `rotate(${Math.atan2(to.y - from.y, to.x - from.x)}rad)` });
  el.style.setProperty('--c', opt.color);
  ctx.layer.append(el);
  const frames: Keyframe[] = opt.retract
    ? [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)', offset: 0.4 }, { clipPath: 'inset(0 0 0 0)', offset: 0.6 }, { clipPath: 'inset(0 100% 0 0)' }]
    : [{ clipPath: 'inset(0 100% 0 0)', opacity: 1 }, { clipPath: 'inset(0 0 0 0)', opacity: 1, offset: 0.35 }, { clipPath: 'inset(0 0 0 0)', opacity: 0 }];
  play(el, frames, opt.ms ?? 520, opt.delay ?? 0);
}

/** Kepulan asap "poof" (Kage Bunshin). */
export function smoke(ctx: FxContext, at: Point, opt: { delay?: number; scale?: number; tint?: string } = {}) {
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const el = put(ctx, 'puff', at, (opt.scale ?? 1) * (0.5 + (i % 3) * 0.12));
    if (opt.tint) el.style.background = opt.tint;
    const r = at.size * 0.35;
    play(el, [
      { transform: 'translate(0,0) scale(.3)', opacity: 0.95 },
      { transform: `translate(${Math.cos(angle) * r}px, ${Math.sin(angle) * r - r * 0.3}px) scale(1.2)`, opacity: 0 },
    ], 620, (opt.delay ?? 0) + i * 15);
  }
}

/** Bayangan potret yang memudar (klon, gerak cepat). */
export function ghost(ctx: FxContext, at: Point, html: string, opt: { delay?: number; tint?: string; ms?: number; dx?: number } = {}) {
  const el = put(ctx, 'ghost', at, 1, html);
  if (opt.tint) el.style.filter = `drop-shadow(0 0 6px ${opt.tint}) sepia(1) saturate(4) hue-rotate(-20deg)`;
  play(el, [
    { transform: 'translateX(0) scale(1)', opacity: 0.8 },
    { transform: `translateX(${opt.dx ?? 0}px) scale(1.05)`, opacity: 0 },
  ], opt.ms ?? 500, opt.delay ?? 0);
}

/** Aura api yang naik dari petak (chakra, ki). */
export function aura(ctx: FxContext, at: Point, opt: { colors: string[]; delay?: number; ms?: number; count?: number }) {
  const count = opt.count ?? 18;
  const glow = put(ctx, 'glow', at, 1.8);
  glow.style.setProperty('--c', opt.colors[0]);
  play(glow, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)', offset: 0.3 }, { opacity: 0, transform: 'scale(1.3)' }], opt.ms ?? 1000, opt.delay ?? 0);
  for (let i = 0; i < count; i++) {
    const el = put(ctx, 'flame', at, 0.22 + Math.random() * 0.15);
    el.style.background = opt.colors[i % opt.colors.length];
    const x = (Math.random() - 0.5) * at.size * 0.9;
    play(el, [
      { transform: `translate(${x}px, ${at.size * 0.3}px) scale(1)`, opacity: 0.9 },
      { transform: `translate(${x * 0.6}px, ${-at.size * (0.6 + Math.random() * 0.5)}px) scale(.2)`, opacity: 0 },
    ], (opt.ms ?? 1000) * (0.5 + Math.random() * 0.4), (opt.delay ?? 0) + Math.random() * 400, 'ease-out');
  }
}

/** Teks besar yang meletup (nama wujud, "KEBAL!"). */
export function words(ctx: FxContext, at: Point, text: string, opt: { color: string; delay?: number; scale?: number }) {
  const el = put(ctx, 'words', at, 1);
  el.textContent = text;
  el.style.setProperty('--c', opt.color);
  el.style.fontSize = `${at.size * 0.32 * (opt.scale ?? 1)}px`;
  play(el, [
    { transform: 'translateY(0) scale(.3)', opacity: 0 },
    { transform: 'translateY(-30%) scale(1.15)', opacity: 1, offset: 0.25 },
    { transform: 'translateY(-50%) scale(1)', opacity: 1, offset: 0.75 },
    { transform: 'translateY(-80%) scale(1)', opacity: 0 },
  ], 1300, opt.delay ?? 0);
}

/** Kilatan warna di seluruh papan. */
export function flash(ctx: FxContext, color: string, delay = 0, strength = 0.45) {
  const el = document.createElement('div');
  el.className = 'fx-flash';
  el.style.background = color;
  ctx.layer.append(el);
  play(el, [{ opacity: 0 }, { opacity: strength, offset: 0.22 }, { opacity: strength * 0.45, offset: 0.5 }, { opacity: 0 }], 560, delay);
}

/** Papan bergetar. */
export function shake(ctx: FxContext, strength = 7, delay = 0) {
  // Getaran meredam: dua gelombang berbeda frekuensi, makin lama makin kecil.
  const frames = Array.from({ length: 25 }, (_, i) => {
    const p = i / 24, k = strength * 0.8 * (1 - p) ** 2;
    return { transform: `translate(${Math.sin(p * Math.PI * 9) * k}px, ${Math.sin(p * Math.PI * 7) * k * 0.5}px)` };
  });
  ctx.board.animate(frames, { duration: 460, delay, easing: 'linear' });
}
