import { ROSTER } from '../characters';
import { imageOf } from '../art';
// Animasi khas per karakter. Karakter yang belum ada di sini memakai animasi umum (fx.ts).
// Efeknya abstrak dan digambar prosedural di kanvas (cahaya, pusaran, partikel); potret tetap dari gambar roster.
import type { Piece } from '../engine';
import {
  bang, beamLine, bladeLine, burst, chakraArm, clamp, cloak, debris, droplets, ease, embers, fireball, flames, glow, lerp, lightPillar,
  rgba, ripple, rng, sealCircle, shockRing, slash, smokeCloud, speedLines, spiralOrb, vortex, waveRibbon, windShuriken, SLOW, type Stage,
} from './canvas';
import { anos, erza, gilgamesh, luffy, madaraBasic, makima, meliodas, subaru } from './queens';
import { flash, ghost, shake, type FxContext, type Point } from './kit';

export interface HeroFx {
  /** Serangan roster (tier 0–2). Mengembalikan null bila tingkat itu memakai animasi umum, atau saat pukulan mendarat (ms, dihitung dari awal) untuk jadwal korban. */
  attack?(ctx: FxContext, tier: number, evolved: boolean): number | null;
  /** Gerak biasa; kembalikan true kalau animasinya khas (mis. klon). */
  move?(ctx: FxContext): boolean;
  /** Kapan hasil jurus (tembok, panggilan) boleh muncul, ms sejak efek mulai. */
  reveal?: number;
  /** Kalau diisi, bidak baru berpindah setelah efeknya selesai (ms sejak efek mulai). */
  moveAt?: number;
  /** Saat berevolusi. */
  evolve?(ctx: FxContext, piece: Piece, at: Point, delay: number): void;
  /** Saat karakter ini diserang tapi selamat karena mengelak. */
  survived?(ctx: FxContext, piece: Piece, at: Point, delay: number): void;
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
        // Bola raksasa: tenaga lebih lama, hantaman sangat berat.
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
    st.act(t + 220, 900, (g, p) => bang(g, 'CLONE!', to.x, to.y - S * 0.7, p, { size: S * 0.34, color: '#ffd84d' }));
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
    st.act(delay + 400, 1200, (g, p) => bang(g, 'EVOLVE!', at.x, at.y - S * 0.8, p, { size: S * 0.38, color: FLAME }));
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
    st.act(delay + 380, 1100, (g, p) => bang(g, 'EVOLVE!', at.x, at.y - S * 0.8, p, { size: S * 0.36, color: EMBER }));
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

/** Kobaran Amaterasu: satu badan api berlidah-lidah, hitam pekat bertepi merah-ungu (source-over agar tetap hitam). */
function blackFlames(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number, p: number) {
  const grow = ease.out(clamp(p * 3.5));
  const fade = 1 - ease.in(clamp((p - 0.72) / 0.28));
  if (grow <= 0.02 || fade <= 0.02) return;
  const base = y + r * 0.46;
  const body = (scale: number, color: string, seed: number) => {
    const w = r * 0.62 * scale * (0.5 + 0.5 * grow);
    const peaks = 6;
    g.beginPath();
    g.moveTo(x - w, base - r * 0.12);
    for (let i = 0; i < peaks; i++) {
      const u = (i + 0.5) / peaks;
      const flick = 0.68 + 0.32 * Math.sin(ms / 70 + i * 2.3 + seed) * Math.sin(ms / 113 + i * 5.1);
      const h = r * scale * grow * (0.55 + 0.85 * Math.sin(Math.PI * u)) * flick;
      const lean = Math.sin(ms / 130 + i * 1.7 + seed) * r * 0.16;
      const px = x - w + u * 2 * w;
      g.quadraticCurveTo(px - w / peaks * 1.3, base - h * 0.45, px + lean, base - h);
      g.quadraticCurveTo(px + w / peaks * 0.2, base - h * 0.4, x - w + ((i + 1) / peaks) * 2 * w, base - r * 0.2 * scale * grow);
    }
    g.quadraticCurveTo(x + w * 1.1, base + r * 0.12, x, base + r * 0.16 * scale);
    g.quadraticCurveTo(x - w * 1.1, base + r * 0.12, x - w, base - r * 0.12);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  };
  g.save();
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = fade;
  g.shadowColor = '#ff1f4f';
  g.shadowBlur = r * 0.35;
  body(1.2, '#6b1450', 0);
  g.shadowBlur = 0;
  body(1.06, '#d3143f', 1.3);
  body(0.94, '#07050a', 2.1);
  body(0.55, '#17101d', 4.7);
  // Jilatan api lepas dan bara yang naik.
  for (let i = 0; i < 12; i++) {
    const phase = (ms / 620 + i * 0.083) % 1;
    const ax = x + Math.sin(i * 4.3 + ms / 170) * r * 0.55;
    const ay = base - r * 0.6 - phase * r * 1.35 * grow;
    const len = r * 0.2 * (1 - phase);
    g.fillStyle = i % 4 === 0 ? '#d3143f' : '#07050a';
    g.beginPath();
    g.moveTo(ax, ay - len);
    g.quadraticCurveTo(ax + len * 0.45, ay, ax, ay + len * 0.35);
    g.quadraticCurveTo(ax - len * 0.45, ay, ax, ay - len);
    g.fill();
  }
  g.restore();
}

/** Mata Sharingan Sasuke: membuka, tiga tomoe berputar, lalu berubah jadi Mangekyō bintang enam; air mata darah. */
function sharinganEye(g: CanvasRenderingContext2D, x: number, y: number, w: number, p: number, ms: number) {
  const alpha = 1 - clamp((p - 0.85) / 0.15);
  const open = ease.out(clamp(p / 0.18));
  if (alpha <= 0.02 || open <= 0.02) return;
  const h = w * 0.19 * open;
  const r = w * 0.135;
  const band = w * 0.27 * open;
  const slant = w * 0.06;
  const strip = () => {
    g.beginPath();
    g.moveTo(x - w * 0.62, y - band + slant);
    g.lineTo(x + w * 0.62, y - band - slant);
    g.lineTo(x + w * 0.62, y + band - slant);
    g.lineTo(x - w * 0.62, y + band + slant);
    g.closePath();
  };
  // Mata menghadap hidung di sisi kiri: sudut dalam rendah, sudut luar terangkat.
  const almond = () => {
    g.beginPath();
    g.moveTo(x - w * 0.29, y + h * 0.42);
    g.bezierCurveTo(x - w * 0.16, y - h * 0.62, x + w * 0.1, y - h * 0.82, x + w * 0.33, y - h * 0.55);
    g.bezierCurveTo(x + w * 0.2, y + h * 0.5, x - w * 0.08, y + h * 0.72, x - w * 0.29, y + h * 0.42);
    g.closePath();
  };
  g.save();
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  strip();
  g.save();
  g.clip();
  const skin = g.createLinearGradient(x, y - band, x, y + band);
  skin.addColorStop(0, '#b98e84');
  skin.addColorStop(0.45, '#f0d0c0');
  skin.addColorStop(1, '#d8ac9e');
  g.fillStyle = skin;
  g.fillRect(x - w, y - w, w * 2, w * 2);
  // Alis tegas menukik ke hidung.
  g.fillStyle = '#14111c';
  g.beginPath();
  g.moveTo(x - w * 0.31, y - h * 0.18);
  g.quadraticCurveTo(x - w * 0.02, y - h * 1.12, x + w * 0.38, y - h * 1.2);
  g.quadraticCurveTo(x + w * 0.02, y - h * 0.82, x - w * 0.31, y - h * 0.18);
  g.fill();
  g.save();
  almond();
  g.clip();
  g.fillStyle = '#f7f3f4';
  g.fillRect(x - w, y - w, w * 2, w * 2);
  const iris = g.createRadialGradient(x, y, r * 0.1, x, y, r);
  iris.addColorStop(0, '#ff5069');
  iris.addColorStop(0.7, SHARINGAN);
  iris.addColorStop(1, '#6a0617');
  g.fillStyle = iris;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.strokeStyle = '#0a0506';
  g.lineWidth = r * 0.11;
  g.stroke();
  g.save();
  const morph = clamp((p - 0.46) / 0.16);
  g.translate(x, y);
  g.rotate(ease.in(clamp(p / 0.62)) * TAU * 2);
  g.fillStyle = '#0a0506';
  if (morph < 1) {
    g.globalAlpha = alpha * (1 - morph);
    g.lineWidth = r * 0.04;
    g.beginPath();
    g.arc(0, 0, r * 0.58, 0, TAU);
    g.stroke();
    for (let k = 0; k < 3; k++) {
      g.save();
      g.rotate((k * TAU) / 3);
      g.beginPath();
      g.arc(r * 0.58, 0, r * 0.15, 0, TAU);
      g.moveTo(r * 0.72, 0);
      g.quadraticCurveTo(r * 0.7, -r * 0.36, r * 0.34, -r * 0.42);
      g.quadraticCurveTo(r * 0.56, -r * 0.26, r * 0.52, -r * 0.12);
      g.fill();
      g.restore();
    }
  }
  if (morph > 0) {
    // Tiga elips bersilang = bintang enam Mangekyō Sasuke.
    g.globalAlpha = alpha * morph;
    g.lineWidth = r * 0.13;
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.ellipse(0, 0, r * 0.9, r * 0.3, (k * Math.PI) / 3, 0, TAU);
      g.stroke();
    }
  }
  g.globalAlpha = alpha;
  g.beginPath();
  g.arc(0, 0, r * 0.19, 0, TAU);
  g.fill();
  g.restore();
  // Bayangan kelopak di atas bola mata, lalu kilau.
  const shade = g.createLinearGradient(x, y - h * 0.7, x, y);
  shade.addColorStop(0, 'rgba(20,6,16,0.65)');
  shade.addColorStop(1, 'rgba(20,6,16,0)');
  g.fillStyle = shade;
  g.fillRect(x - w, y - h, w * 2, h);
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(x - r * 0.42, y - r * 0.3, r * 0.14, r * 0.09, -0.6, 0, TAU);
  g.fill();
  g.restore();
  // Kelopak atas tebal berujung lancip, kelopak bawah tipis, lipatan kelopak.
  g.fillStyle = '#120a10';
  g.beginPath();
  g.moveTo(x - w * 0.3, y + h * 0.44);
  g.bezierCurveTo(x - w * 0.16, y - h * 0.62, x + w * 0.1, y - h * 0.82, x + w * 0.4, y - h * 0.72);
  g.lineTo(x + w * 0.33, y - h * 0.5);
  g.bezierCurveTo(x + w * 0.1, y - h * 0.6, x - w * 0.15, y - h * 0.42, x - w * 0.3, y + h * 0.44);
  g.fill();
  g.strokeStyle = '#3a1c20';
  g.lineWidth = Math.max(1, w * 0.008);
  g.beginPath();
  g.moveTo(x + w * 0.31, y - h * 0.4);
  g.bezierCurveTo(x + w * 0.2, y + h * 0.5, x - w * 0.08, y + h * 0.72, x - w * 0.29, y + h * 0.42);
  g.moveTo(x - w * 0.22, y - h * 0.36);
  g.quadraticCurveTo(x + w * 0.04, y - h * 1.0, x + w * 0.28, y - h * 0.86);
  g.stroke();
  // Air mata darah dari sudut bawah.
  const tear = ease.in(clamp((p - 0.62) / 0.3));
  if (tear > 0) bladeLine(g, x - w * 0.14, y + h * 0.55, x - w * 0.17, y + h * 0.55 + w * 0.24 * tear, 1, alpha, { color: '#8d0014', core: '#d3001f', width: w * 0.035 });
  // Helai rambut hitam menjuntai dari atas.
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  g.fillStyle = '#10101c';
  const top = y - band - slant * 2;
  for (const [bx, tx, ty, bw] of [[-0.5, -0.56, 0.5, 0.2], [-0.34, -0.4, 0.85, 0.12], [-0.12, -0.2, 0.34, 0.14], [0.2, 0.36, 0.42, 0.18], [0.4, 0.45, 0.95, 0.16], [0.55, 0.62, 0.7, 0.2]] as const) {
    g.beginPath();
    g.moveTo(x + (bx - bw / 2) * w, top);
    g.quadraticCurveTo(x + bx * w, y - band * 0.6, x + tx * w, y - band + ty * band);
    g.quadraticCurveTo(x + (bx + bw * 0.45) * w, y - band * 0.7, x + (bx + bw / 2) * w, top);
    g.fill();
  }
  g.restore();
  // Garis bingkai merah.
  strip();
  g.strokeStyle = SHARINGAN;
  g.lineWidth = Math.max(2, w * 0.012);
  g.stroke();
  g.restore();
}

/** Gelapkan seluruh papan (langit badai, kehadiran Mangekyō). */
function dim(g: CanvasRenderingContext2D, w: number, h: number, color: string, alpha: number) {
  if (alpha <= 0.01) return;
  g.save();
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = Math.min(1, alpha);
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  g.restore();
}

/** Jarum-jarum listrik lancip yang berkedip, kicauan "seribu burung". */
function chirps(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number, alpha: number, count = 22) {
  const step = Math.floor(ms / 45);
  for (let i = 0; i < count; i++) {
    const a = i * 2.399 + step * 1.7;
    const from = r * (0.15 + ((i * 7 + step) % 5) * 0.09);
    const to = from + r * (0.45 + ((i * 3 + step * 2) % 7) * 0.13);
    bladeLine(g, x + Math.cos(a) * from, y + Math.sin(a) * from, x + Math.cos(a) * to, y + Math.sin(a) * to, 1, alpha, { color: i % 3 ? CHIDORI : CHIDORI_DEEP, width: Math.max(2, r * 0.07) });
  }
}

type Spot = { x: number; y: number };

/** Titik pada jalur mulus (Catmull-Rom) yang melewati `pts`; u = 0..pts.length-1. */
function along(pts: Spot[], u: number): Spot {
  const i = Math.min(pts.length - 2, Math.max(0, Math.floor(u)));
  const t = u - i;
  const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
  const axis = (k: 'x' | 'y') => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
  return { x: axis('x'), y: axis('y') };
}

/** Kepala Kirin (menghadap +x, unit = s): moncong melengkung, taring, tanduk bercabang, surai dan kumis petir. */
function kirinHead(g: CanvasRenderingContext2D, x: number, y: number, s: number, angle: number, ms: number, alpha: number) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  if (Math.cos(angle) < 0) g.scale(1, -1); // tanduk tetap di atas saat menghadap kiri
  g.scale(s, s);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  glow(g, 0.1, 0, 1.7, CHIDORI, 0.55 * alpha);
  const flick = (i: number) => Math.sin(ms / 60 + i * 2.3) * 0.09;

  // Surai: lidah petir berlapis di belakang kepala.
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 17; i++) {
    const v = (i - 8) / 8;
    const len = 1.05 + 0.6 * Math.abs(Math.sin(i * 3.7));
    bladeLine(g, -0.2, v * 0.3, -len, v * 1.05 + flick(i), 1, alpha * 0.9, { color: i % 2 ? CHIDORI : CHIDORI_DEEP, width: 0.16 });
  }

  const paint = (path: () => void, fill: string | CanvasGradient, line = 0.028) => {
    g.beginPath();
    path();
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    if (!line) return;
    g.strokeStyle = '#eafaff';
    g.lineWidth = line;
    g.stroke();
  };
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  const skin = g.createLinearGradient(-0.6, -0.5, 0.9, 0.5);
  skin.addColorStop(0, '#0d2178');
  skin.addColorStop(0.5, '#1f6fe6');
  skin.addColorStop(1, '#a5e4ff');

  // Rongga mulut yang menyala.
  paint(() => {
    g.moveTo(-0.25, 0.02);
    g.lineTo(0.98, -0.08);
    g.lineTo(0.9, 0.5);
  }, '#071040', 0);
  glow(g, 0.2, 0.14, 0.42, '#ffffff', 0.85 * alpha);
  // Rahang atas: dahi, tonjolan alis, moncong berkait.
  paint(() => {
    g.moveTo(-0.55, -0.34);
    g.quadraticCurveTo(-0.3, -0.66, 0.06, -0.5);
    g.quadraticCurveTo(0.2, -0.62, 0.36, -0.42);
    g.quadraticCurveTo(0.66, -0.3, 0.84, -0.44);
    g.quadraticCurveTo(1.14, -0.44, 1.16, -0.16);
    g.quadraticCurveTo(1.12, 0, 0.98, 0.04);
    g.quadraticCurveTo(0.98, -0.1, 0.86, -0.1);
    g.quadraticCurveTo(0.45, -0.02, 0.05, -0.02);
    g.quadraticCurveTo(-0.2, 0.06, -0.5, 0.06);
  }, skin);
  // Rahang bawah menganga, dengan janggut runcing.
  paint(() => {
    g.moveTo(-0.45, 0.08);
    g.quadraticCurveTo(-0.05, 0.14, 0.2, 0.3);
    g.quadraticCurveTo(0.55, 0.44, 0.96, 0.44);
    g.quadraticCurveTo(0.9, 0.58, 0.68, 0.62);
    g.lineTo(0.72, 0.82);
    g.lineTo(0.48, 0.66);
    g.lineTo(0.42, 0.9);
    g.lineTo(0.24, 0.62);
    g.quadraticCurveTo(-0.1, 0.56, -0.44, 0.36);
  }, skin);
  // Guratan sisik di pipi.
  g.strokeStyle = 'rgba(190,236,255,0.75)';
  g.lineWidth = 0.022;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.arc(-0.34 + i * 0.13, -0.14 + (i % 2) * 0.12, 0.13, -1.1, 1.1);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(0.4, -0.3);
  g.quadraticCurveTo(0.7, -0.2, 0.98, -0.28);
  g.stroke();
  // Taring atas dan bawah.
  const fang = (bx: number, by: number, tip: number, w: number) => paint(() => {
    g.moveTo(bx - w, by);
    g.quadraticCurveTo(bx, by + tip * 0.5, bx + w * 0.5, by + tip);
    g.lineTo(bx + w, by);
  }, '#ffffff', 0);
  for (const [bx, len, w] of [[0.9, 0.3, 0.055], [0.73, 0.15, 0.04], [0.59, 0.12, 0.035], [0.46, 0.11, 0.035], [0.33, 0.14, 0.04], [0.19, 0.09, 0.03]] as const) fang(bx, -0.06 + (0.9 - bx) * 0.03, len, w);
  for (const [bx, len, w] of [[0.86, -0.26, 0.05], [0.68, -0.12, 0.035], [0.53, -0.11, 0.035], [0.38, -0.13, 0.04]] as const) fang(bx, 0.43 - (0.9 - bx) * 0.22, len, w);
  // Lubang hidung dan mata sipit menyala di bawah alis.
  paint(() => g.ellipse(1.0, -0.26, 0.06, 0.03, -0.5, 0, TAU), '#071040', 0);
  paint(() => {
    g.moveTo(0.02, -0.36);
    g.quadraticCurveTo(0.22, -0.46, 0.42, -0.28);
    g.quadraticCurveTo(0.2, -0.22, 0.02, -0.36);
  }, '#ffffff', 0);
  paint(() => g.ellipse(0.23, -0.32, 0.022, 0.07, 0.25, 0, TAU), '#0d2178', 0);
  glow(g, 0.22, -0.33, 0.32, '#ffffff', 0.75 * alpha);

  // Dua tanduk bercabang, telinga, dan kumis panjang yang meliuk.
  g.globalCompositeOperation = 'lighter';
  const bolt = (pts: number[][], width: number, color = CHIDORI) => {
    for (let i = 1; i < pts.length; i++) {
      const w = width * (1 - (i - 1) / pts.length);
      bladeLine(g, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], 1, alpha, { color, width: w * 1.25 });
      g.strokeStyle = rgba('#ffffff', alpha);
      g.lineWidth = w * 0.3;
      g.beginPath();
      g.moveTo(pts[i - 1][0], pts[i - 1][1]);
      g.lineTo(pts[i][0], pts[i][1]);
      g.stroke();
    }
  };
  for (const [dx, dy, color] of [[0, 0, CHIDORI], [-0.3, 0.14, CHIDORI_DEEP]] as const) {
    bolt([[0, -0.46], [-0.24 + dx, -0.86 + dy], [-0.66 + dx, -1.02 + dy], [-1.16 + dx, -1.34 + dy]], 0.16, color);
    bolt([[-0.24 + dx, -0.86 + dy], [-0.14 + dx, -1.16 + dy], [-0.3 + dx, -1.42 + dy]], 0.1, color);
    bolt([[-0.66 + dx, -1.02 + dy], [-1.02 + dx, -0.92 + dy], [-1.34 + dx, -1.04 + dy]], 0.09, color);
  }
  bolt([[-0.42, -0.34], [-0.82, -0.5], [-1.1, -0.42]], 0.13);
  for (const [sx, sy, dir] of [[1.04, -0.2, -1], [0.82, -0.08, 1]] as [number, number, number][]) {
    const pts = [[sx, sy]];
    for (let i = 1; i <= 7; i++) pts.push([sx - i * 0.3, sy + dir * (0.34 * Math.sin(i * 0.62) + i * 0.07) + Math.sin(ms / 110 + i * 1.1) * 0.08 * i * 0.4]);
    bolt(pts, 0.085);
  }
  g.restore();
}

/** Tubuh naga Kirin yang panjang mengikuti jalur: gelondong meruncing, pelat perut, sirip petir, dan cakar. */
function kirinBeast(g: CanvasRenderingContext2D, path: Spot[], head: number, s: number, ms: number, alpha: number, drain = 0) {
  if (alpha <= 0.02 || head <= 0.05) return;
  const span = Math.min(head, 3.2) * (1 - 0.92 * drain); // drain: ekor tersedot ke kepala
  const n = 56;
  const pts: Spot[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n; // 0 = ekor, 1 = leher
    const q = along(path, head - span * (1 - k));
    const wave = Math.sin(k * 15 - ms / 110) * s * 0.16 * (1 - k);
    pts.push({ x: q.x + wave * 0.6, y: q.y + wave });
  }
  const width = (i: number) => s * (0.06 + 0.56 * Math.sin((Math.PI / 2) * Math.min(1, (i / n) * 1.5)));
  const normal = (i: number) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / len, y: (b.x - a.x) / len, tx: (b.x - a.x) / len, ty: (b.y - a.y) / len };
  };
  g.save();
  g.globalAlpha = alpha;
  // Aura badan.
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i <= n; i += 4) glow(g, pts[i].x, pts[i].y, width(i) * 1.7, CHIDORI_DEEP, 0.3 * alpha);
  // Sirip petir di punggung.
  for (let i = 3; i < n - 2; i += 3) {
    const m = normal(i);
    const w = width(i);
    const up = m.y < 0 ? 1 : -1;
    const tip = w * (1.25 + 0.35 * Math.sin(ms / 70 + i));
    bladeLine(g, pts[i].x, pts[i].y, pts[i].x + m.x * up * tip - m.tx * w * 0.9, pts[i].y + m.y * up * tip - m.ty * w * 0.9, 1, alpha, { color: CHIDORI, width: w * 0.42 });
  }
  g.globalCompositeOperation = 'source-over';
  // Badan berlapis: tepi terang, kulit biru, perut muda.
  const ribbon = (scale: number, fill: string) => {
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const m = normal(i);
      const w = (width(i) / 2) * scale;
      i ? g.lineTo(pts[i].x + m.x * w, pts[i].y + m.y * w) : g.moveTo(pts[i].x + m.x * w, pts[i].y + m.y * w);
    }
    for (let i = n; i >= 0; i--) {
      const m = normal(i);
      const w = (width(i) / 2) * scale;
      g.lineTo(pts[i].x - m.x * w, pts[i].y - m.y * w);
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  ribbon(1.14, '#dff6ff');
  ribbon(1, '#1546b8');
  ribbon(0.62, '#2f8dff');
  ribbon(0.24, '#bfefff');
  // Sisik bersusun.
  g.strokeStyle = 'rgba(210,244,255,0.85)';
  g.lineWidth = Math.max(1, s * 0.028);
  for (let i = 4; i < n - 1; i += 2) {
    const m = normal(i);
    const w = width(i) / 2;
    g.beginPath();
    g.moveTo(pts[i].x + m.x * w, pts[i].y + m.y * w);
    g.quadraticCurveTo(pts[i].x - m.tx * w * 0.9, pts[i].y - m.ty * w * 0.9, pts[i].x - m.x * w, pts[i].y - m.y * w);
    g.stroke();
  }
  g.globalCompositeOperation = 'lighter';
  // Dua pasang cakar.
  for (const at of [Math.round(n * 0.42), Math.round(n * 0.8)]) {
    const m = normal(at);
    const down = m.y > 0 ? 1 : -1;
    const q = pts[at];
    const elbow = { x: q.x + m.x * down * s * 0.5 - m.tx * s * 0.15, y: q.y + m.y * down * s * 0.5 - m.ty * s * 0.15 };
    const hand = { x: elbow.x + m.tx * s * 0.42 + m.x * down * s * 0.16, y: elbow.y + m.ty * s * 0.42 + m.y * down * s * 0.16 };
    bladeLine(g, q.x, q.y, elbow.x, elbow.y, 1, alpha, { color: CHIDORI, width: s * 0.24 });
    bladeLine(g, elbow.x, elbow.y, hand.x, hand.y, 1, alpha, { color: CHIDORI, width: s * 0.18 });
    const dir = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
    for (let c = -1; c <= 1; c++) {
      const a = dir + c * 0.6;
      bladeLine(g, hand.x, hand.y, hand.x + Math.cos(a) * s * 0.3, hand.y + Math.sin(a) * s * 0.3, 1, alpha, { color: CHIDORI_ICE, width: s * 0.09 });
    }
  }
  // Arus listrik merayapi badan.
  for (let i = 0; i + 8 <= n; i += 8) {
    const a = pts[i];
    const b = pts[i + 8];
    lightningBolt(g, a.x, a.y, b.x, b.y, 1, ms + i * 13, { width: s * 0.035, color: CHIDORI, jag: width(i) * 0.85, fade: alpha });
  }
  g.restore();

  const neck = pts[n];
  const before = pts[n - 3];
  const angle = Math.atan2(neck.y - before.y, neck.x - before.x);
  kirinHead(g, neck.x + Math.cos(angle) * s * 0.42, neck.y + Math.sin(angle) * s * 0.42, s, angle, ms, alpha);
}

const sasuke: HeroFx = {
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
    const hand = aim(from, to, 0.34);

    if (tier === 0) {
      // Chidori: petir berkicau di tangan, melesat sambil menggores tanah, lalu tusukan lurus menembus.
      st.act(t0, 620, (g, p, ms) => {
        const k = ease.out(clamp(p * 1.6));
        dim(g, st.w, st.h, '#061033', 0.42 * ease.pulse(p, 0.2, 0.85));
        glow(g, hand.x, hand.y, S * 1.3 * k, CHIDORI, 0.95);
        glow(g, hand.x, hand.y, S * 0.34 * k, '#ffffff', 1);
        chirps(g, hand.x, hand.y, S * 1.05 * k, ms, 1);
        chidoriBolts(g, hand.x, hand.y, S * 1.15 * k, ms, 9, CHIDORI);
        for (const side of [-1, 1]) lightningBolt(g, hand.x, hand.y, from.x + side * S * 0.8, from.y + S * 0.42, k, ms + side * 90, { width: S * 0.045, color: CHIDORI_DEEP, jag: S * 0.2 });
      });
      const dash = t0 + 600;
      for (const [i, k] of [0.3, 0.55, 0.8].entries()) ghost(ctx, { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), size: S }, ctx.art(ctx.me), { delay: dash + i * 40, ms: 300, tint: CHIDORI });
      st.act(dash, 620, (g, p, ms) => {
        const reach = ease.out(clamp(p * 4));
        const fade = 1 - clamp((p - 0.35) / 0.65);
        const hx = lerp(hand.x, to.x, reach);
        const hy = lerp(hand.y, to.y, reach);
        // Jejak goresan petir di lantai.
        for (const side of [-1, 0, 1]) lightningBolt(g, from.x - uy * side * S * 0.24, from.y + ux * side * S * 0.24, hx, hy, 1, ms + side * 70, { width: S * (side ? 0.045 : 0.1), color: side ? CHIDORI_DEEP : CHIDORI, jag: S * 0.22, fade });
        if (reach < 1) chirps(g, hx, hy, S * 0.8, ms, 1, 14);
      });
      const end = dash + 160;
      st.act(end, 480, (g, p) => {
        const reach = ease.out(clamp(p * 4));
        const fade = 1 - clamp((p - 0.45) / 0.55);
        bladeLine(g, to.x - ux * S * 1.2, to.y - uy * S * 1.2, to.x + ux * S * 2, to.y + uy * S * 2, reach, fade, { color: CHIDORI, width: S * 0.42 });
        for (const side of [-1, 1]) bladeLine(g, to.x - ux * S * 0.7 - uy * side * S * 0.22, to.y - uy * S * 0.7 + ux * side * S * 0.22, to.x + ux * S * 1.4 - uy * side * S * 0.5, to.y + uy * S * 1.4 + ux * side * S * 0.5, reach, fade, { color: CHIDORI_DEEP, width: S * 0.14 });
      });
      st.act(end, 760, (g, p, ms) => {
        const fade = 1 - p;
        for (let i = 0; i < 6; i++) {
          const a = ang + Math.PI * 2 * (i / 6) + 0.4;
          lightningBolt(g, to.x, to.y, to.x + Math.cos(a) * S * 1.35, to.y + Math.sin(a) * S * 1.35, ease.out(clamp(p * 3)), ms + i * 80, { width: S * 0.05 * (1 - p * 0.6), color: CHIDORI, jag: S * 0.22, fade });
        }
        if (p < 0.5) chirps(g, to.x, to.y, S * 1.1, ms, 1 - p * 2);
      });
      impact(st, end, to, { colors: [CHIDORI, CHIDORI_ICE, CHIDORI_DEEP], size: 1.5, freeze: 110, rings: 2, debris: true });
      st.act(end + 30, 950, (g, p) => bang(g, 'CHIDORI!', to.x, to.y - S * 0.9, p, { size: S * 0.34, color: CHIDORI }));
      flash(ctx, '#d8f6ff', end, 0.4);
      shake(ctx, 9, end);
      return end;
    }

    if (tier === 1) {
      // Amaterasu: potongan mata Sharingan → Mangekyō, lalu api hitam di sasaran yang merambat ke sebelahnya.
      st.act(t0, 2400, (g, p) => dim(g, st.w, st.h, '#14010a', 0.55 * ease.pulse(p, 0.1, 0.82)));
      const eyeAt = { x: st.w / 2, y: clamp(from.y - S * 1.3, S * 1.3, st.h - S * 1.3) };
      st.act(t0, 1000, (g, p, ms) => sharinganEye(g, eyeAt.x, eyeAt.y, Math.min(st.w * 0.82, S * 4.6), p, ms));
      st.act(t0 + 560, 420, (g, p) => glow(g, eyeAt.x, eyeAt.y, S * 1.5, SHARINGAN, 0.7 * ease.pulse(p, 0.2, 0.5)));
      const end = t0 + 960;
      st.freeze(end, 90);
      st.act(end, 1500, (g, p, ms) => blackFlames(g, to.x, to.y, S * 1.2, ms, p));
      st.act(end, 600, (g, p) => shockRing(g, to.x, to.y, p, S * 1.4, SHARINGAN, 4));
      for (const piece of ctx.after.pieces) {
        const old = ctx.before.pieces.find((p) => p.id === piece.id);
        if (!old || !(piece.burnLeft && !old.burnLeft) || piece.square === ctx.target) continue;
        const bs = ctx.spot(piece.square);
        if (!bs) continue;
        // Api merambat di lantai sebelum membakar sebelahnya.
        for (let k = 1; k <= 3; k++) {
          st.act(end + 250 + k * 70, 700, (g, p, ms) => blackFlames(g, lerp(to.x, bs.x, k / 4), lerp(to.y, bs.y, k / 4) + S * 0.2, S * 0.4, ms + k * 200, p));
        }
        st.act(end + 540, 1100, (g, p, ms) => blackFlames(g, bs.x, bs.y, S * 0.88, ms + 500, p));
      }
      st.act(end + 40, 1100, (g, p) => bang(g, 'AMATERASU', to.x, to.y - S * 1.25, p, { size: S * 0.3, color: SHARINGAN }));
      flash(ctx, '#ff2448', end, 0.22);
      shake(ctx, 7, end);
      return end;
    }

    // Kirin: badai menggelapkan seluruh papan, Kirin terbentuk di awan, lalu menukik menyambar 4 petak lurus.
    const far = aim(from, to, 4.2);
    const side = to.x < st.w / 2 ? 1 : -1;
    const sky = { x: clamp(to.x + side * S * 2.1, S * 1.4, st.w - S * 1.4), y: S * 1.9 };
    // Jalur naga: keluar dari awan, melilit, menatap sasaran, lalu menukik.
    const path = [
      { x: sky.x + side * S * 3.6, y: -S * 1.6 },
      { x: sky.x + side * S * 1.2, y: S * 0.5 },
      { x: sky.x - side * S * 1.5, y: S * 0.15 },
      { x: sky.x - side * S * 0.9, y: S * 2.1 },
      { x: sky.x + side * S * 0.7, y: S * 1.5 },
      { x: sky.x, y: sky.y },
      { x: to.x, y: to.y },
    ];
    const hover = path.length - 2;
    st.act(t0, 3900, (g, p, ms) => {
      const dark = ease.pulse(p, 0.08, 0.8);
      dim(g, st.w, st.h, '#050a1f', 0.7 * dark);
      g.globalCompositeOperation = 'source-over'; // awan gelap, bukan cahaya
      for (let i = 0; i < 18; i++) {
        const cx = (st.w * ((i % 9) + 0.5)) / 9 + Math.sin(ms / 420 + i * 1.9) * S * 0.25;
        const cy = S * (0.15 + (i < 9 ? 0 : 0.5) + (i % 3) * 0.12);
        const cr = S * (0.85 + (i % 4) * 0.12);
        const puff = g.createRadialGradient(cx, cy, 0, cx, cy, cr);
        puff.addColorStop(0, rgba(i % 2 ? '#2b355c' : '#1a2142', 0.95 * dark));
        puff.addColorStop(0.65, rgba('#141a35', 0.8 * dark));
        puff.addColorStop(1, rgba('#141a35', 0));
        g.fillStyle = puff;
        g.beginPath();
        g.arc(cx, cy, cr, 0, TAU);
        g.fill();
      }
      // Hujan miring.
      g.save();
      g.strokeStyle = rgba('#a9c8ff', 0.3 * dark);
      g.lineWidth = 1.2;
      for (let i = 0; i < 60; i++) {
        const rx = (i * 97.3 + ms * 0.12) % st.w;
        const ry = (i * 53.7 + ms * 0.9) % st.h;
        g.beginPath();
        g.moveTo(rx, ry);
        g.lineTo(rx + S * 0.06, ry + S * 0.34);
        g.stroke();
      }
      g.restore();
      // Kilat menyambar di dalam awan.
      const beat = Math.floor(ms / 140);
      if (beat % 3 !== 2 && p < 0.85) {
        const x1 = (beat * 211) % st.w;
        lightningBolt(g, x1, S * 0.2, x1 + ((beat % 5) - 2) * S * 0.8, S * (0.9 + (beat % 3) * 0.4), 1, ms, { width: S * 0.05, color: CHIDORI, jag: S * 0.3, fade: dark });
      }
    });
    // Sasuke mengangkat tangan: petir memanjat ke langit.
    st.act(t0 + 200, 900, (g, p, ms) => {
      const fade = ease.pulse(p, 0.2, 0.75);
      lightningBolt(g, from.x, from.y - S * 0.2, sky.x, S * 0.3, ease.out(clamp(p * 1.8)), ms, { width: S * 0.08, color: CHIDORI, jag: S * 0.34, fade });
      chirps(g, from.x, from.y - S * 0.2, S * 0.75, ms, fade, 14);
    });
    // Naga muncul perlahan, menatap sasaran sambil mengaum, lalu menukik.
    const emerge = t0 + 650;
    const plunge = t0 + 2350;
    const end = plunge + 260;
    st.act(emerge, plunge - emerge, (g, p, ms) => {
      const u = hover * ease.out(clamp(p / 0.72));
      const bob = Math.sin(ms / 170) * 0.025 * clamp((p - 0.6) * 4);
      kirinBeast(g, path, u + bob, S * 1.2, ms, clamp(p * 4));
      if (p > 0.72) {
        const roar = (p - 0.72) / 0.28;
        shockRing(g, sky.x, sky.y, roar, S * 2.6, CHIDORI_ICE, 4);
        chirps(g, sky.x, sky.y, S * 1.3, ms, ease.pulse(roar, 0.3, 0.7), 16);
      }
    });
    st.act(plunge, 1700, (g, p, ms) => {
      const u = hover + ease.in(clamp(p / 0.153));
      const drain = ease.io(clamp((p - 0.16) / 0.7));
      const fade = 1 - ease.in(clamp((p - 0.55) / 0.45));
      kirinBeast(g, path, u, S * 1.2 * (1 + drain * 0.15), ms, fade, drain);
    });
    // Sisa listrik Kirin merayap di sepanjang garis, mereda pelan.
    st.act(end + 300, 1500, (g, p, ms) => {
      const fade = (1 - p) ** 1.3;
      glow(g, to.x, to.y, S * (1.8 - p), CHIDORI, 0.6 * fade);
      lightningBolt(g, from.x, from.y, far.x, far.y, 1, ms * 0.6, { width: S * 0.07 * fade, color: CHIDORI_DEEP, jag: S * 0.4, fade });
      chidoriBolts(g, to.x, to.y, S * (1.3 - p * 0.7), ms * 0.6, 9, CHIDORI);
      chirps(g, to.x, to.y, S * (1.1 - p * 0.6), ms * 0.6, fade, 12);
    });
    // Sisa sambaran menembus garis lurus.
    st.act(end, 1300, (g, p, ms) => {
      const reach = ease.out(clamp(p * 5));
      const fade = 1 - clamp((p - 0.3) / 0.7);
      bladeLine(g, from.x + ux * S * 0.4, from.y + uy * S * 0.4, far.x, far.y, reach, fade, { color: CHIDORI, width: S * 0.55 });
      lightningBolt(g, from.x, from.y, far.x, far.y, reach, ms, { width: S * 0.12, color: CHIDORI, jag: S * 0.45, fade });
      lightPillar(g, to.x, to.y + S * 0.45, p, S * 0.85, to.y + S, CHIDORI);
      chirps(g, to.x, to.y, S * 1.5 * (1 - p * 0.4), ms, fade, 30);
    });
    impact(st, end, to, { colors: [CHIDORI, CHIDORI_ICE, CHIDORI_DEEP], size: 2.5, freeze: 150, rings: 4, debris: true });
    for (const v of ctx.victims) {
      if (v.square === ctx.target) continue;
      const vs = ctx.spot(v.square);
      if (!vs) continue;
      st.act(end + 90, 520, (g, p, ms) => lightningBolt(g, vs.x - side * S * 0.5, -S * 0.3, vs.x, vs.y, ease.out(clamp(p * 4)), ms, { width: S * 0.2, color: CHIDORI, jag: S * 0.34, fade: 1 - p }));
      st.act(end + 110, 650, (g, p) => shockRing(g, vs.x, vs.y, p, S * 1.45, CHIDORI_ICE, 6));
      st.act(end + 110, 650, (g, ms) => burst(g, vs.x, vs.y, ms, { colors: [CHIDORI, CHIDORI_ICE, '#ffffff'], count: 22, speed: S * 1.5, life: 580, seed: 31 }));
    }
    st.act(end + 60, 1000, (g, p) => bang(g, 'KIRIN!', to.x, to.y - S * 0.95, p, { size: S * 0.42, color: CHIDORI }));
    flash(ctx, '#d8f6ff', end, 0.7);
    shake(ctx, 15, end);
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
  reveal: 1350,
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

    // 3. Tenaga menghimpun di petak sasaran: lingkaran mengecil dan cahaya menguat.
    st.act(t0 + 420, 900, (g, p, ms) => {
      const a = ease.pulse(p, 0.2, 0.85);
      alchemyCircle(g, to.x, to.y, S * (1.5 - 0.65 * ease.out(p)), ms * 2, ALCH_CYAN, a);
      glow(g, to.x, to.y, S * (0.4 + 0.6 * p), ALCH_CYAN, a * 0.8);
    });

    // 4. Setelah lingkaran padam, batu (bidak tembok) menembus tanah bersama debu dan kerikil.
    const end = t0 + 1350;
    for (let i = 0; i < 2; i++) st.act(end + i * 90, 650, (g, p) => ripple(g, to.x, to.y + S * 0.35, p, S * (1.3 + i * 0.5), i ? ALCH_STONE : ALCH_CYAN, 4));
    st.act(end, 800, (g, p) => smokeCloud(g, to.x, to.y + S * 0.35, p, S * 1.15, 71, ALCH_STONE));
    st.act(end, 800, (g, ms) => burst(g, to.x, to.y + S * 0.3, ms, { colors: [ALCH_STONE, '#d8d0c0', ALCH_CYAN], count: 34, speed: S * 1.8, life: 700, size: 3, seed: 73 }));
    st.act(end + 60, 900, (g, p) => bang(g, 'TRANSMUTE!', cx, cy - boardR * 0.28, p, { size: S * 0.4, color: ALCH_CYAN }));
    flash(ctx, '#7ceeff', end, 0.35);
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
  reveal: 2850, // Pion yang hidup kembali baru muncul setelah dadu dan hasilnya selesai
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

    // dadu menggelinding, lalu diam menampilkan hasilnya cukup lama
    const dieAt = t0 + 320;
    const end = dieAt + 700;
    st.act(dieAt, 2500, (g, _p, ms) => {
      const roll = clamp(ms / 700);
      const bounce = Math.abs(Math.sin(roll * Math.PI * (3 - roll))) * (1 - roll);
      const x = lerp(from.x, to.x, ease.out(roll));
      const y = lerp(from.y - S * 0.8, to.y, ease.out(roll)) - bounce * S * 1.2;
      const settled = roll >= 1;
      const pop = settled ? 1 + 0.35 * ease.back(clamp((ms - 700) / 250)) : 1;
      const fade = 1 - clamp((ms - 2150) / 350);
      if (settled) glow(g, x, y, S * 1.1, YUME_GOLD, 0.6 * fade);
      diePips(g, x, y, S * 0.7 * pop, settled ? last : (Math.floor(ms / 90) % 6) + 1, fade);
    });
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
    const label = good ? `DICE ${last}!` : bust ? 'BUST!' : `DICE ${last}`;
    st.act(end + 40, 1750, (g, p) => bang(g, label, to.x, to.y - S * 1.05, p, { size: S * 0.36, color: good ? YUME_GOLD : color }));
    st.freeze(end, good ? 80 : 50);
    shake(ctx, good ? 8 : 5, end);
    return end;
  },
};

// ----- Bahan bersama Raja -----

/** Menggelapkan seluruh papan dengan satu warna selama jurus Raja. */
function veil(st: Stage, at: number, dur: number, rgb: string, strength = 0.6) {
  st.act(at, dur, (g, p) => {
    const a = ease.pulse(p, 0.12, 0.75) * strength;
    const cx = st.w / 2, cy = st.h / 2, r = Math.hypot(st.w, st.h) * 0.6;
    const bg = g.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    bg.addColorStop(0, `rgba(${rgb},${a * 0.45})`);
    bg.addColorStop(1, `rgba(${rgb},${a})`);
    g.fillStyle = bg;
    g.fillRect(0, 0, st.w, st.h);
  });
}

/** Aba-aba di sekitar Raja: tenaga tersedot masuk, cincin berputar di kaki, dan butiran naik. */
function kingCharge(st: Stage, at: number, from: Point, a: string, b: string) {
  const S = from.size;
  st.act(at, 620, (g, p, ms) => {
    inflow(g, from.x, from.y, S * 0.55, p, b, 20, 2);
    glow(g, from.x, from.y, S * 1.25 * ease.pulse(p, 0.3, 0.8), a, 0.5);
    for (let k = 0; k < 3; k++) {
      const a0 = (ms / 130) * (k % 2 ? -1 : 1) + k * 2.1;
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = rgba(k % 2 ? b : a, 0.9 * ease.pulse(p, 0.2, 0.75));
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(from.x, from.y + S * 0.3, S * (0.75 - k * 0.14), S * (0.28 - k * 0.05), 0, a0, a0 + 2.1);
      g.stroke();
    }
  });
  st.act(at, 1100, (g, ms) => embers(g, from.x, from.y + S * 0.35, ms, { colors: [a, b], count: 18, width: S * 0.8, rise: S * 1.4, size: S * 0.09 }));
}

/** Butiran pekat (digambar biasa, bukan cahaya) yang beterbangan: tinta, debu, kegelapan. */
function motes(g: CanvasRenderingContext2D, x: number, y: number, p: number, r: number, color: string, count = 26) {
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + p * 1.6;
    const d = r * (0.2 + ((i * 37) % 100) / 100) * ease.out(p);
    const size = Math.max(0.5, r * 0.11 * (1 - p) * (0.5 + (i % 4) / 4));
    g.fillStyle = rgba(color, 0.92 * (1 - p));
    g.beginPath();
    g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d - p * r * 0.7, size, 0, TAU);
    g.fill();
  }
}

/** Siku pembidik yang mengunci sebuah petak. */
function reticle(g: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, alpha: number, spin = 0) {
  if (alpha <= 0.02 || size <= 1) return;
  g.save();
  g.translate(x, y);
  g.rotate(spin);
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = rgba(color, alpha);
  g.lineWidth = 3;
  const h = size / 2, l = size * 0.22;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    g.beginPath();
    g.moveTo(sx * h, sy * (h - l));
    g.lineTo(sx * h, sy * h);
    g.lineTo(sx * (h - l), sy * h);
    g.stroke();
  }
  g.restore();
}

/** Letusan penutup jurus Raja: bola cahaya, cincin berlapis, garis kecepatan, percikan, riak, dan hit-stop. */
function kingFinish(st: Stage, at: number, to: Point, a: string, b: string, freeze = 90) {
  const S = to.size;
  st.freeze(at, freeze);
  st.act(at, 560, (g, p) => fireball(g, to.x, to.y, p, S * 1.25, a, '#ffffff'));
  for (let i = 0; i < 3; i++) st.act(at + i * 110, 720, (g, p) => shockRing(g, to.x, to.y, p, S * (1.3 + i * 0.6), i % 2 ? b : a, 8 - i * 2));
  st.act(at, 460, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.25, outer: S * 2.4, color: b, count: 52, width: 2.5, seed: 47 }));
  st.act(at, 950, (g, ms) => burst(g, to.x, to.y, ms, { colors: [a, b, '#ffffff'], count: 42, speed: S * 2.3, life: 850, size: 2.8, seed: 49 }));
  st.act(at, 1000, (g, p) => ripple(g, to.x, to.y + S * 0.12, p, S * 1.7, a, 4));
}

// ----- Johan -----
// Bisikan: sulur gelap merayap ke sasaran, lingkaran menyempit mengurungnya, lalu ia larut menjadi abu hitam.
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
    veil(st, t0, 1900, '14,4,24', 0.7);
    kingCharge(st, t0, from, JOHAN_PURPLE, JOHAN_PALE);
    // Lima sulur merayap dari Raja, masing-masing dengan lengkung berbeda.
    for (let k = 0; k < 5; k++) {
      const off = (k - 2) * S * 0.32;
      st.act(t0 + 260 + k * 55, 900, (g, p, ms) => {
        const head = ease.io(clamp(p * 1.7));
        const tail = Math.max(0, p - 0.45) * 1.8;
        const nx = to.x + off * (1 - head), ny = to.y - off * (1 - head) * 0.6;
        waveRibbon(g, from.x, from.y, nx, ny, head, tail, ms + k * 90, { color: k % 2 ? JOHAN_RED : JOHAN_PURPLE, core: '#22082e', width: S * 0.24, amp: S * (0.14 + (k % 3) * 0.05), waves: 3 + (k % 3) });
      });
    }
    // Lingkaran menyempit seperti bisikan yang makin dekat.
    for (let i = 0; i < 4; i++) {
      st.act(t0 + 500 + i * 120, 420, (g, p) => {
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = rgba(i % 2 ? JOHAN_RED : JOHAN_PALE, ease.pulse(p, 0.3, 0.7));
        g.lineWidth = 2 + i * 0.6;
        g.beginPath();
        g.arc(to.x, to.y, S * (1.8 - 1.45 * ease.in(p)), 0, TAU);
        g.stroke();
      });
    }
    const end = t0 + 1080;
    st.act(t0 + 600, 900, (g, p, ms) => sealCircle(g, to.x, to.y + S * 0.3, S * 0.9 * ease.out(clamp(p * 2.5)), ms, JOHAN_RED, ease.pulse(p, 0.15, 0.7)));
    kingFinish(st, end, to, JOHAN_PURPLE, JOHAN_RED);
    st.act(end, 1100, (g, p) => motes(g, to.x, to.y, p, S * 1.5, '#12041c', 44));
    st.act(end + 60, 900, (g, p) => smokeCloud(g, to.x, to.y, p, S * 1.15, 53, '#2a1838'));
    st.act(end + 80, 1100, (g, p) => bang(g, 'WHISPER...', to.x, to.y - S * 0.95, p, { size: S * 0.36, color: JOHAN_RED }));
    flash(ctx, '#d8c8ff', end, 0.35);
    shake(ctx, 8, end);
    return end;
  },
};

// ----- Light (Yagami) -----
// Catatan maut: halaman terbuka dan namanya ditulis goresan demi goresan, garis detak jantung berdenyut lalu rata.
const NOTE_INK = '#1a1418';
const NOTE_RED = '#d61f3a';
const NOTE_PAPER = '#efe6d2';

const light: HeroFx = {
  attack(ctx) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const w = S * 3.6, h = S * 2.2;
    const px = clamp(to.x, w / 2 + 4, st.w - w / 2 - 4);
    const py = to.y - S * 1.45 < h / 2 ? to.y + S * 1.45 : to.y - S * 1.45;
    veil(st, t0, 2900, '22,4,8', 0.68);
    kingCharge(st, t0, from, NOTE_RED, NOTE_PAPER);
    // Buku terbuka: pena menulis nama sasaran huruf demi huruf, lalu sebab dan waktunya.
    const victim = ctx.before.pieces.find((p) => p.square === ctx.target);
    const name = Object.values(ROSTER).flat().find((h) => h.id === victim?.hero)?.name ?? 'The target';
    const lines = [name.split(/[(,]/)[0].trim(), 'Heart attack', 'after 40 seconds'];
    st.act(t0 + 200, 2500, (g, _p, ms) => {
      const open = ease.back(clamp(ms / 300));
      const a = 1 - clamp((ms - 2200) / 300);
      g.translate(clamp(px, w / 2 + 8, st.w - w / 2 - 8), py);
      g.rotate(-0.05);
      g.scale(open, 1);
      g.globalAlpha = a;
      g.shadowColor = 'rgba(0,0,0,0.65)';
      g.shadowBlur = 16;
      g.fillStyle = '#0b0708';
      g.fillRect(-w / 2 - 7, -h / 2 - 7, w + 14, h + 14); // sampul hitam
      g.shadowBlur = 0;
      g.fillStyle = NOTE_PAPER;
      g.fillRect(-w / 2, -h / 2, w, h);
      g.strokeStyle = 'rgba(90,110,150,0.4)';
      g.lineWidth = 1;
      const row = h / 4.4;
      for (let i = 1; i <= 4; i++) { g.beginPath(); g.moveTo(-w * 0.46, -h / 2 + i * row); g.lineTo(w * 0.46, -h / 2 + i * row); g.stroke(); }
      g.font = `italic 700 ${row * 0.82}px "Snell Roundhand", "Bradley Hand", cursive`;
      g.fillStyle = NOTE_INK;
      g.textBaseline = 'alphabetic';
      let pen: Point | null = null;
      lines.forEach((text, i) => {
        const q = clamp((ms - 350 - i * 420) / 400);
        if (q <= 0) return;
        const size = g.measureText(text).width;
        const fit = Math.min(1, (w * 0.86) / size);
        const x = -w * 0.43, y = -h / 2 + (i + 1) * row - row * 0.12;
        g.save();
        g.beginPath();
        g.rect(x - 4, y - row, size * fit * q + 4, row * 1.35);
        g.clip();
        g.fillText(text, x, y, w * 0.86);
        g.restore();
        if (q < 1) pen = { x: x + size * fit * q, y: y - row * 0.2 + Math.sin(ms / 28) * row * 0.22, size: S };
      });
      const nib = pen as Point | null;
      if (!nib) return;
      glow(g, nib.x, nib.y, S * 0.25, NOTE_RED, 0.7 * a);
      g.translate(nib.x, nib.y);
      g.rotate(-0.75 + Math.sin(ms / 60) * 0.08);
      g.fillStyle = '#d9d9e0';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(S * 0.18, -S * 0.07); g.lineTo(S * 0.18, S * 0.07); g.fill();
      g.fillStyle = '#17101c';
      g.fillRect(S * 0.18, -S * 0.07, S * 0.95, S * 0.14);
      g.fillStyle = NOTE_RED;
      g.fillRect(S * 0.9, -S * 0.07, S * 0.08, S * 0.14);
    });
    // Detak jantung melintasi papan, berdenyut lalu rata.
    st.act(t0 + 350, 1250, (g, p) => {
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = rgba(NOTE_RED, 1 - ease.in(clamp((p - 0.75) / 0.25)));
      g.lineWidth = 3;
      g.shadowColor = NOTE_RED;
      g.shadowBlur = 10;
      g.beginPath();
      const head = st.w * ease.out(clamp(p * 1.4));
      for (let x = 0; x <= head; x += 3) {
        const beat = x / st.w;
        const spike = [0.2, 0.42].some((c) => Math.abs(beat - c) < 0.05) ? Math.sin(((beat % 0.22) / 0.05) * Math.PI * 2.2) * S * 0.9 : 0;
        x ? g.lineTo(x, to.y - spike) : g.moveTo(x, to.y);
      }
      g.stroke();
    });
    for (let i = 0; i < 2; i++) st.act(t0 + 550 + i * 260, 420, (g, p) => shockRing(g, to.x, to.y, p, S * 1.5, NOTE_RED, 6));
    const end = t0 + 1900;
    st.act(t0 + 1300, 900, (g, p) => reticle(g, to.x, to.y, S * (2 - 0.95 * ease.out(clamp(p * 2))), NOTE_RED, ease.pulse(p, 0.15, 0.7)));
    kingFinish(st, end, to, NOTE_RED, NOTE_PAPER);
    st.act(end, 1000, (g, p) => motes(g, to.x, to.y, p, S * 1.3, NOTE_INK, 34));
    st.act(end + 80, 1100, (g, p) => bang(g, 'WRITTEN', to.x, to.y - S * 0.95, p, { size: S * 0.36, color: NOTE_RED }));
    flash(ctx, '#ffd7de', end, 0.35);
    shake(ctx, 8, end);
    return end;
  },
};

// ----- Aizen -----
// Ilusi cermin: serpihan kaca berputar, dua sasaran dikunci lalu bertukar lewat bayangan.
const AIZEN_VIOLET = '#7a55ff';
const AIZEN_PINK = '#ff7ad9';
const AIZEN_GLASS = '#d6e8ff';

function shards(g: CanvasRenderingContext2D, x: number, y: number, p: number, reach: number, size: number, count: number) {
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996;
    const d = reach * (0.15 + ((i * 53) % 100) / 115) * ease.out(p);
    const s = size * (0.45 + (i % 5) / 6);
    const alpha = 1 - ease.in(p);
    g.save();
    g.translate(x + Math.cos(a) * d, y + Math.sin(a) * d + p * p * size * 2);
    g.rotate(a + p * (i % 2 ? 5 : -5));
    g.scale(1, Math.cos(p * 7 + i)); // serpihan berbalik seperti memantulkan cahaya
    g.beginPath();
    g.moveTo(0, -s);
    g.lineTo(s * 0.62, s * 0.7);
    g.lineTo(-s * 0.5, s * 0.3);
    g.closePath();
    g.fillStyle = rgba(i % 3 ? AIZEN_GLASS : AIZEN_PINK, 0.55 * alpha);
    g.fill();
    g.strokeStyle = rgba('#ffffff', 0.95 * alpha);
    g.lineWidth = 1.2;
    g.stroke();
    g.restore();
  }
}

const aizen: HeroFx = {
  attack(ctx) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const second = ctx.action.kind === 'skill' ? ctx.action.targets[1] : undefined;
    const to2 = second ? ctx.spot(second) : null;
    const pts = [to, ...(to2 ? [to2] : [])];
    veil(st, t0, 2000, '20,10,52', 0.62);
    kingCharge(st, t0, from, AIZEN_VIOLET, AIZEN_GLASS);
    for (const pt of pts) st.act(t0 + 420, 800, (g, p) => reticle(g, pt.x, pt.y, S * (1.9 - 0.8 * ease.out(clamp(p * 2))), AIZEN_PINK, ease.pulse(p, 0.15, 0.75), p * 2.4));
    const end = t0 + 880;
    if (to2) {
      // Dua bayangan saling menyeberang lewat lintasan melengkung.
      for (const [a, b, bend] of [[to, to2, 1], [to2, to, 1]] as const) {
        st.act(t0 + 560, 520, (g, p) => {
          const e = ease.io(p);
          const nx = -(b.y - a.y), ny = b.x - a.x;
          const len = Math.hypot(nx, ny) || 1;
          for (let i = 0; i < 7; i++) {
            const q = clamp(e - i * 0.06);
            const arc = Math.sin(Math.PI * q) * S * 1.1 * bend;
            glow(g, lerp(a.x, b.x, q) + (nx / len) * arc, lerp(a.y, b.y, q) + (ny / len) * arc, S * (0.55 - i * 0.06), i % 2 ? AIZEN_PINK : AIZEN_VIOLET, 0.85 - i * 0.1);
          }
        });
      }
    }
    for (const pt of pts) {
      st.act(end, 1100, (g, p) => shards(g, pt.x, pt.y, p, S * 2.6, S * 0.3, 26));
      kingFinish(st, end, pt, AIZEN_VIOLET, AIZEN_GLASS);
    }
    st.act(end + 80, 1100, (g, p) => bang(g, 'MIRROR ILLUSION', st.w / 2, st.h / 2 - S, p, { size: S * 0.38, color: AIZEN_VIOLET }));
    flash(ctx, '#e6dcff', end, 0.45);
    shake(ctx, 9, end);
    return end;
  },
};

// ----- Dio -----
// Waktu berhenti: jam raksasa melambat lalu diam, gelombang waktu menyapu papan, dan SEMUA bidak lawan membeku dalam es.
const DIO_GOLD = '#ffd45a';
const DIO_VIOLET = '#7d4dff';
const DIO_RED = '#ff3b4a';
const DIO_ICE = '#bfe8ff';

/** Kurungan es yang tumbuh di sekeliling satu bidak. */
function iceCage(g: CanvasRenderingContext2D, x: number, y: number, S: number, grow: number, alpha: number) {
  if (grow <= 0 || alpha <= 0) return;
  g.save();
  g.translate(x, y);
  glow(g, 0, 0, S * 0.75, DIO_ICE, 0.5 * alpha);
  for (let i = 0; i < 9; i++) {
    const a = (i * TAU) / 9 + 0.25;
    const len = S * (0.42 + (i % 3) * 0.1) * grow;
    const wide = S * 0.1;
    g.beginPath();
    g.moveTo(Math.cos(a) * len, Math.sin(a) * len);
    g.lineTo(Math.cos(a) * S * 0.2 - Math.sin(a) * wide, Math.sin(a) * S * 0.2 + Math.cos(a) * wide);
    g.lineTo(Math.cos(a) * S * 0.2 + Math.sin(a) * wide, Math.sin(a) * S * 0.2 - Math.cos(a) * wide);
    g.closePath();
    g.fillStyle = rgba(DIO_ICE, 0.7 * alpha);
    g.fill();
    g.strokeStyle = rgba('#ffffff', alpha);
    g.lineWidth = 1.1;
    g.stroke();
  }
  g.restore();
}

const dio: HeroFx = {
  attack(ctx) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    if (!from) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const cx = st.w / 2, cy = st.h / 2;
    const boardR = Math.hypot(st.w, st.h) * 0.55;
    const foes = ctx.after.pieces.filter((p) => p.color !== ctx.me.color && !p.wall).map((p) => ctx.spot(p.square)).filter((p): p is Point => !!p);
    const stop = t0 + 900;
    veil(st, t0, 2700, '26,24,40', 0.72);
    kingCharge(st, t0, from, DIO_GOLD, DIO_VIOLET);
    // Jam raksasa: jarum berputar makin lambat lalu berhenti.
    st.act(t0, 2300, (g, p, ms) => {
      const a = ease.pulse(p, 0.08, 0.8);
      const r = boardR * 0.55 * ease.out(clamp(p * 4));
      g.translate(cx, cy);
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = rgba(DIO_GOLD, 0.9 * a);
      for (const [rr, lw] of [[1, 4], [0.9, 1.5], [0.3, 1.5]]) { g.lineWidth = lw; g.beginPath(); g.arc(0, 0, r * rr, 0, TAU); g.stroke(); }
      for (let i = 0; i < 60; i++) {
        const ang = (i * TAU) / 60;
        g.lineWidth = i % 5 ? 1 : 3.5;
        g.beginPath();
        g.moveTo(Math.cos(ang) * r * (i % 5 ? 0.94 : 0.82), Math.sin(ang) * r * (i % 5 ? 0.94 : 0.82));
        g.lineTo(Math.cos(ang) * r * 0.99, Math.sin(ang) * r * 0.99);
        g.stroke();
      }
      const spin = ease.out(clamp(ms / 900)) * TAU * 3;
      for (const [turn, len, lw, color] of [[spin, 0.78, 4, DIO_RED], [spin / 12 - 0.9, 0.52, 7, DIO_GOLD]] as const) {
        g.strokeStyle = rgba(color, a);
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos(turn - Math.PI / 2) * r * len, Math.sin(turn - Math.PI / 2) * r * len);
        g.stroke();
      }
    });
    // Gelombang waktu: menyebar, lalu saat jam berhenti semuanya membeku.
    for (let i = 0; i < 4; i++) st.act(t0 + 300 + i * 130, 900, (g, p) => shockRing(g, from.x, from.y, p, boardR * (1 + i * 0.18), i % 2 ? DIO_GOLD : DIO_VIOLET, 9 - i * 1.6));
    st.freeze(stop, 220);
    st.act(stop, 520, (g, p) => speedLines(g, cx, cy, p, { inner: boardR * 0.1, outer: boardR, color: DIO_GOLD, count: 70, width: 2.8, seed: 44 }));
    foes.forEach((foe, i) => {
      const at = stop + 40 + i * 35;
      st.act(at, 1500, (g, p) => iceCage(g, foe.x, foe.y, S, ease.back(clamp(p * 4)), 1 - ease.in(clamp((p - 0.75) / 0.25))));
      st.act(at, 450, (g, p) => shockRing(g, foe.x, foe.y, p, S * 0.8, DIO_ICE, 3));
    });
    // Butiran debu melayang diam di udara.
    st.act(stop, 1500, (g, p) => {
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 70; i++) glow(g, ((i * 97) % 100) / 100 * st.w, ((i * 61) % 100) / 100 * st.h, S * 0.07 * (1 + (i % 3)), i % 4 ? DIO_ICE : DIO_GOLD, 0.8 * ease.pulse(p, 0.1, 0.7));
    });
    st.act(stop + 80, 1400, (g, p) => bang(g, 'TIME STOP!', cx, cy - boardR * 0.22, p, { size: S * 0.46, color: DIO_GOLD }));
    flash(ctx, '#ffffff', stop, 0.65);
    shake(ctx, 12, stop);
    return stop;
  },
};

// ----- Ainz -----
// Pemanggilan: lingkaran sihir tiga lapis, duri tulang mencuat, roh hijau berputar, lalu prajurit bangkit dari pilar.
const AINZ_PURPLE = '#8b3dff';
const AINZ_DARK = '#1a0f2a';
const AINZ_GREEN = '#7dff8a';

const ainz: HeroFx = {
  reveal: 2100,
  attack(ctx) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const end = t0 + 1200;
    veil(st, t0, 2200, '12,4,30', 0.7);
    kingCharge(st, t0, from, AINZ_PURPLE, AINZ_GREEN);
    st.act(t0 + 250, 1600, (g, p, ms) => {
      const a = ease.pulse(p, 0.12, 0.8);
      const grow = ease.out(clamp(p * 3));
      sealCircle(g, to.x, to.y + S * 0.3, S * 1.55 * grow, ms, AINZ_PURPLE, a);
      sealCircle(g, to.x, to.y + S * 0.3, S * 1.05 * grow, -ms * 1.6, AINZ_GREEN, a * 0.9);
      sealCircle(g, to.x, to.y - S * 1.3 * grow, S * 0.7 * grow, ms * 2, AINZ_PURPLE, a * 0.7);
    });
    st.act(t0 + 450, 1100, (g, p, ms) => vortex(g, to.x, to.y + S * 0.35, p, ms, S * 0.9, S * 2.4, [AINZ_PURPLE, AINZ_GREEN, '#d8c8ff'], 5));
    // Duri pucat mencuat melingkar dari tanah.
    st.act(t0 + 620, 1100, (g, p) => {
      const up = ease.back(clamp(p * 3));
      const a = 1 - ease.in(clamp((p - 0.7) / 0.3));
      for (let i = 0; i < 9; i++) {
        const ang = (i * TAU) / 9;
        const bx = to.x + Math.cos(ang) * S * 0.75, by = to.y + S * 0.3 + Math.sin(ang) * S * 0.3;
        const h = S * (0.5 + (i % 3) * 0.18) * up;
        g.beginPath();
        g.moveTo(bx - S * 0.08, by);
        g.quadraticCurveTo(bx + Math.cos(ang) * S * 0.2, by - h * 0.6, bx + Math.cos(ang) * S * 0.12, by - h);
        g.lineTo(bx + S * 0.08, by);
        g.closePath();
        g.fillStyle = rgba('#e9e2d0', a);
        g.fill();
        g.strokeStyle = rgba(AINZ_DARK, a);
        g.lineWidth = 1.2;
        g.stroke();
      }
    });
    // Roh hijau berputar mendekat.
    st.act(t0 + 400, 800, (g, p) => {
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        for (let k = 0; k < 8; k++) {
          const q = clamp(p - k * 0.025);
          const ang = (i * TAU) / 6 + q * 7;
          const r = S * 2.4 * (1 - ease.in(q));
          glow(g, to.x + Math.cos(ang) * r, to.y + Math.sin(ang) * r * 0.6, S * 0.22 * (1 - k / 9), AINZ_GREEN, 0.9 - k * 0.1);
        }
      }
    });
    st.act(end - 80, 900, (g, p) => lightPillar(g, to.x, to.y + S * 0.35, p, S * 0.9, S * 4, AINZ_PURPLE));
    kingFinish(st, end, to, AINZ_PURPLE, AINZ_GREEN);
    st.act(end, 1000, (g, p) => motes(g, to.x, to.y, p, S * 1.4, AINZ_DARK, 36));
    flash(ctx, '#d9c8ff', end, 0.4);
    shake(ctx, 10, end);
    return end;
  },
};

// ----- Rimuru -----
// Pemangsa: butiran kekuatan tersedot dari segala arah, gumpalan bening menelan sasaran, lalu memancarkan kekuatan baru.


/** Lendir bening: tepi bergelombang, isi bergradasi, dan kilap. */
function slimeBody(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, ms: number, alpha: number) {
  if (rx < 1 || ry < 1) return;
  g.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i * TAU) / 48;
    const k = 1 + 0.05 * Math.sin(a * 3 + ms / 130) + 0.035 * Math.sin(a * 5 - ms / 90);
    g.lineTo(x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k);
  }
  g.closePath();
  const fill = g.createRadialGradient(x - rx * 0.3, y - ry * 0.4, 1, x, y, Math.max(rx, ry) * 1.15);
  fill.addColorStop(0, `rgba(224,250,255,${0.95 * alpha})`);
  fill.addColorStop(0.45, `rgba(86,200,245,${0.82 * alpha})`);
  fill.addColorStop(1, `rgba(24,100,190,${0.9 * alpha})`);
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = `rgba(220,248,255,${alpha})`;
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = `rgba(255,255,255,${0.85 * alpha})`;
  g.beginPath();
  g.ellipse(x - rx * 0.4, y - ry * 0.45, rx * 0.2, ry * 0.11, -0.6, 0, TAU);
  g.fill();
}

const rimuru: HeroFx = {
  attack(ctx) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const end = t0 + 2050;
    // Inti musuh yang gugur muncul di tengah papan.
    const core = { x: st.w / 2, y: clamp(st.h * 0.3, S * 1.8, st.h - S * 1.8) };
    veil(st, t0, 2700, '4,18,40', 0.68);

    // 1. Inti gelap berdenyut, pecahan-pecahannya mengorbit.
    st.act(t0, 900, (g, p, ms) => {
      const a = clamp(p * 4);
      glow(g, core.x, core.y, S * (0.9 + 0.12 * Math.sin(ms / 80)), '#ff4d7a', 0.85 * a);
      glow(g, core.x, core.y, S * 0.3, '#ffffff', a);
      for (let i = 0; i < 7; i++) {
        const ang = ms / 220 + (i * TAU) / 7;
        glow(g, core.x + Math.cos(ang) * S * 0.75, core.y + Math.sin(ang) * S * 0.4, S * 0.1, '#ffb0c4', a);
      }
    });
    // 2. Lendir meluap di kaki Raja lalu menjulur sebagai gelombang ke inti itu.
    st.act(t0 + 100, 800, (g, p, ms) => {
      slimeBody(g, from.x, from.y + S * 0.35, S * 0.8 * ease.out(clamp(p * 2.5)), S * 0.3 * ease.out(clamp(p * 2.5)), ms, 1 - clamp((p - 0.7) / 0.3));
      const reach = ease.io(clamp((p - 0.2) / 0.6));
      const fade = 1 - clamp((p - 0.82) / 0.18);
      const mx = (from.x + core.x) / 2 - S * 1.6, my = (from.y + core.y) / 2;
      for (let k = 0; k <= 22; k++) {
        const q = (k / 22) * reach;
        const u = 1 - q;
        const x = u * u * from.x + 2 * u * q * mx + q * q * core.x;
        const y = u * u * from.y + 2 * u * q * my + q * q * core.y;
        const r = S * (0.14 + 0.3 * (k / 22) ** 2);
        slimeBody(g, x, y, r, r, ms + k * 40, 0.75 * fade);
      }
    });
    // 3. Ditelan: bola air raksasa mengatup, inti berputar di dalamnya sambil dianalisis.
    st.act(t0 + 650, 900, (g, p, ms) => {
      const grow = ease.back(clamp(p * 3.2));
      const squeeze = ease.in(clamp((p - 0.82) / 0.18));
      const R = S * 1.55 * grow * (1 - 0.7 * squeeze);
      glow(g, core.x, core.y, R * 1.5, '#3fc4ff', 0.6);
      slimeBody(g, core.x, core.y, R, R * (0.94 + 0.04 * Math.sin(ms / 110)), ms, 0.72);
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const a0 = ms / 130 + (i * TAU) / 5;
        g.strokeStyle = 'rgba(220,248,255,0.8)';
        g.lineWidth = 2.5;
        g.beginPath(); g.arc(core.x, core.y, R * (0.25 + i * 0.13), a0, a0 + 1.7); g.stroke();
      }
      g.restore();
      const q = 1 - ease.in(clamp(p * 1.3));
      glow(g, core.x + Math.cos(ms / 90) * R * 0.35 * q, core.y + Math.sin(ms / 90) * R * 0.35 * q, S * 0.5 * q, '#ff4d7a', 1);
      // Cincin kemajuan analisis.
      const done = clamp((p - 0.12) / 0.62);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 4;
      g.beginPath(); g.arc(core.x, core.y, R * 1.18, -Math.PI / 2, -Math.PI / 2 + TAU * done); g.stroke();
      if (p > 0.1 && p < 0.85) {
        g.fillStyle = '#ffffff';
        g.font = `700 ${S * 0.34}px ui-monospace, monospace`;
        g.textAlign = 'center';
        g.fillText(`${Math.round(done * 100)}%`, core.x, core.y + R * 1.18 + S * 0.42);
      }
    });
    // 4. Sari kemampuannya menetes ke sekutu: satu tetes besar melompat, lalu memercik.
    st.act(t0 + 1550, 500, (g, p, ms) => {
      const e = ease.io(p);
      for (let k = 6; k >= 0; k--) {
        const q = clamp(e - k * 0.035);
        const x = lerp(core.x, to.x, q), y = lerp(core.y, to.y, q) - Math.sin(Math.PI * q) * S * 1.2;
        const r = S * 0.36 * (1 - k / 9);
        slimeBody(g, x, y, r, r, ms + k * 60, 1 - k * 0.11);
      }
    });
    st.act(end, 700, (g, p, ms) => {
      const spread = ease.out(p);
      slimeBody(g, to.x, to.y + S * 0.3, S * (0.4 + 0.75 * spread), S * 0.3 * (1 - 0.5 * spread), ms, 1 - p);
      for (let i = 0; i < 16; i++) {
        const ang = Math.PI + (i / 15) * Math.PI;
        const d = S * (0.6 + (i % 3) * 0.3) * spread;
        const r = S * 0.11 * (1 - p);
        slimeBody(g, to.x + Math.cos(ang) * d * 1.3, to.y + Math.sin(ang) * d + p * p * S, r, r * 1.2, ms + i * 90, 1 - p);
      }
    });
    for (let i = 0; i < 3; i++) st.act(end + i * 110, 700, (g, p) => shockRing(g, to.x, to.y, p, S * (1.2 + i * 0.45), i % 2 ? '#d5f6ff' : '#3fc4ff', 5 - i));
    // Pemberitahuan sang penganalisis.
    const notice = (at: number, dur: number, text: string) =>
      st.act(at, dur, (g, p) => {
        const w = st.w * 0.84, height = S * 0.62, x = (st.w - w) / 2, y = st.h - height - S * 0.25;
        g.globalAlpha = ease.pulse(p, 0.12, 0.85);
        g.fillStyle = 'rgba(6,28,52,0.9)';
        g.strokeStyle = '#7fe4ff';
        g.lineWidth = 2;
        g.beginPath(); g.roundRect(x, y, w, height, S * 0.12); g.fill(); g.stroke();
        g.fillStyle = '#dcf8ff';
        g.font = `700 ${S * 0.26}px ui-monospace, monospace`;
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillText(text.slice(0, Math.ceil(text.length * clamp(p * 2.4))), x + S * 0.22, y + height / 2);
      });
    notice(t0 + 700, 850, '《NOTICE》 Analyzing target...');
    notice(end - 100, 900, '《NOTICE》 Skill acquired.');
    flash(ctx, '#bfeeff', end, 0.35);
    shake(ctx, 6, end);
    return end;
  },
};

// ----- Ayanokoji -----
// Langkah terhitung: papan dipetakan seperti rencana, sekutu dan tujuan dikunci, lintasan digambar, lalu ia melesat tanpa terlihat.

const ayanokoji: HeroFx = {
  moveAt: 2850,
  attack(ctx) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const second = ctx.action.kind === 'skill' ? ctx.action.targets[1] : undefined;
    const dst = (second ? ctx.spot(second) : null) ?? to;
    const end = t0 + 1700;
    veil(st, t0, 2800, '4,6,12', 0.84);

    // 1. Semua kemungkinan langkah dihitung: cabang-cabang menjulur, lalu dicoret satu per satu.
    const branches = Array.from({ length: 9 }, (_, i) => {
      const ang = (i * TAU) / 9 + 0.35;
      const r = S * (1.5 + (i % 3) * 0.65);
      return { x: clamp(to.x + Math.cos(ang) * r, S * 0.6, st.w - S * 0.6), y: clamp(to.y + Math.sin(ang) * r, S * 0.6, st.h - S * 0.6), odds: (i * 37 + 11) % 43 };
    });
    branches.forEach((b, i) => {
      st.act(t0 + 100 + i * 45, 1350 - i * 45, (g, p, ms) => {
        const cut = clamp((ms - (650 + i * 20)) / 160);
        const a = 1 - clamp((ms - (1000 + i * 15)) / 250);
        const e = ease.out(clamp(ms / 260));
        g.globalAlpha = a;
        g.strokeStyle = 'rgba(200,215,240,0.75)';
        g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(to.x, to.y); g.lineTo(lerp(to.x, b.x, e), lerp(to.y, b.y, e)); g.stroke();
        if (e < 1) return;
        g.strokeRect(b.x - S * 0.32, b.y - S * 0.32, S * 0.64, S * 0.64);
        g.fillStyle = '#c8d7f0';
        g.font = `600 ${S * 0.22}px ui-monospace, monospace`;
        g.textAlign = 'center';
        g.fillText(`${b.odds}%`, b.x, b.y + S * 0.08);
        if (cut > 0) {
          g.strokeStyle = '#ff5468'; g.lineWidth = 2.5;
          g.beginPath();
          g.moveTo(b.x - S * 0.32, b.y - S * 0.32);
          g.lineTo(b.x - S * 0.32 + S * 0.64 * cut, b.y - S * 0.32 + S * 0.64 * cut);
          g.stroke();
        }
        void p;
      });
    });
    // 2. Tersisa satu jawaban: petak tujuan terkunci, 100%.
    st.act(t0 + 1000, 1150, (g, _p, ms) => {
      const lock = ease.out(clamp(ms / 300));
      const s = S * (1.6 - 1.08 * lock);
      g.globalAlpha = 1 - clamp((ms - 900) / 250);
      g.strokeStyle = '#ffffff'; g.lineWidth = 3;
      for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        g.beginPath();
        g.moveTo(dst.x + dx * s, dst.y + dy * s - dy * S * 0.24);
        g.lineTo(dst.x + dx * s, dst.y + dy * s);
        g.lineTo(dst.x + dx * s - dx * S * 0.24, dst.y + dy * s);
        g.stroke();
      }
      g.fillStyle = '#ffffff';
      g.font = `700 ${S * 0.27}px ui-monospace, monospace`;
      g.textAlign = 'center';
      if (lock >= 1) g.fillText('100%', dst.x, dst.y - s - S * 0.12);
    });
    // 3. Dalang: benang turun ke bidak yang dipilih lalu ditarik lagi; bidaknya baru bergerak setelah efek usai.
    st.act(t0 + 1150, 1300, (g, _p, ms) => {
      const drop = ease.out(clamp(ms / 350)) * (1 - ease.in(clamp((ms - 950) / 300)));
      const barY = S * 0.55;
      g.globalAlpha = 1 - clamp((ms - 1050) / 250);
      g.strokeStyle = '#e8eefc';
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(to.x - S * 0.75, barY - S * 0.12); g.lineTo(to.x + S * 0.75, barY + S * 0.12);
      g.moveTo(to.x - S * 0.75, barY + S * 0.12); g.lineTo(to.x + S * 0.75, barY - S * 0.12);
      g.stroke();
      g.lineWidth = 1.3;
      for (let i = 0; i < 4; i++) {
        const k = i / 3 - 0.5;
        g.beginPath();
        g.moveTo(to.x + k * S * 1.5, barY + (i % 2 ? 1 : -1) * S * 0.12);
        g.lineTo(to.x + k * S * 0.55, lerp(barY, to.y - S * 0.25, drop));
        g.stroke();
      }
    });
    st.act(end, 700, (g, p) => shockRing(g, dst.x, dst.y, p, S * 1.5, '#ffffff', 3));
    st.act(end + 80, 1000, (g, p) => {
      g.globalAlpha = ease.pulse(p, 0.2, 0.75);
      const y = st.h / 2;
      g.fillStyle = 'rgba(2,3,8,0.9)';
      g.fillRect(0, y - S * 0.42, st.w, S * 0.84);
      g.fillStyle = '#f2f5ff';
      g.font = `300 ${S * 0.36}px ui-sans-serif, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.letterSpacing = `${S * (0.06 + 0.06 * p)}px`;
      g.fillText('AS PLANNED', st.w / 2, y);
    });
    return end;
  },
};

// ----- Momen khas tiap Raja -----
// Lapisan tambahan di atas animasi jurusnya, meniru momen ikonik dengan gambar buatan sendiri.

interface Scene {
  ctx: FxContext;
  st: Stage;
  from: Point;
  to: Point;
  t0: number;
  /** Saat jurus mengenai sasaran. */
  end: number;
  S: number;
}

/** Johan: tanpa monster. Kegelapan mengurung, bisikan berputar, mata-mata terbuka, lalu sasaran lenyap. */
function darkness({ st, to, end, S }: Scene) {
  st.act(end - 950, 1650, (g, p, ms) => {
    const a = ease.pulse(p, 0.25, 0.8);
    // Gelap menutup dari tepi; hanya sekitar sasaran yang tersisa remang, makin menyempit.
    const hole = S * (3.6 - 2.7 * ease.io(clamp(p * 1.6)));
    const dark = g.createRadialGradient(to.x, to.y, hole * 0.35, to.x, to.y, hole * 1.6);
    dark.addColorStop(0, 'rgba(2,0,6,0)');
    dark.addColorStop(1, `rgba(2,0,6,${0.96 * a})`);
    g.fillStyle = dark;
    g.fillRect(0, 0, st.w, st.h);

    // Sepasang-sepasang mata pucat terbuka satu per satu, semuanya menatap sasaran.
    for (let i = 0; i < 17; i++) {
      // Kisi 4×5 yang digoyang, supaya tersebar tapi tidak berbaris.
      const cell = (i * 7) % 20;
      const x = ((cell % 4) + 0.5 + Math.sin(i * 12.9) * 0.3) * (st.w / 4);
      const y = (Math.floor(cell / 4) + 0.5 + Math.sin(i * 78.2) * 0.3) * (st.h / 5);
      if (Math.hypot(x - to.x, y - to.y) < S * 1.5) continue;
      const open = ease.soft(clamp((p - 0.12 - ((i * 7) % 17) * 0.022) * 7));
      const blink = Math.abs(Math.sin(ms / 430 + i * 2.3)) < 0.1 ? 0.12 : 1;
      const r = S * (0.09 + (i % 4) * 0.022);
      const look = Math.atan2(to.y - y, to.x - x);
      for (const side of [-1, 1]) {
        const ex = x + side * r * 1.7;
        glow(g, ex, y, r * 2.2, '#b9a2ff', 0.5 * a * open);
        g.fillStyle = `rgba(240,234,255,${a * open})`;
        g.beginPath(); g.ellipse(ex, y, r, r * 0.52 * open * blink, 0, 0, TAU); g.fill();
        g.fillStyle = `rgba(20,0,30,${a * open})`;
        g.beginPath(); g.arc(ex + Math.cos(look) * r * 0.4, y + Math.sin(look) * r * 0.2, r * 0.3 * open * blink, 0, TAU); g.fill();
      }
    }

    // Bisikan berputar masuk ke sasaran.
    const words = ['look at me', 'no name', 'you are alone', 'it is inside you', 'nobody', 'the end'];
    g.textAlign = 'center';
    words.forEach((text, i) => {
      const q = clamp(p * 1.5 - 0.08 - i * 0.07);
      if (q <= 0 || q >= 1) return;
      const ang = (i * TAU) / words.length + q * 2.6;
      const d = S * 3.4 * (1 - ease.in(q)) + S * 0.2;
      g.font = `italic ${S * (0.36 - 0.16 * q)}px Georgia, serif`;
      g.fillStyle = `rgba(226,214,255,${a * Math.sin(Math.PI * q)})`;
      g.fillText(text, to.x + Math.cos(ang) * d, to.y + Math.sin(ang) * d * 0.75);
    });
  });
  // Sasaran tenggelam: kegelapan membulat menelannya lalu menguap menjadi serpihan.
  st.act(end - 120, 1100, (g, p, ms) => {
    const swallow = ease.soft(clamp(p * 3));
    const fade = 1 - ease.soft(clamp((p - 0.45) / 0.55));
    g.fillStyle = `rgba(3,0,8,${0.96 * fade})`;
    g.beginPath();
    for (let i = 0; i <= 32; i++) {
      const ang = (i * TAU) / 32;
      const r = S * 0.62 * swallow * (1 + 0.16 * Math.sin(ang * 5 + ms / 90));
      g.lineTo(to.x + Math.cos(ang) * r, to.y + Math.sin(ang) * r);
    }
    g.fill();
    const up = ease.out(clamp((p - 0.3) / 0.7));
    for (let i = 0; i < 40; i++) {
      const x = to.x + Math.sin(i * 12.9) * S * 0.5 + Math.sin(ms / 200 + i) * S * 0.12 * up;
      const y = to.y + Math.cos(i * 7.7) * S * 0.4 - up * S * (0.6 + (i % 6) * 0.3);
      g.fillStyle = `rgba(12,2,24,${fade * clamp((p - 0.3) * 6)})`;
      g.fillRect(x, y, S * 0.07 * (1 - up * 0.6), S * 0.07 * (1 - up * 0.6));
    }
  });
}

/** Shinigami rancangan sendiri: wajah porselen retak, rambut putih berkibar, sayap koyak, rantai, dan buku hitam. */
function shinigami(g: CanvasRenderingContext2D, st: Stage, to: Point, S: number, p: number, ms: number) {
  const a = ease.pulse(p, 0.22, 0.82);
  const rise = ease.out(clamp(p * 2.4));
  const sway = Math.sin(ms / 300);
  // Di belahan papan yang berlawanan dengan buku, supaya tulisannya tidak tertutup.
  g.translate(st.w / 2, (to.y < st.h / 2 ? st.h * 0.7 : st.h * 0.32) + (1 - rise) * S * 1.4 + sway * S * 0.08);
  g.scale(S * (0.85 + 0.15 * rise), S * (0.85 + 0.15 * rise));
  g.globalAlpha = a;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  glow(g, 0, -0.6, 2.7, '#8c0f24', 0.5 * a);

  // Sayap koyak: tulang bersendi dengan selaput bergerigi.
  const open = ease.back(clamp((p - 0.06) * 2.6));
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side * open, 1);
    g.rotate(-0.07 * sway);
    g.fillStyle = '#0b0608';
    g.strokeStyle = 'rgba(200,36,58,0.7)';
    g.lineWidth = 0.025;
    g.beginPath();
    g.moveTo(0.25, -0.7);
    g.quadraticCurveTo(1.3, -2.3, 3.0, -1.9);
    for (const [x, y, cx, cy] of [[2.75, -0.55, 2.55, -1.2], [2.15, 0.25, 2.1, -0.55], [1.45, 0.8, 1.45, 0], [0.75, 1.15, 0.75, 0.35], [0.25, 0.3, 0.3, 0.6]]) g.quadraticCurveTo(cx, cy, x, y);
    g.closePath();
    g.fill();
    g.stroke();
    g.strokeStyle = '#2b151c';
    g.lineWidth = 0.07;
    for (const [x, y] of [[3.0, -1.9], [2.75, -0.55], [2.15, 0.25], [1.45, 0.8]]) {
      g.beginPath(); g.moveTo(0.3, -0.7); g.quadraticCurveTo(1.2, -1.7, x, y); g.stroke();
    }
    g.restore();
  }

  // Tubuh kurus tinggi dalam kain hitam yang menjurai.
  g.fillStyle = '#100a10';
  g.beginPath();
  g.moveTo(-0.2, -0.95);
  g.lineTo(-0.85, -0.6);
  g.lineTo(-0.3, -0.25);
  g.lineTo(-0.55, 1.5);
  for (let i = 0; i <= 8; i++) g.lineTo(-0.55 + i * 0.14, (i % 2 ? 2.0 : 1.35) + Math.sin(ms / 160 + i) * 0.14);
  g.lineTo(0.3, -0.25);
  g.lineTo(0.85, -0.6);
  g.lineTo(0.2, -0.95);
  g.closePath();
  g.fill();
  // Rantai melintang di dada.
  g.strokeStyle = '#a9a3b0';
  g.lineWidth = 0.035;
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.ellipse(-0.5 + i * 0.125, -0.55 + Math.sin((i / 8) * Math.PI) * 0.4, 0.08, 0.045, Math.cos((i / 8) * Math.PI) * 0.8, 0, TAU);
    g.stroke();
  }

  // Rambut putih panjang berkibar di belakang wajah.
  g.strokeStyle = '#e9e4ee';
  for (let i = 0; i < 26; i++) {
    const t = i / 25 - 0.5;
    g.lineWidth = 0.05 - Math.abs(t) * 0.04;
    g.beginPath();
    g.moveTo(t * 0.45, -2.0 + t * t);
    g.bezierCurveTo(t * 1.9, -2.3 + Math.abs(t), t * 2.2 + Math.sin(ms / 190 + i) * 0.18, -1.0, t * 2.9 + Math.sin(ms / 240 + i * 2) * 0.25, -0.25 + (i % 3) * 0.2);
    g.stroke();
  }

  // Wajah porselen yang retak.
  g.fillStyle = '#ece6ea';
  g.beginPath();
  g.moveTo(0, -2.02);
  g.bezierCurveTo(0.5, -2.0, 0.46, -1.35, 0.26, -1.05);
  g.quadraticCurveTo(0, -0.72, -0.26, -1.05);
  g.bezierCurveTo(-0.46, -1.35, -0.5, -2.0, 0, -2.02);
  g.fill();
  g.strokeStyle = '#4a3a46';
  g.lineWidth = 0.016;
  g.beginPath(); g.moveTo(0.12, -2.0); g.lineTo(0.04, -1.78); g.lineTo(0.17, -1.66); g.lineTo(0.11, -1.47); g.stroke();
  // Mata: rongga hitam dengan iris merah yang mengikuti.
  for (const side of [-1, 1]) {
    g.fillStyle = '#0d0509';
    g.beginPath(); g.ellipse(side * 0.17, -1.52, 0.13, 0.095, side * -0.35, 0, TAU); g.fill();
    glow(g, side * 0.17, -1.52, 0.2, '#ff1f35', a);
    g.fillStyle = '#ffd9d9';
    g.beginPath(); g.arc(side * 0.17 + Math.sin(ms / 420) * 0.025, -1.52, 0.022, 0, TAU); g.fill();
    g.strokeStyle = '#0d0509'; // garis turun seperti air mata hitam
    g.lineWidth = 0.035;
    g.beginPath(); g.moveTo(side * 0.19, -1.42); g.lineTo(side * 0.22, -1.17); g.stroke();
  }
  // Seringai lebar bergigi runcing, makin melebar.
  const grin = 0.18 + 0.08 * ease.out(clamp((p - 0.3) * 2));
  g.fillStyle = '#1a060c';
  g.beginPath();
  g.moveTo(-grin, -1.17);
  g.quadraticCurveTo(0, -0.9, grin, -1.17);
  g.quadraticCurveTo(0, -1.08, -grin, -1.17);
  g.fill();
  g.fillStyle = '#f4f0f2';
  for (let i = -3; i <= 3; i++) {
    const x = (i * grin) / 4;
    g.beginPath(); g.moveTo(x - 0.022, -1.13); g.lineTo(x, -1.05); g.lineTo(x + 0.022, -1.13); g.fill();
  }

  // Lengan panjang menyodorkan buku hitam.
  g.strokeStyle = '#d9d2d8';
  g.lineWidth = 0.075;
  for (const side of [-1, 1]) {
    g.beginPath(); g.moveTo(side * 0.75, -0.55); g.quadraticCurveTo(side * 0.95, 0.2, side * 0.4, 0.3); g.stroke();
  }
  g.save();
  g.translate(0, 0.28 + sway * 0.05);
  g.rotate(-0.08);
  g.fillStyle = '#050305';
  g.strokeStyle = '#c9a23a';
  g.lineWidth = 0.03;
  g.fillRect(-0.4, -0.3, 0.8, 0.62);
  g.strokeRect(-0.4, -0.3, 0.8, 0.62);
  g.beginPath(); g.moveTo(-0.26, -0.3); g.lineTo(-0.26, 0.32); g.stroke();
  glow(g, 0.07, 0, 0.35, '#ff2436', 0.6 * a);
  g.restore();
}

/** Light: apel merah menggelinding, hitungan mundur 40 detik, dan bayangan dewa kematian bersayap. */
function reaper({ st, from, to, t0, end, S }: Scene) {
  st.act(t0 + 120, 1200, (g, p) => {
    const x = lerp(-S, from.x + S * 0.9, ease.out(p)), y = from.y + S * 0.35 - Math.abs(Math.sin(p * 9)) * S * 0.5 * (1 - p);
    g.globalAlpha = 1 - ease.in(clamp((p - 0.85) / 0.15));
    g.translate(x, y);
    g.rotate(p * 11);
    g.fillStyle = '#d8132f';
    g.beginPath(); g.arc(-S * 0.11, 0, S * 0.22, 0, TAU); g.arc(S * 0.11, 0, S * 0.22, 0, TAU); g.fill();
    g.strokeStyle = '#4a2a10'; g.lineWidth = S * 0.05;
    g.beginPath(); g.moveTo(0, -S * 0.18); g.lineTo(S * 0.08, -S * 0.34); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath(); g.ellipse(-S * 0.14, -S * 0.08, S * 0.06, S * 0.1, 0.5, 0, TAU); g.fill();
  });
  st.act(t0 + 350, end - t0 + 250, (g, p, ms) => shinigami(g, st, to, S, p, ms));
  st.act(t0 + 350, end - t0 - 350, (g, p) => {
    g.globalAlpha = ease.pulse(p, 0.1, 0.92);
    g.font = `900 ${S * 0.85}px ui-monospace, monospace`;
    g.textAlign = 'center';
    g.lineWidth = 5; g.strokeStyle = '#14060a'; g.fillStyle = '#ff3346';
    const left = `00:${String(Math.max(0, Math.ceil(40 * (1 - p)))).padStart(2, '0')}`;
    g.strokeText(left, st.w / 2, st.h - S * 0.45);
    g.fillText(left, st.w / 2, st.h - S * 0.45);
  });
}

/** Aizen: "bunga di cermin, bulan di air" — permukaan air beriak, bulan terpantul, kelopak gugur. */
function mirrorWater({ st, from, t0, end, S }: Scene) {
  st.act(t0 + 150, end - t0 + 500, (g, p, ms) => {
    const a = ease.pulse(p, 0.15, 0.78);
    const mx = st.w / 2, my = st.h * 0.22;
    glow(g, mx, my, S * 2.2, '#dce8ff', 0.6 * a);
    g.fillStyle = `rgba(240,246,255,${0.9 * a})`;
    g.beginPath(); g.arc(mx, my, S * 0.7, 0, TAU); g.fill();
    g.globalCompositeOperation = 'lighter';
    g.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) {
      const r = ((ms / 900 + i / 9) % 1) * st.w * 0.75;
      g.strokeStyle = rgba('#9fc4ff', a * 0.7 * (1 - r / (st.w * 0.75)));
      g.beginPath(); g.ellipse(from.x, from.y + S * 0.3, r, r * 0.38, 0, 0, TAU); g.stroke();
    }
    for (let i = 0; i < 34; i++) {
      const x = ((i * 71) % 100) / 100 * st.w + Math.sin(ms / 300 + i) * S * 0.4;
      const y = (((i * 43) % 100) / 100 + ms / 2600) % 1 * st.h;
      g.fillStyle = rgba(i % 3 ? '#ffb7e4' : '#e6d8ff', a);
      g.beginPath(); g.ellipse(x, y, S * 0.13, S * 0.06, ms / 240 + i, 0, TAU); g.fill();
    }
  });
}

/** Dio: deretan pisau menggantung diam mengurung tiap lawan, dan aksara "ゴ" yang mengancam. */
function knives({ ctx, st, from, end, S }: Scene) {
  const foes = ctx.after.pieces.filter((p) => p.color !== ctx.me.color && !p.wall).map((p) => ctx.spot(p.square)).filter((p): p is Point => !!p);
  foes.forEach((foe, n) => {
    st.act(end + 250 + n * 25, 1400, (g, p) => {
      const fly = ease.out(clamp(p * 4)); // melesat lalu berhenti di udara
      g.globalAlpha = 1 - ease.in(clamp((p - 0.82) / 0.18));
      for (let i = 0; i < 3; i++) {
        const ang = -Math.PI / 2 + (i - 1) * 0.75;
        const d = S * (0.62 + 1.6 * (1 - fly));
        g.save();
        g.translate(foe.x + Math.cos(ang) * d, foe.y + Math.sin(ang) * d);
        g.rotate(ang + Math.PI);
        g.fillStyle = '#eef4ff'; g.strokeStyle = '#3a3f55'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(S * 0.3, 0); g.lineTo(0, -S * 0.07); g.lineTo(-S * 0.04, S * 0.05); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#c9a23a'; g.fillRect(-S * 0.09, -S * 0.09, S * 0.05, S * 0.18);
        g.fillStyle = '#2b1f3d'; g.fillRect(-S * 0.25, -S * 0.045, S * 0.16, S * 0.09);
        g.restore();
      }
    });
  });
  for (let i = 0; i < 6; i++) {
    st.act(end - 700 + i * 110, 1300, (g, p, ms) => {
      const side = i % 2 ? 1 : -1;
      g.globalAlpha = ease.pulse(p, 0.15, 0.75);
      g.font = `900 ${S * (0.5 + (i % 3) * 0.12)}px sans-serif`;
      g.textAlign = 'center';
      g.lineWidth = 6; g.strokeStyle = '#140826'; g.fillStyle = '#b06bff';
      const x = from.x + side * S * (1 + (i % 3) * 0.55) + Math.sin(ms / 60 + i) * 2, y = from.y - S * (i % 3) * 0.7 - p * S * 0.6;
      g.strokeText('ゴ', x, y);
      g.fillText('ゴ', x, y);
    });
  }
  // Dunia berbalik warna sesaat, lalu kelabu selama waktu berhenti.
  ctx.board.animate(
    [{ filter: 'none' }, { filter: 'invert(1) hue-rotate(180deg)', offset: 0.12 }, { filter: 'grayscale(1) contrast(1.15)', offset: 0.3 }, { filter: 'grayscale(1) contrast(1.15)', offset: 0.85 }, { filter: 'none' }],
    { duration: 1900 * SLOW, delay: (end - 120) * SLOW },
  );
}

// Sosok penuh Death Knight untuk efeknya; bidak di papan memakai avatar deathknight.jpg.
const knightArt = new Image();
knightArt.src = imageOf('deathknight-rise');

/** Ksatria bangkit dari lingkaran: muncul dari bawah, berdenyut ungu, lalu memudar. */
function risingKnight(g: CanvasRenderingContext2D, x: number, ground: number, size: number, p: number, ms: number) {
  if (!knightArt.complete || !knightArt.naturalWidth) return;
  const rise = ease.out(clamp(p * 2.2));
  g.globalAlpha = ease.pulse(p, 0.12, 0.8);
  glow(g, x, ground - size * 0.5, size * 0.75 * (1 + 0.06 * Math.sin(ms / 90)), '#8b3dff', 0.6 * g.globalAlpha);
  g.beginPath();
  g.rect(x - size, ground - size * 1.3, size * 2, size * 1.3); // yang masih di bawah tanah tersembunyi
  g.clip();
  g.shadowColor = '#b86bff';
  g.shadowBlur = 18;
  g.drawImage(knightArt, x - size / 2, ground - size * rise + Math.sin(ms / 260) * size * 0.015, size, size);
}

/** Ainz: jam kematian di belakang Raja, lalu prajurit berperisai menara dan pedang bergerigi bangkit. */
function deathKnight({ st, from, to, t0, end, S }: Scene) {
  st.act(t0 + 80, end - t0, (g, p) => {
    const a = ease.pulse(p, 0.15, 0.8);
    g.translate(from.x, from.y - S * 0.4);
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = rgba('#c9a8ff', a);
    g.lineWidth = 3;
    g.beginPath(); g.arc(0, 0, S * 1.5, 0, TAU); g.stroke();
    for (let i = 0; i < 12; i++) {
      const ang = (i * TAU) / 12 - Math.PI / 2;
      glow(g, Math.cos(ang) * S * 1.5, Math.sin(ang) * S * 1.5, S * 0.16, '#c9a8ff', i <= p * 12 ? a : a * 0.2);
    }
    const hand = p * TAU - Math.PI / 2;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(hand) * S * 1.3, Math.sin(hand) * S * 1.3); g.stroke();
  });
  st.act(end - 250, 1100, (g, p, ms) => {
    const size = S * 3.4;
    // Ditahan di dalam papan supaya tanduk dan pedangnya tidak terpotong.
    risingKnight(g, clamp(to.x, size / 2, st.w - size / 2), clamp(to.y + S * 0.7, size, st.h), size, p, ms);
  });
}

/** Gambar satu serpihan di titik (0,0) berukuran `s`. */
type Motif = (g: CanvasRenderingContext2D, s: number, i: number) => void;

function path(g: CanvasRenderingContext2D, s: number, pts: number[]) {
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g[i ? 'lineTo' : 'moveTo'](pts[i] * s, pts[i + 1] * s);
  g.closePath();
}

function glyph(g: CanvasRenderingContext2D, s: number, text: string, color: string) {
  g.fillStyle = color;
  g.font = `700 ${s * 1.7}px ui-monospace, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 0, 0);
}

const MOTIFS = {
  // burung sigil merah
  geass: (g, s) => {
    g.fillStyle = '#ff2b4e';
    g.beginPath();
    g.moveTo(0, s * 0.35);
    g.quadraticCurveTo(-s * 0.4, -s * 0.5, -s * 1.3, -s * 0.55);
    g.quadraticCurveTo(-s * 0.5, -s * 0.05, 0, -s * 0.05);
    g.quadraticCurveTo(s * 0.5, -s * 0.05, s * 1.3, -s * 0.55);
    g.quadraticCurveTo(s * 0.4, -s * 0.5, 0, s * 0.35);
    g.fill();
  },
  // lambang alkimia kecil
  alchemy: (g, s, i) => {
    g.strokeStyle = i % 2 ? '#ffd86b' : '#8ff3ff';
    g.lineWidth = Math.max(1, s * 0.14);
    g.beginPath(); g.arc(0, 0, s * 0.85, 0, TAU); g.stroke();
    path(g, s, i % 3 ? [0, -0.8, 0.7, 0.42, -0.7, 0.42] : [0, -0.8, 0.8, 0, 0, 0.8, -0.8, 0]); g.stroke();
  },
  // kartu remi
  cards: (g, s, i) => {
    g.fillStyle = '#fff6f0'; g.strokeStyle = '#8d1838'; g.lineWidth = 1;
    g.fillRect(-s * 0.65, -s * 0.95, s * 1.3, s * 1.9); g.strokeRect(-s * 0.65, -s * 0.95, s * 1.3, s * 1.9);
    glyph(g, s * 0.75, '♠♥♦♣'[i % 4], i % 2 ? '#d1163f' : '#171024');
  },
  // sobekan halaman buku cerita
  pages: (g, s) => {
    g.fillStyle = '#d9d0e6';
    path(g, s, [-0.8, -0.7, 0.55, -0.9, 0.85, 0.15, 0.4, 0.3, 0.6, 0.8, -0.7, 0.65]); g.fill();
    g.strokeStyle = 'rgba(60,30,90,0.6)'; g.lineWidth = 1;
    for (let k = -1; k < 2; k++) { g.beginPath(); g.moveTo(-s * 0.5, k * s * 0.35); g.lineTo(s * 0.35, k * s * 0.3); g.stroke(); }
  },
  // bulu hitam
  feathers: (g, s) => {
    g.fillStyle = '#0c0710'; g.strokeStyle = '#8c2438'; g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, -s * 1.4);
    g.quadraticCurveTo(s * 0.75, -s * 0.3, s * 0.1, s * 0.9);
    g.quadraticCurveTo(-s * 0.65, -s * 0.1, 0, -s * 1.4);
    g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0, -s * 1.3); g.lineTo(s * 0.12, s * 1.25); g.stroke();
  },
  // serpihan cermin
  mirror: (g, s, i) => {
    g.fillStyle = i % 2 ? 'rgba(214,232,255,0.85)' : 'rgba(190,160,255,0.7)';
    g.strokeStyle = '#ffffff'; g.lineWidth = 1;
    path(g, s, [0, -1.2, 0.55, 0.1, 0.1, 1, -0.5, 0.2]); g.fill(); g.stroke();
  },
  // roda gigi jam
  gears: (g, s) => {
    g.fillStyle = '#e5bc52';
    g.beginPath();
    for (let k = 0; k < 16; k++) {
      const a = (k * TAU) / 16, r = s * (k % 2 ? 0.95 : 0.68);
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      g.lineTo(Math.cos(a + TAU / 16) * r, Math.sin(a + TAU / 16) * r);
    }
    g.moveTo(s * 0.3, 0);
    g.arc(0, 0, s * 0.3, 0, TAU, true);
    g.fill();
  },
  // tengkorak kecil
  skulls: (g, s) => {
    g.fillStyle = '#e6ddc8';
    g.beginPath(); g.arc(0, -s * 0.2, s * 0.75, 0, TAU); g.fill();
    g.fillRect(-s * 0.4, s * 0.3, s * 0.8, s * 0.45);
    g.fillStyle = '#2a0f4a';
    for (const side of [-1, 1]) { g.beginPath(); g.arc(side * s * 0.3, -s * 0.18, s * 0.2, 0, TAU); g.fill(); }
    for (let k = -1; k < 2; k++) g.fillRect(k * s * 0.22 - s * 0.03, s * 0.45, s * 0.06, s * 0.3);
  },
  // gelembung air
  bubbles: (g, s) => {
    g.fillStyle = 'rgba(96,205,255,0.4)'; g.strokeStyle = '#d5f6ff'; g.lineWidth = 1.2;
    g.beginPath(); g.arc(0, 0, s * 0.8, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(-s * 0.28, -s * 0.28, s * 0.18, 0, TAU); g.fill();
  },
  // notasi catur
  notation: (g, s, i) => glyph(g, s * 0.65, ['Nf3', 'e4', 'Qh5', '♟', 'Rxd8', '#', 'Bb5', '♞'][i % 8], 'rgba(226,235,255,0.95)'),
} satisfies Record<string, Motif>;

function detail(motif: Motif, a: string, b: string) {
  return ({ st, from, to, t0, end, S }: Scene) => {
    // Serpihan: makin dekat makin besar, cepat, dan pekat.
    st.act(t0 + 150, end - t0 + 700, (g, p, ms) => {
      const show = ease.pulse(p, 0.18, 0.72);
      for (let i = 0; i < 27; i++) {
        const depth = i % 3;
        const x = (((i * 61.8) % 100) / 100) * st.w + Math.sin(ms / 420 + i) * S * 0.35;
        const travel = (((i * 29.3) % 100) / 100 + ms / (3400 - depth * 700)) % 1;
        const y = st.h * (1.1 - travel * 1.2);
        g.save();
        g.globalAlpha = show * (0.35 + depth * 0.3) * Math.sin(Math.PI * travel);
        g.translate(x, y);
        g.rotate(Math.sin(ms / 500 + i * 2) * 0.7);
        g.scale(1, 0.75 + 0.25 * Math.sin(ms / 260 + i)); // berbalik saat melayang
        motif(g, S * (0.1 + depth * 0.055), i);
        g.restore();
      }
    });
    // Komet melengkung dari Raja ke sasaran, tiba tepat saat jurus kena.
    const dx = to.x - from.x, dy = to.y - from.y;
    if (Math.hypot(dx, dy) > S) {
      const mx = (from.x + to.x) / 2 - dy * 0.3, my = (from.y + to.y) / 2 + dx * 0.3;
      st.act(end - 520, 700, (g, p) => {
        g.globalCompositeOperation = 'lighter';
        const head = ease.io(clamp(p / 0.74));
        const fade = 1 - ease.soft(clamp((p - 0.74) / 0.26));
        for (let k = 26; k >= 0; k--) {
          const q = head - k * 0.018;
          if (q < 0) continue;
          const u = 1 - q;
          const x = u * u * from.x + 2 * u * q * mx + q * q * to.x;
          const y = u * u * from.y + 2 * u * q * my + q * q * to.y;
          glow(g, x, y, S * 0.34 * (1 - k / 30), k % 3 ? a : b, fade * (1 - k / 28) * 0.55);
        }
      });
    }
    // Sesudah kena: sinar berputar pelan dan bara yang meredup.
    st.act(end, 950, (g, p, ms) => {
      g.globalCompositeOperation = 'lighter';
      const fade = (1 - p) ** 2;
      g.translate(to.x, to.y);
      g.rotate(ms / 1400);
      for (let i = 0; i < 12; i++) {
        const ang = (i * TAU) / 12, len = S * (1.1 + (i % 3) * 0.5) * (0.4 + 0.6 * ease.out(p));
        g.fillStyle = rgba(i % 2 ? a : b, fade * 0.3);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos(ang - 0.05) * len, Math.sin(ang - 0.05) * len);
        g.lineTo(Math.cos(ang + 0.05) * len, Math.sin(ang + 0.05) * len);
        g.fill();
      }
      for (let i = 0; i < 24; i++) {
        const ang = i * 2.39996, d = S * (0.3 + ((i * 41) % 100) / 70) * ease.out(p);
        glow(g, Math.cos(ang) * d, Math.sin(ang) * d + p * p * S * 0.6, S * 0.07, i % 2 ? a : b, fade);
      }
    });
  };
}

/** Lapisan khas per Raja: dijalankan sesudah animasi dasarnya, memakai waktu kenanya. */
function signature(base: HeroFx, ...extras: ((scene: Scene) => void)[]): HeroFx {
  return {
    ...base,
    attack(ctx, tier, evolved) {
      const end = base.attack!(ctx, tier, evolved)!; // Raja selalu punya animasi sendiri
      const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
      const to = ctx.spot(ctx.target) ?? from;
      if (from && to) for (const extra of extras) extra({ ctx, st: ctx.stage(), from, to, t0: ctx.start, end, S: from.size });
      return end;
    },
  };
}

/** Edward: kedua telapak bertepuk, lalu kilat alkimia menjalar. */
function clap({ st, from, t0, S }: Scene) {
  st.act(t0, 480, (g, p, ms) => {
    const near = ease.in(clamp(p / 0.45));
    g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
    for (const side of [-1, 1]) {
      const x = from.x + side * S * (0.12 + 1.5 * (1 - near));
      g.fillStyle = side < 0 ? '#f0c9a0' : '#aab4c4'; // tangan kanannya logam
      g.strokeStyle = '#3a2a22'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(x, from.y, S * 0.16, S * 0.34, side * -0.15, 0, TAU); g.fill(); g.stroke();
      for (let i = 0; i < 4; i++) {
        g.beginPath(); g.ellipse(x - side * S * 0.02, from.y - S * 0.34 - i * S * 0.015, S * 0.045, S * 0.17, side * (i - 1.5) * 0.1, 0, TAU); g.fill(); g.stroke();
      }
    }
    if (p < 0.45) return;
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = '#7fe8ff'; g.lineWidth = 2.5;
    for (let i = 0; i < 9; i++) {
      let x = from.x, y = from.y;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 1; k <= 4; k++) {
        const a = (i * TAU) / 9 + Math.sin(ms / 30 + i * 5 + k * 3) * 0.6;
        x += Math.cos(a) * S * 0.45 * p; y += Math.sin(a) * S * 0.45 * p;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  });
}

const kings: Record<string, HeroFx> = {
  lelouch: signature(lelouch, detail(MOTIFS.geass, '#ff2b4e', '#b64dff')),
  edward: signature(edward, clap, detail(MOTIFS.alchemy, '#4cd8ff', '#ffd86b')),
  yumeko: signature(yumeko, detail(MOTIFS.cards, '#ff2f6d', '#ffd27a')),
  johan: signature(johan, detail(MOTIFS.pages, '#8a4dff', '#ff3b6a'), darkness),
  light: signature(light, detail(MOTIFS.feathers, '#ff2a3c', '#efe7d2'), reaper),
  aizen: signature(aizen, mirrorWater, detail(MOTIFS.mirror, '#9fc4ff', '#ffb7e4')),
  dio: signature(dio, detail(MOTIFS.gears, '#ffd24a', '#b06bff'), knives),
  ainz: signature(ainz, deathKnight, detail(MOTIFS.skulls, '#8b3dff', '#4dff9e')),
  rimuru: signature(rimuru, detail(MOTIFS.bubbles, '#3fc4ff', '#d5f6ff')),
  ayanokoji: signature(ayanokoji, detail(MOTIFS.notation, '#8fa9d8', '#ffffff'))
};

// ----- Sukuna -----
// Dismantle (sayatan lurus), Cleave (jaring sayatan), Malevolent Shrine (kuil bangkit + badai sayatan 5×5).
const CURSE = '#ff1f3d';
const CURSE_DARK = '#4a0410';

/** Bilah jarum: sisinya cekung sehingga kedua ujungnya sangat lancip. */
function needle(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, half: number, color: string) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const nx = (-dy / len) * half;
  const ny = (dx / len) * half;
  const mx = x1 + dx / 2;
  const my = y1 + dy / 2;
  g.beginPath();
  g.moveTo(x1, y1);
  for (const side of [1, -1]) {
    const [ax, ay, bx, by] = side > 0 ? [x1, y1, x2, y2] : [x2, y2, x1, y1];
    const ox = nx * side;
    const oy = ny * side;
    g.bezierCurveTo(ax + (mx - ax) * 0.45, ay + (my - ay) * 0.45, mx + (ax - mx) * 0.55 + ox, my + (ay - my) * 0.55 + oy, mx + ox, my + oy);
    g.bezierCurveTo(mx + (bx - mx) * 0.55 + ox, my + (by - my) * 0.55 + oy, bx + (mx - bx) * 0.45, by + (my - by) * 0.45, bx, by);
  }
  g.fillStyle = color;
  g.fill();
}

/** Satu sayatan lancip: celah hitam bertepi merah dengan mata pisau putih. p = umur 0–1. */
function cut(g: CanvasRenderingContext2D, x: number, y: number, angle: number, length: number, width: number, p: number) {
  if (p <= 0 || p >= 1) return;
  const reach = ease.out(clamp(p * 5));
  const alpha = 1 - clamp((p - 0.45) / 0.55);
  const dx = Math.cos(angle) * length * 0.95;
  const dy = Math.sin(angle) * length * 0.95;
  const x1 = x - dx;
  const y1 = y - dy;
  const x2 = lerp(x1, x + dx, reach);
  const y2 = lerp(y1, y + dy, reach);
  const w = width * (1 - 0.55 * clamp((p - 0.3) / 0.7)); // menipis sambil memudar
  g.save();
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  needle(g, x1, y1, x2, y2, w * 0.6, '#14000a');
  needle(g, x1, y1, x2, y2, w * 0.4, CURSE);
  needle(g, x1, y1, x2, y2, w * 0.17, '#ffffff');
  g.restore();
}

/** Tengkorak sapi bertanduk (pusat di x,y; lebar kira-kira 2r). */
function oxSkull(g: CanvasRenderingContext2D, x: number, y: number, r: number, shade = '#d9d0bc') {
  g.fillStyle = shade;
  g.strokeStyle = '#1b0d0c';
  g.lineWidth = r * 0.1;
  for (const d of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + d * r * 0.4, y - r * 0.55);
    g.bezierCurveTo(x + d * r * 1.5, y - r * 0.35, x + d * r * 1.75, y - r * 1.05, x + d * r * 1.45, y - r * 1.75);
    g.bezierCurveTo(x + d * r * 1.25, y - r * 1.0, x + d * r * 1.0, y - r * 0.9, x + d * r * 0.35, y - r * 0.9);
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.beginPath();
  g.moveTo(x - r * 0.62, y - r * 0.85);
  g.quadraticCurveTo(x, y - r * 1.12, x + r * 0.62, y - r * 0.85);
  g.quadraticCurveTo(x + r * 0.72, y - r * 0.15, x + r * 0.3, y + r * 0.35);
  g.lineTo(x + r * 0.24, y + r * 0.9);
  g.quadraticCurveTo(x, y + r * 1.08, x - r * 0.24, y + r * 0.9);
  g.lineTo(x - r * 0.3, y + r * 0.35);
  g.quadraticCurveTo(x - r * 0.72, y - r * 0.15, x - r * 0.62, y - r * 0.85);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#12050a';
  g.beginPath();
  g.ellipse(x - r * 0.34, y - r * 0.3, r * 0.2, r * 0.14, 0.5, 0, TAU);
  g.ellipse(x + r * 0.34, y - r * 0.3, r * 0.2, r * 0.14, -0.5, 0, TAU);
  g.ellipse(x - r * 0.1, y + r * 0.62, r * 0.06, r * 0.17, 0.25, 0, TAU);
  g.ellipse(x + r * 0.1, y + r * 0.62, r * 0.06, r * 0.17, -0.25, 0, TAU);
  g.fill();
}

/** Kuil Kutukan: aula bermulut raksasa, atap genteng bersusun, tengkorak sapi, dan tulang rusuk. */
function malevolentShrine(g: CanvasRenderingContext2D, x: number, base: number, u: number, rise: number, alpha: number) {
  if (rise <= 0.01 || alpha <= 0.02) return;
  g.save();
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  // Genangan darah yang memantulkan cahaya.
  const pool = g.createRadialGradient(x, base, 0, x, base, u * 2.8);
  pool.addColorStop(0, 'rgba(160,0,26,0.9)');
  pool.addColorStop(1, 'rgba(50,0,10,0)');
  g.fillStyle = pool;
  g.beginPath();
  g.ellipse(x, base, u * 2.8, u * 0.6, 0, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(255,90,100,0.4)';
  g.lineWidth = 1.5;
  for (let i = 1; i <= 3; i++) {
    g.beginPath();
    g.ellipse(x, base + u * 0.08, u * (1.1 + i * 0.45), u * (0.14 + i * 0.09), 0, 0, TAU);
    g.stroke();
  }
  g.beginPath();
  g.rect(x - u * 3, base - u * 4.8, u * 6, u * 5.1);
  g.clip();
  g.translate(x, base + (1 - rise) * u * 3.8);
  g.scale(u, u);
  g.lineJoin = 'miter';
  g.lineCap = 'round';

  // Tulang rusuk raksasa mengurung kuil.
  for (const d of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const foot = d * (1.55 + i * 0.22);
      needle(g, foot, -0.1, d * (1.9 + i * 0.3), -1.5 - i * 0.1, 0.07, '#8f8574');
      needle(g, d * (1.9 + i * 0.3) - d * 0.03, -1.3 - i * 0.1, d * (1.35 + i * 0.3), -2.55 + i * 0.3, 0.085, '#cfc5b0');
    }
  }

  const poly = (pts: number[][], color: string | CanvasGradient, line = '#050204', w = 0.035) => {
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.strokeStyle = line;
    g.lineWidth = w;
    g.stroke();
  };

  // Aula kayu dengan tiang-tiang.
  poly([[-1.3, -0.55], [1.3, -0.55], [1.16, -1.85], [-1.16, -1.85]], '#261013');
  for (const px of [-1.16, -0.94, 0.94, 1.16]) poly([[px - 0.07, -0.55], [px + 0.07, -0.55], [px + 0.05, -1.82], [px - 0.05, -1.82]], '#5a1a1c');

  // Mulut raksasa: bibir, rongga, lidah, dan taring tak rata.
  const lips = (grow: number) => {
    g.beginPath();
    g.moveTo(-0.84 * grow, -1.12);
    g.bezierCurveTo(-0.62 * grow, -1.86 - grow * 0.08, 0.62 * grow, -1.86 - grow * 0.08, 0.84 * grow, -1.12);
    g.bezierCurveTo(0.62 * grow, -0.36 + grow * 0.06, -0.62 * grow, -0.36 + grow * 0.06, -0.84 * grow, -1.12);
    g.closePath();
  };
  lips(1.12);
  g.fillStyle = '#7c1424';
  g.fill();
  g.strokeStyle = '#1a0308';
  g.lineWidth = 0.05;
  g.stroke();
  lips(1);
  const maw = g.createRadialGradient(0, -1.05, 0, 0, -1.05, 0.9);
  maw.addColorStop(0, '#000000');
  maw.addColorStop(0.7, '#2a0209');
  maw.addColorStop(1, '#7a0a1c');
  g.fillStyle = maw;
  g.fill();
  g.save();
  lips(1);
  g.clip();
  g.fillStyle = '#a3243a';
  g.beginPath();
  g.ellipse(0, -0.62, 0.34, 0.2, 0, 0, TAU);
  g.fill();
  for (let i = 0; i < 13; i++) {
    const tx = -0.72 + i * 0.12;
    const curve = (tx / 0.84) ** 2;
    const top = -1.66 + curve * 0.5;
    const bottom = -0.56 - curve * 0.5;
    const big = i % 4 === 2;
    const up = (big ? 0.46 : 0.2 + (i % 3) * 0.04) * (1 - curve * 0.3);
    for (const [y0, len] of [[top - 0.04, up], [bottom + 0.04, -up * 0.75]] as const) {
      g.beginPath();
      g.moveTo(tx - 0.058, y0);
      g.quadraticCurveTo(tx - 0.01, y0 + len * 0.55, tx + 0.01, y0 + len);
      g.quadraticCurveTo(tx + 0.035, y0 + len * 0.45, tx + 0.058, y0);
      g.closePath();
      g.fillStyle = '#efe6d2';
      g.fill();
      g.strokeStyle = '#5c3d30';
      g.lineWidth = 0.012;
      g.stroke();
    }
  }
  g.restore();

  // Atap genteng melengkung dengan ujung runcing.
  const roof = (y: number, half: number, top: number, h: number) => {
    const path = () => {
      g.beginPath();
      g.moveTo(-half - 0.42, y - 0.42);
      g.quadraticCurveTo(-half * 0.82, y + 0.02, -half * 0.45, y + 0.04);
      g.quadraticCurveTo(0, y - 0.05, half * 0.45, y + 0.04);
      g.quadraticCurveTo(half * 0.82, y + 0.02, half + 0.42, y - 0.42);
      g.quadraticCurveTo(half * 0.62, y - h * 0.3, top, y - h);
      g.lineTo(-top, y - h);
      g.quadraticCurveTo(-half * 0.62, y - h * 0.3, -half - 0.42, y - 0.42);
      g.closePath();
    };
    path();
    const tile = g.createLinearGradient(0, y - h, 0, y);
    tile.addColorStop(0, '#3b3742');
    tile.addColorStop(1, '#0d0b10');
    g.fillStyle = tile;
    g.fill();
    g.save();
    path();
    g.clip();
    g.lineWidth = 0.03;
    g.strokeStyle = '#6b6574';
    for (let i = -9; i <= 9; i++) {
      g.beginPath();
      g.moveTo((i / 9) * top, y - h);
      g.quadraticCurveTo((i / 9) * half * 0.8, y - h * 0.3, (i / 9) * (half + 0.3), y + 0.06);
      g.stroke();
    }
    g.restore();
    path();
    g.strokeStyle = '#b9b2c2';
    g.lineWidth = 0.03;
    g.stroke();
    // Balok bubungan.
    poly([[-top - 0.12, y - h - 0.09], [top + 0.12, y - h - 0.09], [top + 0.04, y - h + 0.06], [-top - 0.04, y - h + 0.06]], '#57121a', '#d0243c', 0.025);
  };
  roof(-1.8, 1.55, 0.78, 0.62);
  // Deretan tengkorak di bawah lis atap.
  for (const d of [-1, 1]) for (let i = 0; i < 3; i++) oxSkull(g, d * (1.02 + i * 0.3), -1.7 - i * 0.06, 0.09);
  poly([[-0.72, -2.4], [0.72, -2.4], [0.62, -2.86], [-0.62, -2.86]], '#2b1013');
  for (const px of [-0.54, -0.36, 0.36, 0.54]) poly([[px - 0.035, -2.42], [px + 0.035, -2.42], [px + 0.03, -2.84], [px - 0.03, -2.84]], '#6d1d20');
  roof(-2.82, 1.02, 0.34, 0.82);
  // Tanduk di ujung bubungan.
  for (const d of [-1, 1]) {
    g.beginPath();
    g.moveTo(d * 0.3, -3.66);
    g.bezierCurveTo(d * 0.75, -3.7, d * 0.95, -4.05, d * 0.86, -4.5);
    g.bezierCurveTo(d * 0.68, -4.05, d * 0.5, -3.94, d * 0.16, -3.9);
    g.closePath();
    g.fillStyle = '#d9d0bc';
    g.fill();
    g.strokeStyle = '#1b0d0c';
    g.lineWidth = 0.03;
    g.stroke();
  }
  oxSkull(g, 0, -2.56, 0.27);
  oxSkull(g, 0, -3.78, 0.16);

  // Gunungan tengkorak di kaki kuil, baris belakang lebih gelap.
  for (const [row, count, half, y, r] of [[0, 9, 1.45, -0.55, 0.14], [1, 10, 1.75, -0.34, 0.15], [2, 11, 2.0, -0.1, 0.165]] as const) {
    for (let i = 0; i < count; i++) {
      const px = -half + (2 * half * i) / (count - 1) + Math.sin(i * 7.7 + row) * 0.07;
      oxSkull(g, px, y + Math.sin(i * 3.1 + row * 2) * 0.05, r, ['#8d8371', '#b4aa95', '#ddd4c0'][row]);
    }
  }
  g.restore();
}

const sukuna: HeroFx = {
  attack(ctx, tier) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const ang = Math.atan2(to.y - from.y, to.x - from.x);
    const others = ctx.victims.filter((v) => v.square !== ctx.target).map((v) => ctx.spot(v.square)).filter((v): v is Point => !!v);

    if (tier === 0) {
      // Dismantle: jentikan dua jari, sayatan meluncur beruntun, lalu sasaran tercincang.
      st.act(t0, 360, (g, p) => {
        const hand = aim(from, to, 0.34);
        glow(g, hand.x, hand.y, S * 0.7 * ease.pulse(p, 0.3, 0.6), CURSE, 0.9);
        cut(g, hand.x, hand.y, ang + Math.PI / 2, S * 1.1, S * 0.09, p);
      });
      const fly = t0 + 260;
      for (let i = 0; i < 4; i++) {
        st.act(fly + i * 75, 340, (g, p) => {
          const k = clamp(p / 0.75);
          const x = lerp(from.x, to.x, k);
          const y = lerp(from.y, to.y, k);
          // Sayatan melintang yang berlari ke sasaran, meninggalkan garis tipis di belakangnya.
          cut(g, x, y, ang + Math.PI / 2 + (i % 2 ? 0.5 : -0.5), S * 1.05, S * 0.11, 0.1 + p * 0.8);
          g.globalAlpha = 0.7 * (1 - p);
          needle(g, from.x, from.y, x, y, S * 0.035, CURSE);
        });
      }
      const end = fly + 270;
      st.freeze(end, 90);
      for (let i = 0; i < 9; i++) {
        const off = ((i % 3) - 1) * S * 0.2;
        st.act(end + i * 55, 760, (g, p) => cut(g, to.x + Math.cos(i * 4.1) * off, to.y + Math.sin(i * 4.1) * off, i * 1.93 + 0.4, S * (1.35 + (i % 3) * 0.35), S * 0.12, p));
      }
      st.act(end, 900, (g, ms) => burst(g, to.x, to.y, ms, { colors: [CURSE, CURSE_DARK, '#ffffff'], count: 30, speed: S * 1.5, life: 800, size: 2.6, seed: 41 }));
      st.act(end + 80, 1000, (g, p) => bang(g, 'DISMANTLE', to.x, to.y - S * 0.95, p, { size: S * 0.3, color: CURSE }));
      shake(ctx, 7, end);
      return end;
    }

    if (tier === 1) {
      // Cleave: Sukuna menerjang, telapaknya menyentuh, lalu jaring sayatan membelah sasaran dan sebelahnya.
      for (const [i, k] of [0.35, 0.6, 0.85].entries()) ghost(ctx, { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), size: S }, ctx.art(ctx.me), { delay: t0 + 80 + i * 45, ms: 300, tint: CURSE });
      st.act(t0, 420, (g, p) => {
        glow(g, to.x, to.y, S * 1.2 * ease.in(p), CURSE, 0.7);
        cut(g, from.x, from.y, ang + Math.PI / 2, S * 1.3, S * 0.1, p);
      });
      const end = t0 + 420;
      st.freeze(end, 110);
      const net = (c: Point, at: number, size: number) => {
        for (let dir = 0; dir < 2; dir++) {
          for (let k = -2; k <= 2; k++) {
            const a = (dir ? -1 : 1) * 0.72;
            st.act(at + dir * 120 + (k + 2) * 22, 820, (g, p) => cut(g, c.x - Math.sin(a) * k * size * 0.2, c.y + Math.cos(a) * k * size * 0.2, a, size * (1.7 - Math.abs(k) * 0.22), size * 0.085, p));
          }
        }
        st.act(at + 260, 700, (g, p) => shockRing(g, c.x, c.y, p, size * 1.2, CURSE, 4));
        st.act(at + 240, 900, (g, ms) => burst(g, c.x, c.y, ms, { colors: [CURSE, CURSE_DARK, '#ffffff'], count: 26, speed: size * 1.5, life: 800, size: 2.8, seed: 43 }));
      };
      net(to, end, S);
      for (const v of others) {
        st.act(end + 80, 320, (g, p) => cut(g, (to.x + v.x) / 2, (to.y + v.y) / 2, Math.atan2(v.y - to.y, v.x - to.x), Math.hypot(v.x - to.x, v.y - to.y), S * 0.12, p));
        net(v, end + 130, S * 0.9);
      }
      st.act(end + 150, 1000, (g, p) => bang(g, 'CLEAVE', to.x, to.y - S * 0.95, p, { size: S * 0.34, color: CURSE }));
      flash(ctx, '#ff1f3d', end, 0.25);
      shake(ctx, 9, end);
      return end;
    }

    // Malevolent Shrine: ranah terbuka, kuil bangkit di belakang Sukuna, lalu sayatan tanpa henti di 5×5.
    const shrineX = clamp(from.x, S * 2.2, st.w - S * 2.2);
    const shrineBase = clamp(from.y - S * 0.4, S * 4.55, st.h - S * 0.4);
    st.act(t0, 3000, (g, p) => {
      const on = ease.pulse(p, 0.12, 0.82);
      dim(g, st.w, st.h, '#1a0006', 0.72 * on);
      // Batas ranah 5×5 di sekitar Sukuna.
      const half = S * 2.5 * ease.out(clamp(p * 6));
      g.save();
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = `rgba(150,0,28,${0.28 * on})`;
      g.fillRect(from.x - half, from.y - half, half * 2, half * 2);
      g.strokeStyle = rgba(CURSE, on);
      g.lineWidth = 4;
      g.shadowColor = CURSE;
      g.shadowBlur = 18;
      g.strokeRect(from.x - half, from.y - half, half * 2, half * 2);
      g.restore();
    });
    st.act(t0 + 200, 2800, (g, p, ms) => {
      glow(g, shrineX, shrineBase - S * 2.2, S * 3.6, CURSE, 0.4 * ease.pulse(p, 0.15, 0.8));
      malevolentShrine(g, shrineX + Math.sin(ms / 30) * S * 0.03 * (1 - clamp(p * 3.5)), shrineBase, S, ease.out(clamp(p * 3.2)), 1 - clamp((p - 0.82) / 0.18));
    });
    st.act(t0 + 80, 900, (g, p) => bang(g, 'DOMAIN EXPANSION', st.w / 2, S * 0.6, p, { size: Math.min(S * 0.4, st.w * 0.055), color: '#ffffff' }));
    const storm = t0 + 1150;
    const rand = rng(53);
    const slashes = Array.from({ length: 80 }, (_, i) => ({ at: i * 16, x: from.x + (rand() - 0.5) * S * 5, y: from.y + (rand() - 0.5) * S * 5, a: rand() * Math.PI, len: S * (0.8 + rand() * 1.3), w: S * (0.06 + rand() * 0.07) }));
    st.act(storm, 1750, (g, _p, ms) => {
      for (const c of slashes) cut(g, c.x, c.y, c.a, c.len, c.w, (ms - c.at) / 420);
    });
    const end = storm + 520;
    st.freeze(end, 150);
    const marks: Point[] = [to, ...others];
    for (const v of marks) {
      for (const [a, delay] of [[0.78, 0], [-0.78, 90]] as const) st.act(end + delay, 1000, (g, p) => cut(g, v.x, v.y, a, S * 1.9, S * 0.24, p));
      st.act(end + 80, 800, (g, p) => shockRing(g, v.x, v.y, p, S * 1.2, CURSE, 5));
      st.act(end + 80, 1000, (g, ms) => burst(g, v.x, v.y, ms, { colors: [CURSE, CURSE_DARK, '#ffffff'], count: 24, speed: S * 1.5, life: 850, size: 2.8, seed: 47 }));
    }
    st.act(end + 100, 1300, (g, p) => bang(g, 'MALEVOLENT SHRINE', st.w / 2, clamp(from.y + S * 1.9, S, st.h - S * 0.6), p, { size: Math.min(S * 0.4, st.w * 0.055), color: CURSE }));
    flash(ctx, '#ff1f3d', end, 0.5);
    shake(ctx, 14, end);
    shake(ctx, 8, end + 450);
    return end;
  },
};

// ----- Madara -----
// Susano'o (prajurit chakra biru), Limbo (bayangan tak terlihat + pasak hitam), Tengai Shinsei (meteor).
/** Bongkahan meteor bersegi: faset batu, sisi depan membara, ekor api dan asap. `heading` = arah jatuh. */
function meteor(g: CanvasRenderingContext2D, x: number, y: number, r: number, spin: number, heading: number, ms: number) {
  g.save();
  g.translate(x, y);
  const bx = -Math.cos(heading);
  const by = -Math.sin(heading);
  const nx = -by;
  const ny = bx;
  // Asap gelap di belakang.
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 16; i++) {
    const phase = (ms / 900 + i / 16) % 1;
    const d = r * (1 + phase * 3.6);
    const side = Math.sin(i * 4.7) * r * 0.55 * (0.4 + phase);
    const pr = r * (0.3 + 0.55 * phase);
    const px = bx * d + nx * side;
    const py = by * d + ny * side;
    const smoke = g.createRadialGradient(px, py, 0, px, py, pr);
    smoke.addColorStop(0, `rgba(55,40,36,${0.75 * (1 - phase)})`);
    smoke.addColorStop(1, 'rgba(55,40,36,0)');
    g.fillStyle = smoke;
    g.beginPath();
    g.arc(px, py, pr, 0, TAU);
    g.fill();
  }
  // Selubung api berlapis dengan lidah bergoyang.
  g.globalCompositeOperation = 'lighter';
  glow(g, -bx * r * 0.3, -by * r * 0.3, r * 1.7, '#ff6a10', 0.75);
  for (const [scale, color] of [[1, 'rgba(230,60,10,0.7)'], [0.76, 'rgba(255,140,30,0.75)'], [0.5, 'rgba(255,224,130,0.8)']] as const) {
    g.beginPath();
    g.moveTo(nx * r * 1.12 * scale, ny * r * 1.12 * scale);
    const tongues = 5;
    for (let i = 0; i < tongues; i++) {
      const u = (i + 0.5) / tongues;
      const side = (1 - 2 * u) * r * 1.15 * scale;
      const len = r * scale * (2 + 1.7 * Math.sin(Math.PI * u) + 0.55 * Math.sin(ms / 75 + i * 2.4));
      const next = (1 - 2 * ((i + 1) / tongues)) * r * 1.12 * scale;
      g.quadraticCurveTo(nx * side * 1.25 + bx * len * 0.45, ny * side * 1.25 + by * len * 0.45, nx * side * 0.65 + bx * len, ny * side * 0.65 + by * len);
      g.quadraticCurveTo(nx * side * 0.6 + bx * len * 0.4, ny * side * 0.6 + by * len * 0.4, nx * next + bx * r * 0.45 * scale, ny * next + by * r * 0.45 * scale);
    }
    g.arc(0, 0, r * 1.12 * scale, Math.atan2(-ny, -nx), Math.atan2(ny, nx), true);
    g.fillStyle = color;
    g.fill();
  }
  // Bongkahan batu tak beraturan: gradasi panas di sisi depan, kawah, dan urat lava.
  g.globalCompositeOperation = 'source-over';
  const n = 15;
  const outer = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + spin;
    const rr = r * (0.92 + 0.14 * Math.sin(i * 5.7) + 0.09 * Math.sin(i * 12.9));
    return [Math.cos(a) * rr, Math.sin(a) * rr];
  });
  const rock = g.createLinearGradient(-bx * r, -by * r, bx * r, by * r);
  rock.addColorStop(0, '#e0762c');
  rock.addColorStop(0.3, '#7a4127');
  rock.addColorStop(1, '#241a18');
  g.save();
  g.beginPath();
  outer.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
  g.closePath();
  g.fillStyle = rock;
  g.fill();
  g.strokeStyle = '#140b08';
  g.lineWidth = r * 0.05;
  g.stroke();
  g.clip();
  g.rotate(spin);
  // Bidang pecah besar, tidak berpusat di tengah.
  for (const [pts, shade] of [
    [[[-1, -0.3], [-0.35, -0.55], [-0.15, -1.1], [-1, -1]], 'rgba(255,220,180,0.16)'],
    [[[0.15, 0.2], [0.75, -0.05], [1.2, 0.5], [0.45, 1.1]], 'rgba(0,0,0,0.3)'],
    [[[-0.75, 0.35], [-0.2, 0.5], [-0.05, 1.1], [-0.9, 0.9]], 'rgba(0,0,0,0.22)'],
    [[[0.2, -0.95], [0.6, -0.4], [1.1, -0.55], [0.8, -1]], 'rgba(255,220,180,0.1)'],
  ] as [number[][], string][]) {
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px * r, py * r) : g.moveTo(px * r, py * r)));
    g.closePath();
    g.fillStyle = shade;
    g.fill();
  }
  // Kawah: cekungan gelap dengan bibir terang di bawah.
  for (const [cx, cy, cr] of [[-0.4, -0.2, 0.22], [0.3, -0.45, 0.14], [0.35, 0.42, 0.18], [-0.2, 0.55, 0.1], [0.62, 0.02, 0.09]]) {
    g.fillStyle = 'rgba(15,8,6,0.55)';
    g.beginPath();
    g.ellipse(cx * r, cy * r, cr * r, cr * r * 0.8, 0.5, 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(255,190,140,0.45)';
    g.lineWidth = r * 0.028;
    g.beginPath();
    g.ellipse(cx * r, cy * r, cr * r, cr * r * 0.8, 0.5, 0.1, 2.5);
    g.stroke();
  }
  // Urat lava bercabang.
  g.globalCompositeOperation = 'lighter';
  for (const vein of [[[-0.95, 0.15], [-0.6, 0.05], [-0.35, 0.3], [0, 0.18], [0.12, 0.48]], [[-0.1, -0.9], [0.02, -0.55], [-0.12, -0.3], [0.1, -0.05], [0.45, -0.12], [0.95, -0.25]], [[0, 0.18], [0.1, -0.05]]]) {
    for (const [width, color] of [[0.09, 'rgba(255,90,10,0.45)'], [0.03, '#ffd27a']] as const) {
      g.strokeStyle = color;
      g.lineWidth = r * width;
      g.beginPath();
      vein.forEach(([px, py], i) => (i ? g.lineTo(px * r, py * r) : g.moveTo(px * r, py * r)));
      g.stroke();
    }
  }
  g.restore();
  // Tepi depan yang membara putih-jingga.
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = 'rgba(255,190,90,0.95)';
  g.lineWidth = r * 0.07;
  g.shadowColor = '#ff7a1a';
  g.shadowBlur = r * 0.35;
  g.beginPath();
  g.arc(0, 0, r * 0.98, heading - 1.15, heading + 1.15);
  g.stroke();
  g.restore();
}

/** Pecahan batu meteor: terlontar melengkung, mendarat di sekitar area, membara lalu padam. `ms` sejak tumbukan. */
function meteorShards(g: CanvasRenderingContext2D, x: number, y: number, S: number, ms: number) {
  g.save();
  g.lineJoin = 'round';
  const random = rng(83);
  const fade = 1 - clamp((ms - 1200) / 600);
  for (let i = 0; i < 34; i++) {
    const big = i < 10;
    const a = (i / 34) * TAU * 3 + random() * 0.9;
    const reach = S * (big ? 0.7 + random() * 1.1 : 1.1 + random() * 2.1);
    const size = S * (big ? 0.3 + random() * 0.24 : 0.07 + random() * 0.13);
    const height = S * (0.7 + random() * 1.7);
    const air = 420 + random() * 380;
    const spin = (random() - 0.5) * 14;
    const k = clamp(ms / air);
    const d = reach * ease.out(k);
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d * 0.62 - Math.sin(Math.PI * k) * height;
    const angle = a + spin * ease.out(k);
    const points = Array.from({ length: 6 }, (_, j) => {
      const q = angle + (j / 6) * TAU;
      const r = size * (0.55 + random() * 0.65);
      return [px + Math.cos(q) * r, py + Math.sin(q) * r];
    });
    const trace = (from = 0, to = points.length) => {
      g.beginPath();
      points.slice(from, to).forEach(([qx, qy], j) => (j ? g.lineTo(qx, qy) : g.moveTo(qx, qy)));
      g.closePath();
    };
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = fade;
    trace();
    g.fillStyle = i % 3 ? '#4a2d22' : '#6b3f28';
    g.fill();
    g.strokeStyle = '#140b08';
    g.lineWidth = Math.max(1, size * 0.12);
    g.stroke();
    trace(0, 3);
    g.fillStyle = 'rgba(255,200,150,0.22)';
    g.fill();
    // Bidang patahan yang masih membara, mendingin perlahan.
    const heat = 1 - clamp((ms - 200) / 1100);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = fade * heat;
    g.strokeStyle = '#ff8a2a';
    g.lineWidth = Math.max(1.5, size * 0.16);
    g.beginPath();
    g.moveTo(points[3][0], points[3][1]);
    g.lineTo(points[4][0], points[4][1]);
    g.lineTo(points[5][0], points[5][1]);
    g.stroke();
    if (k < 1) needle(g, px - Math.cos(a) * size * 3.5, py - Math.sin(a) * size * 2.2, px, py, size * 0.35, 'rgba(255,140,40,0.55)');
  }
  g.restore();
}

const madara: HeroFx = {
  attack(ctx, tier) {
    if (tier !== 2) return madaraBasic(ctx, tier);
    const to = ctx.spot(ctx.target);
    if (!to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = to.size;

    // Tengai Shinsei: bayangan membesar di area 3×3, meteor jatuh perlahan, lalu ledakan.
    const side = to.x < st.w / 2 ? 1 : -1;
    const sky = { x: to.x + side * S * 4.2, y: -S * 2.2 };
    const heading = Math.atan2(to.y - sky.y, to.x - sky.x);
    const fall = 1900;
    const end = t0 + fall;
    st.act(t0, 3600, (g, p) => dim(g, st.w, st.h, '#1c0a02', 0.6 * ease.pulse(p, 0.08, 0.7)));
    st.act(t0, fall, (g, p) => {
      // Bayangan dan batas area sasaran.
      const half = S * 1.5;
      g.save();
      g.globalCompositeOperation = 'source-over';
      const shade = g.createRadialGradient(to.x, to.y, 0, to.x, to.y, half * (0.4 + p));
      shade.addColorStop(0, `rgba(0,0,0,${0.85 * p})`);
      shade.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = shade;
      g.fillRect(to.x - half * 1.6, to.y - half * 1.6, half * 3.2, half * 3.2);
      g.strokeStyle = rgba('#ff8a2a', 0.5 + 0.5 * Math.sin(p * 40));
      g.lineWidth = 3;
      g.strokeRect(to.x - half, to.y - half, half * 2, half * 2);
      g.restore();
    });
    st.act(t0 + 250, fall - 250, (g, p, ms) => {
      const k = p ** 1.6;
      meteor(g, lerp(sky.x, to.x, k), lerp(sky.y, to.y - S * 0.2, k), S * lerp(1.1, 1.65, k), ms / 1400, heading, ms);
    });
    st.freeze(end, 170);
    // Meteor pecah jadi serpihan yang terpental, jatuh, lalu memudar.
    st.act(end, 1800, (g, _p, ms) => meteorShards(g, to.x, to.y, S, ms));
    st.act(end, 800, (g, p) => fireball(g, to.x, to.y, p, S * 3, '#ff7a1a', '#fff6d0'));
    for (let i = 0; i < 3; i++) st.act(end + i * 140, 1000, (g, p) => shockRing(g, to.x, to.y, p, S * (2.6 + i), i % 2 ? '#ffd27a' : '#ff8a2a', 9 - i * 2));
    st.act(end, 700, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.6, outer: S * 4.5, color: '#ffd27a', count: 60, width: 3, seed: 67 }));
    st.act(end + 60, 1700, (g, p) => {
      g.save();
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU;
        const d = S * (0.6 + 2.1 * ease.out(p)) * (0.8 + 0.3 * Math.sin(i * 4.7));
        const px = to.x + Math.cos(a) * d;
        const py = to.y + Math.sin(a) * d * 0.7 - S * p * 0.5;
        const pr = S * (0.45 + 0.6 * p) * (0.8 + 0.25 * Math.sin(i * 2.9));
        const dust = g.createRadialGradient(px, py, 0, px, py, pr);
        dust.addColorStop(0, `rgba(120,92,70,${0.85 * (1 - p)})`);
        dust.addColorStop(1, 'rgba(70,50,40,0)');
        g.fillStyle = dust;
        g.beginPath();
        g.arc(px, py, pr, 0, TAU);
        g.fill();
      }
      g.restore();
    });
    st.act(end, 1400, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 3, size: S * 0.13, count: 30, life: 1300, color: '#6b584a' }));
    st.act(end + 100, 1300, (g, p) => bang(g, 'TENGAI SHINSEI!', clamp(to.x, S * 2.4, st.w - S * 2.4), clamp(to.y - S * 1.7, S * 0.6, st.h), p, { size: S * 0.4, color: '#ff8a2a' }));
    flash(ctx, '#ffd9a0', end, 0.8);
    shake(ctx, 18, end);
    shake(ctx, 10, end + 440);
    return end;
  },
};

export const HERO_FX: Record<string, HeroFx> = { naruto, tanjiro, deku, saitama, sasuke, sukuna, madara, gojo, subaru, luffy, meliodas, anos, makima, erza, gilgamesh, ...kings };
