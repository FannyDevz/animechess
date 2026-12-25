// Lapisan detail di atas efek jurus Kuda, Gajah, Benteng, Ratu, dan Raja: ancang-ancang di pelempar, aksen di saat kena,
// dan sisa-sisa sesudahnya, dengan motif khas tiap karakter. Tidak mengubah waktu kena maupun waktu gerak.
import { bladeLine, clamp, ease, glow, lerp, rgba, rng, sealCircle, type Stage } from './canvas';
import type { FxContext, Point } from './kit';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** Bentuk satu butir partikel. */
export type Shape =
  | 'bolt' | 'ember' | 'star' | 'shard' | 'leaf' | 'feather' | 'petal' | 'slash' | 'smoke'
  | 'bubble' | 'drop' | 'card' | 'rune' | 'glint' | 'tick' | 'butterfly' | 'tile' | 'streak';

export interface Theme {
  shape: Shape;
  colors: [string, string];
  /** Warna pijar di lantai setelah kena. */
  ground: string;
  /** Lingkaran sihir di bawah pelempar. */
  seal?: boolean;
  /** Butir jatuh melayang (bulu, kelopak) alih-alih naik. */
  falls?: boolean;
  /** Jejak lompatan L dari pelempar ke sasaran (para Kuda). */
  hoof?: true;
}

export const THEMES: Record<string, Theme> = {
  // Kuda
  levi: { shape: 'slash', colors: ['#bfe8d0', '#ffffff'], ground: '#2f8a68', hoof: true },
  killua: { shape: 'bolt', colors: ['#9ad8ff', '#ffffff'], ground: '#3a6ae0', hoof: true },
  zoro: { shape: 'leaf', colors: ['#4ade80', '#eafff0'], ground: '#0f7a3a', falls: true, hoof: true },
  mikasa: { shape: 'streak', colors: ['#ff5a6a', '#ffe8ea'], ground: '#b01830', hoof: true },
  minato: { shape: 'glint', colors: ['#ffe066', '#ffffff'], ground: '#d8a800', seal: true, hoof: true },
  sanji: { shape: 'ember', colors: ['#ff6a1a', '#fff0b0'], ground: '#d01a00', hoof: true },
  yoruichi: { shape: 'bolt', colors: ['#ffd23a', '#fffbe8'], ground: '#7a3ab0', hoof: true },
  toji: { shape: 'shard', colors: ['#c8d0e0', '#ffffff'], ground: '#4a5068', falls: true, hoof: true },
  hisoka: { shape: 'card', colors: ['#ff6ab4', '#ffffff'], ground: '#c02a8a', falls: true, hoof: true },
  shinobu: { shape: 'butterfly', colors: ['#c58bff', '#f0e0ff'], ground: '#7a2ac0', falls: true, hoof: true },
  // Gajah
  frieren: { shape: 'rune', colors: ['#cfe0ff', '#ffffff'], ground: '#4f7dff', seal: true },
  rukia: { shape: 'glint', colors: ['#bfe9ff', '#ffffff'], ground: '#4d9cff', falls: true },
  megumin: { shape: 'ember', colors: ['#ff5a2a', '#ffe0a0'], ground: '#d01a00', seal: true },
  itachi: { shape: 'feather', colors: ['#2a2a34', '#d0102a'], ground: '#a0001a', falls: true },
  kakashi: { shape: 'bolt', colors: ['#8fdcff', '#ffffff'], ground: '#3a7ad0' },
  mustang: { shape: 'ember', colors: ['#ff8a1a', '#fff0b0'], ground: '#d01a00', seal: true },
  tatsumaki: { shape: 'bubble', colors: ['#4dffb0', '#d0ffe8'], ground: '#1a9a60' },
  kurapika: { shape: 'glint', colors: ['#e4e9f7', '#ff5a6a'], ground: '#b00020' },
  robin: { shape: 'petal', colors: ['#ff9ac4', '#ffe0ee'], ground: '#c0407a', falls: true },
  // Benteng
  saitama: { shape: 'streak', colors: ['#ffffff', '#ffe066'], ground: '#ffd23a' },
  goku: { shape: 'bolt', colors: ['#8fdcff', '#ffffff'], ground: '#2f8dff' },
  eren: { shape: 'bolt', colors: ['#ffd23a', '#fff4c0'], ground: '#ff8a1a' },
  vegeta: { shape: 'bolt', colors: ['#c58bff', '#e8f4ff'], ground: '#7a3dff' },
  allmight: { shape: 'star', colors: ['#ffd23a', '#ffffff'], ground: '#ffb000' },
  whitebeard: { shape: 'bubble', colors: ['#e8f6ff', '#7fb6ff'], ground: '#4d9cff' },
  kenpachi: { shape: 'slash', colors: ['#ffe066', '#ffffff'], ground: '#d8a800' },
  escanor: { shape: 'ember', colors: ['#ffb020', '#fff0b8'], ground: '#ff6a00' },
  reiner: { shape: 'shard', colors: ['#d8c28a', '#f4ead0'], ground: '#a8875a' },
  guy: { shape: 'leaf', colors: ['#5fd068', '#c8f4a0'], ground: '#ff3a2a' },
  // Ratu
  sasuke: { shape: 'bolt', colors: ['#9ab8ff', '#e8ecff'], ground: '#5a3ae0' },
  sukuna: { shape: 'slash', colors: ['#ff3a4a', '#ffd0d4'], ground: '#a0001a', seal: true },
  madara: { shape: 'ember', colors: ['#4a8cff', '#cfe0ff'], ground: '#2040d0' },
  subaru: { shape: 'smoke', colors: ['#7a3ab0', '#2a1040'], ground: '#4a1a80' },
  luffy: { shape: 'smoke', colors: ['#ffd8e0', '#ffffff'], ground: '#ff5a5a' },
  meliodas: { shape: 'ember', colors: ['#a040ff', '#1a0030'], ground: '#5a10a0' },
  anos: { shape: 'rune', colors: ['#c060ff', '#ffd0ff'], ground: '#6a00c0', seal: true },
  makima: { shape: 'drop', colors: ['#ff4a6a', '#ffc0cc'], ground: '#b00030', falls: true },
  erza: { shape: 'feather', colors: ['#ffd0e0', '#ffffff'], ground: '#ff4a7a', falls: true },
  gilgamesh: { shape: 'glint', colors: ['#ffd23a', '#fff8d0'], ground: '#e0a000', seal: true },
  // Raja
  lelouch: { shape: 'feather', colors: ['#ff4a6a', '#3a1030'], ground: '#c0103a', seal: true, falls: true },
  edward: { shape: 'bolt', colors: ['#7ff0ff', '#ffffff'], ground: '#20b8d0', seal: true },
  yumeko: { shape: 'card', colors: ['#ffffff', '#ff3a5a'], ground: '#c01040', falls: true },
  johan: { shape: 'smoke', colors: ['#5a5a70', '#14141c'], ground: '#20202c' },
  light: { shape: 'feather', colors: ['#2a2a34', '#8a8aa0'], ground: '#501018', falls: true },
  aizen: { shape: 'butterfly', colors: ['#b0a0ff', '#ffffff'], ground: '#6a50d0' },
  dio: { shape: 'tick', colors: ['#ffd23a', '#fff4c0'], ground: '#b08000', seal: true },
  ainz: { shape: 'rune', colors: ['#80ffb0', '#c080ff'], ground: '#306a50', seal: true },
  rimuru: { shape: 'drop', colors: ['#6ad8ff', '#e0f8ff'], ground: '#1a90d0' },
  ayanokoji: { shape: 'tile', colors: ['#ffffff', '#9a9ab0'], ground: '#60607a' },
};

/** Gambar satu butir di titik asal, ukuran `s`; `a` = arah/putaran. */
function mote(g: G, shape: Shape, s: number, a: number, colors: [string, string], seed: number) {
  const [main, light] = colors;
  g.rotate(a);
  g.fillStyle = main;
  g.strokeStyle = main;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const poly = (pts: number[], close = true) => {
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i] * s, pts[i + 1] * s);
    if (close) g.closePath();
  };
  switch (shape) {
    case 'bolt':
      for (const [w, c] of [[0.42, main], [0.16, light]] as const) {
        g.strokeStyle = c;
        g.lineWidth = w * s;
        poly([-1.6, 0, -0.6, -0.55, -0.1, 0.35, 0.7, -0.3, 1.6, 0.1], false);
        g.stroke();
      }
      break;
    case 'ember':
      glow(g, 0, 0, s * 1.6, main, g.globalAlpha);
      g.fillStyle = light;
      poly([0, -1, 0.35, 0, 0, 0.5, -0.35, 0]);
      g.fill();
      break;
    case 'star':
      poly(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.42 : 1, t = (i / 10) * TAU; return [Math.cos(t) * r, Math.sin(t) * r]; }).flat());
      g.fill();
      g.strokeStyle = light;
      g.lineWidth = s * 0.14;
      g.stroke();
      break;
    case 'shard':
      poly([-0.8, -0.3, 0.2, -0.9, 0.9, 0.1, 0.1, 0.7]);
      g.fill();
      g.strokeStyle = light;
      g.lineWidth = s * 0.16;
      g.stroke();
      break;
    case 'leaf':
    case 'petal':
      g.beginPath();
      g.moveTo(-s, 0);
      g.quadraticCurveTo(0, -s * 0.75, s, 0);
      g.quadraticCurveTo(0, s * 0.75, -s, 0);
      g.fill();
      g.strokeStyle = light;
      g.lineWidth = s * 0.12;
      poly([-0.8, 0, 0.8, 0], false);
      g.stroke();
      break;
    case 'feather':
      g.beginPath();
      g.moveTo(-s * 1.3, 0);
      g.quadraticCurveTo(-s * 0.1, -s * 0.7, s * 1.3, -s * 0.1);
      g.quadraticCurveTo(0, s * 0.35, -s * 1.3, 0);
      g.fill();
      g.strokeStyle = light;
      g.lineWidth = s * 0.1;
      poly([-1.6, 0.05, 1.1, -0.1], false);
      g.stroke();
      for (let i = -2; i <= 2; i++) { poly([i * 0.35, -0.02, i * 0.35 + 0.3, -0.34], false); g.stroke(); }
      break;
    case 'slash':
      bladeLine(g, -s * 2.2, 0, s * 2.2, 0, 1, g.globalAlpha, { color: main, core: light, width: s * 0.7 });
      break;
    case 'smoke': {
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, s * 1.8);
      grad.addColorStop(0, rgba(seed % 2 ? main : light, 0.75));
      grad.addColorStop(1, rgba(main, 0));
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, s * 1.8, 0, TAU);
      g.fill();
      break;
    }
    case 'bubble':
      g.lineWidth = s * 0.18;
      g.beginPath();
      g.arc(0, 0, s, 0, TAU);
      g.stroke();
      g.fillStyle = light;
      g.beginPath();
      g.arc(-s * 0.35, -s * 0.35, s * 0.2, 0, TAU);
      g.fill();
      break;
    case 'drop':
      g.beginPath();
      g.moveTo(0, -s * 1.2);
      g.quadraticCurveTo(s * 0.85, s * 0.2, 0, s * 0.8);
      g.quadraticCurveTo(-s * 0.85, s * 0.2, 0, -s * 1.2);
      g.fill();
      g.fillStyle = light;
      g.beginPath();
      g.arc(-s * 0.2, s * 0.25, s * 0.18, 0, TAU);
      g.fill();
      break;
    case 'card':
      g.fillStyle = main;
      g.fillRect(-s * 0.65, -s, s * 1.3, s * 2);
      g.strokeStyle = '#1a1018';
      g.lineWidth = s * 0.12;
      g.strokeRect(-s * 0.65, -s, s * 1.3, s * 2);
      g.fillStyle = seed % 2 ? light : '#1a1018';
      poly([0, -0.45, 0.35, 0, 0, 0.45, -0.35, 0]);
      g.fill();
      break;
    case 'rune':
      g.lineWidth = s * 0.2;
      g.beginPath();
      g.arc(0, 0, s, 0, TAU);
      g.stroke();
      g.strokeStyle = light;
      poly(seed % 3 === 0 ? [0, -0.7, 0.6, 0.45, -0.6, 0.45] : seed % 3 === 1 ? [-0.55, -0.55, 0.55, 0.55, -0.55, 0.55, 0.55, -0.55] : [0, -0.75, 0, 0.75, 0.5, 0.2, -0.5, -0.2]);
      g.stroke();
      break;
    case 'glint':
      glow(g, 0, 0, s * 1.3, main, g.globalAlpha * 0.8);
      g.fillStyle = light;
      poly([0, -1.7, 0.2, -0.2, 1.7, 0, 0.2, 0.2, 0, 1.7, -0.2, 0.2, -1.7, 0, -0.2, -0.2]);
      g.fill();
      break;
    case 'tick':
      g.lineWidth = s * 0.3;
      poly([0, -1.2, 0, -0.4], false);
      g.stroke();
      g.strokeStyle = light;
      g.lineWidth = s * 0.15;
      g.beginPath();
      g.arc(0, 0, s * 1.2, -1.9, -1.2);
      g.stroke();
      break;
    case 'butterfly': {
      const flap = 0.35 + 0.65 * Math.abs(Math.sin(a * 9 + seed));
      for (const m of [-1, 1]) {
        g.beginPath();
        g.ellipse(m * s * 0.55 * flap, -s * 0.25, s * 0.6 * flap, s * 0.55, m * 0.5, 0, TAU);
        g.ellipse(m * s * 0.4 * flap, s * 0.45, s * 0.4 * flap, s * 0.35, -m * 0.5, 0, TAU);
        g.fill();
      }
      g.strokeStyle = light;
      g.lineWidth = s * 0.14;
      poly([0, -0.7, 0, 0.7], false);
      g.stroke();
      break;
    }
    case 'tile':
      g.fillStyle = seed % 2 ? main : light;
      g.fillRect(-s * 0.6, -s * 0.6, s * 1.2, s * 1.2);
      break;
    case 'streak':
      bladeLine(g, -s * 2.4, 0, s * 1.2, 0, 1, g.globalAlpha, { color: main, core: light, width: s * 0.4 });
      break;
  }
}

/** Ancang-ancang: butir tersedot ke pelempar, dengan cincin di lantai. */
function gather(st: Stage, at: number, dur: number, c: Point, t: Theme, big: number) {
  const S = c.size;
  st.act(at, dur, (g, p) => {
    if (t.seal) sealCircle(g, c.x, c.y + S * 0.35, S * (0.55 + 0.25 * big) * ease.out(clamp(p * 2)), p * dur, t.ground, 1 - ease.in(clamp((p - 0.6) / 0.4)));
    g.globalCompositeOperation = 'source-over';
    const rand = rng(31);
    for (let i = 0; i < 10 + big * 6; i++) {
      const a = rand() * TAU, k = clamp(p * 1.35 - rand() * 0.35), d = S * (1.2 + rand() * 0.6) * (1 - ease.in(k));
      if (k <= 0 || k >= 1) continue;
      g.save();
      g.globalAlpha = ease.pulse(k, 0.25, 0.7);
      g.translate(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d);
      mote(g, t.shape, S * (0.05 + rand() * 0.04), a + Math.PI, t.colors, i);
      g.restore();
    }
    // Cincin lantai mengerut ke kaki.
    g.strokeStyle = rgba(t.colors[0], 0.7 * ease.pulse(p, 0.2, 0.6));
    g.lineWidth = 2.5;
    g.beginPath();
    g.ellipse(c.x, c.y + S * 0.38, S * (1 - 0.55 * ease.out(p)), S * (0.36 - 0.2 * ease.out(p)), 0, 0, TAU);
    g.stroke();
  });
}

/** Letusan bermotif di satu titik, lalu butirnya melayang naik atau jatuh berayun. */
export function shed(st: Stage, at: number, c: Point, t: Theme, count: number, seed: number) {
  const S = c.size;
  st.act(at, 1100, (g, p) => {
    g.globalCompositeOperation = 'source-over';
    const rand = rng(seed);
    const out = ease.out(clamp(p * 2.6));
    const fade = 1 - ease.in(clamp((p - 0.5) / 0.5));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand() * 0.6;
      const d = S * (0.35 + rand() * 1.05) * out;
      const drift = (t.falls ? 0.9 : -0.7) * S * ease.in(p) * (0.5 + rand());
      const sway = Math.sin(p * 7 + i) * S * (t.falls ? 0.16 : 0.05);
      const spin = t.shape === 'bolt' || t.shape === 'slash' || t.shape === 'streak' ? a : a + p * (rand() * 4 - 2);
      const size = S * (0.055 + rand() * 0.05);
      // Petir berkedip, bentuk lain stabil.
      if (t.shape === 'bolt' && Math.sin(p * 46 + i * 3) < -0.2) continue;
      g.save();
      g.globalAlpha = fade;
      g.translate(c.x + Math.cos(a) * d + sway, c.y + Math.sin(a) * d * 0.8 + drift);
      mote(g, t.shape, size, spin, t.colors, i);
      g.restore();
    }
  });
}

/** Pijar di lantai tempat jurus mendarat, dengan dua riak tipis. */
export function scorch(st: Stage, at: number, c: Point, color: string, big: number) {
  const S = c.size;
  st.act(at, 1200, (g, p) => {
    const fade = 1 - ease.in(clamp((p - 0.25) / 0.75));
    g.translate(c.x, c.y + S * 0.3);
    g.scale(1, 0.42);
    glow(g, 0, 0, S * (0.8 + 0.45 * big), color, 0.55 * fade);
    g.globalCompositeOperation = 'source-over';
    for (const delay of [0, 0.18]) {
      const k = clamp((p - delay) / 0.6);
      if (k <= 0 || k >= 1) continue;
      g.strokeStyle = rgba(color, 0.8 * (1 - k));
      g.lineWidth = lerp(7, 1, k);
      g.beginPath();
      g.arc(0, 0, S * (0.3 + (0.9 + 0.4 * big) * ease.out(k)), 0, TAU);
      g.stroke();
    }
  });
}

/** Butir berpilin naik mengelilingi pelempar, lewat depan dan belakang tubuhnya. */
function helix(st: Stage, at: number, dur: number, c: Point, t: Theme, big: number) {
  const S = c.size;
  st.act(at, dur, (g, p) => {
    g.globalCompositeOperation = 'source-over';
    const count = 8 + big * 4;
    for (let i = 0; i < count; i++) {
      const k = (p * 1.4 + i / count) % 1, a = k * TAU * 1.5 + i * 2.4;
      g.save();
      g.globalAlpha = ease.pulse(p, 0.2, 0.75) * (1 - k) * (Math.sin(a) > 0 ? 1 : 0.45);
      g.translate(c.x + Math.cos(a) * S * 0.62, c.y + S * 0.45 - k * S * 1.25 + Math.sin(a) * S * 0.14);
      mote(g, t.shape, S * 0.05, a, t.colors, i);
      g.restore();
    }
  });
}

/** Berkas cahaya lembut berbentuk kipas yang berputar pelan di titik kena. */
function rays(st: Stage, at: number, c: Point, color: string, big: number) {
  const S = c.size;
  st.act(at, 620, (g, p) => {
    g.globalCompositeOperation = 'lighter';
    const r = S * (1 + 0.55 * big) * (0.5 + 0.5 * ease.out(p));
    const grad = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
    grad.addColorStop(0, rgba(color, 0.5 * (1 - p)));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    for (let i = 0; i < 7 + big * 2; i++) {
      const a = (i / (7 + big * 2)) * TAU + p * 0.7;
      g.beginPath();
      g.moveTo(c.x, c.y);
      g.arc(c.x, c.y, r * (i % 2 ? 1 : 0.7), a - 0.09, a + 0.09);
      g.fill();
    }
  });
}

/** Sisa jurus: butir yang masih melayang pelan sesudah semuanya reda. */
function linger(st: Stage, at: number, c: Point, t: Theme, count: number) {
  const S = c.size;
  st.act(at, 1300, (g, p) => {
    g.globalCompositeOperation = 'source-over';
    const rand = rng(211);
    for (let i = 0; i < count; i++) {
      const x = c.x + (rand() - 0.5) * S * 2.2, y = c.y + (rand() - 0.5) * S * 1.4;
      const k = clamp(p * 1.3 - rand() * 0.3);
      if (k <= 0 || k >= 1) continue;
      g.save();
      g.globalAlpha = 0.85 * ease.pulse(k, 0.2, 0.6);
      g.translate(x + Math.sin(k * 6 + i) * S * 0.12, y + (t.falls ? 1 : -1) * k * S * 0.8);
      mote(g, t.shape, S * (0.035 + rand() * 0.035), k * 3 + i, t.colors, i);
      g.restore();
    }
  });
}

/** Jejak bercahaya berbentuk L: ciri lompatan Kuda, dengan butir di sepanjang jalurnya. */
function hoofTrail(st: Stage, at: number, dur: number, a: Point, b: Point, t: Theme) {
  const S = a.size;
  const corner = Math.abs(b.x - a.x) > Math.abs(b.y - a.y) ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
  const l1 = Math.hypot(corner.x - a.x, corner.y - a.y), l2 = Math.hypot(b.x - corner.x, b.y - corner.y);
  if (l1 + l2 < 1) return;
  const along = (d: number) => {
    const [p, q, k] = d < l1 ? [a, corner, d / (l1 || 1)] : [corner, b, (d - l1) / (l2 || 1)];
    return { x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) };
  };
  st.act(at, dur + 500, (g, _p, ms) => {
    const head = (l1 + l2) * ease.out(clamp(ms / dur));
    const fade = 1 - clamp((ms - dur) / 500);
    g.globalCompositeOperation = 'source-over';
    for (let d = 0, i = 0; d < head; d += S * 0.34, i++) {
      const at2 = along(d);
      g.save();
      g.globalAlpha = 0.8 * fade;
      g.translate(at2.x, at2.y + S * 0.3);
      mote(g, t.shape, S * 0.055, i * 1.3, t.colors, i);
      g.restore();
    }
    const tip = along(head);
    glow(g, tip.x, tip.y + S * 0.3, S * 0.45, t.colors[0], 0.8 * fade);
  });
}

/** Kilau empat ujung yang berkelip bergantian di sekitar `c`. */
function twinkles(st: Stage, at: number, c: Point, color: string, count: number, seed: number) {
  const S = c.size;
  st.act(at, 900, (g, p) => {
    const rand = rng(seed);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU, d = S * (0.45 + rand() * 0.95);
      const k = clamp(p * 1.6 - rand() * 0.6), r = S * (0.09 + rand() * 0.09) * Math.sin(Math.PI * k);
      if (r <= 0.5) continue;
      const x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d * 0.8;
      g.fillStyle = i % 2 ? '#ffffff' : color;
      g.beginPath();
      for (let n = 0; n < 8; n++) {
        const t = (n / 8) * TAU, rr = n % 2 ? r * 0.22 : r;
        g.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr);
      }
      g.closePath();
      g.fill();
    }
  });
}

/** Cincin lantai tipis bergaris-garis yang berputar: dua lingkar, tanda jarum, dan tiga permata. */
function runeFloor(st: Stage, at: number, dur: number, c: Point, color: string, big: number) {
  const S = c.size;
  st.act(at, dur, (g, p, ms) => {
    const r = S * (0.72 + 0.16 * big) * ease.out(clamp(p * 3));
    if (r <= 1) return;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 0.85 * ease.pulse(p, 0.12, 0.65);
    g.translate(c.x, c.y + S * 0.38);
    g.scale(1, 0.4);
    g.strokeStyle = color;
    for (const [k, w] of [[1, 0.035], [0.8, 0.018]] as const) {
      g.lineWidth = S * w;
      g.beginPath();
      g.arc(0, 0, r * k, 0, TAU);
      g.stroke();
    }
    g.lineWidth = S * 0.03;
    g.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU + ms / 700, len = i % 4 ? 1.08 : 1.18;
      g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      g.lineTo(Math.cos(a) * r * len, Math.sin(a) * r * len);
    }
    g.stroke();
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU - ms / 420;
      g.beginPath();
      g.arc(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, S * 0.06, 0, TAU);
      g.fill();
    }
  });
}

/**
 * Lapisan halus untuk jurus semua karakter: cincin lantai saat ancang-ancang dan di sasaran, kilau, dan sisa butiran.
 * Sengaja tipis dan di sekeliling, supaya bentuk utama jurusnya tidak tertutup.
 */
export function fine(ctx: FxContext, t: Theme, tier: number, impact: number) {
  const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
  const to = ctx.spot(ctx.target) ?? from;
  if (!from || !to) return;
  const st = ctx.stage();
  const big = clamp(tier, 0, 2);
  runeFloor(st, ctx.start, clamp(impact - ctx.start + 150, 400, 1200), from, t.colors[0], big);
  runeFloor(st, impact, 800, to, t.colors[0], big);
  twinkles(st, impact + 60, to, t.colors[0], 7 + big * 4, 307);
  linger(st, impact + 320, to, t, 5 + big * 3);
}

/** Tambahan untuk animasi evolusi: butiran bermotif berpilin naik, letusan, kilau, dan sisa melayang. */
export function ascend(ctx: FxContext, t: Theme, at: Point, delay: number) {
  const st = ctx.stage();
  runeFloor(st, delay, 2000, at, t.colors[0], 3);
  helix(st, delay, 1900, at, t, 3);
  shed(st, delay + 560, at, t, 26, 311);
  for (let i = 0; i < 3; i++) twinkles(st, delay + 600 + i * 320, at, t.colors[0], 12, 313 + i);
  linger(st, delay + 1100, at, t, 18);
}

/**
 * Menambah detail khas karakter `hero` pada jurus tingkat `tier` (0–2) yang mendarat pada `impact`.
 * Karakter tanpa tema dibiarkan apa adanya.
 */
export function detail(ctx: FxContext, hero: string, tier: number, impact: number) {
  const t = THEMES[hero];
  // Cambuk Subaru memindahkan sasaran: asap di petak asalnya akan tertinggal tanpa bidak.
  // Tanjiro & Ichigo tanpa lapisan ini: pusaran, segel, dan serpihannya tertinggal setelah tebasan selesai.
  if (!t || hero === 'tanjiro' || hero === 'ichigo' || hero === 'gohan' || hero === 'deku' || hero === 'gon' || hero === 'yuji' || hero === 'asta' || hero === 'zenitsu' || hero === 'denji' || hero === 'kirito' || hero === 'todoroki' || hero === 'mob' || hero === 'kaneki' || hero === 'anya' || hero === 'natsu' || hero === 'armin' || hero === 'lee' || hero === 'nezuko' || hero === 'sakura' || hero === 'usopp' || hero === 'inosuke' || hero === 'bakugo' || hero === 'chopper' || hero === 'yuno' || hero === 'mash' || hero === 'rem' || hero === 'yor' || hero === 'hinata' || hero === 'megumi' || (hero === 'subaru' && tier > 0)) return;
  const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
  const to = ctx.spot(ctx.target) ?? from;
  if (!from || !to) return;
  const st = ctx.stage();
  const S = to.size;
  const big = clamp(tier, 0, 2);
  if (t.hoof) hoofTrail(st, ctx.start, clamp(impact - ctx.start, 260, 700), from, to, t);
  gather(st, ctx.start, clamp(impact - ctx.start, 260, 700), from, t, big);
  helix(st, ctx.start, clamp(impact - ctx.start, 260, 900), from, t, big);
  scorch(st, impact, to, t.ground, big);
  rays(st, impact, to, t.colors[0], big);
  linger(st, impact + 420, to, t, 7 + big * 5);
  if (big === 2) st.act(impact, 1100, (g, p, ms) => sealCircle(g, to.x, to.y + S * 0.3, S * 1.25 * ease.out(clamp(p * 3)), ms, t.ground, 0.7 * (1 - ease.in(p))));
  shed(st, impact, to, t, 14 + big * 8, 101);
  // Korban lain ikut mendapat letusan kecil, berurutan. (Bidak terdorong sudah diurus efek karakternya.)
  const rest = ctx.victims.filter((v) => v.square !== ctx.target).map((v) => ctx.spot(v.square)).filter((v): v is Point => !!v);
  for (const [i, v] of rest.slice(0, 8).entries()) shed(st, impact + 90 + i * 60, v, t, 7, 113 + i);
}
