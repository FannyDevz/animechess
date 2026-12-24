// Efek jurus Ratu: Subaru, Luffy, Madara (serangan 1–2), Meliodas, Anos, Makima, Erza, Gilgamesh.
// Sasuke dan Sukuna ada di heroes.ts. Semuanya abstrak dan digambar prosedural di kanvas.
import type { HeroFx } from './heroes';
import {
  bang, beamLine, bladeLine, burst, clamp, debris, ease, embers, fireball, glow, lerp, lightPillar, rgba, ripple,
  flames, rng, sealCircle, shockRing, slash, smokeCloud, speedLines, spiralOrb, vortex, waveRibbon, type Stage,
} from './canvas';
import { flash, ghost, shake, type FxContext, type Point } from './kit';

const TAU = Math.PI * 2;
type G = CanvasRenderingContext2D;

// ----- Bahan bersama -----

export function scene(ctx: FxContext) {
  const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
  const to = ctx.spot(ctx.target) ?? from;
  if (!from || !to) return null;
  const ang = Math.atan2(to.y - from.y, to.x - from.x);
  /** Korban selain sasaran utama. */
  const others = ctx.victims.filter((v) => v.square !== ctx.target).map((v) => ctx.spot(v.square)).filter((v): v is Point => !!v);
  return { st: ctx.stage(), from, to, ang, others, t0: ctx.start, S: from.size };
}

/** Titik sejauh `d` piksel dari `p` ke arah `a`. */
export const polar = (p: Point, a: number, d: number): Point => ({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, size: p.size });

export const veil = (st: Stage, at: number, dur: number, color: string, strength = 0.6) =>
  st.act(at, dur, (g, p) => {
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = rgba(color, ease.pulse(p, 0.12, 0.78) * strength);
    g.fillRect(0, 0, st.w, st.h);
  });

export const title = (st: Stage, at: number, text: string, x: number, y: number, S: number, color: string, scale = 0.34) =>
  st.act(at, 1100, (g, p) => {
    const size = Math.min(S * scale, st.w / (text.length * 0.7));
    const half = text.length * size * 0.34;
    bang(g, text, clamp(x, half, st.w - half), clamp(y, size, st.h - size), p, { size, color });
  });

/** Letusan hantaman di satu titik. */
export function hit(st: Stage, at: number, to: Point, a: string, b: string, size = 1, freeze = 70) {
  const S = to.size * size;
  if (freeze) st.freeze(at, freeze);
  st.act(at, 520, (g, p) => fireball(g, to.x, to.y, p, S * 0.9, a, '#ffffff'));
  st.act(at, 680, (g, p) => shockRing(g, to.x, to.y, p, S * 1.5, b, 6));
  st.act(at, 420, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.25, outer: S * 1.8, color: b, count: 34, width: 2.4, seed: 21 }));
  st.act(at, 850, (g, ms) => burst(g, to.x, to.y, ms, { colors: [a, b, '#ffffff'], count: 26, speed: S * 1.6, life: 750, size: 2.6, seed: 23 }));
}

/** Rantai mata-mata lonjong dari `a` ke `b`; `reach` = bagian yang sudah terjulur. */
export function chain(g: G, a: Point, b: Point, reach: number, color: string, alpha = 1, bow = 0) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const link = a.size * 0.17;
  const count = Math.floor((len * reach) / (link * 0.75));
  const nx = -(b.y - a.y) / (len || 1), ny = (b.x - a.x) / (len || 1);
  g.lineWidth = Math.max(1.5, a.size * 0.035);
  for (let i = 0; i <= count; i++) {
    const t = (i * link * 0.75) / (len || 1);
    const s = Math.sin(Math.PI * t) * bow;
    g.save();
    g.translate(lerp(a.x, b.x, t) + nx * s, lerp(a.y, b.y, t) + ny * s);
    g.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    g.strokeStyle = rgba(color, alpha);
    g.beginPath();
    g.ellipse(0, 0, link * 0.5, i % 2 ? link * 0.12 : link * 0.3, 0, 0, TAU);
    g.stroke();
    g.restore();
  }
}

/** Senjata (pedang atau tombak) dengan ujung di (x, y), menghadap `a`. */
export function weapon(g: G, x: number, y: number, a: number, length: number, blade: string, grip: string, spear = false) {
  const w = length * (spear ? 0.05 : 0.085);
  const head = length * (spear ? 0.26 : 0.68);
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = grip;
  g.fillRect(-length, -w * 0.45, length - head, w * 0.9);
  if (!spear) g.fillRect(-head - w * 0.6, -w * 2, w * 0.9, w * 4); // pelindung tangan
  g.fillStyle = blade;
  g.strokeStyle = grip;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(-w * 2.4, -w * (spear ? 1.8 : 1));
  g.lineTo(-head, -w * (spear ? 0.5 : 0.8));
  g.lineTo(-head, w * (spear ? 0.5 : 0.8));
  g.lineTo(-w * 2.4, w * (spear ? 1.8 : 1));
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

// ----- Subaru -----
// Tanpa jurus: pukulan nekat biasa. Momen utamanya Return by Death: tangan bayangan, jam berputar mundur.
const SHADOW = '#2a0a44';
const MIASMA = '#9b4dff';

const LASH_MS = 280; // cambuk menjulur dan melilit
const TAUT_MS = 240; // menegang sebelum disentak
const DRAG_MS = 360; // bidak terseret
const YANK_MS = LASH_MS + TAUT_MS;

/** Tali dari `a` ke `b`; `wave` = simpangan gelombang (px), mengecil saat tali menegang. */
function rope(g: G, a: Point, b: Point, S: number, wave: number, phase: number, reach = 1) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  g.lineCap = 'round';
  for (const [color, width] of [['#2a1008', 0.15], ['#b8652a', 0.085], ['#ffcf8a', 0.025]] as const) {
    g.strokeStyle = color;
    g.lineWidth = S * width;
    g.beginPath();
    for (let i = 0; i <= 28; i++) {
      const k = (i / 28) * reach;
      const off = Math.sin(k * Math.PI * 3 - phase) * wave * Math.sin((i / 28) * Math.PI);
      g.lineTo(lerp(a.x, b.x, k) - Math.sin(ang) * off, lerp(a.y, b.y, k) + Math.cos(ang) * off);
    }
    g.stroke();
  }
}

export const subaru: HeroFx = {
  moveAt: (tier) => (tier === 1 ? YANK_MS : undefined),
  slide: (tier) => (tier === 1 ? DRAG_MS : undefined),
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, t0, S } = s;
    if (tier === 1) {
      // Cambuk Tarik: musuh diseret ke depan Subaru.
      const dest = ctx.shoved[0] && ctx.spot(ctx.shoved[0][1]);
      const hold = from; // ujung tali yang diam
      const start = to; // ujung yang terseret
      const end = t0 + YANK_MS + DRAG_MS;
      st.act(t0, YANK_MS + DRAG_MS + 220, (g, p) => {
        const t = p * (YANK_MS + DRAG_MS + 220);
        const k = clamp((t - YANK_MS) / DRAG_MS);
        const moved = 1 - (1 - k) ** 2; // sama dengan kurva luncur bidaknya
        const tail = dest ? { x: lerp(start.x, dest.x, moved), y: lerp(start.y, dest.y, moved), size: S } : start;
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1 - ease.in(clamp((t - YANK_MS - DRAG_MS) / 220));
        const taut = clamp((t - LASH_MS) / (TAUT_MS * 0.6));
        // Sebelum menegang tali bergelombang dari Subaru ke musuh; sesudahnya lurus, bergetar kuat saat disentak.
        const wave = t < LASH_MS ? S * 0.5 : S * (0.4 * (1 - taut) + (t < YANK_MS ? 0.035 * Math.sin(t / 9) : 0));
        if (t < LASH_MS) rope(g, from, to, S, wave, t / 40, ease.out(t / LASH_MS));
        else {
          rope(g, hold, tail, S, wave, t / 40);
          // Lilitan di ujung yang dicambuk.
          const squeeze = 1 - 0.25 * taut;
          g.strokeStyle = '#b8652a';
          g.lineWidth = S * 0.085;
          for (const dy of [-0.07, 0.09]) {
            g.beginPath();
            g.ellipse(tail.x, tail.y + S * dy, S * 0.38 * squeeze, S * 0.15 * squeeze, 0, 0, TAU);
            g.stroke();
          }
          // Garis seret di belakang bidak yang ditarik.
          if (k > 0 && k < 1) {
            const dir = Math.atan2(tail.y - hold.y, tail.x - hold.x);
            for (const side of [-0.3, 0, 0.3]) {
              const x = tail.x - Math.sin(dir) * S * side, y = tail.y + Math.cos(dir) * S * side;
              bladeLine(g, x + Math.cos(dir) * S * 0.45, y + Math.sin(dir) * S * 0.45, x + Math.cos(dir) * S * (0.45 + 0.9 * (1 - k)), y + Math.sin(dir) * S * (0.45 + 0.9 * (1 - k)), 1, (1 - k) * 0.9, { color: '#ffb347', width: S * 0.07 });
            }
          }
        }
      });
      title(st, t0 + 80, 'WHIP PULL', from.x, from.y - S, S, '#ffb347', 0.3);
      // Lecutan saat melilit dan hentakan saat disentak: cincin singkat saja, tanpa api/asap yang tertinggal di petak asal.
      st.act(t0 + LASH_MS, 220, (g, p) => shockRing(g, to.x, to.y, p, S * 0.75, '#ffe2a8', 4));
      st.act(t0 + YANK_MS, 300, (g, p) => shockRing(g, hold.x, hold.y, p, S * 0.9, '#ffe2a8', 5));
      shake(ctx, 5, t0 + YANK_MS);
      shake(ctx, 7, end);
      return end;
    }
    if (tier === 2) {
      // Shamak: kabut hitam meluber dari Subaru, lalu pusaran pusing di atas tiap musuh yang kena.
      const end = t0 + 760;
      veil(st, t0, 1900, '#06010f', 0.5);
      st.act(t0, 1900, (g, p, ms) => {
        g.globalCompositeOperation = 'source-over';
        const spread = ease.out(clamp(p * 2.4));
        const fade = 1 - ease.in(clamp((p - 0.65) / 0.35));
        const rand = rng(91);
        for (let i = 0; i < 46; i++) {
          const a = rand() * TAU + ms / (900 + rand() * 900);
          const d = S * (0.2 + rand() * 2.3) * spread;
          const x = from.x + Math.cos(a) * d, y = from.y + Math.sin(a) * d, r = S * (0.35 + rand() * 0.45);
          const puff = g.createRadialGradient(x, y, 0, x, y, r);
          puff.addColorStop(0, rgba(i % 4 ? '#0c0416' : '#3a1466', 0.7 * fade));
          puff.addColorStop(1, rgba('#0c0416', 0));
          g.fillStyle = puff;
          g.beginPath();
          g.arc(x, y, r, 0, TAU);
          g.fill();
        }
      });
      st.act(t0, 700, (g, p) => shockRing(g, from.x, from.y, p, S * 2.6, '#8a4ad0', 5));
      const dazed = ctx.after.pieces.filter((v) => v.confused && !ctx.before.pieces.find((o) => o.id === v.id)?.confused);
      for (const [i, victim] of dazed.entries()) {
        const at = ctx.spot(victim.square);
        if (!at) continue;
        st.act(end + i * 60, 1100, (g, p, ms) => {
          const fade = ease.pulse(p, 0.15, 0.7);
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = fade;
          g.strokeStyle = '#c9a0ff';
          g.lineWidth = S * 0.05;
          g.beginPath();
          for (let k = 0; k <= 40; k++) {
            const a = (k / 40) * TAU * 2.5 + ms / 130, r = (k / 40) * S * 0.3;
            g.lineTo(at.x + Math.cos(a) * r, at.y - S * 0.34 + Math.sin(a) * r * 0.45);
          }
          g.stroke();
        });
      }
      title(st, t0 + 120, 'SHAMAK', from.x, from.y - S, S, '#c9a0ff', 0.4);
      shake(ctx, 4, t0 + 200);
      return end;
    }
    st.act(t0, 280, (g, p) => glow(g, from.x, from.y, S * 0.8 * ease.pulse(p, 0.4, 0.7), '#ffb347', 0.6));
    st.act(t0 + 120, 260, (g, p) => {
      for (let i = 0; i < 3; i++) bladeLine(g, from.x, from.y + (i - 1) * S * 0.16, polar(to, ang, -S * 0.25).x, to.y + (i - 1) * S * 0.16, ease.out(p), 1 - p, { color: '#ffb347', width: S * 0.09 });
    });
    const end = t0 + 340;
    hit(st, end, to, '#ff9f1c', '#ffe2a8', 0.75, 50);
    return end;
  },

  survived(ctx, _piece, at, delay) {
    const st = ctx.stage();
    const S = at.size;
    veil(st, delay, 1900, '#12021f', 0.72);
    // Tangan-tangan bayangan menjulur dari tepi papan ke arah Subaru.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.3;
      st.act(delay + i * 50, 1100, (g, p, ms) => {
        const start = polar(at, a, S * 3.4);
        const head = ease.out(clamp(p * 1.8));
        const tail = clamp((p - 0.6) * 2.5);
        g.globalCompositeOperation = 'source-over';
        waveRibbon(g, start.x, start.y, at.x, at.y, head, tail, ms + i * 120, { color: SHADOW, core: '#000000', width: S * 0.34, amp: S * 0.2, waves: 2 + (i % 3) });
      });
    }
    // Jam berputar mundur.
    st.act(delay + 300, 1400, (g, p) => {
      const r = S * 1.6, a = ease.pulse(p, 0.15, 0.75);
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = rgba(MIASMA, a);
      g.lineWidth = 3;
      g.beginPath();
      g.arc(at.x, at.y, r, 0, TAU);
      g.stroke();
      for (let i = 0; i < 12; i++) {
        const t = (i / 12) * TAU;
        g.beginPath();
        g.moveTo(at.x + Math.cos(t) * r * 0.86, at.y + Math.sin(t) * r * 0.86);
        g.lineTo(at.x + Math.cos(t) * r * 0.97, at.y + Math.sin(t) * r * 0.97);
        g.stroke();
      }
      for (const [len, turns] of [[0.8, 9], [0.55, 1.5]]) {
        const t = -ease.io(p) * turns * TAU - Math.PI / 2;
        bladeLine(g, at.x, at.y, at.x + Math.cos(t) * r * len, at.y + Math.sin(t) * r * len, 1, a, { color: MIASMA, width: S * 0.12 });
      }
    });
    st.act(delay + 1350, 600, (g, p) => shockRing(g, at.x, at.y, 1 - p, S * 3.5, '#e2c9ff', 7)); // cincin mengecil: waktu tersedot balik
    title(st, delay + 500, 'RETURN BY DEATH', at.x, at.y - S * 1.4, S, MIASMA);
    flash(ctx, '#3a0b63', delay + 1700, 0.7);
    shake(ctx, 6, delay + 300);
  },
};

// ----- Luffy -----
// Lengan karet yang melar, rentetan tinju beruap merah muda (Gear Second), dan kepalan Haki raksasa yang dimampatkan lalu dilepas (Gear 4).
const RUBBER = '#f4bd92';
const SKIN_LINE = '#5a2418';
const STEAM = '#ff8fa3';
const HAKI = '#ff2d3f';

/** Kepalan menghadap arah `a` (dari samping): punggung tangan, empat jari terlipat, dan ibu jari. */
export function fist(g: G, x: number, y: number, r: number, a: number, haki = false) {
  if (r <= 0) return;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(r, Math.cos(a) < 0 ? -r : r); // ibu jari tetap di bawah saat memukul ke kiri
  g.globalCompositeOperation = 'source-over';
  const skin = g.createLinearGradient(0, -1, 0, 1);
  skin.addColorStop(0, haki ? '#5b2a3a' : '#ffd9b4');
  skin.addColorStop(0.55, haki ? '#24101c' : RUBBER);
  skin.addColorStop(1, haki ? '#0a0308' : '#d98c66');
  g.lineWidth = haki ? 0.05 : 0.09;
  g.lineJoin = 'round';
  g.strokeStyle = haki ? HAKI : SKIN_LINE;
  const paint = () => {
    g.fillStyle = skin;
    g.fill();
    g.stroke();
  };
  const capsule = (x1: number, y1: number, x2: number, y2: number, w: number) => {
    const t = Math.atan2(y2 - y1, x2 - x1);
    g.beginPath();
    g.arc(x1, y1, w, t + Math.PI / 2, t - Math.PI / 2);
    g.arc(x2, y2, w, t - Math.PI / 2, t + Math.PI / 2);
    g.closePath();
    paint();
  };
  // Pergelangan dan punggung tangan.
  g.beginPath();
  g.moveTo(-1.05, -0.5);
  g.quadraticCurveTo(-0.55, -0.95, 0.35, -0.92);
  g.lineTo(0.45, 0.85);
  g.quadraticCurveTo(-0.4, 0.95, -1.05, 0.5);
  g.closePath();
  paint();
  for (let i = 0; i < 4; i++) capsule(0.3, -0.69 + i * 0.45, 0.82 - Math.abs(i - 1.3) * 0.07, -0.69 + i * 0.45, 0.23);
  capsule(-0.35, 0.62, 0.42, 0.42, 0.24); // ibu jari menyilang
  g.strokeStyle = haki ? 'rgba(255,190,200,0.85)' : 'rgba(255,255,255,0.8)';
  g.lineCap = 'round';
  g.lineWidth = 0.08;
  g.beginPath();
  g.moveTo(-0.6, -0.62);
  g.quadraticCurveTo(-0.15, -0.8, 0.25, -0.72);
  g.stroke();
  g.restore();
}

/** Lengan melar dari bahu ke kepalan; `wob` = lenturan saat memantul. */
function rubberArm(g: G, a: Point, x: number, y: number, width: number, wob: number, haki = false) {
  const len = Math.hypot(x - a.x, y - a.y) || 1;
  const nx = -(y - a.y) / len, ny = (x - a.x) / len;
  const mx = (a.x + x) / 2 + nx * wob, my = (a.y + y) / 2 + ny * wob;
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  const layers: [number, string][] = [[width + Math.max(2, width * 0.2), haki ? HAKI : SKIN_LINE], [width, haki ? '#1c0a16' : RUBBER], [width * 0.22, haki ? '#7a2b45' : '#ffdcbc']];
  layers.forEach(([w, color], i) => {
    const lift = i === 2 ? width * 0.2 : 0; // garis kilau di sisi atas
    g.lineWidth = w;
    g.strokeStyle = color;
    g.beginPath();
    g.moveTo(a.x + nx * lift, a.y + ny * lift);
    g.quadraticCurveTo(mx + nx * lift, my + ny * lift, x + nx * lift, y + ny * lift);
    g.stroke();
  });
}

/** Petir bergerigi dari (x, y) ke arah `a`; bentuknya berganti tiap beberapa bingkai. */
function bolt(g: G, x: number, y: number, a: number, length: number, ms: number, seed: number, color: string, alpha: number) {
  if (alpha <= 0.02) return;
  const rand = rng(seed + Math.floor(ms / 60) * 31);
  const pts: [number, number][] = [[x, y]];
  for (let i = 1; i <= 5; i++) {
    const d = (length * i) / 5, off = (rand() - 0.5) * length * 0.32;
    pts.push([x + Math.cos(a) * d - Math.sin(a) * off, y + Math.sin(a) * d + Math.cos(a) * off]);
  }
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  g.lineJoin = 'miter';
  for (const [width, stroke] of [[length * 0.09, rgba(color, alpha)], [length * 0.038, rgba('#090006', alpha)]] as const) {
    g.lineWidth = width;
    g.strokeStyle = stroke;
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.stroke();
  }
}

/** Bintang hantaman bergaya komik. */
export function starburst(st: Stage, at: number, to: Point, r: number, color: string) {
  st.act(at, 320, (g, p) => {
    g.globalCompositeOperation = 'source-over';
    for (const [scale, fill] of [[1, color], [0.66, '#ffffff']] as const) {
      const rr = r * scale * ease.back(clamp(p * 3));
      g.fillStyle = rgba(fill, 1 - ease.in(p));
      g.beginPath();
      for (let i = 0; i < 24; i++) {
        const d = i % 2 ? rr * 0.48 : rr * (0.85 + 0.3 * Math.sin(i * 5.3));
        const t = (i / 24) * TAU;
        g.lineTo(to.x + Math.cos(t) * d, to.y + Math.sin(t) * d);
      }
      g.fill();
    }
  });
}

/** Uap merah muda mengepul dari tubuh. */
const steam = (st: Stage, at: number, dur: number, from: Point) =>
  st.act(at, dur, (g, p, ms) => {
    const S = from.size, a = ease.pulse(p, 0.15, 0.75);
    glow(g, from.x, from.y, S * 0.9, STEAM, 0.55 * a);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 14; i++) {
      const q = (ms / 620 + i / 14) % 1;
      g.fillStyle = rgba(i % 3 ? '#ffd3dc' : STEAM, (1 - q) * 0.7 * a);
      g.beginPath();
      g.arc(from.x + Math.sin(i * 9.1 + q * 5) * S * (0.25 + q * 0.3), from.y + S * (0.35 - q * 1.3), S * (0.07 + q * 0.13), 0, TAU);
      g.fill();
    }
  });

export const luffy: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;

    if (tier === 0) {
      // Red Hawk: lengan ditarik sambil menyala, melesat berselimut api, lalu meledak membakar sekitarnya.
      const fly = 520, land = 650;
      veil(st, t0, 1500, '#2a0700', 0.45);
      st.act(t0, 1050, (g, p, ms) => {
        const t = ms < fly ? -0.42 * ease.out(ms / fly) : ms < land ? lerp(-0.42, 1, ease.in((ms - fly) / (land - fly))) : ms < 800 ? 1 : lerp(1, 0, ease.io(clamp((ms - 800) / 240)));
        const x = lerp(from.x, to.x, t), y = lerp(from.y, to.y, t);
        g.globalAlpha = 1 - clamp((p - 0.9) * 10);
        rubberArm(g, from, x, y, S * 0.24, 0);
        glow(g, x, y, S * (0.55 + 0.25 * clamp(ms / fly)), '#ff5a1a', 0.85);
        fist(g, x, y, S * 0.4, ang);
        embers(g, x, y + S * 0.2, ms, { colors: ['#ff3b1a', '#ff9a2a', '#ffe08a'], count: 26, width: S * 0.55, rise: S * 0.9, size: S * 0.14 });
      });
      title(st, t0 + 120, 'RED...', from.x, from.y - S, S, '#ff9a2a', 0.3);
      const end = t0 + land;
      st.act(t0 + fly, 320, (g, p, ms) => beamLine(g, from.x, from.y, lerp(from.x, to.x, ease.out(clamp(p * 2.4))), lerp(from.y, to.y, ease.out(clamp(p * 2.4))), 1, ms, { layers: ['#d81e00', '#ff8a1a', '#fff0c0'], width: S * 0.45 * (1 - p) + 2, fade: 1 - p }));
      st.freeze(end, 110);
      st.act(end, 650, (g, p) => fireball(g, to.x, to.y, p, S * 1.5, '#ff4a12', '#ffd25a'));
      st.act(end, 1100, (g, p, ms) => {
        g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
        embers(g, to.x, to.y + S * 0.3, ms, { colors: ['#ff3b1a', '#ff9a2a', '#ffe08a'], count: 40, width: S * 2.2, rise: S * 1.4, size: S * 0.15 });
      });
      hit(st, end, to, '#ff4a12', '#ffd25a', 1.3, 120);
      title(st, end + 40, 'HAWK!', to.x, to.y - S * 1.05, S, '#ffd25a', 0.42);
      flash(ctx, '#ffb060', end, 0.35);
      shake(ctx, 11, end);
      return end;
    }

    if (tier === 1) {
      // Gear Second: uap mengepul, lalu rentetan tinju jet menghujani sasaran dan satu pukulan penutup.
      steam(st, t0, 1700, from);
      for (const [i, k] of [0.3, 0.55, 0.8].entries()) ghost(ctx, { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), size: S }, ctx.art(ctx.me), { delay: t0 + 320 + i * 35, ms: 280, tint: STEAM });
      const rand = rng(83);
      for (let i = 0; i < 12; i++) {
        const off = (rand() - 0.5) * S * 1.1, deep = (rand() - 0.5) * S * 0.4;
        const tx = to.x - Math.sin(ang) * off + Math.cos(ang) * deep, ty = to.y + Math.cos(ang) * off + Math.sin(ang) * deep;
        const at = t0 + 360 + i * 48;
        st.act(at, 260, (g, p) => {
          const k = ease.out(clamp(p * 1.8));
          const x = lerp(from.x, tx, k), y = lerp(from.y, ty, k);
          const tail = { x: lerp(from.x, x, 0.5), y: lerp(from.y, y, 0.5), size: S };
          const fade = 1 - ease.in(p);
          bladeLine(g, tail.x, tail.y, x, y, 1, 0.85 * fade, { color: STEAM, core: '#ffdcbc', width: S * 0.3 });
          g.globalAlpha = fade;
          fist(g, x, y, S * 0.3, ang);
        });
        st.act(at + 80, 220, (g, p) => shockRing(g, tx, ty, p, S * 0.55, '#ffffff', 3));
      }
      const end = t0 + 1110;
      st.act(end - 150, 400, (g, p) => {
        const k = ease.in(clamp(p * 2.6));
        const x = lerp(from.x, to.x, k), y = lerp(from.y, to.y, k);
        g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
        rubberArm(g, from, x, y, S * 0.2, 0);
        glow(g, x, y, S * 0.8, STEAM, 0.8);
        fist(g, x, y, S * 0.44, ang);
      });
      starburst(st, end, to, S * 1.35, STEAM);
      hit(st, end, to, STEAM, '#ffffff', 1.2, 110);
      title(st, end + 40, 'JET GATLING!', to.x, to.y - S * 1.05, S, STEAM, 0.34);
      shake(ctx, 4, t0 + 450);
      shake(ctx, 10, end);
      return end;
    }

    // Gear 4 — Kong Gun: tubuh berlapis Haki memantul-mantul, lengan dimampatkan jadi kepalan raksasa, lalu dilepas.
    const release = t0 + 1350;
    const end = release + 190;
    const bounce = (ms: number) => -Math.abs(Math.sin(ms / 130)) * S * 0.22;
    veil(st, t0, 2500, '#22040a', 0.55);
    steam(st, t0, 2300, from);
    // Aura Haki dan pantulan di lantai.
    st.act(t0, 2200, (g, p, ms) => {
      const a = ease.pulse(p, 0.1, 0.8);
      glow(g, from.x, from.y + bounce(ms), S * 1.5, HAKI, 0.6 * a);
      g.globalAlpha = a;
      for (let i = 0; i < 3; i++) bolt(g, from.x, from.y + bounce(ms), (i / 3) * TAU + ms / 700, S * 0.9, ms, i * 13 + 3, HAKI, 0.55);
    });
    for (let i = 0; i < 4; i++) st.act(t0 + i * 205, 360, (g, p) => ripple(g, from.x, from.y + S * 0.4, p, S * 1.2, '#ff8fa3', 3));
    title(st, t0 + 80, 'GEAR 4!', from.x, from.y - S * 1.5, S, '#ff5a6e', 0.4);
    // Kepalan membesar sambil ditarik mundur, lengannya mengerut.
    const back = polar(from, ang, -S * 0.75);
    st.act(t0 + 450, release - t0 - 450, (g, p, ms) => {
      const k = ease.back(clamp(p * 1.7));
      const shake = Math.sin(ms / 18) * S * 0.04 * p;
      const x = lerp(from.x, back.x, ease.out(p)) + shake, y = lerp(from.y, back.y, ease.out(p)) + bounce(ms + 450) * (1 - p);
      glow(g, x, y, S * 2 * k, HAKI, 0.5);
      rubberArm(g, from, x, y, S * 0.5 * (1 - 0.4 * p), 0, true);
      fist(g, x, y, S * 0.9 * k, ang, true);
      // Pegas: cincin tenaga menyempit ke kepalan.
      for (let i = 0; i < 3; i++) {
        const q = (p * 3 + i / 3) % 1;
        g.strokeStyle = rgba('#ffd0d6', q * 0.9);
        g.lineWidth = 3;
        g.beginPath();
        g.arc(x, y, S * (1.8 - 1.4 * q), 0, TAU);
        g.stroke();
      }
    });
    // Dilepas: kepalan melesat lurus ke sasaran.
    st.act(release, 560, (g, p, ms) => {
      const k = ease.in(clamp(p * 2.9));
      const x = lerp(back.x, to.x, k), y = lerp(back.y, to.y, k);
      g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
      for (const off of [-0.6, 0, 0.6]) bladeLine(g, back.x - Math.sin(ang) * off * S, back.y + Math.cos(ang) * off * S, x - Math.sin(ang) * off * S, y + Math.cos(ang) * off * S, 1, 1 - p, { color: off ? '#ffd0d6' : HAKI, width: S * 0.16 });
      rubberArm(g, from, x, y, S * 0.34, 0, true);
      glow(g, x, y, S * 2.2, HAKI, 0.55);
      fist(g, x, y, S * (1.05 + 0.25 * k), ang, true);
      for (let i = 0; i < 4; i++) bolt(g, x, y, (i / 4) * TAU + ms / 300, S * 1.8, ms, i * 7 + 2, HAKI, 1 - p);
    });
    starburst(st, end, to, S * 2.8, '#ff5a36');
    hit(st, end, to, '#ff5a36', '#fff3b0', 2, 170);
    for (let i = 1; i <= 3; i++) st.act(end + i * 120, 700, (g, p) => shockRing(g, to.x, to.y, p, S * (2 + i * 0.6), i % 2 ? '#fff3b0' : HAKI, 8));
    st.act(end, 1100, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.4, size: S * 0.11, count: 26, life: 1000, color: '#6b584a' }));
    for (const [i, v] of others.entries()) hit(st, end + 120 + i * 90, v, '#ff5a36', '#fff3b0', 0.9, 0);
    title(st, end + 90, 'KONG GUN!', to.x, to.y - S * 1.6, S, '#ffd84d', 0.48);
    flash(ctx, '#ffd0d6', end, 0.75);
    shake(ctx, 18, end);
    shake(ctx, 9, end + 420);
    return end;
  },
};

// ----- Madara (serangan 1 dan 2; meteornya ada di heroes.ts) -----
const SUSANOO = '#3f7bff';
const SUSANOO_PALE = '#cfe0ff';

/** Raksasa chakra rancangan sendiri. `base` = telapak kaki, `rise` = sejauh mana sudah bangkit, `swing` = ayunan pedang. */
function susanoo(g: G, x: number, base: number, S: number, rise: number, alpha: number, side: number, swing: number, ms: number) {
  if (rise <= 0.01 || alpha <= 0) return;
  g.save();
  g.translate(x, base);
  g.scale(side * (0.9 + 0.1 * rise), rise); // hadap ke sasaran, tumbuh dari tanah
  const u = S;
  g.globalCompositeOperation = 'lighter';
  glow(g, 0, -u * 1.9, u * 2.6, SUSANOO, 0.45 * alpha);
  g.lineJoin = 'round';
  const plate = (points: number[], fill = 0.34) => {
    g.beginPath();
    for (let i = 0; i < points.length; i += 2) g.lineTo(points[i] * u, points[i + 1] * u);
    g.closePath();
    g.fillStyle = rgba(SUSANOO, fill * alpha);
    g.fill();
    g.strokeStyle = rgba(SUSANOO_PALE, 0.8 * alpha);
    g.lineWidth = Math.max(1.5, u * 0.03);
    g.stroke();
  };
  const sword = (hx: number, hy: number, a: number) =>
    bladeLine(g, hx * u, hy * u, hx * u + Math.cos(a) * u * 2.5, hy * u + Math.sin(a) * u * 2.5, 1, alpha, { color: SUSANOO, core: SUSANOO_PALE, width: u * 0.36 });
  for (const m of [-1, 1]) {
    plate([m * 0.12, -1.35, m * 0.62, -1.3, m * 0.78, -0.62, m * 0.4, -0.55]); // paha
    plate([m * 0.4, -0.55, m * 0.82, -0.62, m * 0.92, 0, m * 0.34, 0], 0.42); // betis dan kaki
  }
  plate([-0.66, -1.55, 0.66, -1.55, 0.82, -1.02, 0.28, -1.2, 0, -0.92, -0.28, -1.2, -0.82, -1.02], 0.42); // pelindung pinggang
  plate([-0.5, -1.55, -0.82, -2.6, -0.4, -2.85, 0.4, -2.85, 0.82, -2.6, 0.5, -1.55]); // dada
  plate([-0.34, -2.62, 0, -2.3, 0.34, -2.62, 0, -2.78], 0.55);
  for (let i = 0; i < 3; i++) plate([-0.55 + i * 0.04, -2.22 + i * 0.22, 0, -2.04 + i * 0.22, 0.55 - i * 0.04, -2.22 + i * 0.22, 0, -2.12 + i * 0.22], 0.2); // lempeng perut
  plate([-0.34, -2.85, -0.42, -3.35, -0.16, -3.62, 0.16, -3.62, 0.42, -3.35, 0.34, -2.85, 0, -2.68], 0.45); // helm
  plate([-0.3, -3.5, -0.72, -4.02, -0.5, -3.3], 0.55);
  plate([0.3, -3.5, 0.72, -4.02, 0.5, -3.3], 0.55);
  plate([-0.07, -3.6, 0, -4.0, 0.07, -3.6], 0.6);
  for (const m of [-1, 1]) {
    glow(g, m * u * 0.15, -u * 3.2, u * 0.2, '#ffffff', alpha);
    plate([m * 0.62, -2.82, m * 1.28, -2.95, m * 1.45, -2.45, m * 1.12, -2.2, m * 0.72, -2.4], 0.5); // pundak
  }
  // Lengan belakang memegang pedang tegak; lengan depan mengayun.
  plate([-1.1, -2.45, -1.45, -1.9, -1.25, -1.6, -0.9, -2.15]);
  sword(-1.32, -1.75, -1.75 + Math.sin(ms / 260) * 0.04);
  const a = lerp(-2.25, 0.35, swing);
  const hx = 1.02 + 0.55 * Math.cos(a * 0.55);
  const hy = -2.0 + 0.55 * Math.sin(a * 0.55);
  plate([0.95, -2.55, 1.25, -2.3, hx + 0.16, hy + 0.08, hx - 0.14, hy - 0.1]);
  sword(hx, hy, a);
  g.restore();
  g.save();
  g.globalAlpha = alpha * rise;
  flames(g, x, base, ms, { colors: [SUSANOO_PALE, SUSANOO, '#1b3fb8'], count: 34, width: S * 2.2, rise: S * 2.4, size: S * 0.16, alpha: 0.6 });
  g.restore();
}

/** Sosok bayangan putih (rancangan sendiri): pendekar berambut panjang dengan zirah berlempeng, kakinya mengabur. */
function whiteShadow(g: G, x: number, y: number, S: number, alpha: number, side: number, ms: number) {
  if (alpha <= 0.01) return;
  g.save();
  g.translate(x, y);
  g.scale(side * S, S); // satuan = satu petak, menghadap arah gerak
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  g.lineJoin = 'round';
  const sway = (i: number) => Math.sin(ms / 130 + i * 1.7) * 0.035;
  const fading = (top: string) => {
    const grad = g.createLinearGradient(0, -1, 0, 0.92);
    grad.addColorStop(0, top);
    grad.addColorStop(0.68, top);
    grad.addColorStop(1, 'rgba(214,206,255,0)');
    return grad;
  };
  const light = fading('#ffffff'), shade = fading('#cbc2f2'), line = fading('#7c6bb8');
  const shape = (points: number[], fill: CanvasGradient) => {
    g.beginPath();
    for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = line;
    g.lineWidth = 0.022;
    g.stroke();
  };
  // Rambut panjang jatuh sampai pinggang, ujungnya bergoyang.
  g.shadowColor = '#cfc6ff';
  g.shadowBlur = S * 0.25;
  shape([
    0, -1.0, 0.2, -0.92, 0.26, -0.66, 0.38, -0.5, 0.27, -0.48, 0.4 + sway(1), -0.2, 0.24, -0.26, 0.3 + sway(2), 0.02, 0.1, -0.2,
    -0.14, -0.2, -0.24 + sway(3), 0.34, -0.3, 0.06, -0.48 + sway(4), 0.36, -0.42, 0.0, -0.62 + sway(5), 0.12, -0.45, -0.24,
    -0.6 + sway(6), -0.24, -0.34, -0.52, -0.44 + sway(7), -0.56, -0.24, -0.82,
  ], shade);
  g.shadowBlur = 0;
  // Kaki melangkah dan rok zirah.
  shape([-0.2, 0.2, -0.04, 0.22, -0.1, 0.62, -0.22, 0.92, -0.34, 0.88, -0.25, 0.55], shade);
  shape([0.04, 0.22, 0.2, 0.2, 0.3, 0.55, 0.3, 0.92, 0.16, 0.92, 0.12, 0.58], light);
  shape([-0.2, 0.0, 0.2, 0.0, 0.29, 0.34, 0.08, 0.28, 0, 0.42, -0.1, 0.28, -0.3, 0.34], light);
  // Lengan.
  shape([-0.3, -0.42, -0.44, -0.08, -0.4, 0.22, -0.3, 0.24, -0.33, -0.06, -0.2, -0.3], shade);
  shape([0.3, -0.42, 0.46, -0.14, 0.56, 0.1, 0.46, 0.16, 0.34, -0.06, 0.2, -0.3], light);
  // Dada berlempeng dan pelindung pundak.
  shape([-0.25, -0.46, 0.25, -0.46, 0.17, 0.02, -0.17, 0.02], light);
  for (const py of [-0.27, -0.16, -0.05]) shape([-0.19, py, 0, py + 0.05, 0.19, py, 0, py + 0.085], shade);
  for (const m of [-1, 1]) {
    for (let i = 0; i < 3; i++) shape([m * 0.2, -0.5 + i * 0.09, m * (0.46 + i * 0.02), -0.46 + i * 0.1, m * (0.45 + i * 0.02), -0.37 + i * 0.1, m * 0.22, -0.42 + i * 0.09], light);
  }
  // Wajah, poni yang menutup satu sisi, dan mata.
  shape([-0.11, -0.76, 0.14, -0.76, 0.14, -0.62, 0.05, -0.49, -0.06, -0.56], light);
  shape([-0.15, -0.86, 0.16, -0.86, 0.17, -0.74, 0.04, -0.76, 0.0, -0.56, -0.05, -0.72, -0.17, -0.6], shade);
  g.fillStyle = '#6d3bd1';
  g.beginPath();
  g.ellipse(0.085, -0.68, 0.036, 0.021, 0, 0, TAU);
  g.fill();
  g.restore();
}

/** Tongkat Sage of Six Paths: batang hitam dengan lingkaran bercincin di ujungnya; dipegang di (x, y), mengarah `a`. */
function rikudoStaff(g: G, x: number, y: number, a: number, len: number, S: number) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  const head = S * 0.14;
  const shape = () => {
    g.beginPath();
    g.moveTo(-len * 0.2, 0);
    g.lineTo(len, 0);
    g.moveTo(len + head * 2, 0);
    g.arc(len + head, 0, head, 0, TAU);
    for (const dy of [-1, 1]) {
      g.moveTo(len + head * 1.25, dy * head * 1.35);
      g.arc(len + head, dy * head * 1.35, head * 0.25, 0, TAU);
    }
    g.stroke();
  };
  // Tepi ungu pucat di bawah batang hitam supaya terbaca di papan gelap.
  for (const [color, width] of [['#cfc4ff', 0.1], ['#0b0910', 0.055]] as const) {
    g.strokeStyle = color;
    g.lineWidth = S * width;
    shape();
  }
  g.restore();
}

export function madaraBasic(ctx: FxContext, tier: number): number {
  const s = scene(ctx);
  if (!s) return ctx.start + 200;
  const { st, from, to, ang, t0, S } = s;

  if (tier === 1) {
    // Susano'o penuh: raksasa berzirah chakra bangkit mengurung Madara, lalu menebas dengan pedang raksasa.
    const base = clamp(from.y + S * 0.75, S * 4.1, st.h);
    const x = clamp(from.x, S * 1.5, st.w - S * 1.5);
    const side = to.x >= x ? 1 : -1;
    const swingAt = t0 + 900;
    veil(st, t0, 2300, '#04102e', 0.55);
    st.act(t0, 2300, (g, p, ms) => {
      const rise = ease.out(clamp(ms / 620));
      const alpha = ease.pulse(p, 0.08, 0.8);
      // Ayunan: 0 = pedang terangkat di belakang, 1 = sudah menebas ke depan.
      const swing = ms < 620 ? 0 : ms < 900 ? -0.12 * ease.out((ms - 620) / 280) : lerp(-0.12, 1, ease.out(clamp((ms - 900) / 190)));
      susanoo(g, x, base, S, rise, alpha, side, swing, ms);
    });
    st.act(t0, 900, (g, ms) => embers(g, x, base, ms, { colors: [SUSANOO, SUSANOO_PALE], count: 40, width: S * 2.6, rise: S * 3.2, size: S * 0.1 }));
    st.act(swingAt, 520, (g, p) => slash(g, to.x, to.y, p, { length: S * 3.4, angle: ang + Math.PI / 2, color: SUSANOO, width: S * 0.8, curve: 0.2 }));
    const end = swingAt + 150;
    hit(st, end, to, SUSANOO, SUSANOO_PALE, 1.6, 130);
    title(st, t0 + 250, "SUSANO'O!", x, base - S * 4.1, S, SUSANOO_PALE, 0.42);
    flash(ctx, SUSANOO_PALE, end, 0.4);
    shake(ctx, 6, t0 + 300);
    shake(ctx, 13, end);
    // Gelombang tebasan mendorong musuh di sekitar sasaran menjauh.
    st.act(end, 620, (g, p) => shockRing(g, to.x, to.y, p, S * 1.9, SUSANOO_PALE, 7));
    for (const [pushed] of ctx.shoved) {
      const ps = ctx.spot(pushed.square);
      if (ps) st.act(end, 420, (g, p) => shockRing(g, ps.x, ps.y, p, S * 0.8, SUSANOO, 4));
    }
    return end;
  }

  // Limbo: bayangan putih Madara keluar dari tubuhnya, melesat ke sisi sasaran, lalu meninjunya.
  veil(st, t0, 1700, '#05040c', 0.7);
  const side = to.x >= from.x ? 1 : -1;
  const aimAt = Math.atan2(to.y - from.y, to.x - from.x);
  const beside = { x: to.x - Math.cos(aimAt) * S * 0.85, y: to.y - Math.sin(aimAt) * S * 0.85, size: S };
  const out = { x: from.x + side * S * 0.55, y: from.y, size: S };
  // Posisi bayangan: keluar dari tubuh, diam sejenak, lalu melesat ke sisi sasaran.
  const at = (ms: number) => {
    const peel = ease.out(clamp(ms / 300)), dash = ease.io(clamp((ms - 450) / 280));
    return { x: lerp(lerp(from.x, out.x, peel), beside.x, dash), y: lerp(lerp(from.y, out.y, peel), beside.y, dash) - Math.sin(ms / 160) * S * 0.04 };
  };
  st.act(t0, 1600, (g, p, ms) => {
    const fade = 1 - ease.in(clamp((ms - 1100) / 450));
    for (let i = 3; i >= 1; i--) {
      const lag = ms - i * 70;
      if (ms > 450 && ms < 900 && lag > 0) whiteShadow(g, at(lag).x, at(lag).y, S * 0.7, 0.26 / i, side, lag);
    }
    const now = at(ms);
    glow(g, now.x, now.y - S * 0.2, S * 1.3, '#ffffff', 0.28 * fade);
    whiteShadow(g, now.x, now.y - (1 - fade) * S * 0.5, S * 0.7, 0.95 * clamp(ms / 220) * fade, side, ms);
  });
  const end = t0 + 900;
  // Tongkat Rikudo: diangkat tinggi oleh bayangan, lalu dihantamkan ke sasaran.
  const reach = Math.hypot(to.x - beside.x, to.y - beside.y) - S * 0.1;
  st.act(t0 + 620, 640, (g, p) => {
    const t = p * 640;
    const lift = ease.out(clamp(t / 180)), strike = ease.in(clamp((t - 180) / 100));
    const a = aimAt - side * (2.3 * lift) * (1 - strike);
    g.globalAlpha = clamp(t / 100) * (1 - ease.in(clamp((p - 0.75) / 0.25)));
    rikudoStaff(g, beside.x, beside.y, a, reach, S);
  });
  st.act(end - 60, 300, (g, p) => slash(g, to.x, to.y, p, { length: S * 2.2, angle: aimAt + Math.PI / 2, color: '#d9d2ff', width: S * 0.3, curve: 0.5 }));
  st.act(end, 260, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.2, outer: S * 1.6, color: '#ffffff', count: 26, width: 3, seed: 33 }));
  hit(st, end, to, '#e8e4ff', '#ffffff', 1.1, 120);
  st.act(end, 900, (g, p) => ripple(g, to.x, to.y, p, S * 1.4, '#ffffff', 4));
  title(st, end + 100, 'LIMBO', to.x, to.y - S, S, '#ffffff');
  shake(ctx, 11, end);
  return end;
}

// ----- Meliodas -----
// Tebasan hitam-hijau, perisai pantul Full Counter, dan Assault Mode berapi kegelapan.
const DEMON = '#b026ff';
const COUNTER = '#3dffa0';

export const meliodas: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;

    if (tier === 0) {
      st.act(t0, 300, (g, p) => glow(g, from.x, from.y, S * 0.9 * ease.pulse(p, 0.4, 0.7), COUNTER, 0.5));
      st.act(t0 + 220, 380, (g, p) => slash(g, to.x, to.y, p, { length: S * 2.2, angle: ang + Math.PI / 2.6, color: COUNTER, width: S * 0.3, curve: 0.5 }));
      const end = t0 + 360;
      hit(st, end, to, COUNTER, '#d8ffe9', 0.85, 70);
      return end;
    }

    if (tier === 1) {
      // Full Counter: dinding cermin berbentuk kubah di sekeliling Meliodas.
      st.act(t0, 1500, (g, p, ms) => {
        const r = S * 0.85 * ease.back(clamp(p * 3)), a = ease.pulse(p, 0.12, 0.72);
        g.globalCompositeOperation = 'lighter';
        glow(g, from.x, from.y, r * 1.6, COUNTER, 0.35 * a);
        for (let k = 0; k < 2; k++) {
          g.strokeStyle = rgba(k ? '#ffffff' : COUNTER, a);
          g.lineWidth = k ? 1.5 : 5;
          g.beginPath();
          for (let i = 0; i <= 6; i++) {
            const t = (i / 6) * TAU + (k ? -ms : ms) / 900;
            const x = from.x + Math.cos(t) * r * (1 - k * 0.12), y = from.y + Math.sin(t) * r * (1 - k * 0.12);
            i ? g.lineTo(x, y) : g.moveTo(x, y);
          }
          g.stroke();
        }
        bladeLine(g, from.x - r * 0.7, from.y - r * 0.5, from.x + r * 0.7, from.y + r * 0.5, clamp((p - 0.3) * 3), a, { color: COUNTER, width: S * 0.14 });
      });
      const end = t0 + 450;
      st.act(end, 650, (g, p) => shockRing(g, from.x, from.y, p, S * 1.7, COUNTER, 6));
      title(st, end, 'FULL COUNTER!', from.x, from.y - S, S, COUNTER);
      return end;
    }

    // Assault Mode: kegelapan menelan Meliodas (sayap bayangan dan tanda iblis), ia melesat sebagai bayangan hitam,
    // mencabik sasaran bertubi-tubi dari segala arah, lalu kubah api hitam meledak.
    const marks = [to, ...others];
    const dash = t0 + 850;
    const end = t0 + 1900;
    veil(st, t0, 3000, '#0a0012', 0.78);
    st.act(t0, 1150, (g, p, ms) => {
      const grow = ease.out(clamp(ms / 450));
      const a = 1 - ease.in(clamp((p - 0.75) / 0.25));
      glow(g, from.x, from.y, S * 2.2 * grow, DEMON, 0.7 * a);
      // Sayap bayangan.
      for (const m of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const t = -0.95 + i * 0.36 + Math.sin(ms / 110 + i) * 0.07;
          const len = S * (2.5 - i * 0.28) * grow;
          darkSlash(g, from.x + m * S * 0.1, from.y, from.x + m * Math.cos(t) * len, from.y + Math.sin(t) * len, 1, a, S * 0.55, DEMON);
        }
      }
      darkFlames(g, from.x, from.y + S * 0.4, S * 0.55, ms, 0.75 * a * grow);
      demonMark(g, from.x, from.y - S * 1.05, S * 0.42 * ease.back(clamp((ms - 250) / 350)), a);
    });
    for (let i = 0; i < 2; i++) st.act(t0 + i * 220, 500, (g, p) => shockRing(g, from.x, from.y, 1 - p, S * 2.6, DEMON, 5));
    title(st, t0 + 150, 'ASSAULT MODE', from.x, from.y - S * 1.75, S, '#e08bff', 0.44);
    // Lesatan: garis hitam bertepi ungu dan bayangan susulan.
    st.act(dash, 420, (g, p) => {
      const head = ease.out(clamp(p * 2.4)), fade = 1 - ease.in(clamp((p - 0.3) / 0.7));
      darkSlash(g, from.x, from.y, to.x, to.y, head, fade, S * 1.1, DEMON);
    });
    for (const [i, k] of [0.2, 0.45, 0.7, 0.92].entries()) ghost(ctx, { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), size: S }, ctx.art(ctx.me), { delay: dash + i * 30, ms: 320, tint: DEMON });
    // Cabikan bertubi: tiap tebasan garis hitam panjang yang menyala ungu.
    const rand = rng(91);
    for (let i = 0; i < 14; i++) {
      const m = marks[i % marks.length];
      const a = rand() * Math.PI, len = S * (2.4 + rand() * 1.8), ox = (rand() - 0.5) * S * 0.6, oy = (rand() - 0.5) * S * 0.6;
      const at = dash + 160 + i * 55;
      const dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2;
      st.act(at, 340, (g, p) => darkSlash(g, m.x + ox - dx, m.y + oy - dy, m.x + ox + dx, m.y + oy + dy, ease.out(clamp(p * 3)), 1 - ease.in(p), S * 0.3, i % 3 ? DEMON : '#ff2bd6'));
      st.act(at, 260, (g, ms) => burst(g, m.x + ox, m.y + oy, ms, { colors: [DEMON, '#ff2bd6'], count: 6, speed: S * 1.1, life: 240, size: 1.5, seed: 100 + i }));
    }
    shake(ctx, 5, dash + 250);
    shake(ctx, 6, dash + 600);
    // Penutup: satu silang raksasa, lalu kubah api hitam.
    st.act(end - 180, 520, (g, p) => {
      for (const dir of [-1, 1]) darkSlash(g, to.x - S * 3, to.y - dir * S * 3, to.x + S * 3, to.y + dir * S * 3, ease.out(clamp(p * 3.5 - (dir > 0 ? 0.35 : 0))), 1 - ease.in(clamp((p - 0.4) / 0.6)), S * 0.62, '#ff2bd6');
    });
    st.freeze(end, 180);
    st.act(end, 1000, (g, p) => lightPillar(g, to.x, to.y + S * 0.4, p, S * 1.6, S * 5, DEMON));
    for (const [i, m] of marks.entries()) {
      const size = i ? 0.65 : 1;
      st.act(end + i * 70, 1000, (g, p, ms) => {
        const r = S * 2 * size * ease.back(clamp(p * 2.2)), fade = 1 - ease.in(clamp((p - 0.5) / 0.5));
        glow(g, m.x, m.y, r * 1.5, DEMON, 0.8 * fade);
        g.globalCompositeOperation = 'source-over';
        const dome = g.createRadialGradient(m.x, m.y, 0, m.x, m.y, Math.max(1, r));
        dome.addColorStop(0, rgba('#000000', fade));
        dome.addColorStop(0.72, rgba('#16002a', 0.95 * fade));
        dome.addColorStop(0.9, rgba(DEMON, 0.9 * fade));
        dome.addColorStop(1, rgba(DEMON, 0));
        g.fillStyle = dome;
        g.beginPath();
        g.arc(m.x, m.y, Math.max(0, r), 0, TAU);
        g.fill();
      });
      st.act(end + i * 70, 900, (g, ms) => burst(g, m.x, m.y, ms, { colors: [DEMON, '#ff2bd6', '#ffffff'], count: 34, speed: S * 2.6 * size, life: 850, size: 3, seed: 111 + i }));
    }
    for (let i = 0; i < 3; i++) st.act(end + i * 110, 700, (g, p) => shockRing(g, to.x, to.y, p, S * (2.4 + i * 0.7), i % 2 ? '#ff2bd6' : DEMON, 8));
    flash(ctx, '#d58bff', end, 0.65);
    shake(ctx, 17, end);
    shake(ctx, 8, end + 400);
    return end;
  },
};

/** Tebasan kegelapan: bilah runcing hitam bertepi menyala, dari pangkal ke ujung. */
export function darkSlash(g: G, x1: number, y1: number, x2: number, y2: number, p: number, alpha: number, width: number, edge: string) {
  if (p <= 0 || alpha <= 0.02) return;
  const x = lerp(x1, x2, p), y = lerp(y1, y2, p);
  const len = Math.hypot(x - x1, y - y1);
  if (len < 1) return;
  g.save();
  g.translate(x1, y1);
  g.rotate(Math.atan2(y - y1, x - x1));
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  // Sisinya cekung sehingga kedua ujung meruncing seperti jarum.
  for (const [w, color] of [[width, edge], [width * 0.45, '#06000b']] as const) {
    const belly = len * 0.62;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(belly * 0.8, -w * 0.08, belly, -w / 2);
    g.quadraticCurveTo(belly + (len - belly) * 0.2, -w * 0.08, len, 0);
    g.quadraticCurveTo(belly + (len - belly) * 0.2, w * 0.08, belly, w / 2);
    g.quadraticCurveTo(belly * 0.8, w * 0.08, 0, 0);
    g.fill();
  }
  g.restore();
}

/** Lidah api kegelapan: hitam bertepi ungu (digambar biasa, bukan cahaya). */
function darkFlames(g: G, x: number, y: number, S: number, ms: number, alpha: number) {
  if (alpha <= 0.02) return;
  g.save();
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  g.lineJoin = 'round';
  for (let i = 0; i < 4; i++) {
    const cx = x + (i - 1.5) * S * 0.3;
    const h = S * (0.75 + 0.55 * Math.sin((i / 3) * Math.PI) + 0.22 * Math.sin(ms / 70 + i * 2.1));
    const sway = Math.sin(ms / 120 + i) * S * 0.16;
    g.beginPath();
    g.moveTo(cx - S * 0.18, y);
    g.quadraticCurveTo(cx - S * 0.22, y - h * 0.5, cx + sway, y - h);
    g.quadraticCurveTo(cx + S * 0.2, y - h * 0.45, cx + S * 0.18, y);
    g.closePath();
    g.fillStyle = '#09000f';
    g.fill();
    g.strokeStyle = DEMON;
    g.lineWidth = Math.max(1.5, S * 0.04);
    g.stroke();
  }
  g.restore();
}

/** Tanda iblis (rancangan sendiri): pusaran bercabang yang menyala. */
function demonMark(g: G, x: number, y: number, r: number, alpha: number) {
  if (r <= 0 || alpha <= 0.02) return;
  g.save();
  g.translate(x, y);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  g.lineCap = 'round';
  for (const [width, color] of [[r * 0.34, DEMON], [r * 0.14, '#09000f']] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    for (const m of [-1, 1]) {
      g.beginPath();
      g.moveTo(0, r * 0.8);
      g.bezierCurveTo(m * r * 0.2, r * 0.1, m * r * 1.3, r * 0.3, m * r * 0.95, -r * 0.45);
      g.bezierCurveTo(m * r * 0.7, -r * 0.95, m * r * 0.15, -r * 0.6, m * r * 0.45, -r * 0.3);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(0, r * 0.8);
    g.lineTo(0, -r);
    g.stroke();
  }
  g.restore();
}

/** Pedang bayangan: bilah hitam panjang bertepi ungu, berdiri dengan gagang di (x, y) dan ujung ke atas. */
function shadowSword(g: G, x: number, y: number, height: number, S: number) {
  if (height < S * 0.1) return;
  const w = S * 0.2;
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#04000a';
  g.strokeStyle = '#a66bff';
  g.lineWidth = Math.max(1.5, S * 0.035);
  g.shadowColor = '#7b2cff';
  g.shadowBlur = S * 0.25;
  g.beginPath();
  g.moveTo(x, y - height);
  g.lineTo(x + w, y - height * 0.8);
  g.lineTo(x + w * 0.55, y - height * 0.24);
  g.lineTo(x + w * 2.4, y - height * 0.18); // pelindung tangan
  g.lineTo(x + w * 0.45, y - height * 0.15);
  g.lineTo(x + w * 0.35, y);
  g.lineTo(x - w * 0.35, y);
  g.lineTo(x - w * 0.45, y - height * 0.15);
  g.lineTo(x - w * 2.4, y - height * 0.18);
  g.lineTo(x - w * 0.55, y - height * 0.24);
  g.lineTo(x - w, y - height * 0.8);
  g.closePath();
  g.fill();
  g.stroke();
  g.shadowBlur = 0;
  g.strokeStyle = 'rgba(255,42,77,0.9)';
  g.lineWidth = Math.max(1, S * 0.022);
  g.beginPath();
  g.moveTo(x, y - height * 0.25);
  g.lineTo(x, y - height * 0.92);
  g.stroke();
}

// ----- Anos -----
// Jio Graze: matahari hitam. Kebangkitan: lingkaran sihir dan pilar cahaya. Venuzdonoa: pedang bayangan penghapus.
const ANOS_RED = '#ff2a4d';
const ANOS_PURPLE = '#7b2cff';

export const anos: HeroFx = {
  reveal: 1100, // sekutu yang dibangkitkan muncul di dalam pilar cahaya
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, t0, S } = s;

    if (tier === 0) {
      const circle = polar(from, s.ang, S * 0.5);
      st.act(t0, 900, (g, p, ms) => sealCircle(g, circle.x, circle.y, S * 0.6 * ease.out(clamp(p * 3)), ms, ANOS_RED, ease.pulse(p, 0.15, 0.7)));
      const sun = (g: G, x: number, y: number, r: number, ms: number) => {
        spiralOrb(g, x, y, r, ms, { color: ANOS_RED, core: '#ffd0d8', arms: 6, twist: 5, spin: 2 });
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = 'rgba(12,0,6,0.92)';
        g.beginPath();
        g.arc(x, y, r * 0.55, 0, TAU);
        g.fill();
      };
      st.act(t0 + 150, 400, (g, p, ms) => sun(g, circle.x, circle.y, S * 0.42 * ease.out(p), ms));
      st.act(t0 + 550, 320, (g, p, ms) => sun(g, lerp(circle.x, to.x, ease.in(p)), lerp(circle.y, to.y, ease.in(p)), S * 0.45, ms));
      const end = t0 + 870;
      hit(st, end, to, ANOS_RED, '#ffb3c0', 1.4, 100);
      st.act(end, 900, (g, p) => smokeCloud(g, to.x, to.y, p, S * 1.1, 31, '#3a0a14'));
      title(st, end + 40, 'JIO GRAZE', to.x, to.y - S, S, ANOS_RED);
      shake(ctx, 9, end);
      return end;
    }

    if (tier === 1) {
      const risen = ctx.after.pieces.filter((p) => !ctx.before.pieces.some((old) => old.id === p.id)).map((p) => ctx.spot(p.square)).filter((v): v is Point => !!v);
      st.act(t0, 1800, (g, p, ms) => sealCircle(g, from.x, from.y + S * 0.3, S * 0.9 * ease.out(clamp(p * 3)), ms, ANOS_PURPLE, ease.pulse(p, 0.1, 0.75)));
      for (const r of risen) {
        st.act(t0 + 300, 1600, (g, p, ms) => sealCircle(g, r.x, r.y + S * 0.3, S * 0.8 * ease.out(clamp(p * 3)), -ms, '#ffd86b', ease.pulse(p, 0.1, 0.75)));
        st.act(t0 + 700, 1200, (g, p) => lightPillar(g, r.x, r.y + S * 0.35, p, S * 0.9, S * 3, '#ffd86b'));
        st.act(t0 + 1100, 900, (g, ms) => burst(g, r.x, r.y, ms, { colors: ['#ffd86b', '#ffffff'], count: 28, speed: S * 1.5, life: 850, seed: 33 }));
      }
      title(st, t0 + 500, 'RESURRECTION', from.x, from.y - S, S, '#ffd86b');
      return t0 + 1100;
    }

    // Venuzdonoa: pedang terbit dari bayangan Anos, berputar mengarah ke sasaran, lalu menembak.
    const side = to.x >= from.x ? 1 : -1;
    const rest = { x: clamp(from.x + side * S * 0.5, S * 0.4, st.w - S * 0.4), y: from.y + S * 0.35 };
    const aimAt = Math.atan2(to.y - from.y, to.x - from.x);
    // Saat membidik, gagang di dekat Anos dan ujung bilah berhenti sebelum sasaran.
    const grip = polar(from, aimAt, S * 0.15);
    const reach = Math.min(S * 2.2, Math.max(S * 0.8, Math.hypot(to.x - grip.x, to.y - grip.y) - S * 0.55));
    const tip = polar(grip, aimAt, reach);
    veil(st, t0, 3000, '#030008', 0.86);
    // Genangan bayangan di kaki Anos.
    st.act(t0 + 100, 2400, (g, p, ms) => {
      const a = ease.pulse(p, 0.08, 0.8), r = S * 1.5 * ease.out(clamp(p * 4));
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = `rgba(0,0,0,${0.95 * a})`;
      g.beginPath();
      for (let i = 0; i <= 48; i++) {
        const t = (i / 48) * TAU, k = 1 + 0.14 * Math.sin(t * 7 + ms / 140) + 0.08 * Math.sin(t * 13 - ms / 90);
        g.lineTo(from.x + Math.cos(t) * r * k, rest.y + Math.sin(t) * r * 0.34 * k);
      }
      g.fill();
      g.strokeStyle = rgba(ANOS_PURPLE, 0.8 * a);
      g.lineWidth = 2;
      g.stroke();
    });
    // Pedang: terbit tegak (0–650 ms), lalu berputar membidik (700–1050 ms).
    st.act(t0 + 350, 2300, (g, p, ms) => {
      const up = ease.io(clamp(ms / 600));
      const turn = ease.io(clamp((ms - 700) / 350));
      const alpha = 1 - ease.in(clamp((p - 0.8) / 0.2));
      const upright = Math.min(S * 3.1, rest.y - S * 0.2);
      const x = lerp(rest.x, grip.x, turn), y = lerp(rest.y, grip.y, turn);
      const length = lerp(upright * up, reach, turn);
      for (let i = 0; i < 4; i++) {
        const off = Math.sin(ms / 170 + i * 1.9) * S * 0.3;
        g.globalAlpha = alpha * 0.7 * (1 - turn);
        waveRibbon(g, rest.x + off, rest.y, rest.x - off * 0.3, rest.y - upright * up * (0.5 + i * 0.12), 1, 0.05, ms + i * 300, { color: '#2a0752', core: '#000000', width: S * 0.22, amp: S * 0.14, waves: 2 });
      }
      g.globalAlpha = alpha;
      glow(g, x, y, S * 1.3, ANOS_PURPLE, 0.55 * up);
      g.translate(x, y);
      // Putaran lewat sisi terpendek dari posisi tegak (-90°) ke arah sasaran.
      const delta = Math.atan2(Math.sin(aimAt + Math.PI / 2), Math.cos(aimAt + Math.PI / 2));
      g.rotate(delta * turn);
      shadowSword(g, 0, 0, length, S);
    });
    title(st, t0 + 750, 'VENUZDONOA', from.x, from.y - S * 1.7, S, '#c9a6ff', 0.42);
    // Tenaga berkumpul di ujung bilah, lalu ditembakkan.
    st.act(t0 + 1400, 320, (g, p, ms) => {
      const r = S * 0.32 * ease.out(p);
      glow(g, tip.x, tip.y, r * 3, ANOS_PURPLE, p);
      spiralOrb(g, tip.x, tip.y, r, ms, { color: ANOS_PURPLE, core: '#ffffff', arms: 4, spin: 3 });
    });
    const fire = t0 + 1720;
    const end = fire + 130;
    st.act(fire, 700, (g, p, ms) => {
      const ext = ease.out(clamp(p * 5));
      const fade = 1 - ease.in(clamp((p - 0.45) / 0.55));
      beamLine(g, tip.x, tip.y, to.x, to.y, ext, ms, { layers: [ANOS_PURPLE, '#c9a6ff', '#ffffff'], width: S * 0.75 * fade + 2, wobble: S * 0.05, fade });
      g.globalCompositeOperation = 'source-over';
      bladeLine(g, tip.x, tip.y, to.x, to.y, ext, fade, { color: '#000000', core: '#000000', width: S * 0.2 });
    });
    st.freeze(end, 200);
    st.act(end, 600, (g, p) => fireball(g, to.x, to.y, p, S * 1.3, ANOS_PURPLE, '#ffffff'));
    st.act(end, 700, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.3, outer: S * 2.2, color: '#c9a6ff', count: 40, width: 2.4, seed: 63 }));
    // Sasaran terhapus: serpihan gelap terangkat lalu lenyap.
    const rand = rng(61);
    const bits = Array.from({ length: 70 }, () => ({ x: (rand() - 0.5) * S * 0.9, y: (rand() - 0.5) * S * 0.9, lift: 0.6 + rand() * 1.6, size: S * (0.03 + rand() * 0.07), wait: rand() * 0.25 }));
    st.act(end + 120, 1300, (g, p) => {
      g.globalCompositeOperation = 'source-over';
      for (const b of bits) {
        const q = clamp((p - b.wait) / (1 - b.wait));
        const size = b.size * (1 - q);
        if (size <= 0) continue;
        g.fillStyle = '#05000c';
        g.strokeStyle = rgba(ANOS_PURPLE, 1 - q);
        g.lineWidth = 1.2;
        const x = to.x + b.x * (1 + q * 0.6), y = to.y + b.y - S * b.lift * ease.in(q);
        g.fillRect(x - size, y - size, size * 2, size * 2);
        g.strokeRect(x - size, y - size, size * 2, size * 2);
      }
    });
    st.act(end + 100, 800, (g, p) => shockRing(g, to.x, to.y, 1 - p, S * 2.2, '#c9a6ff', 3)); // runtuh ke dalam
    flash(ctx, '#d9b8ff', end, 0.45);
    shake(ctx, 10, end);
    return end;
  },
};

// ----- Makima -----
// "Bang" dengan jari, rantai kendali, dan kontrak berupa rantai yang mengikat.
const BLOOD = '#e0243c';
const CHAIN = '#d9c6a5';

/** Mata berlingkar yang menatap. */
/** Satu mata besar: kelopak membuka, iris emas berlingkar-lingkar, pupil merah. `open` 0..1. */
function bigEye(g: G, x: number, y: number, w: number, open: number, ms: number, alpha: number, mirror: number) {
  if (w <= 0 || alpha <= 0.02) return;
  const h = w * 0.3 * Math.max(0.04, open);
  g.save();
  g.translate(x, y);
  g.scale(mirror, 1);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  g.lineCap = 'round';
  const outline = () => {
    g.beginPath();
    g.moveTo(-w / 2, h * 0.15);
    g.bezierCurveTo(-w * 0.25, -h * 1.25, w * 0.2, -h * 1.35, w / 2, -h * 0.25);
    g.bezierCurveTo(w * 0.22, h, -w * 0.22, h * 1.1, -w / 2, h * 0.15);
    g.closePath();
  };
  g.save();
  outline();
  g.fillStyle = '#f6e9e4';
  g.fill();
  g.clip();
  const r = w * 0.21;
  const iris = g.createRadialGradient(0, 0, 0, 0, 0, r);
  iris.addColorStop(0, '#fff3a0');
  iris.addColorStop(0.6, '#ffb521');
  iris.addColorStop(1, '#b8420a');
  g.fillStyle = iris;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  g.strokeStyle = '#6b1c04';
  g.lineWidth = Math.max(1, r * 0.075);
  for (const k of [1, 0.76, 0.52, 0.3]) {
    g.beginPath();
    g.arc(0, 0, r * k, 0, TAU);
    g.stroke();
  }
  g.fillStyle = '#3a0006';
  g.beginPath();
  g.arc(0, 0, r * 0.13, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.beginPath();
  g.arc(-r * 0.38, -r * 0.4, r * 0.11, 0, TAU);
  g.fill();
  g.restore();
  // Garis kelopak atas yang tebal dan ekor matanya.
  g.strokeStyle = '#12000a';
  g.lineWidth = Math.max(2, w * 0.035);
  g.beginPath();
  g.moveTo(-w / 2, h * 0.15);
  g.bezierCurveTo(-w * 0.25, -h * 1.25, w * 0.2, -h * 1.35, w / 2, -h * 0.25);
  g.lineTo(w * 0.58, -h * 0.75);
  g.stroke();
  g.lineWidth = Math.max(1, w * 0.012);
  outline();
  g.stroke();
  g.globalCompositeOperation = 'lighter';
  glow(g, 0, 0, w * 0.34 * open, '#ffb02e', 0.45 * alpha);
  g.restore();
}

/** Tatapan sinematik: pita gelap melintasi papan, sepasang mata terbuka lalu menyala. */
function gaze(st: Stage, at: number, dur: number, S: number) {
  st.act(at, dur, (g, p, ms) => {
    const inOut = 1 - ease.in(clamp((p - 0.8) / 0.2));
    const band = S * 2.5 * ease.out(clamp(p * 5)) * inOut;
    const cy = st.h * 0.4;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(14,0,4,0.93)';
    g.fillRect(0, cy - band / 2, st.w, band);
    g.fillStyle = BLOOD;
    g.fillRect(0, cy - band / 2 - 2, st.w, 2);
    g.fillRect(0, cy + band / 2, st.w, 2);
    const open = ease.back(clamp((p - 0.1) / 0.28));
    const zoom = 1 + 0.12 * p;
    for (const side of [-1, 1]) bigEye(g, st.w / 2 + side * S * 1.9 * zoom, cy, S * 3 * zoom, open, ms, inOut, side);
  });
  st.act(at + dur * 0.55, 260, (g, p) => {
    for (const side of [-1, 1]) glow(g, st.w / 2 + side * S * 1.9, st.h * 0.4, S * 1.6 * (0.4 + p), '#ffe08a', (1 - p) * 0.9);
  });
}

/** Hantaman Makima: garis tekanan dan percikan saja, tanpa lingkaran. */
function crush(st: Stage, at: number, to: Point, a: string, b: string) {
  const S = to.size;
  st.act(at, 420, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.25, outer: S * 2, color: b, count: 36, width: 2.6, seed: 21 }));
  st.act(at, 850, (g, ms) => burst(g, to.x, to.y, ms, { colors: [a, b, '#ffffff'], count: 30, speed: S * 1.7, life: 750, size: 2.6, seed: 23 }));
}

export const makima: HeroFx = {
  // Bang: tembak dulu di tempat, baru melangkah ke petak sasaran.
  moveAt: (tier) => (tier === 0 ? 1750 : undefined),
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, S } = s;

    // Setiap jurus diawali tatapan matanya; serangan menyusul setelah mata menyala.
    const look = tier === 0 ? 800 : 1150;
    gaze(st, s.t0, look, S);
    const t0 = s.t0 + look * 0.8;

    if (tier === 0) {
      // Bang: telunjuk diarahkan, hening sebentar, lalu sasaran remuk seketika tanpa proyektil.
      st.act(t0, 620, (g, p) => {
        const tip = polar(from, ang, S * 0.45);
        glow(g, tip.x, tip.y, S * 0.35 * ease.in(p), '#ffffff', 0.9);
      });
      const end = t0 + 650;
      // Letusan di ujung telunjuk dan garis tembak kilat ke sasaran.
      const tip = polar(from, ang, S * 0.45);
      st.act(end - 90, 260, (g, p) => {
        glow(g, tip.x, tip.y, S * 0.7 * (1 - p), '#ffffff', 1);
        shockRing(g, tip.x, tip.y, p, S * 0.8, '#ffd6dc', 4);
        bladeLine(g, tip.x, tip.y, to.x, to.y, ease.out(clamp(p * 3)), 1 - p, { color: BLOOD, width: S * 0.12 });
      });
      st.freeze(end, 130);
      crush(st, end, to, BLOOD, '#ffd6dc');
      title(st, end, 'BANG.', to.x, to.y - S * 0.9, S, BLOOD, 0.4);
      shake(ctx, 8, end);
      return end;
    }

    if (tier === 1) {
      // Kendali: benang rantai menjerat sasaran lalu menariknya ke sisi Makima.
      veil(st, t0, 1500, '#1a0308', 0.4);
      st.act(t0 + 200, 1200, (g, p) => {
        g.globalAlpha = 1 - ease.in(clamp((p - 0.8) / 0.2));
        const pulled = ease.io(clamp((p - 0.45) / 0.3));
        const end = { x: lerp(to.x, from.x + Math.cos(ang) * S, pulled), y: lerp(to.y, from.y + Math.sin(ang) * S, pulled), size: S };
        chain(g, from, end, ease.out(clamp(p * 3)), CHAIN, 1, S * 0.35 * (1 - clamp(p * 2.5)));
      });
      const end = t0 + 780;
      crush(st, end, to, BLOOD, '#ffd6dc');
      title(st, t0 + 500, 'CONTROL', to.x, to.y - S * 0.9, S, BLOOD, 0.3);
      return end;
    }

    // Kontrak: rantai datang dari segala arah, mengikat, lalu sasaran berganti pihak.
    veil(st, t0, 2300, '#22040a', 0.68);
    for (let i = 0; i < 6; i++) {
      const origin = polar(to, (i / 6) * TAU + 0.4, S * 3.2);
      st.act(t0 + 350 + i * 80, 1500 - i * 80, (g, p) => {
        g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
        chain(g, origin, to, ease.out(clamp(p * 3)), CHAIN, 1, S * 0.2 * (1 - clamp(p * 2)));
      });
    }
    const end = t0 + 1250;
    st.freeze(end, 130);
    crush(st, end, to, BLOOD, '#ffc24a');
    title(st, end + 60, 'CONTRACT', to.x, to.y - S * 1.1, S, BLOOD, 0.4);
    flash(ctx, BLOOD, end, 0.45);
    shake(ctx, 8, end);
    return end;
  },
};

// ----- Erza -----
// Tiap serangan didahului pergantian zirah (cahaya Requip), lalu pedang, tombak, atau tebasan besar.
const STEEL = '#e6eefc';

/** Ganti zirah: kolom cahaya, lempeng logam terbang menyatu ke tubuh, lalu kilat. */
function requip(st: Stage, at: number, from: Point, color: string, name: string) {
  const S = from.size;
  st.act(at, 620, (g, p) => {
    lightPillar(g, from.x, from.y + S * 0.45, p, S * 0.95, S * 3, color);
    glow(g, from.x, from.y, S * 1.3 * ease.pulse(p, 0.5, 0.7), color, 0.85);
  });
  const rand = rng(97);
  const plates = Array.from({ length: 16 }, (_, i) => ({ a: (i / 16) * TAU + rand(), d: S * (1.6 + rand()), tx: (rand() - 0.5) * S * 0.5, ty: (rand() - 0.5) * S * 0.7, size: S * (0.09 + rand() * 0.09), spin: rand() * 7 }));
  st.act(at, 470, (g, p) => {
    const q = ease.io(clamp(p * 1.15));
    g.globalCompositeOperation = 'source-over';
    for (const pl of plates) {
      const x = lerp(from.x + Math.cos(pl.a) * pl.d, from.x + pl.tx, q), y = lerp(from.y + Math.sin(pl.a) * pl.d, from.y + pl.ty, q);
      g.save();
      g.translate(x, y);
      g.rotate(pl.spin * (1 - q));
      g.fillStyle = STEEL;
      g.strokeStyle = color;
      g.lineWidth = 1.5;
      g.globalAlpha = clamp(p * 5) * (1 - ease.in(clamp((p - 0.8) / 0.2)));
      g.beginPath();
      g.moveTo(-pl.size, -pl.size * 0.4);
      g.lineTo(pl.size * 0.3, -pl.size * 0.8);
      g.lineTo(pl.size, pl.size * 0.2);
      g.lineTo(-pl.size * 0.2, pl.size * 0.7);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    }
  });
  st.act(at + 430, 420, (g, p) => {
    shockRing(g, from.x, from.y, p, S * 1.5, color, 5);
    glow(g, from.x, from.y, S * 0.9 * (1 - p), '#ffffff', 1 - p);
  });
  title(st, at + 200, name, from.x, from.y + S * 0.95, S, color, 0.25);
}

/** Sayap zirah: deretan bilah yang mekar di kiri dan kanan. */
function bladeWings(g: G, x: number, y: number, S: number, open: number, alpha: number) {
  if (open <= 0 || alpha <= 0.02) return;
  g.save();
  g.globalAlpha = alpha;
  for (const m of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const a = -1.15 + i * 0.32;
      const root = S * 0.3, len = S * (2 - i * 0.17) * open;
      const tx = x + m * (root + Math.cos(a) * len), ty = y + Math.sin(a) * len - S * 0.15;
      weapon(g, tx, ty, Math.atan2(ty - y, tx - x), len * 0.9, STEEL, '#56678f');
    }
  }
  g.restore();
}

export const erza: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;

    if (tier === 0) {
      // Tebasan biasa: satu sabetan pedang menyilang sasaran.
      const end = t0 + 240;
      st.act(t0 + 80, 420, (g, p) => {
        bladeLine(g, to.x - S * 0.9, to.y - S * 0.8, to.x + S * 0.9, to.y + S * 0.8, ease.out(clamp(p * 2.6)), 1 - ease.in(p), { color: '#7fc4ff', width: S * 0.22 });
      });
      hit(st, end, to, '#7fc4ff', STEEL, 0.9, 60);
      shake(ctx, 4, end);
      return end;
    }

    if (tier === 1) {
      // Zirah Roda Surga: sayap bilah mekar, lingkaran pedang berputar di belakang, lalu hujan pedang menancap.
      veil(st, t0, 2300, '#061226', 0.5);
      requip(st, t0, from, '#7fc4ff', "HEAVEN'S WHEEL");
      const marks = [to, ...others];
      const count = 14;
      const volley = t0 + 1050;
      st.act(t0 + 430, 1500, (g, p, ms) => bladeWings(g, from.x, from.y, S, ease.back(clamp(ms / 350)), 1 - ease.in(clamp((p - 0.75) / 0.25))));
      const wheel = (i: number, ms: number) => polar({ ...from, y: from.y - S * 0.35 }, (i / count) * TAU + ms / 420, S * 1.45);
      for (let i = 0; i < count; i++) {
        const m = marks[i % marks.length];
        const launch = volley + i * 38;
        const born = t0 + 500 + i * 22;
        st.act(born, launch - born, (g, p, ms) => {
          const at = wheel(i, ms + born);
          const aim = ease.io(clamp((p - 0.55) / 0.45));
          // Ujung pedang berbalik dari arah keluar lingkaran menuju sasaran.
          const out = Math.atan2(at.y - (from.y - S * 0.35), at.x - from.x);
          const goal = Math.atan2(m.y - at.y, m.x - at.x);
          const dir = out + Math.atan2(Math.sin(goal - out), Math.cos(goal - out)) * aim;
          g.globalAlpha = clamp(p * 6);
          glow(g, at.x, at.y, S * 0.35, '#7fc4ff', 0.55);
          weapon(g, at.x, at.y, dir, S * 0.75, STEEL, '#56678f');
        });
        const hitX = m.x + ((i % 3) - 1) * S * 0.16, hitY = m.y + ((i % 5) - 2) * S * 0.09;
        st.act(launch, 180, (g, p) => {
          const a = wheel(i, launch), dir = Math.atan2(hitY - a.y, hitX - a.x);
          const x = lerp(a.x, hitX, ease.in(p)), y = lerp(a.y, hitY, ease.in(p));
          bladeLine(g, a.x, a.y, x, y, 1, 0.8 * (1 - p * 0.5), { color: '#7fc4ff', width: S * 0.16 });
          weapon(g, x, y, dir, S * 0.8, STEEL, '#56678f');
        });
        st.act(launch + 180, 700, (g, p) => {
          const a = wheel(i, launch);
          g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
          weapon(g, hitX, hitY, Math.atan2(hitY - a.y, hitX - a.x), S * 0.65, STEEL, '#56678f'); // tertancap
        });
        st.act(launch + 180, 350, (g, ms) => burst(g, hitX, hitY, ms, { colors: ['#7fc4ff', '#ffffff'], count: 9, speed: S * 0.9, life: 320, seed: 60 + i }));
      }
      const end = volley + 14 * 38 + 180;
      for (const m of marks) hit(st, end, m, '#7fc4ff', STEEL, m === to ? 1.3 : 0.9, m === to ? 110 : 0);
      st.act(end, 600, (g, p) => {
        for (let i = 0; i < 4; i++) bladeLine(g, to.x - Math.cos(i * 0.785) * S * 2, to.y - Math.sin(i * 0.785) * S * 2, to.x + Math.cos(i * 0.785) * S * 2, to.y + Math.sin(i * 0.785) * S * 2, ease.out(clamp(p * 3)), 1 - p, { color: '#7fc4ff', width: S * 0.18 });
      });
      shake(ctx, 4, volley + 200);
      shake(ctx, 10, end);
      return end;
    }

    // Zirah Nakagami: tombak emas ditarik ke belakang sambil menyedot tenaga, lalu satu tusukan melepas gelombang tombak menembus.
    veil(st, t0, 3000, '#1a1002', 0.72);
    requip(st, t0, from, GOLD, 'NAKAGAMI ARMOR');
    const release = t0 + 1550;
    const end = release + 170;
    const L = S * 3;
    const hold = polar(from, ang, -S * 0.55);
    const reach = polar(from, ang, S * 0.6);
    st.act(t0 + 450, release - t0 + 200, (g, p, ms) => {
      // Tarik ke belakang, bergetar, lalu tusuk ke depan saat dilepas.
      const pull = ease.out(clamp(ms / 450));
      const thrust = ease.out(clamp((ms - (release - t0 - 450)) / 130));
      const jitter = Math.sin(ms / 15) * S * 0.035 * clamp(ms / 1100) * (1 - thrust);
      const x = lerp(lerp(from.x, hold.x, pull), reach.x, thrust) + jitter;
      const y = lerp(lerp(from.y, hold.y, pull), reach.y, thrust) + jitter;
      const tip = { x: x + Math.cos(ang) * L * 0.55, y: y + Math.sin(ang) * L * 0.55 };
      g.globalAlpha = 1 - ease.in(clamp((p - 0.88) / 0.12));
      goldSpear(g, tip.x, tip.y, ang, L * ease.back(clamp(p * 4)), S);
    });
    st.act(t0 + 550, 1000, (g, p, ms) => {
      const k = ease.out(p);
      const tip = polar(hold, ang, L * 0.55);
      // Tenaga tersedot ke ujung tombak.
      for (let i = 0; i < 22; i++) {
        const t = (i / 22) * TAU + i, q = (p * 2.2 + i * 0.137) % 1;
        const r = S * 3.4 * (1 - q);
        bladeLine(g, tip.x + Math.cos(t) * (r + S * 0.6), tip.y + Math.sin(t) * (r + S * 0.6), tip.x + Math.cos(t) * r, tip.y + Math.sin(t) * r, 1, q, { color: GOLD, width: S * 0.1 });
      }
      spiralOrb(g, tip.x, tip.y, S * 0.42 * k, ms * 2, { color: GOLD, core: '#fff6d0', arms: 5, twist: 5, spin: 3 });
      embers(g, from.x, from.y + S * 0.35, ms, { colors: [GOLD, '#ff9a3a'], count: 34, width: S, rise: S * 2, size: S * 0.11 });
    });
    title(st, release - 300, 'NAKAGAMI STRIKE!', from.x, from.y - S * 1.5, S, GOLD, 0.38);
    const start = polar(reach, ang, L * 0.55);
    const far = polar(to, ang, S * 3.4);
    st.act(release, 900, (g, p, ms) => {
      const travel = ease.out(clamp(p * 2.6));
      const fade = 1 - ease.in(clamp((p - 0.45) / 0.55));
      const x = lerp(start.x, far.x, travel), y = lerp(start.y, far.y, travel);
      beamLine(g, start.x, start.y, x, y, 1, ms, { layers: ['#e89b00', GOLD, '#fffbe6'], width: S * 0.9 * fade + 2, wobble: S * 0.07, fade });
      // Mata tombak cahaya raksasa di kepala gelombang.
      g.translate(x, y);
      g.rotate(ang);
      g.globalCompositeOperation = 'lighter';
      for (const [scale, color] of [[1, rgba(GOLD, fade)], [0.6, rgba('#ffffff', fade)]] as const) {
        const R = S * 2.4 * scale;
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(R * 0.75, 0);
        g.quadraticCurveTo(-R * 0.1, -R * 0.16, -R * 0.45, -R * 0.55);
        g.quadraticCurveTo(-R * 0.3, -R * 0.1, -R * 0.75, 0);
        g.quadraticCurveTo(-R * 0.3, R * 0.1, -R * 0.45, R * 0.55);
        g.quadraticCurveTo(-R * 0.1, R * 0.16, R * 0.75, 0);
        g.fill();
      }
    });
    st.freeze(end, 190);
    st.act(end, 700, (g, p) => bladeLine(g, from.x, from.y, far.x, far.y, 1, 1 - ease.in(p), { color: '#ffffff', width: S * 0.3 * (1 - p) }));
    hit(st, end, to, GOLD, '#fff6d0', 2.1, 0);
    for (const [i, v] of others.entries()) hit(st, end + 90 + i * 80, v, GOLD, '#fff6d0', 1.1, 0);
    st.act(end, 1100, (g, p, ms) => embers(g, to.x, to.y, ms, { colors: [GOLD, '#ffffff'], count: 40, width: S * 2.4, rise: S * 2.2, size: S * 0.1 * (1 - p * 0.5) }));
    for (let i = 1; i <= 2; i++) st.act(end + i * 130, 700, (g, p) => shockRing(g, to.x, to.y, p, S * (2.2 + i * 0.8), GOLD, 8));
    flash(ctx, '#fff0b8', end, 0.7);
    shake(ctx, 18, end);
    shake(ctx, 8, end + 430);
    return end;
  },
};

/** Tombak emas Nakagami (rancangan sendiri): mata tombak ramping di ujung (x, y), gagang panjang ke belakang. */
function goldSpear(g: G, x: number, y: number, a: number, length: number, S: number) {
  if (length < S * 0.3) return;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.shadowColor = GOLD;
  g.shadowBlur = S * 0.4;
  const metal = g.createLinearGradient(0, -S * 0.25, 0, S * 0.25);
  metal.addColorStop(0, '#fff6c8');
  metal.addColorStop(0.5, GOLD);
  metal.addColorStop(1, '#b47a00');
  g.fillStyle = metal;
  g.strokeStyle = '#7a4d00';
  g.lineWidth = Math.max(1, S * 0.025);
  const head = S * 1.15;
  const shape = (pts: [number, number][]) => {
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
    g.fill();
    g.stroke();
  };
  shape([[-length, -S * 0.085], [-head, -S * 0.085], [-head, S * 0.085], [-length, S * 0.085]]); // gagang
  shape([[0, 0], [-head * 0.62, -S * 0.3], [-head, -S * 0.09], [-head, S * 0.09], [-head * 0.62, S * 0.3]]); // mata tombak
  for (const m of [-1, 1]) shape([[-head * 0.95, m * S * 0.06], [-head * 1.35, m * S * 0.34], [-head * 1.15, m * S * 0.06]]); // sirip
  shape([[-length - S * 0.22, 0], [-length, -S * 0.11], [-length + S * 0.16, 0], [-length, S * 0.11]]); // pangkal
  g.shadowBlur = 0;
  g.beginPath();
  g.moveTo(-head * 0.06, 0);
  g.lineTo(-head * 0.9, 0);
  g.stroke();
  g.restore();
}

// ----- Gilgamesh -----
// Gerbang emas terbuka di udara dan menembakkan senjata, rantai langit, lalu pedang pemisah dunia.
const GOLD = '#ffd45a';
const EA_RED = '#ff2f2f';

/** Gerbang: riak emas lonjong. */
function portal(g: G, x: number, y: number, r: number, ms: number, alpha: number) {
  if (r <= 0 || alpha <= 0) return;
  g.globalCompositeOperation = 'lighter';
  glow(g, x, y, r * 1.5, GOLD, 0.6 * alpha);
  for (let i = 0; i < 4; i++) {
    const q = (ms / 500 + i / 4) % 1;
    g.strokeStyle = rgba(i % 2 ? '#fff6d0' : GOLD, (1 - q) * alpha);
    g.lineWidth = 2.5;
    g.beginPath();
    g.ellipse(x, y, r * q, r * q * 0.75, 0, 0, TAU);
    g.stroke();
  }
}

export const gilgamesh: HeroFx = {
  // Gate of Babylon: semua pedang selesai menghujam dulu, baru Gilgamesh melangkah.
  moveAt: (tier) => (tier === 0 ? 1600 : undefined),
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;

    if (tier === 0) {
      const marks = [to, ...others];
      const count = 9;
      for (let i = 0; i < count; i++) {
        const m = marks[i % marks.length];
        // Gerbang berjajar membentuk kipas di belakang Gilgamesh.
        const gate = polar(from, ang + Math.PI + (i - 4) * 0.36, S * (0.9 + (i % 3) * 0.35));
        const dir = Math.atan2(m.y - gate.y, m.x - gate.x);
        const open = t0 + i * 40;
        st.act(open, 1200, (g, p, ms) => portal(g, gate.x, gate.y, S * 0.45 * ease.back(clamp(p * 4)), ms, ease.pulse(p, 0.1, 0.75)));
        st.act(open + 260, 320, (g, p) => {
          const out = polar(gate, dir, S * 0.5 * ease.out(p));
          weapon(g, out.x, out.y, dir, S * 0.8 * p, '#fff1bd', '#8a6a1c', i % 3 === 0);
        });
        st.act(open + 580, 240, (g, p) => {
          const a = polar(gate, dir, S * 0.5);
          const x = lerp(a.x, m.x, ease.in(p)), y = lerp(a.y, m.y, ease.in(p));
          bladeLine(g, a.x, a.y, x, y, 1, 0.8 * (1 - p), { color: GOLD, width: S * 0.1 });
          weapon(g, x, y, dir, S * 0.8, '#fff1bd', '#8a6a1c', i % 3 === 0);
        });
        st.act(open + 820, 450, (g, ms) => burst(g, m.x, m.y, ms, { colors: [GOLD, '#ffffff'], count: 12, speed: S, life: 400, seed: 70 + i }));
      }
      const end = t0 + 860;
      for (const m of marks) hit(st, end, m, GOLD, '#fff6d0', 0.8, m === to ? 80 : 0);
      title(st, t0 + 100, 'GATE OF BABYLON', from.x, from.y - S * 1.5, S, GOLD, 0.3);
      shake(ctx, 7, end);
      return end;
    }

    if (tier === 1) {
      // Enkidu: rantai keluar dari gerbang di empat sisi dan membelit sasaran.
      for (let i = 0; i < 4; i++) {
        const gate = polar(to, (i / 4) * TAU + Math.PI / 4, S * 2);
        st.act(t0 + i * 90, 1500 - i * 90, (g, p, ms) => {
          portal(g, gate.x, gate.y, S * 0.5 * ease.back(clamp(p * 4)), ms, ease.pulse(p, 0.1, 0.8));
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = 1 - ease.in(clamp((p - 0.8) / 0.2));
          chain(g, gate, to, ease.in(clamp((p - 0.15) * 3)), GOLD, 1, S * 0.25 * (1 - clamp((p - 0.4) * 4)));
        });
      }
      const end = t0 + 800;
      st.freeze(end, 100);
      st.act(end, 800, (g, p) => {
        g.strokeStyle = rgba(GOLD, 1 - ease.in(p));
        g.lineWidth = 4;
        for (let i = 0; i < 3; i++) {
          g.beginPath();
          g.ellipse(to.x, to.y + (i - 1) * S * 0.24, S * lerp(0.8, 0.44, ease.out(clamp(p * 4))), S * 0.14, 0, 0, TAU);
          g.stroke();
        }
      });
      st.act(end, 700, (g, p) => shockRing(g, to.x, to.y, p, S * 1.4, GOLD, 5));
      title(st, end + 40, 'ENKIDU!', to.x, to.y - S, S, GOLD);
      shake(ctx, 6, end);
      return end;
    }

    // Enuma Elish: pedang berputar mengumpulkan badai merah, lalu menyapu garis lurus sampai tepi papan.
    veil(st, t0, 3000, '#140002', 0.7);
    const hand = polar(from, ang, S * 0.5);
    const charge = 1150;
    st.act(t0, charge + 500, (g, p, ms) => {
      const grow = ease.out(clamp(ms / charge));
      vortex(g, from.x, from.y + S * 0.4, p, ms * 2, S * 0.9, S * 2.4, [EA_RED, '#7a0010', GOLD], 4);
      spiralOrb(g, hand.x, hand.y, S * 0.6 * grow, ms * 2, { color: EA_RED, core: '#ffd0d0', arms: 6, twist: 5.5, spin: 3 });
    });
    title(st, t0 + 200, 'ENUMA ELISH!', from.x, from.y - S * 1.4, S, EA_RED, 0.42);
    const end = t0 + charge + 200;
    const far = polar(from, ang, Math.hypot(st.w, st.h));
    st.act(t0 + charge, 1200, (g, p, ms) => {
      const ext = ease.out(clamp(p * 4));
      const fade = 1 - ease.in(clamp((p - 0.5) / 0.5));
      beamLine(g, hand.x, hand.y, far.x, far.y, ext, ms, { layers: [EA_RED, '#ff8a8a', '#ffffff'], width: S * 1.25 * fade + 2, wobble: S * 0.14, fade });
      for (let i = -1; i <= 1; i += 2) waveRibbon(g, hand.x, hand.y, far.x, far.y, ext, clamp((p - 0.55) * 2.2), ms * 2.5 * i, { color: '#7a0010', core: EA_RED, width: S * 0.3, amp: S * 0.6, waves: 6, alpha: fade });
    });
    hit(st, end, to, EA_RED, '#ffd0d0', 1.6, 150);
    for (const [i, v] of others.entries()) hit(st, end + 60 + i * 60, v, EA_RED, '#ffd0d0', 1, 0);
    flash(ctx, '#ffd0d0', end, 0.7);
    shake(ctx, 17, end);
    shake(ctx, 9, end + 450);
    return end;
  },
};
