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

function scene(ctx: FxContext) {
  const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
  const to = ctx.spot(ctx.target) ?? from;
  if (!from || !to) return null;
  const ang = Math.atan2(to.y - from.y, to.x - from.x);
  /** Korban selain sasaran utama. */
  const others = ctx.victims.filter((v) => v.square !== ctx.target).map((v) => ctx.spot(v.square)).filter((v): v is Point => !!v);
  return { st: ctx.stage(), from, to, ang, others, t0: ctx.start, S: from.size };
}

/** Titik sejauh `d` piksel dari `p` ke arah `a`. */
const polar = (p: Point, a: number, d: number): Point => ({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, size: p.size });

const veil = (st: Stage, at: number, dur: number, color: string, strength = 0.6) =>
  st.act(at, dur, (g, p) => {
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = rgba(color, ease.pulse(p, 0.12, 0.78) * strength);
    g.fillRect(0, 0, st.w, st.h);
  });

const title = (st: Stage, at: number, text: string, x: number, y: number, S: number, color: string, scale = 0.34) =>
  st.act(at, 1100, (g, p) => {
    const size = Math.min(S * scale, st.w / (text.length * 0.7));
    const half = text.length * size * 0.34;
    bang(g, text, clamp(x, half, st.w - half), clamp(y, size, st.h - size), p, { size, color });
  });

/** Letusan hantaman di satu titik. */
function hit(st: Stage, at: number, to: Point, a: string, b: string, size = 1, freeze = 70) {
  const S = to.size * size;
  if (freeze) st.freeze(at, freeze);
  st.act(at, 520, (g, p) => fireball(g, to.x, to.y, p, S * 0.9, a, '#ffffff'));
  st.act(at, 680, (g, p) => shockRing(g, to.x, to.y, p, S * 1.5, b, 6));
  st.act(at, 420, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.25, outer: S * 1.8, color: b, count: 34, width: 2.4, seed: 21 }));
  st.act(at, 850, (g, ms) => burst(g, to.x, to.y, ms, { colors: [a, b, '#ffffff'], count: 26, speed: S * 1.6, life: 750, size: 2.6, seed: 23 }));
}

/** Rantai mata-mata lonjong dari `a` ke `b`; `reach` = bagian yang sudah terjulur. */
function chain(g: G, a: Point, b: Point, reach: number, color: string, alpha = 1, bow = 0) {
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
function weapon(g: G, x: number, y: number, a: number, length: number, blade: string, grip: string, spear = false) {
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

export const subaru: HeroFx = {
  attack(ctx) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, t0, S } = s;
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
// Lengan karet yang melar, Gear Second beruap merah muda, dan kepalan raksasa Gear 5.
const RUBBER = '#f2b183';
const STEAM = '#ff8fa3';

/** Kepalan tangan (dilihat dari depan arah pukul). */
function fist(g: G, x: number, y: number, r: number, a: number, skin = RUBBER) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = skin;
  g.strokeStyle = '#4a1f14';
  g.lineWidth = Math.max(1.5, r * 0.09);
  g.beginPath();
  g.ellipse(0, 0, r * 0.85, r, 0, 0, TAU);
  g.fill();
  g.stroke();
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.ellipse(r * 0.55, (i - 1.5) * r * 0.45, r * 0.42, r * 0.23, 0, 0, TAU);
    g.fill();
    g.stroke();
  }
  g.restore();
}

/** Lengan melar: garis tebal dari bahu ke kepalan, sedikit bergoyang. */
function rubberArm(g: G, a: Point, x: number, y: number, width: number, wob: number) {
  const mx = (a.x + x) / 2, my = (a.y + y) / 2 + wob;
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  for (const [w, color] of [[width + 3, '#4a1f14'], [width, RUBBER]] as const) {
    g.lineWidth = w;
    g.strokeStyle = color;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.quadraticCurveTo(mx, my, x, y);
    g.stroke();
  }
}

export const luffy: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;

    if (tier === 0) {
      // Pistol: tarik ke belakang, lalu kepalan melesat dan memantul kembali.
      st.act(t0, 900, (g, p, ms) => {
        const t = ms < 300 ? -0.3 * ease.out(ms / 300) : ms < 460 ? lerp(-0.3, 1, ease.in((ms - 300) / 160)) : ms < 600 ? 1 : lerp(1, 0, ease.out(clamp((ms - 600) / 300)));
        const x = lerp(from.x, to.x, t), y = lerp(from.y, to.y, t);
        g.globalAlpha = 1 - clamp((p - 0.9) * 10);
        rubberArm(g, from, x, y, S * 0.14, Math.sin(ms / 35) * S * 0.12 * clamp((ms - 600) / 100));
        fist(g, x, y, S * 0.24, ang);
      });
      const end = t0 + 460;
      hit(st, end, to, '#ff6b4a', '#ffe0c2', 0.9, 80);
      title(st, end + 40, 'PISTOL!', to.x, to.y - S * 0.9, S, '#ffd84d', 0.3);
      shake(ctx, 6, end);
      return end;
    }

    if (tier === 1) {
      // Gear Second: uap mengepul, melesat hampir tak terlihat, lalu pukulan jet.
      st.act(t0, 900, (g, p, ms) => {
        glow(g, from.x, from.y, S * 0.9 * ease.pulse(p, 0.2, 0.7), STEAM, 0.55);
        embers(g, from.x, from.y + S * 0.3, ms, { colors: ['#ffffff', STEAM], count: 26, width: S * 0.8, rise: S * 1.3, size: S * 0.1, life: 700 });
      });
      for (const [i, k] of [0.25, 0.5, 0.75].entries()) ghost(ctx, { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), size: S }, ctx.art(ctx.me), { delay: t0 + 380 + i * 40, ms: 300, tint: STEAM });
      const end = t0 + 540;
      st.act(end - 140, 300, (g, p) => {
        const x = lerp(from.x, to.x, ease.in(clamp(p * 2.2))), y = lerp(from.y, to.y, ease.in(clamp(p * 2.2)));
        bladeLine(g, from.x, from.y, x, y, 1, 1 - p, { color: STEAM, width: S * 0.3 });
        g.globalAlpha = 1 - ease.in(p);
        fist(g, x, y, S * 0.27, ang, '#e88a72');
      });
      hit(st, end, to, STEAM, '#ffffff', 1.1, 90);
      title(st, end + 40, 'JET!', to.x, to.y - S * 0.9, S, STEAM);
      shake(ctx, 8, end);
      return end;
    }

    // Bajrang Gun: rambut putih, awan, kepalan raksasa jatuh dari langit ke sasaran.
    veil(st, t0, 2500, '#1b0d3a', 0.5);
    st.act(t0, 2400, (g, p, ms) => {
      glow(g, from.x, from.y, S * 1.3 * ease.pulse(p, 0.15, 0.8), '#ffffff', 0.7);
      g.globalAlpha = ease.pulse(p, 0.15, 0.8);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + ms / 700;
        smokeCloud(g, from.x + Math.cos(a) * S * 0.55, from.y + Math.sin(a) * S * 0.3, 0.35, S * 0.3, i + 3);
      }
    });
    title(st, t0 + 120, 'GEAR 5!', from.x, from.y - S, S, '#ffffff', 0.36);
    const end = t0 + 1500;
    const R = S * 1.5;
    st.act(t0 + 500, end - t0 - 500, (g, p) => {
      const k = p < 0.6 ? 0 : ease.in((p - 0.6) / 0.4);
      const sky = { x: to.x - S * 0.8, y: Math.max(R * 0.7, to.y - S * 3) };
      const x = lerp(sky.x, to.x, k), y = lerp(sky.y, to.y, k);
      const r = R * ease.back(clamp(p / 0.55));
      rubberArm(g, from, x, y, r * 0.5, 0);
      glow(g, x, y, r * 1.5, '#ff3b2f', 0.5);
      fist(g, x, y, r, Math.PI / 2, '#8c2f2a');
      bladeLine(g, x - r * 0.8, y - r, x + r * 0.5, y + r * 0.8, 1, p, { color: '#ffd84d', width: r * 0.12 });
    });
    hit(st, end, to, '#ff5a36', '#fff3b0', 2, 150);
    st.act(end, 1100, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.2, size: S * 0.1, count: 22, life: 1000, color: '#6b584a' }));
    for (const [i, v] of others.entries()) hit(st, end + 110 + i * 90, v, '#ff5a36', '#fff3b0', 0.9, 0);
    title(st, end + 80, 'BAJRANG GUN!', to.x, to.y - S * 1.5, S, '#ffd84d', 0.42);
    flash(ctx, '#fff3b0', end, 0.7);
    shake(ctx, 16, end);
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

export function madaraBasic(ctx: FxContext, tier: number): number {
  const s = scene(ctx);
  if (!s) return ctx.start + 200;
  const { st, from, to, ang, t0, S } = s;

  if (tier === 0) {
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
    return end;
  }

  // Limbo: bayangan putih Madara keluar dari tubuhnya, melesat meninggalkan jejak, lalu menghantam dan membelenggu.
  veil(st, t0, 1900, '#05040c', 0.7);
  const side = to.x >= from.x ? 1 : -1;
  const beside = { x: to.x - side * S * 0.75, y: to.y, size: S };
  const out = { x: from.x + side * S * 0.55, y: from.y, size: S };
  // Posisi bayangan: keluar dari tubuh, diam sejenak, lalu melesat ke sisi sasaran.
  const at = (ms: number) => {
    const peel = ease.out(clamp(ms / 300)), dash = ease.io(clamp((ms - 450) / 280));
    return { x: lerp(lerp(from.x, out.x, peel), beside.x, dash), y: lerp(lerp(from.y, out.y, peel), beside.y, dash) - Math.sin(ms / 160) * S * 0.04 };
  };
  st.act(t0, 1800, (g, p, ms) => {
    const fade = 1 - ease.in(clamp((ms - 1300) / 500));
    for (let i = 3; i >= 1; i--) {
      const lag = ms - i * 70;
      if (ms > 450 && ms < 900 && lag > 0) whiteShadow(g, at(lag).x, at(lag).y, S * 1.15, 0.26 / i, side, lag);
    }
    const now = at(ms);
    glow(g, now.x, now.y - S * 0.2, S * 1.3, '#ffffff', 0.28 * fade);
    whiteShadow(g, now.x, now.y - (1 - fade) * S * 0.5, S * 1.15, 0.95 * clamp(ms / 220) * fade, side, ms);
  });
  const end = t0 + 820;
  st.act(end - 60, 380, (g, p) => slash(g, to.x, to.y, p, { length: S * 2, angle: side > 0 ? 1.1 : Math.PI - 1.1, color: '#d9d2ff', width: S * 0.34, curve: 0.5 }));
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.62;
    st.act(end - 60 + i * 35, 1000, (g, p) => {
      const k = ease.in(clamp(p * 6));
      const tip = polar(to, a, lerp(S * 2, S * 0.16, k));
      g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
      weapon(g, tip.x, tip.y, a + Math.PI, S * 0.95, '#0d0d12', '#d8d4f0', true);
    });
  }
  hit(st, end, to, '#e8e4ff', '#ffffff', 0.9, 90);
  st.act(end, 900, (g, p) => ripple(g, to.x, to.y, p, S * 1.4, '#ffffff', 4));
  title(st, end + 120, 'LIMBO', to.x, to.y - S, S, '#ffffff');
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

    // Assault Mode: api kegelapan meledak, tanda iblis, lalu tebasan bertubi.
    veil(st, t0, 2300, '#0c0016', 0.65);
    st.act(t0, 1600, (g, p, ms) => {
      const a = ease.pulse(p, 0.12, 0.8);
      vortex(g, from.x, from.y + S * 0.4, p, ms, S * 0.8, S * 2.2, [DEMON, '#4b0082', '#ffffff'], 4);
      glow(g, from.x, from.y, S * 1.4, DEMON, 0.55 * a);
      embers(g, from.x, from.y + S * 0.3, ms, { colors: [DEMON, '#35004d'], count: 30, width: S, rise: S * 1.8, size: S * 0.12 });
    });
    title(st, t0 + 150, 'ASSAULT MODE', from.x, from.y - S * 1.2, S, DEMON);
    const marks = [to, ...others];
    const end = t0 + 1150;
    for (let i = 0; i < 9; i++) {
      const m = marks[i % marks.length];
      st.act(end - 220 + i * 65, 420, (g, p) => slash(g, m.x, m.y, p, { length: S * (1.8 + (i % 3) * 0.4), angle: i * 2.1, color: i % 3 ? DEMON : '#ff2bd6', width: S * 0.34, curve: 0.45 }));
    }
    for (const m of marks) hit(st, end + 260, m, DEMON, '#f0c8ff', m === to ? 1.4 : 0.9, m === to ? 130 : 0);
    flash(ctx, DEMON, end + 260, 0.5);
    shake(ctx, 13, end + 260);
    return end + 260;
  },
};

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
function ringEye(g: G, x: number, y: number, r: number, alpha: number) {
  g.globalCompositeOperation = 'lighter';
  glow(g, x, y, r * 2, '#ffb02e', 0.4 * alpha);
  g.strokeStyle = rgba('#ffc24a', alpha);
  g.lineWidth = Math.max(1, r * 0.1);
  for (const k of [1, 0.66, 0.34]) {
    g.beginPath();
    g.arc(x, y, r * k, 0, TAU);
    g.stroke();
  }
}

const eyes = (st: Stage, at: number, from: Point, dur = 1000) =>
  st.act(at, dur, (g, p) => {
    const a = ease.pulse(p, 0.2, 0.7);
    for (const side of [-1, 1]) ringEye(g, from.x + side * from.size * 0.55, from.y - from.size * 0.75, from.size * 0.3, a);
  });

export const makima: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, t0, S } = s;

    if (tier === 0) {
      // Bang: telunjuk diarahkan, hening sebentar, lalu sasaran remuk seketika tanpa proyektil.
      st.act(t0, 620, (g, p) => {
        const r = S * lerp(1.1, 0.4, ease.out(p));
        g.strokeStyle = rgba(BLOOD, ease.pulse(p, 0.2, 0.85));
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(to.x, to.y, r, 0, TAU);
        for (let i = 0; i < 4; i++) {
          const a = (i * TAU) / 4;
          g.moveTo(to.x + Math.cos(a) * r * 0.6, to.y + Math.sin(a) * r * 0.6);
          g.lineTo(to.x + Math.cos(a) * r * 1.4, to.y + Math.sin(a) * r * 1.4);
        }
        g.stroke();
        const tip = polar(from, ang, S * 0.45);
        glow(g, tip.x, tip.y, S * 0.35 * ease.in(p), '#ffffff', 0.9);
      });
      const end = t0 + 650;
      st.freeze(end, 130);
      st.act(end, 500, (g, p) => shockRing(g, to.x, to.y, 1 - p, S * 2, '#ffffff', 5));
      hit(st, end + 60, to, BLOOD, '#ffd6dc', 1, 0);
      title(st, end, 'BANG.', to.x, to.y - S * 0.9, S, BLOOD, 0.4);
      shake(ctx, 8, end);
      return end;
    }

    if (tier === 1) {
      // Kendali: benang rantai menjerat sasaran lalu menariknya ke sisi Makima.
      veil(st, t0, 1500, '#1a0308', 0.4);
      eyes(st, t0, from, 1400);
      st.act(t0 + 200, 1200, (g, p) => {
        g.globalAlpha = 1 - ease.in(clamp((p - 0.8) / 0.2));
        const pulled = ease.io(clamp((p - 0.45) / 0.3));
        const end = { x: lerp(to.x, from.x + Math.cos(ang) * S, pulled), y: lerp(to.y, from.y + Math.sin(ang) * S, pulled), size: S };
        chain(g, from, end, ease.out(clamp(p * 3)), CHAIN, 1, S * 0.35 * (1 - clamp(p * 2.5)));
        g.strokeStyle = BLOOD;
        g.lineWidth = 3;
        if (p > 0.33) {
          g.beginPath();
          g.ellipse(end.x, end.y, S * 0.42, S * 0.16, 0, 0, TAU);
          g.stroke();
        }
      });
      const end = t0 + 780;
      st.act(end, 600, (g, p) => shockRing(g, to.x, to.y, p, S * 1.2, BLOOD, 4));
      title(st, t0 + 500, 'CONTROL', to.x, to.y - S * 0.9, S, BLOOD, 0.3);
      return end;
    }

    // Kontrak: rantai datang dari segala arah, mengikat, lalu sasaran berganti pihak.
    veil(st, t0, 2300, '#22040a', 0.68);
    eyes(st, t0 + 100, from, 2000);
    for (let i = 0; i < 6; i++) {
      const origin = polar(to, (i / 6) * TAU + 0.4, S * 3.2);
      st.act(t0 + 350 + i * 80, 1500 - i * 80, (g, p) => {
        g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
        chain(g, origin, to, ease.out(clamp(p * 3)), CHAIN, 1, S * 0.2 * (1 - clamp(p * 2)));
      });
    }
    const end = t0 + 1250;
    st.freeze(end, 130);
    st.act(end, 900, (g, ms) => sealCircle(g, to.x, to.y, S * 0.85, ms, BLOOD, 1 - ease.in(clamp(ms / 900))));
    hit(st, end, to, BLOOD, '#ffc24a', 1.1, 0);
    title(st, end + 60, 'CONTRACT', to.x, to.y - S * 1.1, S, BLOOD, 0.4);
    flash(ctx, BLOOD, end, 0.45);
    shake(ctx, 8, end);
    return end;
  },
};

// ----- Erza -----
// Tiap serangan didahului pergantian zirah (cahaya Requip), lalu pedang, tombak, atau tebasan besar.
const SCARLET = '#ff3355';
const STEEL = '#e6eefc';

/** Cahaya ganti zirah: cincin naik mengelilingi Erza. */
function requip(st: Stage, at: number, from: Point, color: string) {
  const S = from.size;
  st.act(at, 520, (g, p) => {
    g.globalCompositeOperation = 'lighter';
    glow(g, from.x, from.y, S * 1.1 * ease.pulse(p, 0.4, 0.6), color, 0.8);
    for (let i = 0; i < 3; i++) {
      const q = clamp(p * 1.5 - i * 0.18);
      g.strokeStyle = rgba(i % 2 ? '#ffffff' : color, Math.sin(Math.PI * q));
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(from.x, from.y + S * (0.45 - q * 0.9), S * 0.55, S * 0.2, 0, 0, TAU);
      g.stroke();
    }
  });
}

export const erza: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;

    if (tier === 0) {
      // Heaven's Wheel: pedang-pedang berputar melingkar, lalu meluncur ke tiap sasaran.
      requip(st, t0, from, '#8fc7ff');
      const marks = [to, ...others];
      const count = 8;
      for (let i = 0; i < count; i++) {
        const m = marks[i % marks.length];
        const orbit = (ms: number) => polar(from, (i / count) * TAU + ms / 260, S * 0.85);
        st.act(t0 + 250, 560 + i * 45, (g, p, ms) => {
          const at = orbit(ms);
          g.globalAlpha = ease.out(clamp(p * 4));
          glow(g, at.x, at.y, S * 0.3, '#8fc7ff', 0.6);
          weapon(g, at.x, at.y, Math.atan2(m.y - at.y, m.x - at.x), S * 0.7, STEEL, '#3b4a6b');
        });
        const launch = t0 + 810 + i * 45;
        st.act(launch, 220, (g, p) => {
          const a = orbit(560 + i * 45), dir = Math.atan2(m.y - a.y, m.x - a.x);
          const x = lerp(a.x, m.x, ease.in(p)), y = lerp(a.y, m.y, ease.in(p));
          bladeLine(g, a.x, a.y, x, y, 1, 0.7 * (1 - p), { color: '#8fc7ff', width: S * 0.1 });
          weapon(g, x, y, dir, S * 0.7, STEEL, '#3b4a6b');
        });
        st.act(launch + 220, 400, (g, ms) => burst(g, m.x, m.y, ms, { colors: ['#8fc7ff', '#ffffff'], count: 10, speed: S * 0.8, life: 350, seed: 60 + i }));
      }
      const end = t0 + 1060;
      for (const m of marks) hit(st, end, m, '#8fc7ff', STEEL, 0.8, m === to ? 80 : 0);
      shake(ctx, 6, end);
      return end;
    }

    if (tier === 1) {
      // Giant: tombak raksasa dilempar lurus.
      requip(st, t0, from, '#ffb347');
      const back = polar(from, ang, -S * 0.5);
      st.act(t0 + 300, 420, (g, p) => {
        glow(g, back.x, back.y, S * 0.7 * ease.in(p), '#ffb347', 0.8);
        weapon(g, back.x + Math.cos(ang) * S * 0.8, back.y + Math.sin(ang) * S * 0.8, ang, S * 1.9 * ease.out(clamp(p * 2)), STEEL, '#7a4a1c', true);
      });
      const end = t0 + 930;
      st.act(t0 + 720, 210, (g, p) => {
        const x = lerp(back.x, to.x, ease.in(p)), y = lerp(back.y, to.y, ease.in(p));
        if (p > 0) beamLine(g, back.x, back.y, x, y, 1, p * 210, { layers: ['#ff7a1a', '#ffd27a', '#ffffff'], width: S * 0.22, fade: 0.8 });
        weapon(g, x, y, ang, S * 1.9, STEEL, '#7a4a1c', true);
      });
      hit(st, end, to, '#ff9a3a', '#ffe2b0', 1.4, 110);
      st.act(end, 1000, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 1.6, size: S * 0.07, count: 14, life: 950, color: '#8a6a4a' }));
      title(st, end + 40, "GIANT'S ARMOR", to.x, to.y - S, S, '#ffb347', 0.28);
      shake(ctx, 10, end);
      return end;
    }

    // Nakagami: tenaga dipusatkan ke ujung tombak, satu tebasan menembus sampai ke belakang sasaran.
    requip(st, t0, from, SCARLET);
    veil(st, t0, 2100, '#1d0208', 0.55);
    st.act(t0 + 300, 750, (g, p, ms) => {
      spiralOrb(g, from.x + Math.cos(ang) * S * 0.45, from.y + Math.sin(ang) * S * 0.45, S * 0.45 * ease.in(p), ms, { color: SCARLET, core: '#ffe0e6', arms: 4, spin: 2.5 });
      embers(g, from.x, from.y + S * 0.35, ms, { colors: [SCARLET, '#ff9a3a'], count: 24, width: S * 0.8, rise: S * 1.4, size: S * 0.1 });
    });
    const end = t0 + 1180;
    const far = polar(to, ang, S * 2.6);
    st.act(end - 130, 800, (g, p, ms) => {
      const fade = 1 - ease.in(clamp((p - 0.35) / 0.65));
      beamLine(g, from.x, from.y, far.x, far.y, ease.out(clamp(p * 5)), ms, { layers: [SCARLET, '#ff9aaa', '#ffffff'], width: S * 0.8 * fade + 2, wobble: S * 0.06, fade });
    });
    st.act(end, 500, (g, p) => slash(g, to.x, to.y, p, { length: S * 3, angle: ang + Math.PI / 2, color: SCARLET, width: S * 0.42, curve: 0.3 }));
    hit(st, end, to, SCARLET, '#ffd0d8', 1.5, 140);
    for (const [i, v] of others.entries()) hit(st, end + 80 + i * 70, v, SCARLET, '#ffd0d8', 0.9, 0);
    title(st, end + 60, 'NAKAGAMI!', to.x, to.y - S * 1.2, S, SCARLET, 0.4);
    flash(ctx, '#ffd0d8', end, 0.55);
    shake(ctx, 13, end);
    return end;
  },
};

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
