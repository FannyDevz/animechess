// Animasi khas per karakter. Karakter yang belum ada di sini memakai animasi umum (fx.ts).
// Efeknya abstrak dan digambar prosedural di kanvas (cahaya, pusaran, partikel); potret tetap dari gambar roster.
import type { Piece } from '../engine';
import {
  bang, beamLine, bladeLine, burst, chakraArm, clamp, cloak, debris, droplets, ease, embers, fireball, flames, glow, lerp, lightPillar,
  rgba, ripple, sealCircle, shockRing, slash, smokeCloud, speedLines, spiralOrb, vortex, waveRibbon, windShuriken, type Stage,
} from './canvas';
import { flash, ghost, shake, type FxContext, type Point } from './kit';

export interface HeroFx {
  /** Serangan roster (tier 0–2). Mengembalikan saat pukulan mendarat (ms, dihitung dari awal) untuk jadwal korban. */
  attack?(ctx: FxContext, tier: number, evolved: boolean): number;
  /** Gerak biasa; kembalikan true kalau animasinya khas (mis. klon). */
  move?(ctx: FxContext): boolean;
  /** Saat berevolusi. */
  evolve?(ctx: FxContext, piece: Piece, at: Point, delay: number): void;
  /** Saat karakter ini kalah. */
  defeated?(ctx: FxContext, piece: Piece, at: Point, delay: number): void;
}

const files = 'abcdefgh';
/** Selisih petak (kolom, baris) dari a ke b. */
const delta = (a: string, b: string): [number, number] => [files.indexOf(b[0]) - files.indexOf(a[0]), Number(b[1]) - Number(a[1])];
const TAU = Math.PI * 2;

// ----- Bahan bersama -----

/** Garis angin yang tersedot masuk ke sebuah bola (kesan mengumpulkan tenaga). */
function inflow(g: CanvasRenderingContext2D, x: number, y: number, r: number, p: number, color: string, count = 16, seed = 1) {
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const phase = (p * 1.6 + i / count) % 1;
    const a = (i * TAU) / count + phase * 2.4 + seed;
    const rr = r * (3.2 - 2.4 * phase);
    g.strokeStyle = rgba(color, 0.7 * Math.sin(Math.PI * phase));
    g.lineWidth = Math.max(1, r * 0.07);
    g.beginPath();
    g.arc(x, y, rr, a - 0.35, a);
    g.stroke();
  }
}

/** Letusan hantaman: kilatan inti, cincin kejut berlapis, garis kecepatan, percikan, dan serpihan. */
function impact(st: Stage, at: number, to: Point, o: { colors: string[]; size: number; freeze: number; rings?: number; debris?: boolean }) {
  const S = to.size;
  const R = S * o.size;
  st.freeze(at, o.freeze);
  st.act(at, 560, (g, p) => fireball(g, to.x, to.y, p, R, o.colors[0], '#ffffff'));
  for (let i = 0; i < (o.rings ?? 2); i++) {
    st.act(at + i * 110, 700, (g, p) => shockRing(g, to.x, to.y, p, R * (1.5 + i * 0.4), o.colors[i % o.colors.length], 8 - i * 2));
  }
  st.act(at, 440, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.28, outer: R * 1.9, color: o.colors[1] ?? '#ffffff', count: 52, width: 2.6, seed: 17 }));
  st.act(at, 900, (g, ms) => burst(g, to.x, to.y, ms, { colors: [...o.colors, '#ffffff'], count: 36, speed: R * 1.9, life: 800, size: 2.8, seed: 5 }));
  if (o.debris) st.act(at + 40, 1000, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 1.7, size: S * 0.06, count: 14, life: 950, color: o.colors[1] ?? '#ffffff' }));
}

interface Throw {
  hand: Point;
  to: Point;
  /** Ukuran (kelipatan petak) di tangan, saat terbang, dan saat menggerus sasaran. */
  r: [number, number, number];
  charge: number;
  fly: number;
  grind: number;
  draw(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number): void;
  inflowColor: string;
  trail: string;
}

/** Mengumpulkan tenaga di tangan, melempar, lalu menggerus sasaran. Mengembalikan saat grinding selesai (ms absolut). */
function throwOrb(st: Stage, t0: number, o: Throw): number {
  const S = o.to.size;
  const flyAt = t0 + o.charge;
  const grindAt = flyAt + o.fly;
  const r0 = S * o.r[0];
  st.act(t0, o.charge, (g, p, ms) => {
    const r = r0 * (0.15 + 0.85 * ease.out(p));
    inflow(g, o.hand.x, o.hand.y, r, p, o.inflowColor);
    o.draw(g, o.hand.x, o.hand.y, r, ms);
  });
  st.act(flyAt, o.fly, (g, p, ms) => {
    const e = ease.in(p);
    const r = S * lerp(o.r[0], o.r[1], e);
    for (let i = 4; i >= 1; i--) {
      const t = Math.max(0, e - i * 0.1);
      g.save();
      g.globalAlpha = 0.18 * (5 - i);
      o.draw(g, lerp(o.hand.x, o.to.x, t), lerp(o.hand.y, o.to.y, t), r * (1 - i * 0.07), ms);
      g.restore();
    }
    o.draw(g, lerp(o.hand.x, o.to.x, e), lerp(o.hand.y, o.to.y, e), r, ms);
  });
  st.act(grindAt, o.grind, (g, p, ms) => {
    const r = S * lerp(o.r[1], o.r[2], ease.out(p));
    const jitter = (1 - p) * S * 0.04;
    o.draw(g, o.to.x + Math.sin(ms / 17) * jitter, o.to.y + Math.cos(ms / 13) * jitter, r, ms * 2.4);
    burst(g, o.to.x, o.to.y, ms, { colors: [o.trail, '#ffffff'], count: 14, speed: S * 0.9, life: 300, size: 2.2, seed: 8 });
  });
  return grindAt + o.grind;
}

const aim = (from: Point, to: Point, k: number): Point => {
  const d = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return { x: from.x + ((to.x - from.x) / d) * from.size * k, y: from.y + ((to.y - from.y) / d) * from.size * k, size: from.size };
};

// ----- Naruto -----
// Wujud biasa: bola biru berpusar (kecil, raksasa) dan bintang angin. Wujud kedua: jubah api oranye,
// bola gelap-ungu, lengan energi, dan bintang angin oranye.
const BLUE = '#4cc3ff';
const ICE = '#cdefff';
const FLAME = '#ff9a1a';
const GOLD = '#ffd27a';
const VOID = '#8a3dff';

const blueOrb = (g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number) =>
  spiralOrb(g, x, y, r, ms, { color: BLUE, core: '#ffffff', arms: 5, twist: 4.4, spin: 1.8 });

function voidOrb(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number) {
  spiralOrb(g, x, y, r, ms, { color: VOID, core: '#e8d0ff', arms: 4, twist: 3.4, spin: 1.1 });
  g.globalCompositeOperation = 'source-over';
  const core = g.createRadialGradient(x, y, 0, x, y, r * 0.86);
  core.addColorStop(0, 'rgba(8,3,20,1)');
  core.addColorStop(0.78, 'rgba(34,10,70,0.95)');
  core.addColorStop(1, 'rgba(34,10,70,0)');
  g.fillStyle = core;
  g.beginPath();
  g.arc(x, y, r * 0.86, 0, TAU);
  g.fill();
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = 'rgba(200,140,255,0.9)';
  g.lineWidth = Math.max(2, r * 0.07);
  g.beginPath();
  g.arc(x, y, r * 0.86, 0, TAU);
  g.stroke();
}

const naruto: HeroFx = {
  attack(ctx, tier, evolved) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const hand = aim(from, to, 0.34);

    if (!evolved) {
      if (tier === 0) {
        // Bola kecil: terkumpul cepat di telapak, ditekan ke lawan dan menggerus sebelum meletus.
        const end = throwOrb(st, t0, { hand, to, r: [0.26, 0.3, 0.42], charge: 420, fly: 170, grind: 260, draw: blueOrb, inflowColor: ICE, trail: BLUE });
        impact(st, end, to, { colors: [BLUE, ICE], size: 0.95, freeze: 55, rings: 2 });
        st.act(t0, 520, (g, p) => glow(g, hand.x, hand.y, S * 0.9 * ease.pulse(p, 0.3, 0.8), BLUE, 0.35));
        return end;
      }
      if (tier === 1) {
        // Bola raksasa: tenaga lebih lama, retakan tanah di bawah kaki, hantaman sangat berat.
        const end = throwOrb(st, t0, { hand, to, r: [0.5, 0.62, 0.9], charge: 700, fly: 190, grind: 380, draw: blueOrb, inflowColor: ICE, trail: BLUE });
        impact(st, end, to, { colors: [BLUE, ICE, '#ffffff'], size: 1.5, freeze: 90, rings: 3, debris: true });
        shake(ctx, 7, end);
        return end;
      }
      // Bintang angin: dikumpulkan lama, dilempar, menggerus sambil membesar, lalu meledak dahsyat.
      const wind = (g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number) => windShuriken(g, x, y, r, ms, { fill: '#ffffff', edge: BLUE, spin: 2.6 });
      const end = throwOrb(st, t0, { hand, to, r: [0.4, 0.62, 1.05], charge: 760, fly: 220, grind: 300, draw: wind, inflowColor: ICE, trail: BLUE });
      st.act(end - 40, 600, (g, p) => glow(g, to.x, to.y, S * 4 * ease.out(p), '#ffffff', 0.5 * (1 - p)));
      impact(st, end, to, { colors: [ICE, BLUE, '#ffffff'], size: 2.1, freeze: 110, rings: 3, debris: true });
      flash(ctx, '#e8f8ff', end, 0.55);
      shake(ctx, 11, end);
      return end;
    }

    // Wujud kedua: jubah api oranye menyelimuti penyerang selama jurus.
    const cloakFor = (dur: number) => st.act(t0, dur, (g, p, ms) => cloak(g, from.x, from.y, S * 0.5, ms, [FLAME, GOLD, '#ff6a00'], ease.pulse(p, 0.15, 0.8)));
    if (tier === 0) {
      // Bola gelap: dipadatkan, lalu ditembakkan sebagai sinar ungu yang bergelombang.
      cloakFor(1100);
      const charge = 620;
      st.act(t0, charge, (g, p, ms) => {
        const r = S * 0.46 * ease.out(p);
        inflow(g, hand.x, hand.y, r, p, GOLD, 20, 2);
        voidOrb(g, hand.x, hand.y, r, ms);
      });
      const fire = t0 + charge;
      st.act(fire, 640, (g, p, ms) => {
        const ext = ease.out(clamp(p * 4));
        const fade = p < 0.45 ? 1 : 1 - (p - 0.45) / 0.55;
        beamLine(g, hand.x, hand.y, to.x, to.y, ext, ms, { layers: [VOID, '#d9b3ff', '#ffffff'], width: S * 0.72 * fade + 2, wobble: S * 0.07, fade });
        voidOrb(g, hand.x, hand.y, S * 0.46 * (1 - p * 0.7), ms);
      });
      const end = fire + 150;
      impact(st, end, to, { colors: [VOID, GOLD, '#ffffff'], size: 1.7, freeze: 80, rings: 3, debris: true });
      shake(ctx, 9, end);
      return end;
    }
    if (tier === 1) {
      // Lengan energi: menjulur berliuk, mencengkeram, lalu menarik kembali.
      cloakFor(1000);
      st.act(t0, 1000, (g, p, ms) => {
        const out = ease.out(clamp(p / 0.3));
        const back = ease.io(clamp((p - 0.55) / 0.45));
        const ext = Math.max(0.02, out * (1 - back * 0.92));
        chakraArm(g, hand.x, hand.y, to.x, to.y, ext, ms, { colors: [FLAME, GOLD, '#fff3b0'], width: S * 0.34, grip: p > 0.3 ? 1 : 0 });
      });
      const grab = t0 + 300;
      st.act(grab, 500, (g, p) => shockRing(g, to.x, to.y, p, S * 1.2, GOLD, 5));
      st.act(grab, 600, (g, ms) => burst(g, to.x, to.y, ms, { colors: [FLAME, GOLD], count: 18, speed: S * 0.9, life: 450, seed: 12 }));
      st.freeze(grab, 50);
      return t0 + 400;
    }
    // Bintang angin oranye raksasa.
    cloakFor(1700);
    const wind = (g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number) => windShuriken(g, x, y, r, ms, { fill: '#fff3b0', edge: FLAME, spin: 2.2 });
    const end = throwOrb(st, t0, { hand, to, r: [0.5, 0.8, 1.3], charge: 780, fly: 240, grind: 320, draw: wind, inflowColor: GOLD, trail: FLAME });
    st.act(t0, 900, (g, p) => lightPillar(g, from.x, from.y + S * 0.3, p, S * 0.8, S * 3, FLAME));
    st.act(end - 40, 700, (g, p) => glow(g, to.x, to.y, S * 5 * ease.out(p), GOLD, 0.6 * (1 - p)));
    impact(st, end, to, { colors: [FLAME, GOLD, '#ffffff'], size: 2.5, freeze: 120, rings: 4, debris: true });
    flash(ctx, '#ffd27a', end, 0.6);
    shake(ctx, 13, end);
    return end;
  },

  move(ctx) {
    // Klon: maju dua petak sekaligus. Kepulan asap di asal, di tengah, dan di tujuan, plus bayangan klon.
    const [dx, dy] = delta(ctx.me.square, ctx.target);
    if (dx !== 0 || Math.abs(dy) !== 2) return false;
    const from = ctx.spot(ctx.me.square);
    const to = ctx.spot(ctx.target);
    const mid = ctx.spot(`${ctx.me.square[0]}${Number(ctx.me.square[1]) + dy / 2}`);
    if (!from || !to || !mid) return false;
    const st = ctx.stage();
    const t = ctx.start;
    const S = from.size;
    st.act(t, 700, (g, p) => smokeCloud(g, from.x, from.y, p, S * 0.9, 4));
    ghost(ctx, mid, ctx.art(ctx.me), { delay: t + 60, ms: 560 });
    st.act(t + 70, 700, (g, p) => smokeCloud(g, mid.x, mid.y, p, S * 0.8, 9));
    st.act(t + 150, 700, (g, p) => smokeCloud(g, to.x, to.y, p, S * 0.95, 14));
    st.act(t + 150, 600, (g, ms) => burst(g, to.x, to.y, ms, { colors: ['#ffffff', '#ffe9a8'], count: 16, speed: S * 0.8, life: 450, seed: 2 }));
    st.act(t + 220, 900, (g, p) => bang(g, 'KLON!', to.x, to.y - S * 0.7, p, { size: S * 0.34, color: '#ffd84d' }));
    return true;
  },

  evolve(ctx, _piece, at, delay) {
    // Wujud kedua: lingkaran segel menyala di tanah, pilar cahaya, jubah api, dan ledakan cahaya.
    const st = ctx.stage();
    const S = at.size;
    flash(ctx, '#ffb74d', delay + 250, 0.5);
    st.act(delay, 1700, (g, p, ms) => sealCircle(g, at.x, at.y + S * 0.3, S * 0.95 * ease.out(clamp(p * 3)), ms, FLAME, ease.pulse(p, 0.1, 0.7)));
    st.act(delay + 200, 1300, (g, p) => lightPillar(g, at.x, at.y + S * 0.3, p, S * 0.9, S * 3.2, GOLD));
    st.act(delay + 250, 1500, (g, p, ms) => {
      cloak(g, at.x, at.y, S * 0.52, ms, [FLAME, GOLD, '#ff6a00'], ease.pulse(p, 0.1, 0.75));
      flames(g, at.x, at.y + S * 0.35, ms, { colors: [GOLD, FLAME, '#ff6a00'], width: S * 0.9, rise: S * 1.6, size: S * 0.16, count: 30, alpha: ease.pulse(p, 0.1, 0.75) });
    });
    for (let i = 0; i < 3; i++) st.act(delay + 250 + i * 160, 800, (g, p) => shockRing(g, at.x, at.y, p, S * (2.2 + i * 0.7), i % 2 ? '#fff3b0' : FLAME, 7 - i * 2));
    st.act(delay + 250, 450, (g, p) => speedLines(g, at.x, at.y, p, { inner: S * 0.3, outer: S * 2.2, color: GOLD, count: 44, width: 2.4, seed: 31 }));
    st.act(delay + 250, 1000, (g, ms) => burst(g, at.x, at.y, ms, { colors: [FLAME, GOLD, '#ffffff'], count: 40, speed: S * 2.2, life: 900, seed: 6 }));
    st.freeze(delay + 250, 90);
    st.act(delay + 400, 1200, (g, p) => bang(g, 'EVOLUSI!', at.x, at.y - S * 0.8, p, { size: S * 0.38, color: FLAME }));
    shake(ctx, 7, delay + 250);
  },

  defeated(ctx, _piece, at, delay) {
    // Kalah: lenyap menjadi kepulan asap.
    const st = ctx.stage();
    st.act(delay, 750, (g, p) => smokeCloud(g, at.x, at.y, p, at.size * 1.05, 6));
    st.act(delay, 700, (g, ms) => burst(g, at.x, at.y, ms, { colors: ['#ffffff', '#d8d8e8'], count: 14, speed: at.size * 0.9, life: 500, seed: 15 }));
  },
};

// ----- Tanjiro -----
// Tebasan melengkung berlapis. Wujud biasa bernuansa air (biru kehijauan: pita, tetesan, riak, pusaran);
// wujud kedua bernuansa bara (oranye: pita api, bara melayang, kobaran).
const WATER = '#35d6c4';
const FOAM = '#d6fff8';
const DEEP = '#1c8fb8';
const EMBER = '#ff6a2a';
const FIRE2 = '#ff9a3a';
const HEAT = '#ffe2b0';
const CRIMSON = '#d81e3c';
const GOLD_HOT = '#ffd27a';

interface SlashSpec { delay: number; angle: number; length: number; width?: number; curve?: number }

const tanjiro: HeroFx = {
  attack(ctx, tier, evolved) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    // Serangan 3 adalah jurus api, jadi berwarna api juga di wujud biasa; dua serangan pertama bernuansa air.
    const fire = evolved || tier === 2;
    // Bentuk ke-13 (evolusi, serangan 3): garis lurus menembus dua musuh, berwarna merah tua dan emas, beda dari api biasa.
    const line = evolved && tier === 2;
    // Semua jurus wujud evolusi berwarna merah tua dan emas; Serangan 3 wujud biasa berwarna api oranye.
    const main = evolved ? CRIMSON : fire ? EMBER : WATER;
    const mid = evolved ? '#ff4d2e' : fire ? FIRE2 : DEEP;
    const pale = evolved ? GOLD_HOT : fire ? HEAT : FOAM;
    const ang = Math.atan2(to.y - from.y, to.x - from.x);
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);

    // 1. Aba-aba: lingkaran energi berputar di kaki penyerang, tenaga terkumpul.
    st.act(t0, 330, (g, p, ms) => {
      g.globalCompositeOperation = 'lighter';
      glow(g, from.x, from.y, S * 0.9 * ease.pulse(p, 0.3, 0.8), main, 0.4);
      g.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        const a0 = ms / 120 + (k * TAU) / 3;
        g.strokeStyle = rgba(k % 2 ? pale : main, 0.85 * ease.pulse(p, 0.2, 0.7));
        g.lineWidth = 3;
        g.beginPath();
        g.ellipse(from.x, from.y + S * 0.28, S * (0.55 - p * 0.15), S * 0.2, 0, a0, a0 + 1.7);
        g.stroke();
      }
    });
    if (fire) st.act(t0, 520, (g, ms) => embers(g, from.x, from.y + S * 0.3, ms, { colors: [mid, pale, main], count: 14, width: S * 0.7, rise: S * 1.1, size: S * 0.1, life: 600 }));

    // 2. Menerjang: pita panjang dari penyerang ke sasaran, dengan bayangan susulan dan tetesan/bara di sepanjang jalur.
    const dash = t0 + 280;
    st.act(dash, 300, (g, p, ms) => {
      const head = ease.out(p);
      const tail = Math.max(0, head - 0.55) * ease.in(Math.min(1, p * 1.2));
      waveRibbon(g, from.x, from.y, to.x, to.y, head, tail, ms, { color: main, core: pale, width: S * 0.5, amp: S * 0.16, waves: 4 });
      waveRibbon(g, from.x - uy * S * 0.18, from.y + ux * S * 0.18, to.x - uy * S * 0.18, to.y + ux * S * 0.18, head, Math.max(0, tail - 0.1), ms + 90, { color: mid, core: pale, width: S * 0.26, amp: S * 0.2, waves: 5, alpha: 0.8 });
    });
    ghost(ctx, { x: lerp(from.x, to.x, 0.35), y: lerp(from.y, to.y, 0.35), size: S }, ctx.art(ctx.me), { delay: dash + 40, ms: 360, tint: main });
    ghost(ctx, { x: lerp(from.x, to.x, 0.7), y: lerp(from.y, to.y, 0.7), size: S }, ctx.art(ctx.me), { delay: dash + 100, ms: 320, tint: main });

    // 3. Tebasan: busur berlapis dengan pita susulan dan kilau di ujungnya.
    const slashAt = dash + 190;
    const base = ang + Math.PI / 2 - 0.6;
    const specs: SlashSpec[] =
      tier === 0 ? [{ delay: 0, angle: base, length: 2 }]
      : tier === 1 ? [{ delay: 0, angle: base, length: 2.2 }, { delay: 120, angle: base + 1.2, length: 2.2 }]
      : line
        // Rentetan tebasan cepat yang searah garis serangan, menembus sasaran.
        ? Array.from({ length: 7 }, (_, n): SlashSpec => ({ delay: n * 70, angle: ang + (n % 2 ? 0.28 : -0.28) * (1 + n * 0.12), length: 2.8 + n * 0.12, width: 6 + n * 0.5, curve: 0.08 }))
        : [{ delay: 0, angle: base, length: 2.4, width: 8 }, { delay: 110, angle: base + 2.1, length: 2.4, width: 8 }, { delay: 220, angle: base + 4.2, length: 2.4, width: 8 }, { delay: 360, angle: base + 1.05, length: 3.2, width: 11, curve: 0.3 }];
    for (const k of specs) {
      const at = slashAt + k.delay;
      st.act(at, 380, (g, p, ms) => {
        const half = (to.size * k.length) / 2;
        const ca = Math.cos(k.angle);
        const sa = Math.sin(k.angle);
        // Pita air/api mengikuti sapuan tebasan.
        waveRibbon(g, to.x - ca * half, to.y - sa * half, to.x + ca * half, to.y + sa * half, ease.out(clamp(p * 1.6)), Math.max(0, ease.in(clamp((p - 0.2) / 0.8)) * 0.9), ms, { color: main, core: pale, width: S * 0.34, amp: S * 0.1, waves: 3, alpha: 1 - p * 0.6 });
        slash(g, to.x, to.y, p, { length: to.size * k.length, angle: k.angle, color: main, width: k.width ?? 6, curve: k.curve });
        // Kilau di ujung tebasan.
        const hx = to.x + ca * half * (ease.out(clamp(p * 1.6)) * 2 - 1);
        const hy = to.y + sa * half * (ease.out(clamp(p * 1.6)) * 2 - 1) - (1 - (ease.out(clamp(p * 1.6)) * 2 - 1) ** 2) * (k.curve ?? 0.18) * to.size * k.length;
        glow(g, hx, hy, S * 0.5, '#ffffff', (1 - p) * 0.9);
      });
    }
    const end = slashAt + (tier === 0 ? 120 : tier === 1 ? 220 : line ? 520 : 400);
    if (tier === 2 && !line) {
      // Tarian api: roda api berputar mengelilingi sasaran.
      st.act(slashAt - 40, 900, (g, p, ms) => {
        g.globalCompositeOperation = 'lighter';
        g.lineCap = 'round';
        const grow = ease.out(clamp(p * 2.5));
        const fade = 1 - ease.in(clamp((p - 0.6) / 0.4));
        for (let k = 0; k < 8; k++) {
          const a0 = ms / 150 + (k * TAU) / 8;
          g.strokeStyle = rgba(k % 2 ? HEAT : EMBER, 0.9 * fade);
          g.lineWidth = 5 - (k % 2) * 2;
          g.beginPath();
          g.arc(to.x, to.y, S * 0.95 * grow, a0, a0 + 0.55);
          g.stroke();
          glow(g, to.x + Math.cos(a0 + 0.55) * S * 0.95 * grow, to.y + Math.sin(a0 + 0.55) * S * 0.95 * grow, S * 0.28, FIRE2, 0.7 * fade);
        }
      });
    }
    if (line) {
      // Garis tembus: sinar tipis merah-emas dari penyerang melewati kedua korban, dan benturan di tiap korban.
      const reach = S * 3.4;
      st.act(slashAt, 560, (g, p) => {
        const e = ease.out(clamp(p * 2.4));
        const f = 1 - ease.in(clamp((p - 0.5) / 0.5));
        const ax = to.x - ux * S * 1.6;
        const ay = to.y - uy * S * 1.6;
        bladeLine(g, ax, ay, ax + ux * reach, ay + uy * reach, e, f, { color: CRIMSON, core: '#ffffff', width: S * 0.3 });
        // Bilah kedua yang lebih tipis dan sedikit bergeser, supaya terlihat berlapis.
        bladeLine(g, ax - uy * S * 0.1, ay + ux * S * 0.1, ax - uy * S * 0.1 + ux * reach, ay + ux * S * 0.1 + uy * reach, ease.out(clamp(p * 3)), f * 0.8, { color: GOLD_HOT, core: '#ffffff', width: S * 0.14 });
      });
      for (const victim of ctx.victims.slice(0, 2)) {
        const at = ctx.spot(victim.square);
        if (!at) continue;
        st.act(end - 40, 700, (g, p) => shockRing(g, at.x, at.y, p, S * 1.2, GOLD_HOT, 6));
        st.act(end - 40, 600, (g, ms) => burst(g, at.x, at.y, ms, { colors: [CRIMSON, GOLD_HOT, '#ffffff'], count: 22, speed: S * 1.4, life: 600, seed: 29 }));
      }
    }

    // 4. Hantaman: hit-stop, riak di papan, kabut/asap, tetesan atau bara, dan garis kecepatan.
    st.freeze(end, tier === 2 ? 100 : 55);
    st.act(end, 900, (g, p) => ripple(g, to.x, to.y + S * 0.12, p, S * (1.1 + tier * 0.45), main, 3 + tier));
    st.act(end, 650, (g, p) => shockRing(g, to.x, to.y, p, S * (0.9 + tier * 0.5), pale, 4 + tier));
    st.act(end, 420, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.25, outer: S * (1.3 + tier * 0.5), color: pale, count: 28 + tier * 10, width: 2, seed: 41 }));
    st.act(end, 760, (g, p) => smokeCloud(g, to.x, to.y, p, S * (0.8 + tier * 0.2), 31, fire ? '#ffd9b0' : '#d8fffa'));
    if (fire) {
      st.act(end, 1100, (g, ms) => embers(g, to.x, to.y + S * 0.2, ms, { colors: [pale, mid, main], count: 20 + tier * 8, width: S * (0.8 + tier * 0.3), rise: S * (1.1 + tier * 0.5), size: S * 0.12 }));
      st.act(end, 900, (g, ms) => flames(g, to.x, to.y + S * 0.3, ms, { colors: [pale, mid, main], width: S * (0.6 + tier * 0.3), rise: S * (0.9 + tier * 0.4), size: S * 0.14, count: 18, life: 600, alpha: 1 - ms / 900 }));
    } else {
      st.act(end, 1000, (g, ms) => droplets(g, to.x, to.y, ms, { colors: [WATER, FOAM, DEEP], count: 16 + tier * 10, speed: S * (1.3 + tier * 0.6), size: S * 0.055, seed: 7 }));
    }
    if (tier === 2) {
      // Pusaran naik di sekeliling sasaran, kilatan layar, dan papan bergetar.
      st.act(end - 60, 1000, (g, p, ms) => vortex(g, to.x, to.y + S * 0.3, p, ms, S * 0.85, S * 2.1, [main, pale, mid]));
      flash(ctx, fire ? '#ffd2a0' : '#d6fff8', end, 0.4);
      shake(ctx, 8, end);
    }
    return end;
  },

  evolve(ctx, _piece, at, delay) {
    // Wujud kedua: pusaran bara naik, jubah api, riak panas, dan ledakan cahaya.
    const st = ctx.stage();
    const S = at.size;
    flash(ctx, '#ff9a3a', delay + 250, 0.4);
    st.act(delay, 1600, (g, p, ms) => vortex(g, at.x, at.y + S * 0.35, p, ms, S * 0.8, S * 2, [EMBER, FIRE2, HEAT], 4));
    st.act(delay, 1600, (g, p, ms) => {
      cloak(g, at.x, at.y, S * 0.5, ms, [EMBER, FIRE2, HEAT], ease.pulse(p, 0.1, 0.7));
      embers(g, at.x, at.y + S * 0.35, ms, { colors: [HEAT, FIRE2, EMBER], count: 28, width: S * 0.9, rise: S * 1.5, size: S * 0.12 });
    });
    st.act(delay + 250, 1000, (g, p) => ripple(g, at.x, at.y + S * 0.3, p, S * 1.6, EMBER, 4));
    for (let i = 0; i < 2; i++) st.act(delay + 250 + i * 160, 750, (g, p) => shockRing(g, at.x, at.y, p, S * (2 + i * 0.7), i ? HEAT : EMBER, 6 - i * 2));
    st.act(delay + 250, 450, (g, p) => speedLines(g, at.x, at.y, p, { inner: S * 0.3, outer: S * 2.1, color: HEAT, count: 40, width: 2.2, seed: 23 }));
    st.act(delay + 250, 900, (g, ms) => burst(g, at.x, at.y, ms, { colors: [EMBER, FIRE2, '#ffffff'], count: 34, speed: S * 2, life: 800, seed: 9 }));
    st.freeze(delay + 250, 80);
    st.act(delay + 380, 1100, (g, p) => bang(g, 'EVOLUSI!', at.x, at.y - S * 0.8, p, { size: S * 0.36, color: EMBER }));
    shake(ctx, 6, delay + 250);
  },
};

// ----- Deku -----
// Wujud biasa (Full Cowl): kilat bercabang hijau zamrud, gelombang tekanan angin, dan bayangan kecepatan.
// Wujud kedua (OFA 100%): jubah energi hijau terang + sulur Blackwhip hitam pekat.
const OFA = '#2ef29c';
const OFA_MINT = '#c8ffea';
const OFA_DEEP = '#0cb86e';
const OFA_GOLD = '#ffe875';
// Warna 8 generasi penerus One For All sebelum Deku (Yoichi -> All Might).
const OFA_STARS = ['#d6f0ff', '#ff5e4d', '#d85cff', '#2ef29c', '#26d9b8', '#cfd8e3', '#ff7eb9', '#ffd84d'];

/** Bintang-bintang berwarna generasi OFA yang mengorbit atau memancar keluar. */
function ofaStars(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number, alpha = 1, spread = 1) {
  g.globalCompositeOperation = 'lighter';
  const base = (ms / 1000) * 2.2;
  for (let i = 0; i < OFA_STARS.length; i++) {
    const a = base + (i * TAU) / OFA_STARS.length;
    const dist = r * (0.65 + 0.35 * Math.sin(ms / 120 + i)) * spread;
    const sx = x + Math.cos(a) * dist;
    const sy = y + Math.sin(a) * dist;
    const sr = r * 0.24 * (0.8 + 0.25 * Math.cos(ms / 90 + i * 2));
    const col = OFA_STARS[i];
    glow(g, sx, sy, sr * 1.9, col, 0.7 * alpha);
    g.fillStyle = rgba('#ffffff', 0.9 * alpha);
    g.beginPath();
    for (let k = 0; k < 8; k++) {
      const ka = a + (k * Math.PI) / 4;
      const kr = k % 2 ? sr * 0.24 : sr;
      const px = sx + Math.cos(ka) * kr;
      const py = sy + Math.sin(ka) * kr;
      k ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.closePath();
    g.fill();
  }
}

/** Kilat listrik Full Cowl bercabang yang berkelebat di sekitar titik. */
function ofaSparks(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number, color = OFA, count = 7) {
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const step = Math.floor(ms / 42);
  for (let i = 0; i < count; i++) {
    const a = (i * TAU) / count + Math.sin(step * 1.7 + i * 3.1) * 0.9;
    g.beginPath();
    let px = x + Math.cos(a) * r * 0.22;
    let py = y + Math.sin(a) * r * 0.22;
    g.moveTo(px, py);
    for (let s = 1; s <= 4; s++) {
      const rr = r * (0.22 + s * 0.22);
      const jitter = Math.sin(step * 4.3 + i * 5 + s * 2.7) * 0.48;
      px = x + Math.cos(a + jitter) * rr;
      py = y + Math.sin(a + jitter) * rr;
      g.lineTo(px, py);
      if (s === 2 && i % 2 === 0) {
        // Cabang kilat kecil.
        const ba = a + jitter + (i % 4 === 0 ? 0.65 : -0.65);
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(ba) * r * 0.28, py + Math.sin(ba) * r * 0.28);
        g.moveTo(px, py);
      }
    }
    g.strokeStyle = rgba(i % 2 ? OFA_MINT : color, 0.9);
    g.lineWidth = Math.max(1.4, r * 0.055);
    g.stroke();
    glow(g, px, py, r * 0.14, OFA_MINT, 0.7);
  }
}

/** Sulur Blackwhip hitam pekat (source-over agar tetap hitam, bukan aditif). */
function blackwhip(
  g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number,
  ext: number, ms: number, width: number, strands = 3, fade = 1,
) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  const reach = clamp(ext);
  g.save();
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let s = 0; s < strands; s++) {
    const spread = (s - (strands - 1) / 2) * width * 0.55;
    const pts: [number, number][] = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * reach;
      const env = Math.sin(Math.PI * Math.min(1, t * 1.15));
      const wave = Math.sin(t * 13 - ms / 45 + s * 2.1) * width * 0.75 * env + spread * env;
      pts.push([lerp(x1, x2, t) + nx * wave, lerp(y1, y2, t) + ny * wave]);
    }
    // Tepian tipis hijau-gelap agar siluet hitam kontras di atas papan.
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.strokeStyle = `rgba(18,70,52,${0.65 * fade})`;
    g.lineWidth = width * (s === 1 ? 0.72 : 0.48) + 3;
    g.stroke();
    // Inti sulur hitam pekat.
    g.strokeStyle = `rgba(8,8,12,${0.96 * fade})`;
    g.lineWidth = width * (s === 1 ? 0.68 : 0.44);
    g.stroke();
  }
  g.restore();
}

const deku: HeroFx = {
  attack(ctx, tier, evolved) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const hand = aim(from, to, 0.3);
    const ang = Math.atan2(to.y - from.y, to.x - from.x);

    if (!evolved) {
      if (tier === 0) {
        // Delaware Smash: kumpulkan kilat di jari, jentikkan gelombang tekanan udara putih berlapis ke target.
        st.act(t0, 270, (g, p, ms) => {
          inflow(g, hand.x, hand.y, S * 0.3, p, '#ffffff', 12, 5);
          glow(g, hand.x, hand.y, S * 0.7 * ease.pulse(p, 0.2, 0.8), '#ffffff', 0.8);
          ofaSparks(g, hand.x, hand.y, S * 0.55, ms, '#ffffff', 5);
        });
        const fire = t0 + 190;
        st.act(fire, 380, (g, p, ms) => {
          const head = ease.out(clamp(p * 2.2));
          const tail = Math.max(0, head - 0.55);
          waveRibbon(g, hand.x, hand.y, to.x, to.y, head, tail, ms, { color: '#ffffff', core: '#ffffff', width: S * 0.5, amp: S * 0.09, waves: 4 });
          waveRibbon(g, hand.x, hand.y, to.x, to.y, head, Math.max(0, tail - 0.1), ms + 70, { color: '#e6f4ff', core: '#ffffff', width: S * 0.24, amp: S * 0.14, waves: 5, alpha: 0.85 });
          for (let k = 0; k < 3; k++) {
            const kPos = clamp(head - k * 0.18);
            shockRing(g, lerp(hand.x, to.x, kPos), lerp(hand.y, to.y, kPos), clamp(p * 1.3 - k * 0.15), S * (0.48 + k * 0.18), '#ffffff', 3);
          }
        });
        const end = fire + 150;
        st.act(end, 700, (g, p) => ripple(g, to.x, to.y + S * 0.1, p, S * 1.3, '#ffffff', 3));
        st.act(end, 650, (g, p) => smokeCloud(g, to.x, to.y, p, S * 0.8, 13, '#ffffff'));
        impact(st, end, to, { colors: ['#ffffff', '#e6f4ff'], size: 1.2, freeze: 60, rings: 2 });
        shake(ctx, 5, end);
        return end;
      }

      if (tier === 1) {
        // Manchester Smash: melesat melompat dengan kilat hijau, tebasan tumit ke bawah, menghempas sekitar.
        st.act(t0, 320, (g, p, ms) => {
          glow(g, from.x, from.y, S * 0.95 * ease.pulse(p, 0.2, 0.8), OFA, 0.55);
          ofaSparks(g, from.x, from.y, S * 0.75, ms, OFA, 7);
          smokeCloud(g, from.x, from.y + S * 0.2, p, S * 0.65, 3, '#e4fff2');
        });
        const mid: Point = { x: lerp(from.x, to.x, 0.5), y: lerp(from.y, to.y, 0.5) - S * 0.4, size: S };
        ghost(ctx, { x: lerp(from.x, to.x, 0.25), y: lerp(from.y, to.y, 0.25) - S * 0.2, size: S }, ctx.art(ctx.me), { delay: t0 + 70, ms: 300, tint: OFA });
        ghost(ctx, mid, ctx.art(ctx.me), { delay: t0 + 140, ms: 340, tint: OFA_MINT });
        const end = t0 + 380;
        st.act(end - 50, 320, (g, p) => slash(g, to.x, to.y, p, { length: S * 2.3, angle: Math.PI / 2, color: OFA, width: 9, curve: 0.14 }));
        st.act(end, 800, (g, p) => ripple(g, to.x, to.y + S * 0.15, p, S * 1.5, OFA, 4));
        st.act(end, 750, (g, p) => smokeCloud(g, to.x, to.y, p, S * 0.95, 21, '#e4fff2'));
        impact(st, end, to, { colors: [OFA, OFA_MINT, '#ffffff'], size: 1.65, freeze: 90, rings: 3, debris: true });
        for (const [pushed] of ctx.shoved) {
          const ps = ctx.spot(pushed.square);
          if (!ps) continue;
          st.act(end, 360, (g, p, ms) => waveRibbon(g, to.x, to.y, ps.x, ps.y, ease.out(clamp(p * 2)), Math.max(0, p - 0.3), ms, { color: OFA_MINT, core: '#ffffff', width: S * 0.3, amp: S * 0.08, waves: 3 }));
          st.act(end + 40, 520, (g, p) => shockRing(g, ps.x, ps.y, p, S * 1.15, OFA_MINT, 4));
        }
        shake(ctx, 8, end);
        return end;
      }

      // Detroit Smash: isi penuh energi Full Cowl, terjang beruntun, hantaman badai angin menembus ke belakang.
      st.act(t0, 540, (g, p, ms) => {
        inflow(g, from.x, from.y, S * 0.45, p, OFA_MINT, 18, 9);
        glow(g, from.x, from.y, S * 1.2 * ease.pulse(p, 0.2, 0.8), OFA, 0.65);
        ofaSparks(g, from.x, from.y, S * 0.95, ms, OFA_MINT, 9);
        speedLines(g, from.x, from.y, p, { inner: S * 0.2, outer: S * 1.25, color: OFA_MINT, count: 24, width: 2, seed: 3 });
      });
      const dash = t0 + 360;
      ghost(ctx, { x: lerp(from.x, to.x, 0.35), y: lerp(from.y, to.y, 0.35), size: S }, ctx.art(ctx.me), { delay: dash, ms: 300, tint: OFA });
      ghost(ctx, { x: lerp(from.x, to.x, 0.7), y: lerp(from.y, to.y, 0.7), size: S }, ctx.art(ctx.me), { delay: dash + 60, ms: 300, tint: OFA_MINT });
      const end = dash + 180;
      st.act(end - 30, 900, (g, p, ms) => vortex(g, to.x, to.y + S * 0.25, p, ms, S * 0.9, S * 2, [OFA, OFA_MINT, OFA_DEEP], 3));
      st.act(end, 900, (g, p) => ripple(g, to.x, to.y + S * 0.15, p, S * 1.9, OFA, 4));
      st.act(end, 850, (g, p) => smokeCloud(g, to.x, to.y, p, S * 1.15, 37, '#e4fff2'));
      impact(st, end, to, { colors: [OFA, OFA_MINT, OFA_GOLD], size: 2.35, freeze: 115, rings: 3, debris: true });
      for (const v of ctx.victims) {
        if (v.square === ctx.target) continue;
        const vs = ctx.spot(v.square);
        if (!vs) continue;
        st.act(end, 440, (g, p, ms) => {
          const head = ease.out(clamp(p * 2.2));
          waveRibbon(g, to.x, to.y, vs.x, vs.y, head, Math.max(0, p - 0.3), ms, { color: OFA, core: '#ffffff', width: S * 0.55, amp: S * 0.12, waves: 4 });
        });
        st.act(end + 40, 680, (g, p) => shockRing(g, vs.x, vs.y, p, S * 1.45, OFA_MINT, 6));
        st.act(end + 40, 600, (g, ms) => burst(g, vs.x, vs.y, ms, { colors: [OFA, OFA_MINT, '#ffffff'], count: 20, speed: S * 1.3, life: 550, seed: 14 }));
      }
      flash(ctx, '#c8ffea', end, 0.55);
      shake(ctx, 13, end);
      return end;
    }

    // Wujud kedua (One For All 100%): jubah energi hijau terang + kilat intens menyelimuti Deku.
    const cloakFor = (dur: number) =>
      st.act(t0, dur, (g, p, ms) => {
        cloak(g, from.x, from.y, S * 0.54, ms, [OFA, OFA_MINT, OFA_DEEP], ease.pulse(p, 0.12, 0.8));
        ofaSparks(g, from.x, from.y, S * 0.9, ms, OFA_MINT, 8);
      });

    if (tier === 0) {
      // Blackwhip: beberapa sulur hitam pekat menjulur berliuk, melilit target, lalu menariknya ke sebelah Deku.
      cloakFor(960);
      st.act(t0, 920, (g, p, ms) => {
        const out = ease.out(clamp(p / 0.3));
        const back = ease.io(clamp((p - 0.5) / 0.5));
        const ext = Math.max(0.02, out * (1 - back * 0.92));
        const fade = p < 0.82 ? 1 : 1 - (p - 0.82) / 0.18;
        blackwhip(g, hand.x, hand.y, to.x, to.y, ext, ms, S * 0.14, 3, fade);
      });
      const grab = t0 + 270;
      // Lilitan hitam di tubuh target saat tertangkap.
      st.act(grab, 460, (g, p, ms) => {
        g.save();
        g.globalCompositeOperation = 'source-over';
        const fade = 1 - ease.in(clamp((p - 0.6) / 0.4));
        const r = S * (0.45 - p * 0.12);
        for (let k = 0; k < 3; k++) {
          const a0 = ms / 90 + (k * TAU) / 3;
          g.strokeStyle = `rgba(8,8,12,${0.92 * fade})`;
          g.lineWidth = Math.max(3, S * 0.08);
          g.beginPath();
          g.ellipse(to.x, to.y, r, r * 0.52, (k - 1) * 0.5, a0, a0 + 2.2);
          g.stroke();
        }
        g.restore();
      });
      st.act(grab, 520, (g, p) => shockRing(g, to.x, to.y, p, S * 1.1, OFA, 4));
      st.act(grab, 540, (g, ms) => burst(g, to.x, to.y, ms, { colors: ['#101018', '#2a2a38', OFA], count: 16, speed: S * 0.85, life: 440, seed: 19 }));
      st.freeze(grab, 45);
      return t0 + 360;
    }

    if (tier === 1) {
      // St. Louis Smash: tendangan berputar warna hijau melepaskan gelombang tendangan jarak 2.
      cloakFor(1000);
      st.act(t0, 380, (g, p, ms) => {
        vortex(g, from.x, from.y + S * 0.25, p, ms, S * 0.85, S * 1.6, [OFA, OFA_DEEP, OFA_MINT], 4);
        slash(g, from.x, from.y, p, { length: S * 2.1, angle: ang + Math.PI / 2 - 0.35, color: OFA, width: 10, curve: 0.4 });
        slash(g, from.x, from.y, clamp(p * 1.25 - 0.15), { length: S * 1.8, angle: ang + Math.PI / 2 + 0.35, color: OFA_DEEP, width: 7, curve: -0.35 });
      });
      const fire = t0 + 250;
      st.act(fire, 430, (g, p, ms) => {
        const head = ease.out(clamp(p * 2.5));
        const tail = Math.max(0, head - 0.6);
        waveRibbon(g, hand.x, hand.y, to.x, to.y, head, tail, ms, { color: OFA, core: OFA_MINT, width: S * 0.56, amp: S * 0.11, waves: 4 });
        waveRibbon(g, hand.x, hand.y, to.x, to.y, head, Math.max(0, tail - 0.12), ms + 80, { color: OFA_DEEP, core: OFA, width: S * 0.34, amp: S * 0.15, waves: 5, alpha: 0.85 });
        for (let k = 0; k < 3; k++) {
          const kp = clamp(head - k * 0.2);
          shockRing(g, lerp(hand.x, to.x, kp), lerp(hand.y, to.y, kp), clamp(p * 1.3 - k * 0.15), S * (0.55 + k * 0.18), OFA, 4);
        }
      });
      const end = fire + 150;
      st.act(end - 30, 340, (g, p) => slash(g, to.x, to.y, p, { length: S * 2.2, angle: ang + Math.PI / 2, color: OFA, width: 10, curve: 0.28 }));
      st.act(end, 800, (g, p) => ripple(g, to.x, to.y + S * 0.15, p, S * 1.6, OFA, 4));
      st.act(end, 780, (g, p) => smokeCloud(g, to.x, to.y, p, S * 0.95, 29, '#c8ffea'));
      impact(st, end, to, { colors: [OFA, OFA_DEEP, OFA_MINT], size: 1.8, freeze: 85, rings: 3, debris: true });
      shake(ctx, 9, end);
      return end;
    }

    // United States of Smash: pilar cahaya, 8 bintang berwarna generasi sebelum Deku mengorbit lalu meledak di 3×3.
    cloakFor(1550);
    st.act(t0, 760, (g, p, ms) => {
      inflow(g, from.x, from.y, S * 0.5, p, OFA_GOLD, 22, 11);
      lightPillar(g, from.x, from.y + S * 0.3, p, S * 0.9, S * 3.2, OFA);
      ofaSparks(g, from.x, from.y, S * 1.05, ms, OFA_GOLD, 9);
      ofaStars(g, from.x, from.y, S * 1.15, ms, ease.pulse(p, 0.15, 0.85), 1 - p * 0.45);
    });
    const dash = t0 + 460;
    ghost(ctx, { x: lerp(from.x, to.x, 0.35), y: lerp(from.y, to.y, 0.35), size: S }, ctx.art(ctx.me), { delay: dash, ms: 320, tint: OFA });
    ghost(ctx, { x: lerp(from.x, to.x, 0.7), y: lerp(from.y, to.y, 0.7), size: S }, ctx.art(ctx.me), { delay: dash + 60, ms: 320, tint: OFA_GOLD });
    const end = dash + 180;
    st.act(end - 30, 1200, (g, p, ms) => {
      vortex(g, to.x, to.y + S * 0.3, p, ms, S * 1.15, S * 2.6, [OFA, OFA_MINT, OFA_GOLD], 5);
      ofaStars(g, to.x, to.y, S * 1.5, ms, 1 - ease.in(clamp((p - 0.55) / 0.45)), 0.4 + ease.out(p) * 1.35);
      ofaSparks(g, to.x, to.y, S * 1.35 * (1 - p * 0.4), ms, OFA_GOLD, 10);
    });
    st.act(end, 1000, (g, p) => ripple(g, to.x, to.y + S * 0.15, p, S * 2.2, OFA_GOLD, 5));
    st.act(end, 950, (g, p) => smokeCloud(g, to.x, to.y, p, S * 1.35, 47, '#e8fff4'));
    st.act(end, 950, (g, ms) => burst(g, to.x, to.y, ms, { colors: OFA_STARS, count: 40, speed: S * 2.3, life: 850, size: 3.4, seed: 51 }));
    impact(st, end, to, { colors: [OFA, OFA_GOLD, OFA_MINT], size: 2.75, freeze: 130, rings: 4, debris: true });
    for (const v of ctx.victims) {
      if (v.square === ctx.target) continue;
      const vs = ctx.spot(v.square);
      if (!vs) continue;
      st.act(end, 400, (g, p, ms) => waveRibbon(g, to.x, to.y, vs.x, vs.y, ease.out(clamp(p * 2.2)), Math.max(0, p - 0.3), ms, { color: OFA_GOLD, core: '#ffffff', width: S * 0.42, amp: S * 0.1, waves: 3 }));
      st.act(end + 30, 680, (g, p) => shockRing(g, vs.x, vs.y, p, S * 1.35, OFA_GOLD, 6));
      st.act(end + 30, 720, (g, ms) => burst(g, vs.x, vs.y, ms, { colors: OFA_STARS, count: 24, speed: S * 1.4, life: 600, size: 3, seed: 33 }));
    }
    flash(ctx, '#c8ffea', end, 0.65);
    shake(ctx, 15, end);
    return end;
  },

  move(ctx) {
    // Full Cowl / Blackwhip: melesat 2+ petak dengan kilat hijau, bayangan ganda, dan sulur hitam saat evolusi.
    const [dx, dy] = delta(ctx.me.square, ctx.target);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 2) return false;
    const from = ctx.spot(ctx.me.square);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return false;
    const st = ctx.stage();
    const t = ctx.start;
    const S = from.size;
    st.act(t, 480, (g, p, ms) => {
      glow(g, from.x, from.y, S * 0.95 * (1 - p), OFA, 0.65);
      ofaSparks(g, from.x, from.y, S * 0.8, ms, OFA, 7);
      smokeCloud(g, from.x, from.y, p, S * 0.72, 7, '#dfffe9');
    });
    if (ctx.me.evolved) {
      st.act(t + 20, 360, (g, p, ms) => blackwhip(g, from.x, from.y, to.x, to.y, ease.out(clamp(p * 2.4)), ms, S * 0.1, 2, 1 - p));
    }
    ghost(ctx, { x: lerp(from.x, to.x, 0.35), y: lerp(from.y, to.y, 0.35), size: S }, ctx.art(ctx.me), { delay: t + 30, ms: 340, tint: OFA });
    ghost(ctx, { x: lerp(from.x, to.x, 0.68), y: lerp(from.y, to.y, 0.68), size: S }, ctx.art(ctx.me), { delay: t + 80, ms: 340, tint: OFA_MINT });
    st.act(t + 140, 520, (g, p, ms) => {
      shockRing(g, to.x, to.y, p, S * 0.95, OFA, 4);
      ofaSparks(g, to.x, to.y, S * 0.7, ms, OFA_MINT, 6);
    });
    return true;
  },

  evolve(ctx, _piece, at, delay) {
    // One For All 100%: pilar cahaya zamrud-emas, pusaran kilat bercabang, dan jubah energi.
    const st = ctx.stage();
    const S = at.size;
    flash(ctx, '#7effc6', delay + 250, 0.5);
    st.act(delay, 1650, (g, p, ms) => {
      cloak(g, at.x, at.y, S * 0.54, ms, [OFA, OFA_MINT, OFA_GOLD], ease.pulse(p, 0.1, 0.75));
      ofaSparks(g, at.x, at.y, S * 1.1, ms, OFA_MINT, 10);
    });
    st.act(delay + 120, 1400, (g, p) => lightPillar(g, at.x, at.y + S * 0.3, p, S * 0.9, S * 3.2, OFA));
    st.act(delay + 200, 1200, (g, p, ms) => vortex(g, at.x, at.y + S * 0.35, p, ms, S * 0.9, S * 2.1, [OFA, OFA_MINT, OFA_GOLD], 4));
    st.act(delay + 250, 1000, (g, p) => ripple(g, at.x, at.y + S * 0.25, p, S * 1.8, OFA, 4));
    for (let i = 0; i < 3; i++) st.act(delay + 250 + i * 150, 800, (g, p) => shockRing(g, at.x, at.y, p, S * (2.1 + i * 0.65), i % 2 ? OFA_GOLD : OFA, 7 - i * 2));
    st.act(delay + 250, 450, (g, p) => speedLines(g, at.x, at.y, p, { inner: S * 0.3, outer: S * 2.2, color: OFA_MINT, count: 44, width: 2.4, seed: 43 }));
    st.act(delay + 250, 950, (g, ms) => burst(g, at.x, at.y, ms, { colors: [OFA, OFA_MINT, OFA_GOLD, '#ffffff'], count: 38, speed: S * 2.2, life: 850, seed: 11 }));
    st.freeze(delay + 250, 90);
    st.act(delay + 380, 1150, (g, p) => bang(g, '100%!', at.x, at.y - S * 0.8, p, { size: S * 0.38, color: OFA }));
    shake(ctx, 8, delay + 250);
  },
};

// ----- Saitama -----
// Pukulan santai (kuning-merah-putih) hingga Serious Punch yang membelah garis lurus papan.
const OPM_GOLD = '#ffd83d';
const OPM_RED = '#ff4b3e';
const OPM_PALE = '#fff4c2';

/** Lengan & kepalan tinju merah Saitama dengan detail jari, manset, kerucut angin, dan jejak gerak. */
function punchFist(
  g: CanvasRenderingContext2D, targetX: number, targetY: number, ang: number,
  travel: number, o: { size: number; reach?: number; fade?: number; trail?: boolean; mach?: number },
) {
  const S = o.size;
  const reach = o.reach ?? S * 0.9;
  const fade = o.fade ?? 1;
  const cx = targetX - Math.cos(ang) * reach * (1 - travel);
  const cy = targetY - Math.sin(ang) * reach * (1 - travel);
  const w = S * 0.46;
  const armLen = S * 0.72;

  g.save();
  g.translate(cx, cy);
  g.rotate(ang);

  // Jejak gerak & aliran udara di belakang kepalan.
  if (o.trail) {
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (let t = 0; t < 5; t++) {
      const ty = ((t - 2) / 2) * w * 0.52;
      const len = armLen * (1.5 + (t % 2) * 0.45);
      const grad = g.createLinearGradient(-len, ty, 0, ty);
      grad.addColorStop(0, 'rgba(255,216,61,0)');
      grad.addColorStop(1, rgba(t === 2 ? '#ffffff' : OPM_GOLD, (t === 2 ? 0.65 : 0.45) * fade));
      g.strokeStyle = grad;
      g.lineWidth = Math.max(1.5, w * (t === 2 ? 0.2 : 0.1));
      g.beginPath();
      g.moveTo(-len, ty);
      g.lineTo(-w * 0.1, ty * 0.75);
      g.stroke();
    }
  }

  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = fade;

  // Lengan jas kuning dengan bayangan 3D & lipatan kain.
  const sg = g.createLinearGradient(0, -w * 0.4, 0, w * 0.4);
  sg.addColorStop(0, '#fff4a3');
  sg.addColorStop(0.5, OPM_GOLD);
  sg.addColorStop(1, '#b87d00');
  g.fillStyle = sg;
  g.strokeStyle = '#543300';
  g.lineWidth = Math.max(1.2, w * 0.055);
  g.beginPath();
  g.moveTo(-armLen, -w * 0.22);
  g.lineTo(-w * 0.42, -w * 0.36);
  g.lineTo(-w * 0.42, w * 0.36);
  g.lineTo(-armLen, w * 0.22);
  g.closePath();
  g.fill();
  g.stroke();

  // Kerah putih kecil di pergelangan jas + lipatan lengan.
  g.strokeStyle = 'rgba(110,65,0,0.45)';
  g.lineWidth = Math.max(1, w * 0.045);
  g.beginPath();
  g.moveTo(-w * 0.66, -w * 0.16);
  g.lineTo(-w * 0.52, -w * 0.04);
  g.moveTo(-w * 0.64, w * 0.18);
  g.lineTo(-w * 0.5, w * 0.08);
  g.stroke();
  g.fillStyle = '#ffffff';
  g.fillRect(-w * 0.48, -w * 0.35, w * 0.08, w * 0.7);

  // Manset sarung tangan merah gelap dengan garis lipatan.
  g.fillStyle = '#96101b';
  g.strokeStyle = '#54060d';
  g.lineWidth = Math.max(1, w * 0.05);
  g.beginPath();
  g.roundRect(-w * 0.42, -w * 0.4, w * 0.2, w * 0.8, w * 0.06);
  g.fill();
  g.stroke();

  // Badan kepalan sarung tinju merah bergradasi.
  const fg = g.createLinearGradient(-w * 0.24, -w * 0.48, w * 0.48, w * 0.48);
  fg.addColorStop(0, '#ff857a');
  fg.addColorStop(0.45, OPM_RED);
  fg.addColorStop(1, '#8c0a15');
  g.fillStyle = fg;
  g.strokeStyle = '#59050c';
  g.lineWidth = Math.max(1.2, w * 0.06);
  g.beginPath();
  g.moveTo(-w * 0.24, -w * 0.42);
  g.lineTo(w * 0.24, -w * 0.46);
  g.quadraticCurveTo(w * 0.52, -w * 0.44, w * 0.52, 0);
  g.quadraticCurveTo(w * 0.52, w * 0.44, w * 0.22, w * 0.46);
  g.lineTo(-w * 0.24, w * 0.42);
  g.closePath();
  g.fill();
  g.stroke();

  // 4 ruas jari tertekuk + garis pemisah antar jari + kilau buku jari.
  for (let f = 0; f < 4; f++) {
    const fy = (-0.31 + f * 0.205) * w;
    if (f > 0) {
      g.strokeStyle = 'rgba(90,5,12,0.75)';
      g.lineWidth = Math.max(1, w * 0.045);
      g.beginPath();
      g.moveTo(w * 0.05, fy - w * 0.1);
      g.lineTo(w * 0.46, fy - w * 0.1);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,220,210,0.55)';
    g.beginPath();
    g.ellipse(w * 0.36, fy, w * 0.08, w * 0.055, 0, 0, TAU);
    g.fill();
  }

  // Ibu jari tertekuk di sisi bawah kepalan.
  g.fillStyle = '#d41c2c';
  g.strokeStyle = '#59050c';
  g.lineWidth = Math.max(1, w * 0.05);
  g.beginPath();
  g.ellipse(w * 0.02, w * 0.38, w * 0.23, w * 0.13, -0.18, 0, TAU);
  g.fill();
  g.stroke();

  // Kerucut angin (Mach cone) yang mengelupas dari kepalan saat menghantam.
  const mach = o.mach ?? 0;
  if (mach > 0.05) {
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (let m = 0; m < 3; m++) {
      const mx = w * (0.5 - m * 0.34);
      const spread = w * (0.75 + m * 0.38) * mach;
      g.strokeStyle = rgba(m ? OPM_PALE : '#ffffff', (0.8 - m * 0.18) * fade * mach);
      g.lineWidth = Math.max(1.2, w * (0.095 - m * 0.025));
      g.beginPath();
      g.moveTo(mx - w * 0.8, -spread);
      g.quadraticCurveTo(mx + w * 0.28, 0, mx - w * 0.8, spread);
      g.stroke();
    }
  }

  g.restore();
}

/** Kilat bintang 4-sudut tajam di titik benturan kepalan. */
function impactStar(g: CanvasRenderingContext2D, x: number, y: number, r: number, p: number, color = '#ffffff') {
  const a = 1 - ease.in(p);
  const rr = r * (0.4 + 0.85 * ease.out(p));
  g.save();
  g.globalCompositeOperation = 'lighter';
  glow(g, x, y, rr * 0.9, OPM_GOLD, 0.75 * a);
  g.fillStyle = rgba(color, 0.95 * a);
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    const rad = i % 2 ? rr * 0.16 : rr;
    const px = x + Math.cos(ang) * rad;
    const py = y + Math.sin(ang) * rad;
    i ? g.lineTo(px, py) : g.moveTo(px, py);
  }
  g.closePath();
  g.fill();
  g.restore();
}

const saitama: HeroFx = {
  attack(ctx, tier) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const ang = Math.atan2(to.y - from.y, to.x - from.x);
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);

    if (tier === 0) {
      // Normal Punch: tarik tenaga sejenak, melesat dengan bayangan, lalu 1 pukulan tajam berkerucut angin.
      st.act(t0, 220, (g, p) => {
        glow(g, from.x, from.y, S * 0.85 * ease.pulse(p, 0.2, 0.8), OPM_GOLD, 0.6);
        inflow(g, from.x, from.y, S * 0.34, p, OPM_PALE, 12, 2);
      });
      const dash = t0 + 130;
      ghost(ctx, { x: lerp(from.x, to.x, 0.35), y: lerp(from.y, to.y, 0.35), size: S }, ctx.art(ctx.me), { delay: dash, ms: 230, tint: OPM_GOLD });
      ghost(ctx, { x: lerp(from.x, to.x, 0.7), y: lerp(from.y, to.y, 0.7), size: S }, ctx.art(ctx.me), { delay: dash + 40, ms: 230, tint: '#ffffff' });
      const end = dash + 130;
      st.act(dash + 25, 290, (g, p) => {
        const travel = ease.out(clamp(p / 0.42));
        const fade = p < 0.55 ? 1 : 1 - (p - 0.55) / 0.45;
        punchFist(g, to.x, to.y, ang, travel, { size: S * 1.05, fade, trail: true, mach: 1 - p * 0.7 });
      });
      st.act(end, 260, (g, p) => impactStar(g, to.x, to.y, S * 0.95, p));
      st.act(end, 700, (g, p) => ripple(g, to.x, to.y + S * 0.12, p, S * 1.45, OPM_GOLD, 3));
      st.act(end, 650, (g, p) => smokeCloud(g, to.x, to.y, p, S * 0.95, 8, '#ffffff'));
      impact(st, end, to, { colors: [OPM_RED, OPM_GOLD, '#ffffff'], size: 1.5, freeze: 75, rings: 2, debris: true });
      shake(ctx, 7, end);
      return end;
    }

    if (tier === 1) {
      // Consecutive Normal Punches: 14 rentetan tinju cepat + kilat benturan tiap pukulan + pukulan penutup.
      st.act(t0, 240, (g, p) => {
        glow(g, from.x, from.y, S * 0.95 * ease.pulse(p, 0.2, 0.8), OPM_GOLD, 0.7);
        speedLines(g, from.x, from.y, p, { inner: S * 0.2, outer: S * 1.15, color: OPM_PALE, count: 18, width: 2, seed: 4 });
      });
      const flurry = t0 + 160;
      ghost(ctx, { x: lerp(from.x, to.x, 0.4), y: lerp(from.y, to.y, 0.4), size: S }, ctx.art(ctx.me), { delay: flurry - 50, ms: 240, tint: OPM_GOLD });
      ghost(ctx, { x: lerp(from.x, to.x, 0.75), y: lerp(from.y, to.y, 0.75), size: S }, ctx.art(ctx.me), { delay: flurry - 10, ms: 240, tint: '#ffffff' });
      for (let i = 0; i < 14; i++) {
        const at = flurry + i * 34;
        const side = (i % 2 ? 1 : -1) * (0.12 + (i % 3) * 0.12);
        const px = to.x - uy * side * S + Math.cos(i * 2.3) * S * 0.14;
        const py = to.y + ux * side * S + Math.sin(i * 1.9) * S * 0.14;
        const pAng = ang + side * 0.26;
        st.act(at, 180, (g, p, ms) => {
          const travel = ease.out(clamp(p / 0.48));
          const fade = (1 - p * 0.65) * 0.92;
          punchFist(g, px, py, pAng, travel, { size: S * 0.84, reach: S * 0.75, fade, trail: true, mach: 0.7 * (1 - p) });
          if (p > 0.3) impactStar(g, px, py, S * 0.55, (p - 0.3) / 0.7, i % 2 ? OPM_PALE : '#ffffff');
          shockRing(g, px, py, p, S * 0.72, i % 2 ? OPM_RED : OPM_GOLD, 3);
          burst(g, px, py, ms, { colors: [OPM_RED, OPM_GOLD, '#ffffff'], count: 6, speed: S * 0.9, life: 190, size: 2, seed: 20 + i });
        });
      }
      const end = flurry + 490;
      st.act(end - 70, 280, (g, p) => {
        const travel = ease.out(clamp(p / 0.4));
        const fade = p < 0.55 ? 1 : 1 - (p - 0.55) / 0.45;
        punchFist(g, to.x, to.y, ang, travel, { size: S * 1.18, fade, trail: true, mach: 1.1 * (1 - p * 0.6) });
      });
      st.act(end, 300, (g, p) => impactStar(g, to.x, to.y, S * 1.25, p));
      st.act(end, 850, (g, p) => ripple(g, to.x, to.y + S * 0.12, p, S * 1.75, OPM_GOLD, 4));
      st.act(end, 800, (g, p) => smokeCloud(g, to.x, to.y, p, S * 1.15, 17, '#ffffff'));
      impact(st, end, to, { colors: [OPM_RED, OPM_GOLD, '#ffffff'], size: 1.95, freeze: 95, rings: 3, debris: true });
      for (const [pushed] of ctx.shoved) {
        const ps = ctx.spot(pushed.square);
        if (!ps) continue;
        st.act(end, 380, (g, p, ms) => waveRibbon(g, to.x, to.y, ps.x, ps.y, ease.out(clamp(p * 2.2)), Math.max(0, p - 0.3), ms, { color: OPM_GOLD, core: '#ffffff', width: S * 0.38, amp: S * 0.1, waves: 3 }));
        st.act(end + 40, 560, (g, p) => shockRing(g, ps.x, ps.y, p, S * 1.3, OPM_GOLD, 5));
      }
      shake(ctx, 10, end);
      return end;
    }

    // Serious Punch: aura serius, kepalan raksasa berkerucut kejut ganda, lalu gelombang membelah garis lurus papan.
    st.act(t0, 620, (g, p, ms) => {
      inflow(g, from.x, from.y, S * 0.55, p, OPM_GOLD, 24, 13);
      cloak(g, from.x, from.y, S * 0.54, ms, [OPM_GOLD, OPM_RED, OPM_PALE], ease.pulse(p, 0.15, 0.85));
      lightPillar(g, from.x, from.y + S * 0.3, p, S * 0.85, S * 3.0, OPM_GOLD);
      speedLines(g, from.x, from.y, p, { inner: S * 0.25, outer: S * 1.4, color: OPM_PALE, count: 24, width: 2.2, seed: 19 });
    });
    const punchAt = t0 + 500;
    const far = aim(from, to, 8.5);
    const fistTip = aim(from, to, 0.65);
    st.act(punchAt - 70, 380, (g, p) => {
      const travel = ease.out(clamp(p / 0.35));
      const fade = p < 0.55 ? 1 : 1 - (p - 0.55) / 0.45;
      punchFist(g, fistTip.x, fistTip.y, ang, travel, { size: S * 1.28, reach: S * 0.9, fade, trail: true, mach: 1.35 * fade });
    });
    st.act(punchAt, 340, (g, p) => impactStar(g, fistTip.x, fistTip.y, S * 1.5, p));
    st.act(punchAt, 820, (g, p, ms) => {
      const ext = ease.out(clamp(p * 3.4));
      const fade = p < 0.45 ? 1 : 1 - (p - 0.45) / 0.55;
      beamLine(g, fistTip.x, fistTip.y, far.x, far.y, ext, ms, { layers: [OPM_RED, OPM_GOLD, '#ffffff'], width: S * 1.05 * fade + 3, wobble: S * 0.04, fade });
      waveRibbon(g, fistTip.x, fistTip.y, far.x, far.y, ext, Math.max(0, ext - 0.75), ms, { color: '#ffffff', core: '#ffffff', width: S * 0.42, amp: S * 0.06, waves: 5, alpha: 0.9 * fade });
      waveRibbon(g, fistTip.x - uy * S * 0.34, fistTip.y + ux * S * 0.34, far.x - uy * S * 0.34, far.y + ux * S * 0.34, ext, Math.max(0, ext - 0.7), ms + 40, { color: '#ffffff', core: '#ffffff', width: S * 0.28, amp: S * 0.08, waves: 5, alpha: 0.75 * fade });
      waveRibbon(g, fistTip.x + uy * S * 0.34, fistTip.y - ux * S * 0.34, far.x + uy * S * 0.34, far.y - ux * S * 0.34, ext, Math.max(0, ext - 0.7), ms + 80, { color: OPM_PALE, core: '#ffffff', width: S * 0.28, amp: S * 0.08, waves: 5, alpha: 0.75 * fade });
      for (let k = 0; k < 7; k++) {
        const kp = clamp(ext - k * 0.13);
        shockRing(g, lerp(fistTip.x, far.x, kp), lerp(fistTip.y, far.y, kp), clamp(p * 1.45 - k * 0.09), S * (0.8 + k * 0.22), '#ffffff', 5);
      }
    });
    const end = punchAt + 120;
    st.act(end, 950, (g, p) => smokeCloud(g, to.x, to.y, p, S * 1.35, 31, '#ffffff'));
    impact(st, end, to, { colors: [OPM_RED, OPM_GOLD, '#ffffff'], size: 2.65, freeze: 135, rings: 4, debris: true });
    for (const v of ctx.victims) {
      if (v.square === ctx.target) continue;
      const vs = ctx.spot(v.square);
      if (!vs) continue;
      st.act(end + 20, 720, (g, p) => shockRing(g, vs.x, vs.y, p, S * 1.55, OPM_GOLD, 6));
      st.act(end + 20, 700, (g, ms) => burst(g, vs.x, vs.y, ms, { colors: [OPM_RED, OPM_GOLD, '#ffffff'], count: 26, speed: S * 1.65, life: 620, seed: 27 }));
    }
    st.act(end + 40, 1050, (g, p) => bang(g, 'SERIOUS!', from.x, from.y - S * 0.85, p, { size: S * 0.38, color: OPM_RED }));
    flash(ctx, '#fff6d6', end, 0.7);
    shake(ctx, 16, end);
    return end;
  },

  move(ctx) {
    // Gerak lurus cepat: kilasan bayangan dan kepulan angin tolakan.
    const [dx, dy] = delta(ctx.me.square, ctx.target);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 2) return false;
    const from = ctx.spot(ctx.me.square);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return false;
    const st = ctx.stage();
    const t = ctx.start;
    const S = from.size;
    st.act(t, 380, (g, p) => {
      smokeCloud(g, from.x, from.y, p, S * 0.7, 5, '#ffffff');
      speedLines(g, from.x, from.y, p, { inner: S * 0.15, outer: S * 0.9, color: OPM_PALE, count: 14, width: 1.8, seed: 8 });
    });
    ghost(ctx, { x: lerp(from.x, to.x, 0.4), y: lerp(from.y, to.y, 0.4), size: S }, ctx.art(ctx.me), { delay: t + 20, ms: 280, tint: OPM_GOLD });
    ghost(ctx, { x: lerp(from.x, to.x, 0.72), y: lerp(from.y, to.y, 0.72), size: S }, ctx.art(ctx.me), { delay: t + 60, ms: 260, tint: '#ffffff' });
    st.act(t + 110, 420, (g, p) => shockRing(g, to.x, to.y, p, S * 0.85, OPM_GOLD, 3));
    return true;
  },
};

// ----- Sasuke -----
// Chidori (kilat biru tajam), Amaterasu (api hitam pekat bertepi merah), Kirin (petir langit), Amenotejikara.
const CHIDORI = '#59d8ff';
const CHIDORI_ICE = '#e0f8ff';
const CHIDORI_DEEP = '#2458ff';
const SHARINGAN = '#e01938';
const RINNE = '#a26bff';

/** Kilat Chidori / Kirin bercabang tajam di sekitar titik. */
function chidoriBolts(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number, count = 8, color = CHIDORI) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const step = Math.floor(ms / 38);
  for (let i = 0; i < count; i++) {
    const a = (i * TAU) / count + Math.sin(step * 2.1 + i * 3.7) * 0.85;
    g.beginPath();
    let px = x + Math.cos(a) * r * 0.14;
    let py = y + Math.sin(a) * r * 0.14;
    g.moveTo(px, py);
    for (let s = 1; s <= 4; s++) {
      const rr = r * (0.14 + s * 0.23);
      const jit = Math.sin(step * 5.1 + i * 4.3 + s * 2.9) * 0.55;
      px = x + Math.cos(a + jit) * rr;
      py = y + Math.sin(a + jit) * rr;
      g.lineTo(px, py);
      if (s === 2 && i % 2 === 0) {
        const ba = a + jit + (i % 4 === 0 ? 0.7 : -0.7);
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(ba) * r * 0.28, py + Math.sin(ba) * r * 0.28);
        g.moveTo(px, py);
      }
    }
    g.strokeStyle = rgba(i % 2 ? CHIDORI_ICE : color, 0.92);
    g.lineWidth = Math.max(1.4, r * 0.055);
    g.stroke();
  }
  g.restore();
}

/** Sambaran petir patah-patah dari (x1,y1) ke (x2,y2) untuk Chidori/Kirin. */
function lightningBolt(
  g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number,
  reach: number, ms: number, o: { width: number; color: string; core?: string; jag?: number; fade?: number },
) {
  const r = clamp(reach);
  if (r <= 0.02) return;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  const step = Math.floor(ms / 40);
  const segs = 14;
  const pts: [number, number][] = [];
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * r;
    const env = i === 0 || i === segs ? 0 : Math.sin(Math.PI * (i / segs));
    const offset = Math.sin(step * 7.3 + i * 4.7) * (o.jag ?? o.width * 1.4) * env;
    pts.push([lerp(x1, x2, t) + nx * offset, lerp(y1, y2, t) + ny * offset]);
  }
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const fade = o.fade ?? 1;
  // Halo luar.
  g.beginPath();
  pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
  g.strokeStyle = rgba(o.color, 0.7 * fade);
  g.lineWidth = o.width * 2.1;
  g.stroke();
  // Inti putih terang.
  g.strokeStyle = rgba(o.core ?? '#ffffff', 0.96 * fade);
  g.lineWidth = o.width * 0.65;
  g.stroke();
  g.restore();
}

/** Kobaran api hitam pekat Amaterasu berbentuk lidah api bergerigi (source-over agar tetap hitam). */
function blackFlames(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number, p: number) {
  const fade = 1 - ease.in(clamp((p - 0.65) / 0.35));
  const grow = ease.out(clamp(p * 3));
  g.save();
  g.globalCompositeOperation = 'source-over';
  const count = 18;
  for (let i = 0; i < count; i++) {
    const phase = ((ms / 520) + i / count) % 1;
    const sway = Math.sin(i * 3.1 + ms / 110) * r * 0.14;
    const ox = ((i % 5) - 2) * r * 0.18 * grow + sway;
    const baseY = y + r * 0.35 - phase * r * 1.25 * grow;
    const h = r * (0.48 + (i % 3) * 0.16) * Math.sin(Math.PI * phase) * grow;
    const w = h * 0.42;
    if (h <= 2) continue;

    // Lidah api luar: tepi merah-ungu menyala.
    const drawTongue = (scale: number) => {
      const hw = w * scale;
      const hh = h * scale;
      g.beginPath();
      g.moveTo(x + ox, baseY + hh * 0.35);
      g.quadraticCurveTo(x + ox - hw, baseY, x + ox - hw * 0.35, baseY - hh * 0.55);
      g.quadraticCurveTo(x + ox + sway * 0.5, baseY - hh * 1.05, x + ox + sway, baseY - hh * 1.2);
      g.quadraticCurveTo(x + ox + hw * 0.45, baseY - hh * 0.5, x + ox + hw, baseY);
      g.quadraticCurveTo(x + ox, baseY + hh * 0.35, x + ox, baseY + hh * 0.35);
      g.closePath();
      g.fill();
    };
    g.fillStyle = `rgba(216,25,58,${0.68 * fade})`;
    drawTongue(1.16);
    g.fillStyle = `rgba(7,6,11,${0.96 * fade})`;
    drawTongue(0.9);
  }
  // Abu & bara hitam melayang di sekitar kobaran.
  for (let i = 0; i < 10; i++) {
    const phase = ((ms / 700) + i * 0.17) % 1;
    const ax = x + Math.sin(i * 4.3 + ms / 160) * r * 0.75 * grow;
    const ay = y + r * 0.2 - phase * r * 1.6 * grow;
    g.fillStyle = i % 3 === 0 ? `rgba(224,25,56,${0.8 * (1 - phase) * fade})` : `rgba(8,8,12,${0.9 * (1 - phase) * fade})`;
    g.beginPath();
    g.arc(ax, ay, Math.max(1.5, r * 0.055 * (1 - phase)), 0, TAU);
    g.fill();
  }
  g.restore();
}

/** Mata Sharingan berputar dengan 3 tomoe untuk Amaterasu. */
function sharinganEye(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number, alpha: number) {
  if (r <= 2 || alpha <= 0.02) return;
  g.save();
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  const rot = (ms / 1000) * 3.2;
  // Iris merah.
  const grad = g.createRadialGradient(x, y, r * 0.15, x, y, r);
  grad.addColorStop(0, '#ff3355');
  grad.addColorStop(0.75, SHARINGAN);
  grad.addColorStop(1, '#540614');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.strokeStyle = '#0a0608';
  g.lineWidth = Math.max(1.5, r * 0.1);
  g.stroke();
  // Cincin tomoe & pupil hitam.
  g.strokeStyle = 'rgba(10,6,8,0.85)';
  g.lineWidth = Math.max(1, r * 0.06);
  g.beginPath();
  g.arc(x, y, r * 0.6, 0, TAU);
  g.stroke();
  g.fillStyle = '#080608';
  g.beginPath();
  g.arc(x, y, r * 0.22, 0, TAU);
  g.fill();
  for (let k = 0; k < 3; k++) {
    const a = rot + (k * TAU) / 3;
    const tx = x + Math.cos(a) * r * 0.6;
    const ty = y + Math.sin(a) * r * 0.6;
    g.beginPath();
    g.arc(tx, ty, r * 0.13, 0, TAU);
    g.fill();
  }
  g.restore();
}

/** Naga petir Kirin yang meliuk dan menerjang dengan kepala, taring, kumis, tanduk, cakar, dan sisik petir. */
function kirinDragon(
  g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number,
  reach: number, ms: number, size: number, fade: number,
) {
  const r = clamp(reach);
  if (r <= 0.04 || fade <= 0.02) return;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  const segs = 36;
  const pts: [number, number][] = [];
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * r;
    const wave = Math.sin(t * 11 - ms / 52) * size * 0.4 * Math.sin(Math.PI * Math.min(1, t * 1.1));
    pts.push([lerp(x1, x2, t) + nx * wave, lerp(y1, y2, t) + ny * wave]);
  }
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  g.lineJoin = 'round';

  // Tubuh naga meruncing dari ekor ke kepala.
  for (let i = 1; i < pts.length; i++) {
    const t = i / pts.length;
    const taper = 0.28 + 0.72 * Math.sin(Math.PI * Math.min(0.85, t * 0.95));
    const [x0, y0] = pts[i - 1];
    const [px, py] = pts[i];
    g.strokeStyle = rgba(CHIDORI_DEEP, 0.42 * fade);
    g.lineWidth = size * 0.76 * taper;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(px, py);
    g.stroke();
    g.strokeStyle = rgba(CHIDORI, 0.85 * fade);
    g.lineWidth = size * 0.44 * taper;
    g.stroke();
    g.strokeStyle = rgba('#ffffff', 0.92 * fade);
    g.lineWidth = size * 0.16 * taper;
    g.stroke();
  }

  // Sisik punggung & sirip petir di sepanjang badan.
  for (let i = 4; i < pts.length - 3; i += 2) {
    const [px, py] = pts[i];
    const [qx, qy] = pts[i - 1];
    const da = Math.atan2(py - qy, px - qx);
    const side = i % 4 === 0 ? 1 : -1;
    const fa = da + side * 1.1;
    const fLen = size * (i % 4 === 0 ? 0.42 : 0.28);
    g.strokeStyle = rgba(CHIDORI_ICE, 0.85 * fade);
    g.lineWidth = Math.max(1.5, size * 0.065);
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px + Math.cos(fa) * fLen * 0.6, py + Math.sin(fa) * fLen * 0.6);
    g.lineTo(px + Math.cos(fa - side * 0.35) * fLen, py + Math.sin(fa - side * 0.35) * fLen);
    g.stroke();
  }

  // Sepasang cakar petir depan di dekat leher naga.
  const neckIdx = Math.max(2, pts.length - 6);
  const [cx, cy] = pts[neckIdx];
  const [nqx, nqy] = pts[neckIdx - 1];
  const cAng = Math.atan2(cy - nqy, cx - nqx);
  for (const side of [-1, 1]) {
    const armA = cAng + side * 0.85;
    const ex = cx + Math.cos(armA) * size * 0.42;
    const ey = cy + Math.sin(armA) * size * 0.42;
    g.strokeStyle = rgba(CHIDORI, 0.9 * fade);
    g.lineWidth = Math.max(2, size * 0.11);
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(ex, ey);
    g.stroke();
    // 3 cakar tajam.
    g.strokeStyle = rgba('#ffffff', 0.95 * fade);
    g.lineWidth = Math.max(1.2, size * 0.055);
    for (let k = -1; k <= 1; k++) {
      const ca = cAng + side * 0.25 + k * 0.26;
      g.beginPath();
      g.moveTo(ex, ey);
      g.lineTo(ex + Math.cos(ca) * size * 0.24, ey + Math.sin(ca) * size * 0.24);
      g.stroke();
    }
  }

  // Kepala naga Kirin di ujung depan.
  const [hx, hy] = pts[pts.length - 1];
  const [px, py] = pts[Math.max(0, pts.length - 3)];
  const hAng = Math.atan2(hy - py, hx - px);
  const hs = size * 0.66;
  g.translate(hx, hy);
  g.rotate(hAng);

  glow(g, 0, 0, hs * 2.4, CHIDORI, 0.88 * fade);
  // Rahang atas & moncong naga berlekuk.
  g.fillStyle = rgba(CHIDORI, 0.92 * fade);
  g.strokeStyle = rgba('#ffffff', 0.96 * fade);
  g.lineWidth = Math.max(1.5, hs * 0.08);
  g.beginPath();
  g.moveTo(-hs * 0.55, -hs * 0.44);
  g.lineTo(hs * 0.25, -hs * 0.48);
  g.lineTo(hs * 1.05, -hs * 0.2);
  g.lineTo(hs * 0.88, -hs * 0.02);
  g.lineTo(hs * 0.65, -hs * 0.08);
  g.lineTo(-hs * 0.35, -hs * 0.08);
  g.closePath();
  g.fill();
  g.stroke();

  // Rahang bawah terbuka mengaum.
  g.beginPath();
  g.moveTo(-hs * 0.38, hs * 0.08);
  g.lineTo(hs * 0.86, hs * 0.3);
  g.lineTo(hs * 0.58, hs * 0.5);
  g.lineTo(-hs * 0.5, hs * 0.38);
  g.closePath();
  g.fill();
  g.stroke();

  // Taring putih tajam di rahang atas & bawah.
  g.fillStyle = rgba('#ffffff', 0.95 * fade);
  for (let t = 0; t < 3; t++) {
    const tx = hs * (0.2 + t * 0.26);
    g.beginPath();
    g.moveTo(tx - hs * 0.06, -hs * 0.08);
    g.lineTo(tx, hs * 0.12);
    g.lineTo(tx + hs * 0.06, -hs * 0.08);
    g.fill();
    g.beginPath();
    g.moveTo(tx - hs * 0.05, hs * 0.22);
    g.lineTo(tx, hs * 0.05);
    g.lineTo(tx + hs * 0.05, hs * 0.22);
    g.fill();
  }

  // Tanduk petir bercabang menjuntai ke belakang.
  g.strokeStyle = rgba(CHIDORI_ICE, 0.95 * fade);
  g.lineWidth = Math.max(2, hs * 0.11);
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(-hs * 0.15, s * hs * 0.34);
    g.lineTo(-hs * 0.72, s * hs * 0.82);
    g.lineTo(-hs * 1.35, s * hs * 0.56);
    g.moveTo(-hs * 0.72, s * hs * 0.82);
    g.lineTo(-hs * 1.1, s * hs * 0.95);
    g.stroke();
  }

  // Kumis petir panjang meliuk dari moncong.
  g.lineWidth = Math.max(1.2, hs * 0.055);
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(hs * 0.72, s * hs * 0.14);
    g.quadraticCurveTo(hs * 0.15, s * hs * 0.95, -hs * 0.6, s * hs * (0.85 + 0.18 * Math.sin(ms / 60)));
    g.stroke();
  }

  // Mata naga menyala putih tajam.
  g.fillStyle = rgba('#ffffff', fade);
  g.beginPath();
  g.ellipse(hs * 0.18, -hs * 0.24, hs * 0.17, hs * 0.075, -0.28, 0, TAU);
  g.fill();

  g.restore();
}

const sasuke: HeroFx = {
  attack(ctx, tier) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const hand = aim(from, to, 0.32);

    if (tier === 0) {
      // Chidori: kumpulkan petir biru tajam di tangan, melesat, lalu tusukan listrik bercabang.
      st.act(t0, 440, (g, p, ms) => {
        const r = S * 0.46 * ease.out(clamp(p * 2));
        inflow(g, hand.x, hand.y, r, p, CHIDORI_ICE, 18, 4);
        glow(g, hand.x, hand.y, r * 2.2, CHIDORI, 0.9 * ease.pulse(p, 0.15, 0.85));
        chidoriBolts(g, hand.x, hand.y, S * 0.85, ms, 12, CHIDORI);
      });
      const dash = t0 + 280;
      ghost(ctx, { x: lerp(from.x, to.x, 0.35), y: lerp(from.y, to.y, 0.35), size: S }, ctx.art(ctx.me), { delay: dash, ms: 260, tint: CHIDORI });
      ghost(ctx, { x: lerp(from.x, to.x, 0.7), y: lerp(from.y, to.y, 0.7), size: S }, ctx.art(ctx.me), { delay: dash + 40, ms: 260, tint: CHIDORI_ICE });
      st.act(dash, 360, (g, p, ms) => {
        const reach = ease.out(clamp(p * 2.4));
        const fade = p < 0.5 ? 1 : 1 - (p - 0.5) / 0.5;
        lightningBolt(g, hand.x, hand.y, to.x, to.y, reach, ms, { width: S * 0.16, color: CHIDORI, jag: S * 0.24, fade });
        lightningBolt(g, hand.x, hand.y, to.x, to.y, reach, ms + 60, { width: S * 0.08, color: CHIDORI_DEEP, jag: S * 0.32, fade });
      });
      const end = dash + 150;
      st.act(end, 720, (g, p, ms) => {
        chidoriBolts(g, to.x, to.y, S * 1.25 * (1 - p * 0.3), ms, 14, CHIDORI);
        ripple(g, to.x, to.y + S * 0.12, p, S * 1.4, CHIDORI, 3);
      });
      impact(st, end, to, { colors: [CHIDORI, CHIDORI_ICE, CHIDORI_DEEP], size: 1.55, freeze: 80, rings: 3, debris: true });
      shake(ctx, 8, end);
      return end;
    }

    if (tier === 1) {
      // Amaterasu: mata Sharingan menyala di penyerang, lalu kobaran api hitam pekat langsung membakar target & sebelah.
      st.act(t0, 420, (g, p, ms) => {
        const r = S * 0.45 * ease.out(clamp(p * 2.5));
        glow(g, from.x, from.y, r * 2.2, SHARINGAN, 0.75 * ease.pulse(p, 0.15, 0.8));
        sharinganEye(g, from.x, from.y, r, ms, ease.pulse(p, 0.15, 0.8));
      });
      const end = t0 + 260;
      st.freeze(end, 65);
      st.act(end, 1250, (g, p, ms) => blackFlames(g, to.x, to.y, S * 0.92, ms, p));
      st.act(end, 650, (g, p) => shockRing(g, to.x, to.y, p, S * 1.4, SHARINGAN, 5));
      st.act(end, 780, (g, ms) => burst(g, to.x, to.y, ms, { colors: ['#0a0a0f', SHARINGAN, '#5a1846'], count: 26, speed: S * 1.35, life: 680, seed: 23 }));
      for (const piece of ctx.after.pieces) {
        const old = ctx.before.pieces.find((p) => p.id === piece.id);
        if (!old || !(piece.burnLeft && !old.burnLeft) || piece.square === ctx.target) continue;
        const bs = ctx.spot(piece.square);
        if (bs) st.act(end + 60, 1150, (g, p, ms) => blackFlames(g, bs.x, bs.y, S * 0.78, ms, p));
      }
      flash(ctx, '#ff4d6d', end, 0.25);
      shake(ctx, 7, end);
      return end;
    }

    // Kirin: awan petir gelap berkumpul, lalu naga petir raksasa menyambar menembus 4 petak lurus.
    const far = aim(from, to, 4.2);
    st.act(t0, 720, (g, p, ms) => {
      glow(g, from.x, from.y, S * 1.1 * ease.pulse(p, 0.15, 0.85), CHIDORI, 0.65);
      chidoriBolts(g, from.x, from.y, S * 0.95, ms, 10, CHIDORI);
      smokeCloud(g, to.x, to.y - S * 0.6, p, S * 1.45, 19, '#1f2540');
      smokeCloud(g, lerp(from.x, far.x, 0.6), lerp(from.y, far.y, 0.6) - S * 0.5, p, S * 1.55, 29, '#171c33');
    });
    const strike = t0 + 480;
    const skyStart = { x: from.x, y: from.y - S * 2.8 };
    st.act(strike, 780, (g, p, ms) => {
      const ext = ease.out(clamp(p * 3.2));
      const fade = p < 0.48 ? 1 : 1 - (p - 0.48) / 0.52;
      // Naga petir turun dari awan ke titik awal lalu meluncur lurus menembus 4 petak.
      lightningBolt(g, skyStart.x, skyStart.y, from.x, from.y, ext, ms, { width: S * 0.22, color: CHIDORI, jag: S * 0.3, fade });
      kirinDragon(g, from.x, from.y, far.x, far.y, ext, ms, S, fade);
      lightningBolt(g, from.x, from.y, far.x, far.y, ext, ms + 50, { width: S * 0.15, color: CHIDORI_ICE, jag: S * 0.38, fade: fade * 0.8 });
      for (let k = 0; k < 5; k++) {
        const kp = clamp(ext - k * 0.16);
        shockRing(g, lerp(from.x, far.x, kp), lerp(from.y, far.y, kp), clamp(p * 1.4 - k * 0.1), S * (0.9 + k * 0.2), CHIDORI_ICE, 5);
      }
    });
    const end = strike + 120;
    impact(st, end, to, { colors: [CHIDORI, CHIDORI_ICE, CHIDORI_DEEP], size: 2.55, freeze: 125, rings: 4, debris: true });
    for (const v of ctx.victims) {
      if (v.square === ctx.target) continue;
      const vs = ctx.spot(v.square);
      if (!vs) continue;
      st.act(end, 440, (g, p, ms) => lightningBolt(g, vs.x, vs.y - S * 2.5, vs.x, vs.y, ease.out(clamp(p * 3)), ms, { width: S * 0.18, color: CHIDORI, jag: S * 0.25, fade: 1 - p }));
      st.act(end + 20, 680, (g, p) => shockRing(g, vs.x, vs.y, p, S * 1.45, CHIDORI_ICE, 6));
      st.act(end + 20, 650, (g, ms) => burst(g, vs.x, vs.y, ms, { colors: [CHIDORI, CHIDORI_ICE, '#ffffff'], count: 22, speed: S * 1.5, life: 580, seed: 31 }));
    }
    st.act(end + 30, 1000, (g, p) => bang(g, 'KIRIN!', to.x, to.y - S * 0.85, p, { size: S * 0.38, color: CHIDORI }));
    flash(ctx, '#d8f6ff', end, 0.65);
    shake(ctx, 14, end);
    return end;
  },

  move(ctx) {
    // Amenotejikara / gerak cepat Ratu: kilatan ruang-waktu ungu-biru.
    const [dx, dy] = delta(ctx.me.square, ctx.target);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 2) return false;
    const from = ctx.spot(ctx.me.square);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return false;
    const st = ctx.stage();
    const t = ctx.start;
    const S = from.size;
    st.act(t, 450, (g, p, ms) => {
      shockRing(g, from.x, from.y, p, S * 0.95, RINNE, 4);
      sealCircle(g, from.x, from.y, S * 0.55 * (1 - p * 0.3), ms, RINNE, 1 - p);
    });
    ghost(ctx, from, ctx.art(ctx.me), { delay: t, ms: 260, tint: RINNE });
    st.act(t + 80, 480, (g, p, ms) => {
      shockRing(g, to.x, to.y, p, S * 1.0, CHIDORI, 4);
      chidoriBolts(g, to.x, to.y, S * 0.7 * (1 - p * 0.4), ms, 6, RINNE);
    });
    return true;
  },
};

// ----- Gojo -----
// Blue (tarikan gravitasi biru), Red (tolakan ledakan merah), Hollow Purple (fusi Biru + Merah menjadi ungu penghapus).
const GOJO_BLUE = '#38a8ff';
const GOJO_CYAN = '#b8ecff';
const GOJO_RED = '#ff334b';
const GOJO_ROSE = '#ffb8c4';
const GOJO_PURPLE = '#b84dff';
const GOJO_VIOLET = '#e6b8ff';

/** Bola Hollow Purple: inti gelap-ungu pekat dikelilingi spiral energi ungu-putih. */
function purpleOrb(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number) {
  if (r <= 1) return;
  spiralOrb(g, x, y, r, ms, { color: GOJO_PURPLE, core: '#ffffff', arms: 6, twist: 4.0, spin: 1.9 });
  g.save();
  g.globalCompositeOperation = 'source-over';
  const core = g.createRadialGradient(x, y, 0, x, y, r * 0.68);
  core.addColorStop(0, 'rgba(18,4,36,0.98)');
  core.addColorStop(0.75, 'rgba(68,12,120,0.85)');
  core.addColorStop(1, 'rgba(68,12,120,0)');
  g.fillStyle = core;
  g.beginPath();
  g.arc(x, y, r * 0.68, 0, TAU);
  g.fill();
  g.restore();
}

const gojo: HeroFx = {
  attack(ctx, tier) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const hand = aim(from, to, 0.32);
    const ang = Math.atan2(to.y - from.y, to.x - from.x);
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);

    if (tier === 0) {
      // Blue (Ao): singularitas biru menyedot ruang di sekitar target, lalu menghantam ke dalam.
      st.act(t0, 420, (g, p, ms) => {
        const r = S * 0.36 * ease.out(clamp(p * 2));
        spiralOrb(g, hand.x, hand.y, r * 0.75, ms, { color: GOJO_BLUE, core: GOJO_CYAN, arms: 4, twist: 3.5, spin: 2.0 });
        inflow(g, to.x, to.y, S * 0.55, p, GOJO_BLUE, 18, 7);
        // Cincin gravitasi menyusut ke dalam (efek tarikan).
        for (let k = 0; k < 2; k++) {
          const kp = (p + k * 0.5) % 1;
          g.save();
          g.globalCompositeOperation = 'lighter';
          g.strokeStyle = rgba(GOJO_CYAN, 0.75 * Math.sin(Math.PI * kp));
          g.lineWidth = 3;
          g.beginPath();
          g.arc(to.x, to.y, S * (1.25 - kp * 0.95), 0, TAU);
          g.stroke();
          g.restore();
        }
      });
      const pullAt = t0 + 240;
      st.act(pullAt, 480, (g, p, ms) => {
        const r = S * 0.44 * ease.pulse(p, 0.2, 0.7);
        spiralOrb(g, to.x, to.y, r, ms, { color: GOJO_BLUE, core: '#ffffff', arms: 5, twist: 4.2, spin: 2.4 });
      });
      const end = pullAt + 140;
      st.act(end, 680, (g, p) => ripple(g, to.x, to.y + S * 0.1, p, S * 1.45, GOJO_BLUE, 4));
      impact(st, end, to, { colors: [GOJO_BLUE, GOJO_CYAN, '#ffffff'], size: 1.45, freeze: 70, rings: 3, debris: true });
      shake(ctx, 7, end);
      return end;
    }

    if (tier === 1) {
      // Red (Aka): bola merah padat memampat di jari, lalu meledak menolak musuh ke belakang.
      st.act(t0, 440, (g, p, ms) => {
        const r = S * 0.34 * ease.out(clamp(p * 2.2));
        inflow(g, hand.x, hand.y, r, p, GOJO_ROSE, 16, 11);
        spiralOrb(g, hand.x, hand.y, r, ms, { color: GOJO_RED, core: '#ffffff', arms: 5, twist: 4.5, spin: 2.6 });
        glow(g, hand.x, hand.y, r * 2.5, GOJO_RED, 0.75 * ease.pulse(p, 0.2, 0.85));
      });
      const fire = t0 + 320;
      st.act(fire, 300, (g, p, ms) => {
        const e = ease.out(clamp(p * 2.5));
        const px = lerp(hand.x, to.x, e);
        const py = lerp(hand.y, to.y, e);
        spiralOrb(g, px, py, S * 0.38, ms, { color: GOJO_RED, core: '#ffffff', arms: 5, twist: 4.5, spin: 2.8 });
        beamLine(g, hand.x, hand.y, px, py, 1, ms, { layers: [GOJO_RED, GOJO_ROSE, '#ffffff'], width: S * 0.36 * (1 - p * 0.5), fade: 1 - p * 0.5 });
      });
      const end = fire + 120;
      st.act(end, 750, (g, p) => ripple(g, to.x, to.y + S * 0.12, p, S * 1.65, GOJO_RED, 4));
      impact(st, end, to, { colors: [GOJO_RED, GOJO_ROSE, '#ffffff'], size: 1.85, freeze: 90, rings: 3, debris: true });
      for (const [pushed] of ctx.shoved) {
        const ps = ctx.spot(pushed.square);
        if (!ps) continue;
        st.act(end, 380, (g, p, ms) => waveRibbon(g, to.x, to.y, ps.x, ps.y, ease.out(clamp(p * 2.2)), Math.max(0, p - 0.3), ms, { color: GOJO_RED, core: '#ffffff', width: S * 0.4, amp: S * 0.1, waves: 3 }));
        st.act(end + 40, 560, (g, p) => shockRing(g, ps.x, ps.y, p, S * 1.3, GOJO_ROSE, 5));
      }
      flash(ctx, '#ffd0d6', end, 0.35);
      shake(ctx, 10, end);
      return end;
    }

    // Hollow Purple (Murasaki): bola Biru & Merah berputar menyatu di depan Gojo, lalu melesat menghapus 4 petak diagonal.
    const fuseMs = 640;
    st.act(t0, fuseMs, (g, p, ms) => {
      const sep = S * 0.72 * (1 - ease.in(clamp((p - 0.25) / 0.75)));
      const spinA = p * Math.PI * 2.2;
      const ox = Math.cos(ang + Math.PI / 2 + spinA) * sep;
      const oy = Math.sin(ang + Math.PI / 2 + spinA) * sep;
      const rOrb = S * 0.3 * ease.out(clamp(p * 3));
      spiralOrb(g, hand.x - ox, hand.y - oy, rOrb, ms, { color: GOJO_BLUE, core: GOJO_CYAN, arms: 4, twist: 3.5, spin: 2.2 });
      spiralOrb(g, hand.x + ox, hand.y + oy, rOrb, ms + 80, { color: GOJO_RED, core: GOJO_ROSE, arms: 4, twist: 3.5, spin: -2.2 });
      if (p > 0.65) {
        const fp = (p - 0.65) / 0.35;
        purpleOrb(g, hand.x, hand.y, S * 0.56 * ease.out(fp), ms);
      }
    });
    const launch = t0 + fuseMs;
    const far = aim(from, to, 4.3);
    st.act(launch, 780, (g, p, ms) => {
      const travel = ease.out(clamp(p * 2.4));
      const fade = p < 0.55 ? 1 : 1 - (p - 0.55) / 0.45;
      const px = lerp(hand.x, far.x, travel);
      const py = lerp(hand.y, far.y, travel);
      beamLine(g, hand.x, hand.y, px, py, 1, ms, { layers: [GOJO_PURPLE, GOJO_VIOLET, '#ffffff'], width: S * 0.9 * fade + 3, wobble: S * 0.05, fade });
      waveRibbon(g, hand.x - uy * S * 0.28, hand.y + ux * S * 0.28, px - uy * S * 0.28, py + ux * S * 0.28, 1, 0.2, ms, { color: GOJO_VIOLET, core: '#ffffff', width: S * 0.28, amp: S * 0.1, waves: 5, alpha: 0.75 * fade });
      purpleOrb(g, px, py, S * 0.68 * (0.4 + 0.6 * fade), ms * 1.4);
      for (let k = 0; k < 4; k++) {
        const kp = clamp(travel - k * 0.18);
        shockRing(g, lerp(hand.x, far.x, kp), lerp(hand.y, far.y, kp), clamp(p * 1.4 - k * 0.12), S * (0.95 + k * 0.2), GOJO_VIOLET, 5);
      }
    });
    const end = launch + 160;
    impact(st, end, to, { colors: [GOJO_PURPLE, GOJO_VIOLET, '#ffffff'], size: 2.6, freeze: 130, rings: 4, debris: true });
    for (const v of ctx.victims) {
      if (v.square === ctx.target) continue;
      const vs = ctx.spot(v.square);
      if (!vs) continue;
      st.act(end + 20, 700, (g, p) => shockRing(g, vs.x, vs.y, p, S * 1.5, GOJO_VIOLET, 6));
      st.act(end + 20, 680, (g, ms) => burst(g, vs.x, vs.y, ms, { colors: [GOJO_PURPLE, GOJO_VIOLET, '#ffffff'], count: 24, speed: S * 1.55, life: 600, seed: 39 }));
    }
    st.act(end + 30, 1050, (g, p) => bang(g, 'PURPLE!', to.x, to.y - S * 0.85, p, { size: S * 0.38, color: GOJO_PURPLE }));
    flash(ctx, '#ebd4ff', end, 0.65);
    shake(ctx, 14, end);
    return end;
  },

  move(ctx) {
    // Teleportasi ruang Blue pada langkah diagonal jauh.
    const [dx, dy] = delta(ctx.me.square, ctx.target);
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 2) return false;
    const from = ctx.spot(ctx.me.square);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return false;
    const st = ctx.stage();
    const t = ctx.start;
    const S = from.size;
    st.act(t, 400, (g, p, ms) => {
      shockRing(g, from.x, from.y, p, S * 0.95, GOJO_BLUE, 4);
      glow(g, from.x, from.y, S * 0.75 * (1 - p), GOJO_CYAN, 0.65);
      inflow(g, from.x, from.y, S * 0.28, p, GOJO_CYAN, 10, ms);
    });
    ghost(ctx, from, ctx.art(ctx.me), { delay: t, ms: 260, tint: GOJO_BLUE });
    st.act(t + 80, 440, (g, p) => {
      shockRing(g, to.x, to.y, p, S * 1.0, GOJO_CYAN, 4);
      ripple(g, to.x, to.y + S * 0.1, p, S * 1.1, GOJO_BLUE, 3);
    });
    return true;
  },
};

// ----- Lelouch -----
// Geass: simbol Geass raksasa & gelombang kendali pikiran menyelimuti seluruh papan, lalu mengunci target.
const GEASS_RED = '#ff1f5a';
const GEASS_PINK = '#ffa6c1';
const GEASS_VIOLET = '#7c1cff';
const GEASS_GOLD = '#ffd470';

/** Simbol Geass (sayap simetris + inti mata) yang menyala. */
function geassSigil(g: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number, color = GEASS_RED) {
  if (r <= 2 || alpha <= 0.02) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.translate(x, y);
  glow(g, 0, 0, r * 1.35, color, 0.55 * alpha);
  g.strokeStyle = rgba(color, 0.92 * alpha);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = Math.max(2, r * 0.08);
  // Sayap Geass kiri & kanan.
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(0, r * 0.38);
    g.quadraticCurveTo(s * r * 0.42, r * 0.18, s * r * 0.92, -r * 0.34);
    g.quadraticCurveTo(s * r * 0.48, -r * 0.06, s * r * 0.24, -r * 0.55);
    g.quadraticCurveTo(s * r * 0.14, -r * 0.1, 0, r * 0.12);
    g.stroke();
    // Garis sayap dalam.
    g.lineWidth = Math.max(1.2, r * 0.045);
    g.beginPath();
    g.moveTo(s * r * 0.16, r * 0.06);
    g.quadraticCurveTo(s * r * 0.42, -r * 0.04, s * r * 0.68, -r * 0.28);
    g.stroke();
    g.lineWidth = Math.max(2, r * 0.08);
  }
  // Inti mata di tengah.
  g.fillStyle = rgba('#ffffff', 0.9 * alpha);
  g.beginPath();
  g.moveTo(0, -r * 0.28);
  g.lineTo(r * 0.14, 0);
  g.lineTo(0, r * 0.28);
  g.lineTo(-r * 0.14, 0);
  g.closePath();
  g.fill();
  g.restore();
}

const lelouch: HeroFx = {
  attack(ctx) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const cx = st.w / 2;
    const cy = st.h / 2;
    const boardR = Math.hypot(st.w, st.h) * 0.55;

    // 1. Seluruh papan diselimuti aura Geass ungu-merah + simbol Geass raksasa di tengah papan.
    st.act(t0, 1400, (g, p, ms) => {
      const a = ease.pulse(p, 0.15, 0.72);
      // Lapisan gelap imperial menyelimuti seluruh area papan.
      g.save();
      g.globalCompositeOperation = 'source-over';
      const bg = g.createRadialGradient(cx, cy, boardR * 0.1, cx, cy, boardR);
      bg.addColorStop(0, `rgba(45,6,34,${0.32 * a})`);
      bg.addColorStop(0.65, `rgba(22,4,36,${0.48 * a})`);
      bg.addColorStop(1, `rgba(10,2,20,${0.62 * a})`);
      g.fillStyle = bg;
      g.fillRect(0, 0, st.w, st.h);
      g.restore();

      // Simbol Geass besar di pusat papan + lingkaran segel berputar mencakup seluruh papan.
      geassSigil(g, cx, cy, boardR * 0.42 * ease.out(clamp(p * 2.4)), a * 0.85);
      sealCircle(g, cx, cy, boardR * 0.72 * ease.out(clamp(p * 2)), ms, GEASS_RED, a * 0.5);
      sealCircle(g, from.x, from.y, S * 0.85 * ease.out(clamp(p * 2.5)), ms, GEASS_GOLD, a * 0.75);
    });

    // 2. Gelombang kejut merah-ungu menyapu dari Raja ke seluruh penjuru papan.
    const pulseAt = t0 + 200;
    for (let i = 0; i < 3; i++) {
      st.act(pulseAt + i * 140, 850, (g, p) => shockRing(g, from.x, from.y, p, boardR * (1.05 + i * 0.15), i % 2 ? GEASS_VIOLET : GEASS_RED, 6 - i));
    }
    st.act(pulseAt, 650, (g, p) => speedLines(g, cx, cy, p, { inner: boardR * 0.15, outer: boardR * 1.05, color: GEASS_PINK, count: 48, width: 2.2, seed: 61 }));
    st.act(pulseAt, 1050, (g, ms) => burst(g, cx, cy, ms, { colors: [GEASS_RED, GEASS_VIOLET, GEASS_GOLD, '#ffffff'], count: 44, speed: boardR * 0.95, life: 900, size: 2.8, seed: 67 }));

    // 3. Kunci target yang dikendalikan Geass + tujuannya.
    const lockAt = t0 + 340;
    st.act(lockAt, 900, (g, p) => {
      const a = ease.pulse(p, 0.12, 0.75);
      geassSigil(g, to.x, to.y, S * 0.72 * ease.out(clamp(p * 2.8)), a, GEASS_RED);
      shockRing(g, to.x, to.y, p, S * 1.45, GEASS_PINK, 5);
    });
    for (const sq of ctx.action.kind === 'skill' ? ctx.action.targets.slice(1) : []) {
      const dst = ctx.spot(sq);
      if (!dst) continue;
      st.act(lockAt + 80, 600, (g, p, ms) => waveRibbon(g, to.x, to.y, dst.x, dst.y, ease.out(clamp(p * 2.4)), Math.max(0, p - 0.3), ms, { color: GEASS_RED, core: GEASS_GOLD, width: S * 0.34, amp: S * 0.08, waves: 3 }));
      st.act(lockAt + 140, 650, (g, p) => shockRing(g, dst.x, dst.y, p, S * 1.25, GEASS_GOLD, 4));
    }

    const end = t0 + 420;
    st.freeze(end, 85);
    st.act(end, 1100, (g, p) => bang(g, 'GEASS!', cx, cy - boardR * 0.28, p, { size: S * 0.46, color: GEASS_RED }));
    flash(ctx, '#ff4d88', end, 0.45);
    shake(ctx, 9, end);
    return end;
  },
};

// ----- Edward -----
// Transmutasi Alkimia: lingkaran transmutasi raksasa & kilat biru-emas menyelimuti seluruh papan, lalu mengangkat tembok batu.
const ALCH_CYAN = '#3ef2ff';
const ALCH_BLUE = '#1e78ff';
const ALCH_GOLD = '#ffd666';
const ALCH_STONE = '#d8c49a';

/** Lingkaran transmutasi alkimia khas FMA: cincin ganda bertakik rune, oktogram/segiempat bersilangan, & simpul sudut. */
function alchemyCircle(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number, color: string, alpha: number) {
  if (r <= 2 || alpha <= 0.02) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.translate(x, y);
  g.rotate(ms / 1800);
  glow(g, 0, 0, r * 1.15, color, 0.28 * alpha);

  // Cincin luar ganda dengan takik-takik rune di antara dua garis.
  const stroke = (lw: number, a = 1) => {
    g.strokeStyle = rgba(color, alpha * a);
    g.lineWidth = Math.max(1, lw);
  };
  stroke(r * 0.024, 0.95);
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.stroke();

  stroke(r * 0.015, 0.85);
  g.beginPath();
  g.arc(0, 0, r * 0.86, 0, TAU);
  g.stroke();

  // Takik rune melingkar di sabuk luar (r * 0.86 .. r).
  const ticks = 36;
  stroke(r * 0.012, 0.72);
  g.beginPath();
  for (let i = 0; i < ticks; i++) {
    const a = (i * TAU) / ticks;
    const inner = i % 3 === 0 ? 0.86 : 0.9;
    g.moveTo(Math.cos(a) * r * inner, Math.sin(a) * r * inner);
    g.lineTo(Math.cos(a) * r * 0.99, Math.sin(a) * r * 0.99);
  }
  g.stroke();

  // Dua persegi bersilangan membentuk bintang 8-sudut (oktogram alkimia).
  stroke(r * 0.02, 0.92);
  for (const rot of [0, Math.PI / 4]) {
    g.beginPath();
    for (let i = 0; i <= 4; i++) {
      const a = rot + (i * TAU) / 4;
      const px = Math.cos(a) * r * 0.84;
      const py = Math.sin(a) * r * 0.84;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();
  }

  // Segitiga dalam & lingkaran pusat.
  stroke(r * 0.018, 0.88);
  g.beginPath();
  for (let i = 0; i <= 3; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 3;
    const px = Math.cos(a) * r * 0.58;
    const py = Math.sin(a) * r * 0.58;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.stroke();

  g.beginPath();
  g.arc(0, 0, r * 0.3, 0, TAU);
  g.stroke();

  // Lingkaran kecil di 8 sudut oktogram.
  const nr = Math.max(2, r * 0.055);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    const nx = Math.cos(a) * r * 0.84;
    const ny = Math.sin(a) * r * 0.84;
    g.fillStyle = rgba('#04101e', 0.9 * alpha);
    g.beginPath();
    g.arc(nx, ny, nr, 0, TAU);
    g.fill();
    stroke(r * 0.015, 0.95);
    g.stroke();
  }
  g.restore();
}

const edward: HeroFx = {
  attack(ctx) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const cx = st.w / 2;
    const cy = st.h / 2;
    const boardR = Math.hypot(st.w, st.h) * 0.55;

    // 1. Lingkaran alkimia raksasa menyelimuti seluruh area papan dengan kilat transmutasi biru-emas.
    st.act(t0, 1350, (g, p, ms) => {
      const a = ease.pulse(p, 0.14, 0.72);
      g.save();
      g.globalCompositeOperation = 'source-over';
      const bg = g.createRadialGradient(cx, cy, boardR * 0.1, cx, cy, boardR);
      bg.addColorStop(0, `rgba(12,38,64,${0.32 * a})`);
      bg.addColorStop(0.65, `rgba(8,22,48,${0.48 * a})`);
      bg.addColorStop(1, `rgba(4,10,24,${0.62 * a})`);
      g.fillStyle = bg;
      g.fillRect(0, 0, st.w, st.h);
      g.restore();

      const grow = ease.out(clamp(p * 2.4));
      alchemyCircle(g, cx, cy, boardR * 0.76 * grow, ms, ALCH_CYAN, a * 0.75);
      alchemyCircle(g, from.x, from.y, S * 0.9 * grow, -ms * 1.4, ALCH_GOLD, a * 0.85);
      glow(g, cx, cy, boardR * 0.5, ALCH_BLUE, 0.35 * a);
    });

    // 2. Kilat transmutasi menyebar dari Raja ke 4 penjuru papan + mengarah ke target.
    const sparkAt = t0 + 180;
    st.act(sparkAt, 700, (g, p, ms) => {
      const fade = 1 - p;
      const reach = ease.out(clamp(p * 2.6));
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + 0.3;
        const ex = cx + Math.cos(a) * boardR * 0.95;
        const ey = cy + Math.sin(a) * boardR * 0.95;
        lightningBolt(g, from.x, from.y, ex, ey, reach, ms + i * 70, { width: S * 0.08, color: i % 2 ? ALCH_GOLD : ALCH_CYAN, jag: S * 0.22, fade: fade * 0.85 });
      }
      lightningBolt(g, from.x, from.y, to.x, to.y, reach, ms, { width: S * 0.14, color: ALCH_CYAN, jag: S * 0.2, fade });
    });
    for (let i = 0; i < 2; i++) {
      st.act(sparkAt + i * 140, 820, (g, p) => shockRing(g, from.x, from.y, p, boardR * (1.05 + i * 0.15), i ? ALCH_GOLD : ALCH_CYAN, 5));
    }

    // 3. Petak target tertransmutasi menjadi pilar batu alkimia + debu & kilat.
    const riseAt = t0 + 320;
    st.act(riseAt, 950, (g, p, ms) => {
      const grow = ease.out(clamp(p * 2.5));
      const fade = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
      alchemyCircle(g, to.x, to.y, S * 0.88 * grow, ms * 1.6, ALCH_CYAN, fade * 0.9);
      ripple(g, to.x, to.y + S * 0.12, p, S * 1.6, ALCH_CYAN, 4);
      // Pilar batu alam runcing & bertatahkan faset 3D muncul dari tanah (khas transmutasi tanah FMA).
      const w = S * 0.78;
      const h = S * 0.92 * grow;
      const baseY = to.y + S * 0.34;
      g.save();
      g.globalCompositeOperation = 'source-over';
      // Puncak utama (faset kiri terang, kanan gelap).
      g.fillStyle = `rgba(176,166,152,${0.96 * fade})`;
      g.beginPath();
      g.moveTo(to.x - w * 0.34, baseY);
      g.lineTo(to.x - w * 0.24, baseY - h * 0.62);
      g.lineTo(to.x - w * 0.04, baseY - h);
      g.lineTo(to.x + w * 0.02, baseY - h * 0.42);
      g.lineTo(to.x - w * 0.06, baseY);
      g.closePath();
      g.fill();

      g.fillStyle = `rgba(92,86,78,${0.96 * fade})`;
      g.beginPath();
      g.moveTo(to.x - w * 0.06, baseY);
      g.lineTo(to.x + w * 0.02, baseY - h * 0.42);
      g.lineTo(to.x - w * 0.04, baseY - h);
      g.lineTo(to.x + w * 0.22, baseY - h * 0.68);
      g.lineTo(to.x + w * 0.36, baseY);
      g.closePath();
      g.fill();

      // Dua taji batu samping kiri & kanan.
      g.fillStyle = `rgba(142,134,122,${0.94 * fade})`;
      g.beginPath();
      g.moveTo(to.x - w * 0.52, baseY);
      g.lineTo(to.x - w * 0.42, baseY - h * 0.48);
      g.lineTo(to.x - w * 0.26, baseY - h * 0.32);
      g.lineTo(to.x - w * 0.22, baseY);
      g.closePath();
      g.fill();

      g.fillStyle = `rgba(76,71,64,${0.94 * fade})`;
      g.beginPath();
      g.moveTo(to.x + w * 0.24, baseY);
      g.lineTo(to.x + w * 0.28, baseY - h * 0.36);
      g.lineTo(to.x + w * 0.46, baseY - h * 0.52);
      g.lineTo(to.x + w * 0.54, baseY);
      g.closePath();
      g.fill();

      // Tepi tajam & urat cahaya alkimia di sepanjang patahan batu.
      g.strokeStyle = `rgba(224,218,204,${0.9 * fade})`;
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(to.x - w * 0.34, baseY);
      g.lineTo(to.x - w * 0.24, baseY - h * 0.62);
      g.lineTo(to.x - w * 0.04, baseY - h);
      g.lineTo(to.x + w * 0.22, baseY - h * 0.68);
      g.lineTo(to.x + w * 0.36, baseY);
      g.stroke();

      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = rgba(ALCH_CYAN, 0.85 * fade * (1 - p * 0.45));
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(to.x - w * 0.06, baseY);
      g.lineTo(to.x + w * 0.02, baseY - h * 0.42);
      g.lineTo(to.x - w * 0.04, baseY - h);
      g.stroke();
      g.restore();
    });

    const end = t0 + 400;
    st.freeze(end, 80);
    st.act(end, 780, (g, p) => smokeCloud(g, to.x, to.y + S * 0.15, p, S * 1.4, 71, ALCH_STONE));
    st.act(end, 900, (g, ms) => burst(g, to.x, to.y, ms, { colors: [ALCH_CYAN, ALCH_GOLD, ALCH_STONE, '#ffffff'], count: 32, speed: S * 1.65, life: 750, size: 2.5, seed: 73 }));
    st.act(end, 1050, (g, p) => bang(g, 'TRANSMUTE!', cx, cy - boardR * 0.28, p, { size: S * 0.4, color: ALCH_CYAN }));
    flash(ctx, '#7ceeff', end, 0.4);
    shake(ctx, 10, end);
    return end;
  },
};


// ----- Yumeko -----
// Gacha Taruhan Gila: chip kasino berputar, dadu jatuh, kilat merah-emas; 4-6 revive, 1 bust.
const YUME_RED = '#ff245f';
const YUME_GOLD = '#ffd36a';
const YUME_INK = '#1a0f1d';
const YUME_CREAM = '#fff4dd';

function chipCoin(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, face: string) {
  if (r <= 1) return;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(1, 0.72);
  g.fillStyle = YUME_RED;
  g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.strokeStyle = YUME_GOLD; g.lineWidth = Math.max(1.5, r * 0.16); g.stroke();
  g.fillStyle = YUME_CREAM;
  for (let i = 0; i < 8; i++) {
    const ang = (i * TAU) / 8;
    g.beginPath();
    g.arc(Math.cos(ang) * r * 0.78, Math.sin(ang) * r * 0.78, r * 0.14, 0, TAU);
    g.fill();
  }
  g.setTransform(1, 0, 0, 1, x, y); // reset scale for face
  g.fillStyle = YUME_GOLD;
  g.font = `bold ${Math.max(8, r * 0.9)}px serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(face, 0, r * 0.05);
  g.restore();
}

function diePips(g: CanvasRenderingContext2D, x: number, y: number, size: number, n: number, alpha: number) {
  if (size <= 2) return;
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y);
  g.fillStyle = YUME_CREAM;
  g.strokeStyle = YUME_GOLD;
  g.lineWidth = Math.max(1.5, size * 0.06);
  const r = size * 0.52;
  g.beginPath();
  (g as any).roundRect ? (g as any).roundRect(-r, -r, r * 2, r * 2, size * 0.16) : g.rect(-r, -r, r * 2, r * 2);
  g.fill(); g.stroke();
  const d = r * 0.42;
  const spots: Record<number, [number, number][]> = {
    1: [[0, 0]], 2: [[-d, -d], [d, d]], 3: [[-d, -d], [0, 0], [d, d]],
    4: [[-d, -d], [d, -d], [-d, d], [d, d]], 5: [[-d, -d], [d, -d], [0, 0], [-d, d], [d, d]],
    6: [[-d, -d], [d, -d], [-d, 0], [d, 0], [-d, d], [d, d]],
  };
  g.fillStyle = YUME_INK;
  for (const [px, py] of spots[Math.max(1, Math.min(6, n))] ?? [[0, 0]]) {
    g.beginPath(); g.arc(px, py, size * 0.085, 0, TAU); g.fill();
  }
  g.restore();
}

const yumeko: HeroFx = {
  attack(ctx) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const rolls = (ctx.after as { roll?: number[] }).roll ?? [];
    const last = rolls[rolls.length - 1] ?? 3;
    const good = last >= 4;
    const bust = last === 1;
    const color = bust ? '#7b5cff' : YUME_RED;

    // aura meja judi
    st.act(t0, 900, (g, p, ms) => {
      glow(g, from.x, from.y, S * 1.2 * ease.pulse(p, 0.2, 0.8), color, 0.45);
      sealCircle(g, from.x, from.y, S * 0.95 * ease.out(clamp(p * 2.5)), ms, YUME_GOLD, ease.pulse(p, 0.15, 0.8));
      glow(g, to.x, to.y, S * 0.8 * (1 - p * 0.3), YUME_GOLD, 0.25);
    });

    // chip terlempar ke atas lalu jatuh
    for (let i = 0; i < 5; i++) {
      const ang = (i * TAU) / 5;
      const tx = to.x + Math.cos(ang) * S * (0.9 + (i % 2) * 0.35);
      const ty = to.y + Math.sin(ang) * S * (0.7 + (i % 2) * 0.25);
      st.act(t0 + 120 + i * 40, 900, (g, p) => {
        const e = ease.out(p);
        const arc = Math.sin(Math.PI * p) * S * 1.1;
        chipCoin(g, lerp(from.x, tx, e), lerp(from.y, ty, e) - arc, S * 0.26, p * 8 + i, i % 2 ? '¥' : '♠');
      });
    }

    // dadu menggelinding
    const dieAt = t0 + 320;
    st.act(dieAt, 900, (g, p, ms) => {
      const bounce = Math.abs(Math.sin(p * Math.PI * (3 - p))) * (1 - p);
      const x = lerp(from.x, to.x, ease.out(clamp(p * 1.4)));
      const y = lerp(from.y - S * 0.8, to.y, ease.out(clamp(p * 1.2))) - bounce * S * 1.2;
      const spin = ms / 60;
      const shown = p < 0.75 ? ((Math.floor(ms / 90) % 6) + 1) : last;
      diePips(g, x, y, S * 0.7 + Math.sin(spin) * S * 0.04, shown, 1);
    });

    const end = dieAt + 420;
    // hasil
    for (let i = 0; i < 3; i++) st.act(end, 800, (g, p) => shockRing(g, to.x, to.y, p, S * (1.5 + i * 0.55), i === 1 ? YUME_GOLD : color, 5 - i));
    st.act(end, 900, (g, ms) => burst(g, to.x, to.y, ms, { colors: [color, YUME_GOLD, YUME_CREAM, '#ffffff'], count: 40, speed: S * (good ? 2.2 : 1.5), life: 800, seed: 99 }));
    st.act(end, 500, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.2, outer: S * 2.0, color: YUME_GOLD, count: 36, width: 2.2, seed: 77 }));
    if (good) {
      st.act(end, 1100, (g, p) => lightPillar(g, to.x, to.y + S * 0.3, p, S * 0.75, S * 2.8, YUME_GOLD));
      flash(ctx, '#fff0c8', end, 0.45);
    } else if (bust) {
      st.act(end, 900, (g, p) => smokeCloud(g, from.x, from.y, p, S * 1.1, 13, '#c9b6ff'));
      flash(ctx, '#d8ccff', end, 0.3);
    }
    const label = good ? `DADU ${last}!` : bust ? 'BUST!' : `DADU ${last}`;
    st.act(end + 40, 1100, (g, p) => bang(g, label, to.x, to.y - S * 0.9, p, { size: S * 0.36, color: good ? YUME_GOLD : color }));
    st.freeze(end, good ? 80 : 50);
    shake(ctx, good ? 8 : 5, end);
    return end;
  },
};

// ----- Johan -----
// Bisikan Bunuh Diri: aura gelap-menawan, gelombang bisikan ke target, target lenyap.
const JOHAN_PURPLE = '#8a4dff';
const JOHAN_RED = '#ff3b6a';
const JOHAN_PALE = '#e8d8ff';

const johan: HeroFx = {
  attack(ctx) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;

    // aura bisikan di Johan
    st.act(t0, 950, (g, p, ms) => {
      glow(g, from.x, from.y, S * 1.1 * ease.pulse(p, 0.2, 0.8), JOHAN_PURPLE, 0.45);
      sealCircle(g, from.x, from.y, S * 0.75 * ease.out(clamp(p * 2.2)), ms, JOHAN_RED, ease.pulse(p, 0.15, 0.75) * 0.7);
      smokeCloud(g, from.x, from.y + S * 0.1, p, S * 0.7, 41, '#3b2448');
    });

    // gelombang bisikan menuju target
    st.act(t0 + 180, 520, (g, p, ms) => {
      const head = ease.out(clamp(p * 2.2));
      const tail = Math.max(0, head - 0.6);
      waveRibbon(g, from.x, from.y, to.x, to.y, head, tail, ms, { color: JOHAN_PURPLE, core: JOHAN_PALE, width: S * 0.28, amp: S * 0.12, waves: 4 });
      waveRibbon(g, from.x, from.y, to.x, to.y, head, Math.max(0, tail - 0.12), ms + 70, { color: JOHAN_RED, core: JOHAN_PURPLE, width: S * 0.16, amp: S * 0.16, waves: 5, alpha: 0.75 });
    });

    // tanda kendali di target lalu lenyap
    const lock = t0 + 420;
    st.act(lock, 900, (g, p, ms) => {
      const a = ease.pulse(p, 0.1, 0.7);
      glow(g, to.x, to.y, S * 0.9 * a, JOHAN_RED, 0.55 * a);
      sealCircle(g, to.x, to.y, S * 0.55 * ease.out(clamp(p * 2.8)), ms, JOHAN_PURPLE, a * 0.8);
      shockRing(g, to.x, to.y, p, S * 1.3, JOHAN_RED, 4);
    });
    st.act(lock + 120, 850, (g, p) => {
      smokeCloud(g, to.x, to.y, p, S * 0.95, 53, '#2a1838');
      ripple(g, to.x, to.y + S * 0.1, p, S * 1.2, JOHAN_PURPLE, 3);
    });
    const end = lock + 260;
    st.act(end, 900, (g, ms) => burst(g, to.x, to.y, ms, { colors: [JOHAN_PURPLE, JOHAN_RED, JOHAN_PALE, '#ffffff'], count: 28, speed: S * 1.6, life: 750, size: 2.4, seed: 57 }));
    st.act(end, 420, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.15, outer: S * 1.5, color: JOHAN_PALE, count: 24, width: 2, seed: 59 }));
    st.freeze(end, 70);
    st.act(end + 40, 1000, (g, p) => bang(g, 'WHISPER...', to.x, to.y - S * 0.85, p, { size: S * 0.34, color: JOHAN_RED }));
    flash(ctx, '#d8c8ff', end, 0.28);
    shake(ctx, 6, end);
    return end;
  },
};
export const HERO_FX: Record<string, HeroFx> = { naruto, tanjiro, deku, saitama, sasuke, gojo, lelouch, edward, yumeko, johan };
