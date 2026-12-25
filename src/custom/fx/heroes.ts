import { ROSTER } from '../characters';
import { imageOf } from '../art';
// Animasi khas per karakter. Karakter yang belum ada di sini memakai animasi umum (fx.ts).
// Efeknya abstrak dan digambar prosedural di kanvas (cahaya, pusaran, partikel); potret tetap dari gambar roster.
import type { Piece } from '../engine';
import {
  bang, beamLine, bladeLine, burst, clamp, cloak, debris, droplets, ease, embers, fireball, flames, glow, lerp, lightPillar,
  rgba, ripple, rng, sealCircle, shockRing, smokeCloud, speedLines, spiralOrb, vortex, waveRibbon, windShuriken, SLOW, type Stage, fading,
} from './canvas';
import { anos, chain, erza, gilgamesh, luffy, madaraBasic, makima, meliodas, subaru, fist } from './queens';
import { rooks, saitamaAttack } from './rooks';
import { bishops, iceSpire } from './bishops';
import { knights } from './knights';
import { arcBlade, arcCut, circleSlash, kickLeg } from './arc';
import { evolve as evolveFx } from './evolve';
import { flash, ghost, put, shake, type FxContext, type Point } from './kit';

export interface HeroFx {
  /** Serangan roster (tier 0–2). Mengembalikan null bila tingkat itu memakai animasi umum, atau saat pukulan mendarat (ms, dihitung dari awal) untuk jadwal korban. */
  attack?(ctx: FxContext, tier: number, evolved: boolean): number | null;
  /** Gerak biasa; kembalikan true kalau animasinya khas (mis. klon). */
  move?(ctx: FxContext): boolean;
  /** Kapan hasil jurus (tembok, panggilan) boleh muncul, ms sejak efek mulai. */
  reveal?: number;
  /** Kalau diisi, bidak baru berpindah setelah efeknya selesai (ms sejak efek mulai); fungsi = beda tiap jurus. */
  moveAt?: number | ((tier: number, evolved: boolean) => number | undefined);
  /** Lompatan tinggi: bidak berangkat pada `at`, naik `up` ms ke atas tengah jalur setinggi `lift` petak, lalu jatuh `down` ms. */
  leap?: (tier: number, evolved: boolean) => { at: number; up: number; down: number; lift: number; dash?: number; bind?: number } | undefined;
  /** Lama bidak meluncur (ms) kalau jurusnya punya tarikan sendiri; kurvanya lepas cepat lalu mengerem. */
  slide?: (tier: number, evolved: boolean) => number | undefined;
  /** Jurus yang melontarkan bidak lain: pentalannya menunggu ledakan, tidak ikut jadwal gerak penyerang. */
  knockback?: (tier: number, evolved: boolean) => boolean;
  /** Jurus yang menganimasikan sendiri potret korban di petak target (animasi kalah umum dilewati). */
  takes?: (tier: number, evolved: boolean) => boolean;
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
  st.act(at, 900, fading((g, ms) => burst(g, to.x, to.y, ms, { colors: [...o.colors, '#ffffff'], count: 36, speed: R * 1.9, life: 800, size: 2.8, seed: 5 })));
  if (o.debris) st.act(at + 40, 1000, fading((g, ms) => debris(g, to.x, to.y, ms, { speed: S * 1.7, size: S * 0.06, count: 14, life: 950, color: o.colors[1] ?? '#ffffff' })));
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

/** Bijū yang chakranya bisa muncul: nama dan warnanya. */
const BIJUU = [
  { name: 'SHUKAKU!', color: '#d9a441', light: '#ffe2a0' },
  { name: 'MATATABI!', color: '#3aa0ff', light: '#c8e8ff' },
  { name: 'ISOBU!', color: '#5a9a7a', light: '#c8f0dc' },
  { name: 'SON GOKU!', color: '#d8432a', light: '#ffc0a8' },
  { name: 'KOKUO!', color: '#c9b8a0', light: '#fff6e8' },
  { name: 'SAIKEN!', color: '#8ab8e8', light: '#e8f4ff' },
  { name: 'CHOMEI!', color: '#58c060', light: '#d8ffc8' },
  { name: 'GYUKI!', color: '#8a4a9a', light: '#ecc8f4' },
  { name: 'KURAMA!', color: '#ffc61a', light: '#ffd27a' },
];

/** Jurus yang dibawa menerjang: lama mengumpulkan tenaga sebelum avatar berangkat (ms). */
const rushCharge = (tier: number, evolved: boolean) => (evolved ? [700] : [420, undefined, 760])[tier];
const RUSH_DASH = 320;

interface Rush {
  from: Point;
  to: Point;
  charge: number;
  grind: number;
  /** Ukuran bola (kelipatan petak): di tangan lalu saat menggerus. */
  r: [number, number];
  draw: Throw['draw'];
  inflowColor: string;
  /** Jubah api yang ikut menerjang. */
  cloaked: boolean;
}

/** Mengumpulkan tenaga, lalu menerjang bersama avatar (lihat moveAt/slide). Mengembalikan saat grinding selesai. */
function rush(st: Stage, t0: number, o: Rush): number {
  const S = o.from.size;
  const hand = aim(o.from, o.to, 0.34);
  const total = o.charge + RUSH_DASH + o.grind;
  // Sama dengan kurva luncur avatar di fx.ts.
  const step = (ms: number) => 1 - (1 - clamp((ms - o.charge) / RUSH_DASH)) ** 2;
  if (o.cloaked) st.act(t0, total, (g, p, ms) => cloak(g, lerp(o.from.x, o.to.x, step(ms)), lerp(o.from.y, o.to.y, step(ms)), S * 0.5, ms, [FLAME, GOLD, '#ff6a00'], ease.pulse(p, 0.1, 0.85)));
  st.act(t0, total, (g, _p, ms) => {
    const e = step(ms);
    const x = lerp(hand.x, o.to.x, e), y = lerp(hand.y, o.to.y, e);
    const gather = clamp(ms / o.charge);
    const grown = ease.out(clamp((ms - o.charge - RUSH_DASH) / o.grind));
    const r = S * lerp(o.r[0] * (0.15 + 0.85 * ease.out(gather)), o.r[1], grown);
    if (gather < 1) inflow(g, x, y, r, gather, o.inflowColor);
    o.draw(g, x, y, r, grown > 0 ? ms * 2.4 : ms);
  });
  return t0 + total;
}

const naruto: HeroFx = {
  moveAt: rushCharge,
  knockback: (tier, evolved) => tier === (evolved ? 1 : 2), // kedua Rasenshuriken
  slide: (tier, evolved) => (rushCharge(tier, evolved) === undefined ? undefined : RUSH_DASH),
  attack(ctx, tier, evolved) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const hand = aim(from, to, 0.34);

    // Jubah api oranye menyelimuti penyerang selama jurus wujud kedua.
    const cloakFor = (dur: number) => st.act(t0, dur, (g, p, ms) => cloak(g, from.x, from.y, S * 0.5, ms, [FLAME, GOLD, '#ff6a00'], ease.pulse(p, 0.15, 0.8)));

    if (!evolved && tier === 0) {
      // Bola kecil: terkumpul cepat di telapak, lalu dihantamkan sambil menerjang.
      const end = rush(st, t0, { from, to, charge: rushCharge(tier, evolved)!, grind: 260, r: [0.3, 0.42], draw: blueOrb, inflowColor: ICE, cloaked: false });
      impact(st, end, to, { colors: [BLUE, ICE], size: 0.95, freeze: 55, rings: 2 });
      return end;
    }
    if (!evolved && tier === 1) {
      // Kage Bunshin: asap yang sama di Naruto dan klonnya, supaya tidak ketahuan mana yang asli.
      const squares = [ctx.me.square, ...ctx.after.pieces.filter((x) => x.cloneOf === ctx.me.id).map((x) => x.square)];
      for (const square of squares) {
        const at = ctx.spot(square);
        if (!at) continue;
        st.act(t0, 800, (g, p) => smokeCloud(g, at.x, at.y, p, S, 4));
        st.act(t0 + 80, 600, fading((g, ms) => burst(g, at.x, at.y, ms, { colors: ['#ffffff', '#ffe9a8'], count: 16, speed: S * 0.8, life: 450, seed: 2 })));
      }
      st.named = true;
      st.act(t0 + 60, 900, (g, p) => bang(g, 'KAGE BUNSHIN!', st.w / 2, Math.max(S * 0.6, from.y - S), p, { size: S * 0.34, color: '#ffd84d' }));
      return t0 + 380;
    }
    if (!evolved) {
      // Rasenshuriken: dikumpulkan lama, dibawa menerjang, menggerus sambil membesar, lalu meledak dan melontarkan sekitarnya.
      const wind = (g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number) => windShuriken(g, x, y, r, ms, { fill: '#ffffff', edge: BLUE, spin: 2.6 });
      const end = rush(st, t0, { from, to, charge: rushCharge(tier, evolved)!, grind: 300, r: [0.62, 1.05], draw: wind, inflowColor: ICE, cloaked: false });
      st.act(end - 40, 600, (g, p) => glow(g, to.x, to.y, S * 4 * ease.out(p), '#ffffff', 0.5 * (1 - p)));
      impact(st, end, to, { colors: [ICE, BLUE, '#ffffff'], size: 2.1, freeze: 110, rings: 3, debris: true });
      flash(ctx, '#e8f8ff', end, 0.55);
      shake(ctx, 11, end);
      return end;
    }
    if (tier === 0) {
      // Ōdama Rasengan: bola raksasa dibawa menerjang.
      const end = rush(st, t0, { from, to, charge: rushCharge(tier, evolved)!, grind: 380, r: [0.62, 0.9], draw: blueOrb, inflowColor: ICE, cloaked: true });
      impact(st, end, to, { colors: [BLUE, ICE, '#ffffff'], size: 1.5, freeze: 90, rings: 3, debris: true });
      shake(ctx, 7, end);
      return end;
    }
    if (tier === 1) {
      // Rasenshuriken Bijū: chakra bijū yang muncul diacak (hanya tampilan, jadi boleh beda antar layar).
      const beast = BIJUU[Math.floor(Math.random() * BIJUU.length)]!;
      cloakFor(1700);
      st.named = true;
      st.act(t0 + 150, 1100, (g, p) => bang(g, beast.name, st.w / 2, Math.max(S * 0.6, from.y - S), p, { size: S * 0.36, color: beast.color }));
      const wind = (g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number) => windShuriken(g, x, y, r, ms, { fill: '#fff3b0', edge: beast.color, spin: 2.2 });
      const end = throwOrb(st, t0, { hand, to, r: [0.5, 0.8, 1.3], charge: 780, fly: 240, grind: 320, draw: wind, inflowColor: beast.light, trail: beast.color });
      st.act(end - 40, 700, (g, p) => glow(g, to.x, to.y, S * 5 * ease.out(p), beast.light, 0.6 * (1 - p)));
      impact(st, end, to, { colors: [beast.color, beast.light, '#ffffff'], size: 2.5, freeze: 120, rings: 4, debris: true });
      flash(ctx, beast.light, end, 0.6);
      shake(ctx, 13, end);
      return end;
    }
    // Bijūdama: bola hitam dipadatkan, lalu ditembakkan menembus barisan.
    const reach = (x: Point) => Math.hypot(x.x - from.x, x.y - from.y);
    const last = ctx.victims.map((v) => ctx.spot(v.square)).filter((x): x is Point => !!x).reduce((far, x) => (reach(x) > reach(far) ? x : far), to);
    const mouth = aim(from, to, 0.55);
    const charge = 1000;
    cloakFor(1900);
    st.act(t0 + 200, charge - 200, (g, p, ms) => {
      const r = S * 0.55 * ease.out(p);
      inflow(g, mouth.x, mouth.y, r, p, GOLD, 22, 2);
      voidOrb(g, mouth.x, mouth.y, r, ms);
    });
    const fire = t0 + charge;
    st.act(fire, 700, (g, p, ms) => {
      const ext = ease.out(clamp(p * 4));
      const fade = p < 0.45 ? 1 : 1 - (p - 0.45) / 0.55;
      beamLine(g, mouth.x, mouth.y, last.x, last.y, ext, ms, { layers: [VOID, '#ff7a3a', '#ffffff'], width: S * 0.95 * fade + 2, wobble: S * 0.08, fade });
      voidOrb(g, lerp(mouth.x, last.x, ext), lerp(mouth.y, last.y, ext), S * 0.5 * fade, ms);
    });
    const end = fire + 180;
    impact(st, end, to, { colors: [VOID, FLAME, '#ffffff'], size: 1.8, freeze: 100, rings: 3, debris: true });
    if (last !== to) impact(st, end + 120, last, { colors: [VOID, FLAME, '#ffffff'], size: 1.5, freeze: 60, rings: 2, debris: true });
    flash(ctx, '#d9b3ff', end, 0.55);
    shake(ctx, 13, end);
    return end + 120;
  },

  move(ctx) {
    // Maju dua petak sekaligus. Kepulan asap di asal, di tengah, dan di tujuan, plus bayangan klon.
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
    st.act(t + 150, 600, fading((g, ms) => burst(g, to.x, to.y, ms, { colors: ['#ffffff', '#ffe9a8'], count: 16, speed: S * 0.8, life: 450, seed: 2 })));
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
    st.act(delay + 250, 1000, fading((g, ms) => burst(g, at.x, at.y, ms, { colors: [FLAME, GOLD, '#ffffff'], count: 40, speed: S * 2.2, life: 900, seed: 6 })));
    st.freeze(delay + 250, 90);
    st.act(delay + 400, 1200, (g, p) => bang(g, 'EVOLVE!', at.x, at.y - S * 0.8, p, { size: S * 0.38, color: FLAME }));
    shake(ctx, 7, delay + 250);
  },

  defeated(ctx, _piece, at, delay) {
    // Kalah: lenyap menjadi kepulan asap.
    const st = ctx.stage();
    st.act(delay, 750, (g, p) => smokeCloud(g, at.x, at.y, p, at.size * 1.05, 6));
    st.act(delay, 700, fading((g, ms) => burst(g, at.x, at.y, ms, { colors: ['#ffffff', '#d8d8e8'], count: 14, speed: at.size * 0.9, life: 500, seed: 15 })));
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

interface SlashSpec { delay: number; angle: number; length: number; /** Geser pusat lingkaran sepanjang arah serangan (petak). */ shift?: number }

/** Roda Air: ancang-ancang lalu berguling (ms); avatar ikut lewat moveAt/slide. */
const WHEEL = { charge: 260, roll: 480 };

const tanjiro: HeroFx = {
  moveAt: (tier, evolved) => (!evolved && tier === 1 ? WHEEL.charge : undefined),
  slide: (tier, evolved) => (!evolved && tier === 1 ? WHEEL.roll : undefined),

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

    if (!evolved && tier === 1) {
      const land = ctx.spot(ctx.meAfter?.square ?? ctx.target) ?? to;
      const { charge, roll } = WHEEL;
      // Sama dengan kurva luncur avatar di fx.ts.
      const step = (ms: number) => 1 - (1 - clamp((ms - charge) / roll)) ** 2;
      const spinDir = ux < 0 ? -1 : 1;
      // Bilah air berputar dua kali mengelilingi Tanjiro selama ia berguling.
      st.act(t0, charge + roll + 160, (g, p, ms) => {
        const e = step(ms);
        const x = lerp(from.x, land.x, e), y = lerp(from.y, land.y, e);
        const spin = clamp((ms - charge * 0.5) / (roll + charge * 0.5));
        g.globalAlpha = ease.pulse(p, 0.08, 0.82);
        glow(g, x, y, S * 1.2, WATER, 0.3);
        arcBlade(g, x, y, S * 0.95, -Math.PI / 2 + spinDir * spin * TAU * 2, Math.min(TAU * 0.8, spin * TAU * 2), spinDir, [mid, main, pale]);
      });
      // Avatar ikut berputar bersama tebasannya.
      ctx.board.querySelector<HTMLElement>(`[data-square="${ctx.meAfter?.square ?? ctx.target}"] .portrait`)
        ?.animate([{ rotate: '0deg' }, { rotate: `${spinDir * 720}deg` }], { delay: (t0 + charge) * SLOW, duration: roll * SLOW, easing: 'cubic-bezier(.25,.46,.45,.94)' });
      // Kena: saat bilah melewati petak target.
      const part = clamp(Math.hypot(to.x - from.x, to.y - from.y) / (Math.hypot(land.x - from.x, land.y - from.y) || 1));
      const hit = t0 + charge + roll * (1 - Math.sqrt(1 - part * 0.95));
      // Tanpa hit-stop: kanvas melambat tapi avatar tidak, jadi tebasannya akan tertinggal.
      // Lingkaran tebasan penutup di target.
      circleSlash(st, hit - 60, to, S * 1.35, ang + Math.PI, spinDir, [mid, main, pale]);
      st.act(hit, 1000, fading((g, ms) => droplets(g, to.x, to.y, ms, { colors: [WATER, FOAM, DEEP], count: 28, speed: S * 1.9, size: S * 0.06, seed: 7 })));
      st.act(t0 + charge + roll, 800, (g, p) => ripple(g, land.x, land.y + S * 0.12, p, S * 1.4, WATER, 3));
      return hit;
    }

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
    if (fire) st.act(t0, 520, fading((g, ms) => embers(g, from.x, from.y + S * 0.3, ms, { colors: [mid, pale, main], count: 14, width: S * 0.7, rise: S * 1.1, size: S * 0.1, life: 600 })));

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
      : tier === 1 ? [{ delay: 0, angle: base, length: 2.2 }, { delay: 120, angle: base + 1.2, length: 2.8 }]
      : line
        // Rentetan tebasan cepat yang maju sepanjang garis serangan.
        ? Array.from({ length: 7 }, (_, n): SlashSpec => ({ delay: n * 70, angle: ang + Math.PI + n * 0.9, length: 1.9 + n * 0.14, shift: (n - 2) * 0.4 }))
        : [{ delay: 0, angle: base, length: 2.2 }, { delay: 110, angle: base + 2.1, length: 2.5 }, { delay: 220, angle: base + 4.2, length: 2.8 }, { delay: 360, angle: base + 1.05, length: 3.5 }];
    specs.forEach((k, n) => {
      const center = { x: to.x + ux * S * (k.shift ?? 0), y: to.y + uy * S * (k.shift ?? 0), size: S };
      circleSlash(st, slashAt + k.delay, center, S * k.length * 0.55, k.angle, n % 2 ? -1 : 1, [mid, main, pale]);
    });
    const end = slashAt + (tier === 0 ? 120 : tier === 1 ? 220 : line ? 520 : 400);
    if (line) {
      // Tiap korban kena satu lingkaran tebasan dan benturan.
      for (const victim of ctx.victims.slice(0, 2)) {
        const at = ctx.spot(victim.square);
        if (!at) continue;
        circleSlash(st, end - 160, at, S * 1.25, ang + Math.PI, 1, [mid, main, pale]);
        st.act(end - 40, 700, (g, p) => shockRing(g, at.x, at.y, p, S * 1.2, GOLD_HOT, 6));
        st.act(end - 40, 600, fading((g, ms) => burst(g, at.x, at.y, ms, { colors: [CRIMSON, GOLD_HOT, '#ffffff'], count: 22, speed: S * 1.4, life: 600, seed: 29 })));
      }
    }

    // 4. Hantaman: hit-stop, gelombang, dan garis kecepatan. Semuanya singkat supaya selesai bersama tebasannya.
    st.freeze(end, tier === 2 ? 100 : 55);
    st.act(end, 420, (g, p) => shockRing(g, to.x, to.y, p, S * (0.9 + tier * 0.5), pale, 4 + tier));
    st.act(end, 320, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.25, outer: S * (1.3 + tier * 0.5), color: pale, count: 28 + tier * 10, width: 2, seed: 41 }));
    if (fire) {
      // Api menyala bersama tebasan pertama, bukan menyusul setelah semua tebasan.
      st.act(slashAt + 40, 750, fading((g, ms) => embers(g, to.x, to.y + S * 0.2, ms, { colors: [pale, mid, main], count: 20 + tier * 8, width: S * (0.8 + tier * 0.3), rise: S * (1.1 + tier * 0.5), size: S * 0.12 })));
      st.act(slashAt + 40, 700, fading((g, ms) => flames(g, to.x, to.y + S * 0.3, ms, { colors: [pale, mid, main], width: S * (0.6 + tier * 0.3), rise: S * (0.9 + tier * 0.4), size: S * 0.14, count: 18, life: 450, alpha: 1 - ms / 700 })));
    } else {
      st.act(end, 1000, fading((g, ms) => droplets(g, to.x, to.y, ms, { colors: [WATER, FOAM, DEEP], count: 16 + tier * 10, speed: S * (1.3 + tier * 0.6), size: S * 0.055, seed: 7 })));
    }
    if (tier === 2) {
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
    st.act(delay + 250, 900, fading((g, ms) => burst(g, at.x, at.y, ms, { colors: [EMBER, FIRE2, '#ffffff'], count: 34, speed: S * 2, life: 800, seed: 9 })));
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

const DEKU = { go: 320, dash: 200, detroit: 850, usj: 1200 };

const deku: HeroFx = {
  // Full Cowl dan United States of Smash: Deku melesat bersama pukulannya; Detroit menunggu pusaran anginnya.
  moveAt: (tier, evolved) => (tier === 0 ? DEKU.go : tier === 2 ? (evolved ? DEKU.usj : DEKU.detroit) : undefined),
  slide: (tier) => (tier === 1 ? undefined : DEKU.dash),

  attack(ctx, tier, evolved) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const ang = Math.atan2(to.y - from.y, to.x - from.x);
    const ux = Math.cos(ang), uy = Math.sin(ang);
    const hand = aim(from, to, 0.35);
    const others = ctx.victims.filter((v) => v.square !== ctx.target).map((v) => ctx.spot(v.square)).filter((v): v is Point => !!v);
    const shout = (at: number, text: string, color: string) => {
      st.named = true;
      st.act(at, 950, (g, p) => bang(g, text, st.w / 2, Math.max(S * 0.6, from.y - S), p, { size: Math.min(S * 0.34, st.w / (text.length * 0.7)), color }));
    };
    /** Kilat Full Cowl menyala di tubuh selama mengumpulkan tenaga. */
    const cowl = (at: number, dur: number, size = 1) =>
      st.act(at, dur, (g, p, ms) => {
        g.globalAlpha = ease.pulse(p, 0.12, 0.8);
        glow(g, from.x, from.y, S * 1.05 * size, OFA, 0.6);
        ofaSparks(g, from.x, from.y, S * 0.85 * size, ms, OFA_MINT, 9);
        if (evolved) cloak(g, from.x, from.y, S * 0.54, ms, [OFA, OFA_MINT, OFA_GOLD], 1);
      });
    const smash = (at: number, v: Point, size: number) => {
      impact(st, at, v, { colors: [OFA, OFA_MINT, evolved ? OFA_GOLD : '#ffffff'], size, freeze: 100, rings: 3, debris: true });
      st.act(at, 700, (g, p) => ripple(g, v.x, v.y + S * 0.15, p, S * size, OFA, 4));
    };
    /** Lesatan: garis kilat bergerigi dari petak asal ke Deku yang sedang meluncur. */
    const bolt = (at: number) =>
      st.act(at, DEKU.dash + 240, (g, p, ms) => {
        const t = p * (DEKU.dash + 240);
        const head = 1 - (1 - clamp(t / DEKU.dash)) ** 2;
        const tail = clamp((t - DEKU.dash * 0.5) / (DEKU.dash + 100));
        for (const [i, side] of [-0.25, 0, 0.25].entries()) {
          lightningBolt(g, lerp(from.x, to.x, tail) - uy * side * S, lerp(from.y, to.y, tail) + ux * side * S, lerp(from.x, to.x, head) - uy * side * S, lerp(from.y, to.y, head) + ux * side * S, 1, ms + i * 90, { width: S * (side ? 0.05 : 0.11), color: side ? OFA : OFA_MINT, jag: S * 0.22, fade: 1 - p * p });
        }
      });

    if (tier === 0) {
      // Full Cowl: satu lompatan berkilat, tinju di depan.
      const go = t0 + DEKU.go, hit = go + DEKU.dash - 40;
      cowl(t0, DEKU.go + 120);
      bolt(go);
      st.act(go, DEKU.dash + 140, (g, p) => {
        const t = p * (DEKU.dash + 140);
        const k = 1 - (1 - clamp(t / DEKU.dash)) ** 2;
        const x = lerp(hand.x, to.x, k), y = lerp(hand.y, to.y, k);
        g.globalAlpha = 1 - clamp((t - DEKU.dash) / 140);
        glow(g, x, y, S * 0.55, evolved ? OFA_GOLD : OFA, 0.9);
        g.globalCompositeOperation = 'source-over';
        fist(g, x, y, S * (evolved ? 0.36 : 0.3), ang);
      });
      smash(hit, to, evolved ? 1.9 : 1.5);
      shake(ctx, evolved ? 11 : 8, hit);
      return hit;
    }
    if (!evolved && tier === 1) {
      // Delaware Smash: tenaga di ujung jari, sentil, lalu meriam udara berlapis cincin.
      const fire = t0 + 520;
      const hit = fire + 180;
      cowl(t0, 700, 0.8);
      shout(t0 + 40, 'DELAWARE SMASH!', OFA_MINT);
      st.act(t0, 520, (g, p, ms) => {
        inflow(g, hand.x, hand.y, S * 0.34, p, '#ffffff', 16, 5);
        glow(g, hand.x, hand.y, S * 0.6 * p, '#ffffff', 0.9);
        ofaSparks(g, hand.x, hand.y, S * 0.5, ms, OFA_MINT, 6);
      });
      st.act(fire, 560, (g, p) => {
        for (let k = 0; k < 6; k++) {
          const q = clamp(p * 2.4 - k * 0.14);
          if (q <= 0 || q >= 1) continue;
          g.save();
          g.translate(lerp(hand.x, to.x, q), lerp(hand.y, to.y, q));
          g.rotate(ang);
          g.globalAlpha = 1 - q * q;
          g.strokeStyle = k % 2 ? OFA_MINT : '#ffffff';
          g.lineWidth = S * 0.09 * (1 - q * 0.5);
          g.beginPath();
          g.ellipse(0, 0, S * (0.1 + q * 0.2), S * (0.3 + q * 0.6), 0, 0, TAU);
          g.stroke();
          g.restore();
        }
      });
      st.act(fire, 420, (g, p) => bladeLine(g, hand.x, hand.y, to.x, to.y, ease.out(clamp(p * 3)), 1 - p, { color: '#e8fff4', width: S * 0.5 }));
      smash(hit, to, 1.6);
      for (const [pushed] of ctx.shoved) {
        const ps = ctx.spot(pushed.square);
        if (ps) st.act(hit, 520, (g, p) => shockRing(g, ps.x, ps.y, p, S * 1.1, '#ffffff', 5));
      }
      flash(ctx, '#e8fff4', hit, 0.4);
      shake(ctx, 9, hit);
      return hit;
    }
    if (!evolved) {
      // Detroit Smash: seluruh tenaga ke satu lengan (memerah), pusaran angin, lalu hantaman tembus ke belakang.
      const go = t0 + DEKU.detroit, hit = go + DEKU.dash - 40;
      veil(st, t0, DEKU.detroit + 900, '2,24,14', 0.5);
      cowl(t0, DEKU.detroit + 100, 1.35);
      shout(t0 + 60, 'DETROIT...', OFA_MINT);
      shout(hit, 'SMASH!!', '#ffffff');
      st.act(t0 + 150, DEKU.detroit - 150, (g, p, ms) => {
        glow(g, hand.x, hand.y, S * 0.7 * p, '#ff4030', 0.9);
        g.globalCompositeOperation = 'source-over';
        fist(g, hand.x - ux * S * 0.3 * p, hand.y - uy * S * 0.3 * p, S * 0.3 * (0.7 + 0.3 * p), ang);
        ofaSparks(g, hand.x, hand.y, S * 0.55, ms, '#ff8070', 7);
      });
      bolt(go);
      smash(hit, to, 2.5);
      const back = others[0] ?? { x: to.x + ux * S, y: to.y + uy * S, size: S };
      st.act(hit, 620, (g, p, ms) => {
        const fade = 1 - ease.in(clamp((p - 0.4) / 0.6));
        beamLine(g, to.x, to.y, back.x + ux * S * 0.8, back.y + uy * S * 0.8, ease.out(clamp(p * 3.5)), ms, { layers: [OFA_DEEP, OFA_MINT, '#ffffff'], width: S * 0.9 * fade + 2, wobble: S * 0.16, fade });
      });
      st.act(hit, 900, (g, p, ms) => vortex(g, back.x, back.y + S * 0.25, p, ms, S * 0.9, S * 2.2, [OFA, OFA_MINT, OFA_DEEP], 4));
      for (const v of others) st.act(hit + 70, 600, fading((g, ms) => burst(g, v.x, v.y, ms, { colors: [OFA, '#ffffff'], count: 20, speed: S * 1.4, life: 550, seed: 14 })));
      flash(ctx, '#c8ffea', hit, 0.55);
      shake(ctx, 14, hit);
      return hit;
    }
    if (tier === 1) {
      // Blackwhip: sulur menjulur, melilit, lalu menyeret musuh ke sebelah Deku (ujungnya ikut sasaran).
      const grab = t0 + 420;
      const pulled = ctx.shoved[0] && ctx.spot(ctx.shoved[0][1]);
      cowl(t0, 900, 0.9);
      shout(t0 + 40, 'BLACKWHIP!', OFA);
      st.act(t0 + 80, grab - t0 - 80 + 520, (g, p, ms) => {
        const t = t0 + 80 + p * (grab - t0 - 80 + 520);
        const out = ease.out(clamp((t - t0 - 80) / (grab - t0 - 80)));
        const reel = ease.out(clamp((t - grab) / 320));
        const tip = pulled ? { x: lerp(to.x, pulled.x, reel), y: lerp(to.y, pulled.y, reel) } : to;
        const fade = 1 - clamp((t - grab - 340) / 180);
        for (const off of [-0.18, 0, 0.18]) blackwhip(g, from.x - uy * off * S, from.y + ux * off * S, tip.x, tip.y, Math.max(0.02, out), ms + off * 900, S * (off ? 0.09 : 0.15), 2, fade);
        if (t < grab) return;
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = fade;
        g.strokeStyle = '#08080c';
        g.lineWidth = S * 0.09;
        for (let k = 0; k < 3; k++) {
          g.beginPath();
          g.ellipse(tip.x, tip.y, S * 0.42, S * 0.2, (k - 1) * 0.55, 0, TAU);
          g.stroke();
        }
      });
      st.act(grab, 480, (g, p) => shockRing(g, to.x, to.y, p, S * 1.1, OFA, 5));
      shake(ctx, 6, grab);
      return grab;
    }
    // United States of Smash: delapan bintang pendahulu berkumpul ke tinju, lalu satu pukulan yang menggelegar.
    const go = t0 + DEKU.usj, hit = go + DEKU.dash - 40;
    veil(st, t0, DEKU.usj + 1300, '1,18,16', 0.68);
    cowl(t0, DEKU.usj + 100, 1.5);
    shout(t0 + 60, 'UNITED STATES OF...', OFA_GOLD);
    shout(hit, 'SMASH!!!', '#ffffff');
    st.act(t0, DEKU.usj, (g, p, ms) => {
      ofaStars(g, hand.x, hand.y, S * 1.9 * (1 - ease.in(p)) + S * 0.2, ms, 1, 1.2);
      lightPillar(g, from.x, from.y + S * 0.3, p, S * 0.9, S * 3.2, OFA);
      glow(g, hand.x, hand.y, S * 0.9 * p, OFA_GOLD, 1);
      g.globalCompositeOperation = 'source-over';
      fist(g, hand.x, hand.y, S * 0.4 * ease.out(p), ang);
    });
    bolt(go);
    smash(hit, to, 3);
    st.act(hit, 1100, (g, p, ms) => vortex(g, to.x, to.y + S * 0.35, p, ms, S * 1.4, S * 3.4, [OFA, OFA_MINT, OFA_GOLD], 6));
    OFA_STARS.forEach((color, i) => st.act(hit + i * 45, 700, (g, p) => shockRing(g, to.x, to.y, p, S * (1.3 + i * 0.28), color, 5)));
    st.act(hit, 950, fading((g, ms) => burst(g, to.x, to.y, ms, { colors: OFA_STARS, count: 46, speed: S * 2.5, life: 850, size: 3.4, seed: 51 })));
    for (const v of others) smash(hit + 90, v, 1.4);
    flash(ctx, '#f4ffe0', hit, 0.75);
    shake(ctx, 17, hit);
    return hit;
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
    st.act(delay + 250, 950, fading((g, ms) => burst(g, at.x, at.y, ms, { colors: [OFA, OFA_MINT, OFA_GOLD, '#ffffff'], count: 38, speed: S * 2.2, life: 850, seed: 11 })));
    st.freeze(delay + 250, 90);
    st.act(delay + 380, 1150, (g, p) => bang(g, '100%!', at.x, at.y - S * 0.8, p, { size: S * 0.38, color: OFA }));
    shake(ctx, 8, delay + 250);
  },
};

// ----- Saitama -----
// Pukulan santai (kuning-merah-putih) hingga Serious Punch yang membelah garis lurus papan.
const OPM_GOLD = '#ffd83d';
const OPM_PALE = '#fff4c2';

const saitama: HeroFx = {
  attack: saitamaAttack,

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
function sharinganEye(g: CanvasRenderingContext2D, x: number, y: number, w: number, p: number, ms: number, itachi = false) {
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
  if (morph > 0 && itachi) {
    // Kincir tiga bilah melengkung = Mangekyō Itachi.
    g.globalAlpha = alpha * morph;
    for (let k = 0; k < 3; k++) {
      g.save();
      g.rotate((k * TAU) / 3);
      g.beginPath();
      g.moveTo(0, -r * 0.2);
      g.quadraticCurveTo(r * 0.75, -r * 0.55, r * 0.93, r * 0.25);
      g.quadraticCurveTo(r * 0.45, -r * 0.08, r * 0.16, r * 0.14);
      g.closePath();
      g.fill();
      g.restore();
    }
  } else if (morph > 0) {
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
  // Garis lelah panjang di bawah sudut dalam mata, ciri Itachi.
  if (itachi) {
    g.strokeStyle = '#5a3438';
    g.lineWidth = Math.max(1.5, w * 0.014);
    g.beginPath();
    g.moveTo(x - w * 0.28, y + h * 0.55);
    g.quadraticCurveTo(x - w * 0.34, y + h * 1.0, x - w * 0.46, y + h * 1.35);
    g.stroke();
  }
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

/** Amaterasu (Sasuke, ditiru Itachi dengan matanya sendiri): mata Sharingan → Mangekyō, lalu api hitam di sasaran yang merambat ke yang ikut terbakar. */
export function amaterasu(ctx: FxContext, st: Stage, from: Point, to: Point, t0: number, S: number, itachi = false) {
    // Amaterasu: potongan mata Sharingan → Mangekyō, lalu api hitam di sasaran yang merambat ke sebelahnya.
    st.act(t0, 2400, (g, p) => dim(g, st.w, st.h, '#14010a', 0.55 * ease.pulse(p, 0.1, 0.82)));
    const eyeAt = { x: st.w / 2, y: clamp(from.y - S * 1.3, S * 1.3, st.h - S * 1.3) };
    st.act(t0, 1000, (g, p, ms) => sharinganEye(g, eyeAt.x, eyeAt.y, Math.min(st.w * 0.82, S * 4.6), p, ms, itachi));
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
    st.named = true;
    st.act(end + 40, 1100, (g, p) => bang(g, 'AMATERASU', to.x, to.y - S * 1.25, p, { size: S * 0.3, color: SHARINGAN }));
    flash(ctx, '#ff2448', end, 0.22);
    shake(ctx, 7, end);
    return end;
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
      st.named = true;
      st.act(end + 30, 950, (g, p) => bang(g, 'CHIDORI!', to.x, to.y - S * 0.9, p, { size: S * 0.34, color: CHIDORI }));
      flash(ctx, '#d8f6ff', end, 0.4);
      shake(ctx, 9, end);
      return end;
    }

    if (tier === 1) return amaterasu(ctx, st, from, to, t0, S);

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
      st.act(end + 110, 650, fading((g, ms) => burst(g, vs.x, vs.y, ms, { colors: [CHIDORI, CHIDORI_ICE, '#ffffff'], count: 22, speed: S * 1.5, life: 580, seed: 31 })));
    }
    st.named = true;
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
  // Blue: Gojo baru berpindah sesudah musuh tertelan.
  moveAt: (tier) => (tier === 0 ? 760 : undefined),
  takes: (tier) => tier === 0,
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
      // Blue (Ao): singularitas biru terbuka di depan musuh, menyeretnya masuk, baru Gojo pindah ke petak itu.
      const core = { x: to.x - ux * S, y: to.y - uy * S, size: S };
      const pullAt = t0 + 260;
      const end = pullAt + 420;
      st.act(t0, end - t0 + 80, (g, p, ms) => {
        const r = S * 0.44 * ease.pulse(p, 0.25, 0.85);
        spiralOrb(g, core.x, core.y, r, ms, { color: GOJO_BLUE, core: GOJO_CYAN, arms: 5, twist: 4.2, spin: 2.4 });
        inflow(g, core.x, core.y, S * 0.75, p, GOJO_BLUE, 22, 7);
        // Cincin gravitasi menyusut ke dalam (efek tarikan).
        for (let k = 0; k < 2; k++) {
          const kp = (p * 2 + k * 0.5) % 1;
          g.save();
          g.globalCompositeOperation = 'lighter';
          g.strokeStyle = rgba(GOJO_CYAN, 0.75 * Math.sin(Math.PI * kp) * (1 - p * 0.5));
          g.lineWidth = 3;
          g.beginPath();
          g.arc(core.x, core.y, S * (1.35 - kp * 1.05), 0, TAU);
          g.stroke();
          g.restore();
        }
      });
      // Potret musuh terseret ke inti (menggantikan animasi kalah umum, lihat `takes`).
      const victim = ctx.victims.find((v) => v.square === ctx.target);
      if (victim) {
        const el = put(ctx, 'ghost', to, 1, ctx.art(victim));
        ctx.layer.prepend(el); // di bawah kanvas, supaya bola biru menutupinya
        const move = `translate(${core.x - to.x}px, ${core.y - to.y}px)`;
        el.animate(
          [
            { transform: 'translate(0, 0) scale(1) rotate(0)', opacity: 1, offset: 0 },
            { transform: 'translate(0, 0) scale(1) rotate(0)', opacity: 1, offset: pullAt - t0 > 0 ? (pullAt - t0) / (end - t0) : 0 },
            { transform: `${move} scale(.15) rotate(320deg)`, opacity: 0, offset: 1 },
          ],
          { duration: (end - t0) * SLOW, delay: t0 * SLOW, easing: 'ease-in', fill: 'both' },
        );
      }
      impact(st, end, core, { colors: [GOJO_BLUE, GOJO_CYAN, '#ffffff'], size: 1.45, freeze: 70, rings: 3, debris: true });
      shake(ctx, 7, end);
      return end;
    }

    if (tier === 1) {
      // Red (Aka): bola merah memampat di jari lalu ditembakkan; Gojo tetap di tempat.
      st.act(t0, 460, (g, p, ms) => {
        const r = S * 0.34 * ease.out(clamp(p * 2.2));
        inflow(g, hand.x, hand.y, r, p, GOJO_ROSE, 16, 11);
        spiralOrb(g, hand.x, hand.y, r, ms, { color: GOJO_RED, core: '#ffffff', arms: 5, twist: 4.5, spin: 2.6 });
        glow(g, hand.x, hand.y, r * 2.5, GOJO_RED, 0.75 * ease.pulse(p, 0.2, 0.85));
      });
      const fire = t0 + 440;
      const flight = 340;
      st.act(fire, flight, (g, p, ms) => {
        const e = ease.in(p) * 0.6 + p * 0.4;
        const px = lerp(hand.x, to.x, e);
        const py = lerp(hand.y, to.y, e);
        const tail = Math.max(0, e - 0.35);
        beamLine(g, lerp(hand.x, to.x, tail), lerp(hand.y, to.y, tail), px, py, 1, ms, { layers: [GOJO_RED, GOJO_ROSE, '#ffffff'], width: S * 0.22, fade: 0.7 });
        spiralOrb(g, px, py, S * 0.36, ms, { color: GOJO_RED, core: '#ffffff', arms: 5, twist: 4.5, spin: 2.8 });
        glow(g, px, py, S * 0.8, GOJO_RED, 0.6);
      });
      st.act(fire, 320, (g, p) => shockRing(g, hand.x, hand.y, p, S * 0.9, GOJO_ROSE, 4));
      const end = fire + flight;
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
      st.act(end + 20, 680, fading((g, ms) => burst(g, vs.x, vs.y, ms, { colors: [GOJO_PURPLE, GOJO_VIOLET, '#ffffff'], count: 24, speed: S * 1.55, life: 600, seed: 39 })));
    }
    st.named = true;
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
    st.act(pulseAt, 1050, fading((g, ms) => burst(g, cx, cy, ms, { colors: [GEASS_RED, GEASS_VIOLET, GEASS_GOLD, '#ffffff'], count: 44, speed: boardR * 0.95, life: 900, size: 2.8, seed: 67 })));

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
    st.named = true;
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
    st.act(end, 800, fading((g, ms) => burst(g, to.x, to.y + S * 0.3, ms, { colors: [ALCH_STONE, '#d8d0c0', ALCH_CYAN], count: 34, speed: S * 1.8, life: 700, size: 3, seed: 73 })));
    st.named = true;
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
    st.act(end, 900, fading((g, ms) => burst(g, to.x, to.y, ms, { colors: [color, YUME_GOLD, YUME_CREAM, '#ffffff'], count: 40, speed: S * (good ? 2.2 : 1.5), life: 800, seed: 99 })));
    st.act(end, 500, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.2, outer: S * 2.0, color: YUME_GOLD, count: 36, width: 2.2, seed: 77 }));
    if (good) {
      st.act(end, 1100, (g, p) => lightPillar(g, to.x, to.y + S * 0.3, p, S * 0.75, S * 2.8, YUME_GOLD));
      flash(ctx, '#fff0c8', end, 0.45);
    } else if (bust) {
      st.act(end, 900, (g, p) => smokeCloud(g, from.x, from.y, p, S * 1.1, 13, '#c9b6ff'));
      flash(ctx, '#d8ccff', end, 0.3);
    }
    const label = good ? `DICE ${last}!` : bust ? 'BUST!' : `DICE ${last}`;
    st.named = true;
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
  st.act(at, 1100, fading((g, ms) => embers(g, from.x, from.y + S * 0.35, ms, { colors: [a, b], count: 18, width: S * 0.8, rise: S * 1.4, size: S * 0.09 })));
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
  st.act(at, 950, fading((g, ms) => burst(g, to.x, to.y, ms, { colors: [a, b, '#ffffff'], count: 42, speed: S * 2.3, life: 850, size: 2.8, seed: 49 })));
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
    st.named = true;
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
    st.named = true;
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
    st.named = true;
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
    st.named = true;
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
    st.named = true;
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
      st.act(end, 900, fading((g, ms) => burst(g, to.x, to.y, ms, { colors: [CURSE, CURSE_DARK, '#ffffff'], count: 30, speed: S * 1.5, life: 800, size: 2.6, seed: 41 })));
      st.named = true;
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
        st.act(at + 240, 900, fading((g, ms) => burst(g, c.x, c.y, ms, { colors: [CURSE, CURSE_DARK, '#ffffff'], count: 26, speed: size * 1.5, life: 800, size: 2.8, seed: 43 })));
      };
      net(to, end, S);
      for (const v of others) {
        st.act(end + 80, 320, (g, p) => cut(g, (to.x + v.x) / 2, (to.y + v.y) / 2, Math.atan2(v.y - to.y, v.x - to.x), Math.hypot(v.x - to.x, v.y - to.y), S * 0.12, p));
        net(v, end + 130, S * 0.9);
      }
      st.named = true;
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
    st.named = true;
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
      st.act(end + 80, 1000, fading((g, ms) => burst(g, v.x, v.y, ms, { colors: [CURSE, CURSE_DARK, '#ffffff'], count: 24, speed: S * 1.5, life: 850, size: 2.8, seed: 47 })));
    }
    st.named = true;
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
  // Limbo: Madara baru maju sesudah bayangannya selesai memukul.
  moveAt: (tier) => (tier === 0 ? 1150 : undefined),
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
    st.act(end, 1400, fading((g, ms) => debris(g, to.x, to.y, ms, { speed: S * 3, size: S * 0.13, count: 30, life: 1300, color: '#6b584a' })));
    st.named = true;
    st.act(end + 100, 1300, (g, p) => bang(g, 'TENGAI SHINSEI!', clamp(to.x, S * 2.4, st.w - S * 2.4), clamp(to.y - S * 1.7, S * 0.6, st.h), p, { size: S * 0.4, color: '#ff8a2a' }));
    flash(ctx, '#ffd9a0', end, 0.8);
    shake(ctx, 18, end);
    shake(ctx, 10, end + 440);
    return end;
  },
};

// ----- Ichigo -----
// Reiatsu Zangetsu: sabit biru-putih di wujud biasa, hitam bertepi merah untuk Bankai dan Hollow.
const GETSUGA = ['#2a6ad0', '#8fd4ff', '#ffffff'] as const;
const BLACK_GETSUGA = ['#ff2a3a', '#14060c', '#ff8a90'] as const;
type Blade = readonly [string, string, string];
const BANKAI = { charge: 600, dash: 220 };

/** Sabit Getsuga yang melesat, punggungnya menghadap `ang`. */
function crescent(g: CanvasRenderingContext2D, x: number, y: number, r: number, ang: number, colors: Blade) {
  const c = Math.cos(ang), s = Math.sin(ang);
  for (const [i, k] of [1.14, 0.96, 0.62].entries()) {
    const rr = r * k;
    g.fillStyle = colors[i]!;
    g.beginPath();
    g.arc(x - c * r * 0.5, y - s * r * 0.5, rr, ang - 1.45, ang + 1.45);
    g.quadraticCurveTo(x + c * rr * 0.55, y + s * rr * 0.55, x - c * r * 0.5 + Math.cos(ang - 1.45) * rr, y - s * r * 0.5 + Math.sin(ang - 1.45) * rr);
    g.fill();
  }
}

/** Tekanan roh yang menyala di sekeliling Ichigo selama mengumpulkan tenaga. */
function reiatsu(st: Stage, at: number, dur: number, c: Point, colors: Blade) {
  const S = c.size;
  st.act(at, dur, (g, p, ms) => {
    g.globalAlpha = ease.pulse(p, 0.15, 0.8);
    glow(g, c.x, c.y, S * 1.1, colors[0], 0.5);
    flames(g, c.x, c.y + S * 0.35, ms, { colors: [...colors], width: S * 0.9, rise: S * 1.5, size: S * 0.13, count: 22, alpha: 0.9 });
  });
}

const ichigo: HeroFx = {
  moveAt: (tier, evolved) => (!evolved && tier === 2 ? BANKAI.charge : undefined),
  slide: (tier, evolved) => (!evolved && tier === 2 ? BANKAI.dash : undefined),
  evolve: (ctx, _piece, at, delay) => evolveFx(ctx, 'ichigo', 'VASTO LORDE', '#ff7a1a', at, delay),

  attack(ctx, tier, evolved) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const ang = Math.atan2(to.y - from.y, to.x - from.x);
    const colors = evolved ? BLACK_GETSUGA : GETSUGA;
    const dist = (p: Point) => Math.hypot(p.x - from.x, p.y - from.y);
    const victims = ctx.victims.map((v) => ctx.spot(v.square)).filter((v): v is Point => !!v);
    const last = victims.reduce((far, v) => (dist(v) > dist(far) ? v : far), to);
    const shout = (at: number, text: string, color: string) => {
      st.named = true;
      st.act(at, 900, (g, p) => bang(g, text, st.w / 2, Math.max(S * 0.6, from.y - S), p, { size: S * 0.34, color }));
    };
    const impactAt = (at: number, v: Point, size: number) => {
      st.act(at, 420, (g, p) => shockRing(g, v.x, v.y, p, S * size, colors[1] === '#14060c' ? '#ff2a3a' : colors[1], 5));
      st.act(at, 320, (g, p) => speedLines(g, v.x, v.y, p, { inner: S * 0.25, outer: S * (size + 0.4), color: colors[2], count: 30, width: 2, seed: 41 }));
      st.act(at, 600, fading((g, ms) => burst(g, v.x, v.y, ms, { colors: [colors[0], colors[2]], count: 18, speed: S * 1.4, life: 550, seed: 29 })));
    };
    /** Sabit terbang dari Ichigo ke `end`; mengembalikan lama terbangnya. */
    const launch = (at: number, end: Point, size: number) => {
      const fly = 200 + (dist(end) / S) * 45;
      st.act(at, fly + 120, (g, p) => {
        const k = ease.io(clamp((p * (fly + 120)) / fly));
        g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
        for (let i = 3; i >= 0; i--) {
          const t = Math.max(0, k - i * 0.07);
          g.save();
          g.globalAlpha *= 1 - i * 0.24;
          crescent(g, lerp(from.x, end.x, t), lerp(from.y, end.y, t), S * size * (0.7 + 0.3 * k) * (1 - i * 0.08), ang, colors);
          g.restore();
        }
      });
      return fly;
    };

    if (tier === 0) {
      // Satu ayunan pedang besar (Hollow: dua ayunan menyilang).
      const hit = t0 + 220;
      circleSlash(st, hit - 120, to, S * 1.2, ang + Math.PI, 1, colors);
      if (evolved) circleSlash(st, hit, to, S * 1.35, ang, -1, colors);
      impactAt(hit, to, 1.2);
      return hit;
    }
    if (!evolved && tier === 1) {
      // Getsuga Tensho: reiatsu dikumpulkan, diayunkan, lalu sabit biru melesat menembus barisan.
      const swing = t0 + 480;
      reiatsu(st, t0, 620, from, colors);
      shout(t0, 'GETSUGA TENSHO!', colors[1]);
      circleSlash(st, swing - 160, from, S * 1.1, ang - 1.6, 1, colors);
      const fly = launch(swing, last, 1.15);
      for (const v of victims) impactAt(swing + fly * clamp(dist(v) / (dist(last) || 1)), v, 1.2);
      shake(ctx, 7, swing + fly);
      return swing + fly * clamp(dist(to) / (dist(last) || 1));
    }
    if (!evolved) {
      // Bankai: layar meredup, Ichigo lenyap jadi garis hitam, lalu semua tebasan pecah bersamaan.
      const { charge, dash } = BANKAI;
      veil(st, t0, charge + dash + 500, '8,4,12', 0.55);
      reiatsu(st, t0, charge + 60, from, BLACK_GETSUGA);
      shout(t0 + 60, 'BANKAI!', '#ff3a4a');
      // Jejak lesatan: bilah meruncing yang kepalanya menempel di Ichigo (kurva sama dengan luncur avatar) dan ekornya menyusul.
      st.act(t0 + charge, dash + 260, (g, p) => {
        const ms = p * (dash + 260);
        const head = 1 - (1 - clamp(ms / dash)) ** 2;
        const tail = ease.io(clamp((ms - 70) / (dash + 150)));
        if (head - tail < 0.01) return;
        const at = (k: number) => [lerp(from.x, to.x, k), lerp(from.y, to.y, k)] as const;
        // Digambar sendiri (bukan bladeLine yang selalu 'lighter') supaya inti hitamnya tetap tampak.
        g.globalCompositeOperation = 'source-over';
        const [x1, y1] = at(tail), [x2, y2] = at(head);
        const nx = -Math.sin(ang), ny = Math.cos(ang);
        for (const [color, width, side] of [['#ff2a3a', 0.62, 0], ['#08040c', 0.4, 0], ['#ff8a90', 0.07, 0], ['#ff2a3a', 0.07, 0.42], ['#ff2a3a', 0.07, -0.42]] as const) {
          const ox = nx * side * S, oy = ny * side * S, half = (width * S) / 2;
          // Ekor lancip, paling gemuk di dekat kepala.
          const mx = lerp(x1, x2, 0.75) + ox, my = lerp(y1, y2, 0.75) + oy;
          g.fillStyle = color;
          g.beginPath();
          g.moveTo(x1 + ox, y1 + oy);
          g.lineTo(mx + nx * half, my + ny * half);
          g.lineTo(x2 + ox, y2 + oy);
          g.lineTo(mx - nx * half, my - ny * half);
          g.fill();
        }
      });
      // Bayangan susulan di sepanjang jalur.
      for (const [i, k] of [0.15, 0.4, 0.65].entries()) ghost(ctx, { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), size: S }, ctx.art(ctx.me), { delay: t0 + charge + i * 45, ms: 300, tint: '#ff2a3a' });
      const hit = t0 + charge + dash + 120;
      victims.forEach((v, i) => {
        circleSlash(st, hit - 100 + i * 50, v, S * 1.1, ang + (i % 2 ? 1.8 : -1.8), i % 2 ? -1 : 1, BLACK_GETSUGA);
        impactAt(hit + i * 50, v, 1.3);
      });
      flash(ctx, '#ff8a90', hit, 0.35);
      shake(ctx, 11, hit);
      return hit;
    }
    if (tier === 1) {
      // Cero: bola merah dipadatkan di depan tanduk, lalu ditembakkan sebagai sinar.
      const fire = t0 + 620;
      const mouth = aim(from, to, 0.45);
      reiatsu(st, t0, 800, from, colors);
      shout(t0, 'CERO!', '#ff2a3a');
      st.act(t0 + 80, 540, (g, p, ms) => {
        const r = S * 0.42 * ease.out(p);
        inflow(g, mouth.x, mouth.y, r, p, '#ff8a80', 20, 2);
        spiralOrb(g, mouth.x, mouth.y, r, ms, { color: '#ff2a3a', core: '#ffe0d0', arms: 4, twist: 3.6, spin: 1.6 });
      });
      st.act(fire, 560, (g, p, ms) => {
        const fade = p < 0.45 ? 1 : 1 - (p - 0.45) / 0.55;
        beamLine(g, mouth.x, mouth.y, last.x, last.y, ease.out(clamp(p * 4)), ms, { layers: ['#c00020', '#ff5a3a', '#ffe0d0'], width: S * 0.85 * fade + 2, wobble: S * 0.06, fade });
      });
      for (const v of victims) impactAt(fire + 120, v, 1.3);
      flash(ctx, '#ff8a80', fire + 100, 0.5);
      shake(ctx, 10, fire + 100);
      return fire + 140;
    }
    // Getsuga Hitam: sabit raksasa melesat lalu meledak di area 3x3.
    const swing = t0 + 720;
    veil(st, t0, 1700, '10,0,6', 0.6);
    reiatsu(st, t0, 860, from, colors);
    shout(t0 + 60, 'KUROI GETSUGA!', '#ff2a3a');
    circleSlash(st, swing - 200, from, S * 1.35, ang - 1.6, 1, colors);
    const hit = swing + launch(swing, to, 1.7);
    st.act(hit, 620, (g, p) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.5) / 0.5));
      const r = S * 1.6 * ease.out(clamp(p * 2.2));
      const dome = g.createRadialGradient(to.x, to.y, 0, to.x, to.y, r + 1);
      dome.addColorStop(0, '#08040c');
      dome.addColorStop(0.7, 'rgba(20,6,12,0.9)');
      dome.addColorStop(0.86, '#ff2a3a');
      dome.addColorStop(1, 'rgba(255,42,58,0)');
      g.fillStyle = dome;
      g.beginPath();
      g.arc(to.x, to.y, r + 1, 0, TAU);
      g.fill();
    });
    for (const v of victims) circleSlash(st, hit + 60, v, S * 0.8, ang + 1, -1, colors);
    st.freeze(hit, 110);
    impactAt(hit, to, 2.1);
    flash(ctx, '#ff5a6a', hit, 0.55);
    shake(ctx, 13, hit);
    return hit;
  },
};

// ----- Gohan -----
// Ki emas untuk wujud biasa, biru untuk Kamehameha, ungu-merah untuk Beast.
const KI = ['#d88a00', '#ffe066', '#ffffff'] as const;
const KAME = ['#2a7aff', '#8fd4ff', '#ffffff'] as const;
const BEAST = ['#6a10c0', '#c86aff', '#ffffff'] as const;

/** Roh Goku: siluet emas tembus pandang (rambut jabrik, bahu, kedua tangan terulur), kaki memudar jadi nyala. */
function spiritGoku(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number) {
  if (r <= 1) return;
  g.save();
  g.translate(x, y);
  g.scale(r, r);
  glow(g, 0, -0.3, 1.7, '#ffb030', 0.6);
  const body = g.createLinearGradient(0, -1.5, 0, 1.1);
  body.addColorStop(0, '#fff6c8');
  body.addColorStop(0.55, '#ffc040');
  body.addColorStop(1, 'rgba(255,140,20,0)');
  g.fillStyle = body;
  g.strokeStyle = '#fff2b0';
  g.lineWidth = 0.035;
  g.lineJoin = 'round';
  g.shadowColor = '#ffb030';
  g.shadowBlur = r * 0.35;
  const shape = (pts: number[]) => {
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
    g.closePath();
    g.fill();
    g.stroke();
  };
  const flick = Math.sin(ms / 90) * 0.04;
  // Rambut jabrik.
  shape([-0.34, -0.72, -0.78, -0.98 + flick, -0.42, -1.04, -0.66, -1.5 - flick, -0.2, -1.22, -0.1, -1.66 + flick, 0.16, -1.24, 0.52, -1.52 - flick, 0.42, -1.08, 0.82, -1.04 + flick, 0.44, -0.84, 0.34, -0.7, 0.2, -0.98, 0.02, -0.82, -0.14, -1.0]);
  // Kepala, lalu badan dengan bahu lebar.
  shape([-0.33, -0.82, 0.33, -0.82, 0.3, -0.45, 0, -0.24, -0.3, -0.45]);
  shape([-0.2, -0.3, 0.2, -0.3, 0.92, -0.04, 0.6, 0.34, 0.42, 1.1, -0.42, 1.1, -0.6, 0.34, -0.92, -0.04]);
  // Kedua lengan bertemu di depan dada.
  for (const m of [-1, 1]) shape([m * 0.92, -0.04, m * 0.74, 0.5, m * 0.1, 0.56, m * 0.14, 0.3, m * 0.5, 0.24, m * 0.56, 0.02]);
  g.restore();
}

const PUNCH = { go: 320, dash: 200 };

const gohan: HeroFx = {
  // Pukulan: Gohan melesat bersama tinjunya.
  moveAt: (tier) => (tier === 0 ? PUNCH.go : undefined),
  slide: (tier) => (tier === 0 ? PUNCH.dash : undefined),
  knockback: (tier, evolved) => !evolved && tier === 1, // Masenko: yang di belakang terlontar saat sinarnya kena
  evolve: (ctx, _piece, at, delay) => evolveFx(ctx, 'gohan', 'GOHAN BEAST', '#c86aff', at, delay),

  attack(ctx, tier, evolved) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const ang = Math.atan2(to.y - from.y, to.x - from.x);
    const dist = (p: Point) => Math.hypot(p.x - from.x, p.y - from.y);
    const victims = ctx.victims.map((v) => ctx.spot(v.square)).filter((v): v is Point => !!v);
    const last = victims.reduce((far, v) => (dist(v) > dist(far) ? v : far), to);
    const aura = evolved ? BEAST : KI;
    const shout = (at: number, text: string, color: string) => {
      st.named = true;
      st.act(at, 1000, (g, p) => bang(g, text, st.w / 2, Math.max(S * 0.6, from.y - S), p, { size: S * 0.34, color }));
    };
    const impactAt = (at: number, v: Point, colors: readonly string[], size: number) => {
      st.act(at, 420, (g, p) => shockRing(g, v.x, v.y, p, S * size, colors[1]!, 6));
      st.act(at, 320, (g, p) => speedLines(g, v.x, v.y, p, { inner: S * 0.25, outer: S * (size + 0.5), color: colors[2]!, count: 32, width: 2, seed: 53 }));
      st.act(at, 650, fading((g, ms) => burst(g, v.x, v.y, ms, { colors: [...colors], count: 22, speed: S * 1.5, life: 600, seed: 61 })));
    };
    /** Aura ki menyala di sekeliling Gohan selama mengumpulkan tenaga. */
    const charge = (at: number, dur: number, colors: readonly string[], size = 1) =>
      st.act(at, dur, (g, p, ms) => {
        g.globalAlpha = ease.pulse(p, 0.15, 0.8);
        glow(g, from.x, from.y, S * 1.1 * size, colors[0]!, 0.55);
        flames(g, from.x, from.y + S * 0.4, ms, { colors: [...colors], width: S * 0.95 * size, rise: S * 1.6 * size, size: S * 0.13, count: 24, alpha: 0.9 });
      });
    /** Bola tenaga yang dipadatkan di `c`. */
    const orb = (at: number, dur: number, c: { x: number; y: number }, radius: number, colors: readonly string[]) =>
      st.act(at, dur, (g, p, ms) => {
        const r = radius * ease.out(p);
        inflow(g, c.x, c.y, r, p, colors[1]!, 22, 3);
        spiralOrb(g, c.x, c.y, r, ms, { color: colors[0]!, core: colors[2]!, arms: 5, twist: 4, spin: 3 });
      });
    const beam = (at: number, a: { x: number; y: number }, b: { x: number; y: number }, colors: Blade, width: number) =>
      st.act(at, 620, (g, p, ms) => {
        const fade = p < 0.45 ? 1 : 1 - (p - 0.45) / 0.55;
        beamLine(g, a.x, a.y, b.x, b.y, ease.out(clamp(p * 4)), ms, { layers: [...colors], width: width * fade + 2, wobble: S * 0.07, fade });
      });

    if (tier === 0) {
      // Tinju raksasa berlapis ki melesat bersama Gohan, menghantam, lalu disusul pukulan bertubi.
      const go = t0 + PUNCH.go, hit = go + PUNCH.dash - 40;
      const size = evolved ? 0.38 : 0.32;
      charge(t0, PUNCH.go + 160, aura, 1.2);
      st.act(t0 + 80, PUNCH.go + PUNCH.dash + 100, (g, p, ms) => {
        const t = ms + 80;
        const pull = ease.out(clamp((t - 80) / (PUNCH.go - 80))), jab = 1 - (1 - clamp((t - PUNCH.go) / PUNCH.dash)) ** 2;
        const back = { x: from.x - Math.cos(ang) * S * 0.35 * pull, y: from.y - Math.sin(ang) * S * 0.35 * pull };
        const x = lerp(back.x, to.x, jab), y = lerp(back.y, to.y, jab);
        g.globalAlpha = 1 - clamp((t - PUNCH.go - PUNCH.dash - 40) / 140);
        if (jab > 0) bladeLine(g, back.x, back.y, x, y, 1, 0.9 * g.globalAlpha, { color: aura[1], width: S * 0.45 });
        glow(g, x, y, S * 0.55, aura[1], 0.9);
        g.globalCompositeOperation = 'source-over';
        fist(g, x, y, S * size * (0.6 + 0.4 * pull), ang);
      });
      for (let i = 0; i < (evolved ? 6 : 4); i++) {
        const c = { x: to.x + Math.cos(i * 2.4) * S * 0.45, y: to.y + Math.sin(i * 2.4) * S * 0.45 };
        st.act(hit + 50 + i * 60, 260, (g, p) => {
          g.globalAlpha = 1 - ease.in(p);
          glow(g, c.x, c.y, S * 0.8 * ease.out(p), aura[1], 1);
          shockRing(g, c.x, c.y, p, S * 0.9, aura[2], 5);
        });
      }
      st.freeze(hit, 110);
      impactAt(hit, to, aura, evolved ? 2 : 1.6);
      flash(ctx, evolved ? '#e0b8ff' : '#fff3b0', hit, 0.4);
      shake(ctx, evolved ? 13 : 10, hit);
      return hit;
    }
    if (!evolved && tier === 1) {
      // Masenko: kedua tangan di atas dahi, lalu gelombang kuning dihempaskan.
      const fire = t0 + 620;
      const hands = { x: from.x, y: from.y - S * 0.7 };
      charge(t0, 760, KI);
      orb(t0 + 80, 540, hands, S * 0.34, KI);
      shout(t0, 'MASENKO!', KI[1]);
      beam(fire, hands, to, KI, S * 0.7);
      impactAt(fire + 130, to, KI, 1.4);
      flash(ctx, '#fff3b0', fire + 110, 0.45);
      shake(ctx, 9, fire + 130);
      return fire + 130;
    }
    if (!evolved) {
      // Kamehameha Ayah-Anak: roh Goku bangkit di belakang Gohan, lalu sinar biru raksasa.
      const fire = t0 + 1150;
      const hands = aim(from, to, 0.45);
      veil(st, t0, 2200, '4,10,30', 0.55);
      charge(t0, 1300, KAME, 1.25);
      st.act(t0 + 150, 1700, (g, p) => {
        const rise = ease.back(clamp(p * 3.2));
        g.globalAlpha = 0.8 * ease.pulse(p, 0.15, 0.8);
        g.globalCompositeOperation = 'source-over';
        spiritGoku(g, from.x, from.y - S * 0.85 * rise, S * 1.15 * rise, p * 1700);
      });
      orb(t0 + 300, 850, hands, S * 0.5, KAME);
      shout(t0 + 100, 'KA... ME... HA... ME...', KAME[1]);
      shout(fire, 'HAAA!', '#ffffff');
      beam(fire, hands, last, KAME, S * 1.35);
      st.freeze(fire + 160, 150);
      for (const v of victims) impactAt(fire + 160, v, KAME, 1.6);
      flash(ctx, '#dff4ff', fire + 120, 0.65);
      shake(ctx, 14, fire + 140);
      return fire + 160;
    }
    if (tier === 1) {
      // Makankosappo: jari di dahi, lalu bor sinar berpilin menembus sampai tepi papan.
      const fire = t0 + 700;
      const brow = { x: from.x + Math.cos(ang) * S * 0.3, y: from.y - S * 0.3 };
      const reach = dist(last) + S * 1.2;
      const tip = { x: from.x + Math.cos(ang) * reach, y: from.y + Math.sin(ang) * reach };
      charge(t0, 840, BEAST);
      orb(t0 + 100, 600, brow, S * 0.2, KI);
      shout(t0, 'MAKANKOSAPPO!', BEAST[1]);
      beam(fire, brow, tip, ['#7a1ad8', '#ffd23a', '#ffffff'], S * 0.28);
      st.act(fire, 640, (g, p, ms) => {
        const grow = ease.out(clamp(p * 4));
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1 - ease.in(clamp((p - 0.55) / 0.45));
        g.lineWidth = S * 0.085;
        for (const [color, phase] of [['#c86aff', 0], ['#ffd23a', Math.PI]] as const) {
          g.strokeStyle = color;
          g.beginPath();
          for (let i = 0; i <= 80; i++) {
            const k = (i / 80) * grow, off = Math.sin(k * 42 - ms / 25 + phase) * S * 0.3;
            g.lineTo(lerp(brow.x, tip.x, k) - Math.sin(ang) * off, lerp(brow.y, tip.y, k) + Math.cos(ang) * off);
          }
          g.stroke();
        }
      });
      for (const v of victims) impactAt(fire + 130, v, BEAST, 1.2);
      st.freeze(fire + 130, 110);
      shake(ctx, 10, fire + 130);
      return fire + 130;
    }
    // Beast Cannon: bola ungu raksasa dilempar, lalu meledak jadi kubah di 3x3.
    const throwAt = t0 + 950;
    const hit = throwAt + 240 + (dist(to) / S) * 40;
    const above = { x: from.x, y: Math.max(S * 0.9, from.y - S * 1.4) };
    veil(st, t0, 2300, '18,0,30', 0.62);
    charge(t0, 1150, BEAST, 1.5);
    shout(t0 + 80, 'BEAST CANNON!', BEAST[1]);
    orb(t0 + 150, 800, above, S * 0.85, BEAST);
    st.act(throwAt, hit - throwAt, (g, p, ms) => {
      const k = ease.in(p);
      spiralOrb(g, lerp(above.x, to.x, k), lerp(above.y, to.y, k), S * (0.85 - 0.25 * k), ms, { color: BEAST[0], core: BEAST[2], arms: 6, twist: 5, spin: 4 });
    });
    st.act(hit, 800, (g, p) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.55) / 0.45));
      const r = S * 1.75 * ease.out(clamp(p * 2.2));
      const dome = g.createRadialGradient(to.x, to.y, 0, to.x, to.y, r + 1);
      dome.addColorStop(0, '#ffffff');
      dome.addColorStop(0.45, '#c86aff');
      dome.addColorStop(0.85, 'rgba(106,16,192,0.9)');
      dome.addColorStop(1, 'rgba(106,16,192,0)');
      g.fillStyle = dome;
      g.beginPath();
      g.arc(to.x, to.y, r + 1, 0, TAU);
      g.fill();
    });
    st.act(hit, 1000, fading((g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.4, size: S * 0.11, count: 22, life: 900, color: '#3a2450' })));
    st.freeze(hit, 140);
    impactAt(hit, to, BEAST, 2.3);
    flash(ctx, '#e0b8ff', hit, 0.65);
    shake(ctx, 16, hit);
    return hit;
  },
};

// ----- Gon -----
// Nen Gon: jingga untuk Batu dan Gunting, emas untuk Kertas; wujud dewasa berselimut aura hijau pekat.
const ROCK = ['#d85a00', '#ffb02e', '#fff3c0'] as const;
const PAPER = ['#c89000', '#ffd23a', '#fffbe0'] as const;
const VOW = ['#062a10', '#2fbf4a', '#d8ffd0'] as const;
const GON = { cast: 420, dash: 200, rock: 900, giant: 1150 };

const gon: HeroFx = {
  moveAt: (tier, evolved) => (tier === 2 ? (evolved ? GON.giant : GON.rock) : tier === 1 && evolved ? undefined : GON.cast),
  slide: (tier, evolved) => (tier === 1 && evolved ? undefined : GON.dash),
  knockback: (tier, evolved) => !evolved && tier === 2,
  evolve: (ctx, _piece, at, delay) => evolveFx(ctx, 'gon', 'NEN VOW', '#2fbf4a', at, delay),

  attack(ctx, tier, evolved) {
    const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
    const to = ctx.spot(ctx.target);
    if (!from || !to) return ctx.start + 200;
    const st = ctx.stage();
    const t0 = ctx.start;
    const S = from.size;
    const ang = Math.atan2(to.y - from.y, to.x - from.x);
    const hand = aim(from, to, 0.35);
    const dist = (p: Point) => Math.hypot(p.x - from.x, p.y - from.y);
    const victims = ctx.victims.map((v) => ctx.spot(v.square)).filter((v): v is Point => !!v);
    const last = victims.reduce((far, v) => (dist(v) > dist(far) ? v : far), to);
    const shout = (at: number, text: string, color: string) => {
      st.named = true;
      st.act(at, 900, (g, p) => bang(g, text, st.w / 2, Math.max(S * 0.6, from.y - S), p, { size: Math.min(S * 0.34, st.w / (text.length * 0.7)), color }));
    };
    const nen = (at: number, dur: number, colors: readonly string[], size = 1) =>
      st.act(at, dur, (g, p, ms) => {
        g.globalAlpha = ease.pulse(p, 0.12, 0.82);
        glow(g, from.x, from.y, S * 1.05 * size, colors[0]!, 0.7);
        flames(g, from.x, from.y + S * 0.4, ms, { colors: [...colors], width: S * 0.9 * size, rise: S * 1.5 * size, size: S * 0.12, count: 24, alpha: 0.9 });
      });
    const smash = (at: number, v: Point, colors: readonly string[], size: number) => {
      st.act(at, 450, (g, p) => shockRing(g, v.x, v.y, p, S * size, colors[1]!, 7));
      st.act(at, 320, (g, p) => speedLines(g, v.x, v.y, p, { inner: S * 0.25, outer: S * (size + 0.5), color: colors[2]!, count: 32, width: 2.2, seed: 67 }));
      st.act(at, 650, fading((g, ms) => burst(g, v.x, v.y, ms, { colors: [...colors], count: 22, speed: S * 1.5, life: 600, seed: 71 })));
    };
    /** Tinju berlapis nen yang melesat bersama Gon. */
    const punch = (at: number, colors: readonly string[], size: number) =>
      st.act(at, GON.dash + 140, (g, p) => {
        const t = p * (GON.dash + 140);
        const k = 1 - (1 - clamp(t / GON.dash)) ** 2;
        const x = lerp(hand.x, to.x, k), y = lerp(hand.y, to.y, k);
        g.globalAlpha = 1 - clamp((t - GON.dash) / 140);
        bladeLine(g, hand.x, hand.y, x, y, 1, 0.9 * g.globalAlpha, { color: colors[1]!, width: S * size * 1.3 });
        glow(g, x, y, S * size * 1.8, colors[1]!, 0.9);
        g.globalCompositeOperation = 'source-over';
        fist(g, x, y, S * size, ang);
      });

    if (!evolved && tier === 0) {
      // Fishing Rod: kail dilempar melengkung, menyambar, lalu Gon menarik dirinya ke sana.
      const hit = t0 + GON.cast + GON.dash - 40;
      st.act(t0, GON.cast + GON.dash + 80, (g, p) => {
        const t = p * (GON.cast + GON.dash + 80);
        const cast = ease.out(clamp((t - 120) / 280));
        const swing = -1.9 + 1.5 * ease.back(clamp(t / 260));
        const x = lerp(from.x, to.x, clamp((t - GON.cast) / GON.dash) * 0.8);
        const y = lerp(from.y, to.y, clamp((t - GON.cast) / GON.dash) * 0.8);
        const tip = { x: x + Math.cos(ang + swing * 0.5) * S * 0.9, y: y + Math.sin(ang + swing * 0.5) * S * 0.9 };
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1 - clamp((t - GON.cast - GON.dash + 40) / 120);
        g.lineCap = 'round';
        g.strokeStyle = '#8a5a2a';
        g.lineWidth = S * 0.08;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(tip.x, tip.y);
        g.stroke();
        if (cast <= 0) return;
        const hx = lerp(tip.x, to.x, cast), hy = lerp(tip.y, to.y, cast) - Math.sin(cast * Math.PI) * S * 1.1;
        g.strokeStyle = '#f4f8ff';
        g.lineWidth = Math.max(1, S * 0.022);
        g.beginPath();
        g.moveTo(tip.x, tip.y);
        g.quadraticCurveTo((tip.x + hx) / 2, (tip.y + hy) / 2 - S * 0.5 * (1 - cast), hx, hy);
        g.stroke();
        g.fillStyle = '#e83a2a';
        g.beginPath();
        g.arc(hx, hy, S * 0.1, 0, TAU);
        g.fill();
      });
      smash(hit, to, ROCK, 1.1);
      shake(ctx, 6, hit);
      return hit;
    }
    if (!evolved && tier === 1) {
      // Gunting: Gon menerjang dengan bilah nen di tangannya, satu tebasan jingga menembus sampai belakang sasaran.
      const go = t0 + GON.cast, hit = go + GON.dash - 40;
      const mid = { x: (to.x + last.x) / 2, y: (to.y + last.y) / 2, size: S };
      nen(t0, GON.cast + 100, ROCK, 1.1);
      shout(t0 + 20, 'JAN KEN... CHI!', ROCK[1]);
      // Tanpa senjata: hanya pendar nen di tangan yang ikut menerjang, tebasannya muncul saat sampai.
      st.act(t0 + 120, GON.cast + GON.dash - 60, (g, p) => {
        const t = 120 + p * (GON.cast + GON.dash - 60);
        const k = 1 - (1 - clamp((t - GON.cast) / GON.dash)) ** 2;
        glow(g, lerp(from.x, to.x, k) + Math.cos(ang) * S * 0.35, lerp(from.y, to.y, k) + Math.sin(ang) * S * 0.35, S * 0.55 * ease.out(clamp(p * 2)), ROCK[1], 0.85);
      });
      arcCut(st, hit - 70, mid, ang + Math.PI, Math.hypot(last.x - to.x, last.y - to.y) + S * 2.4, ROCK[1]);
      for (const v of victims) smash(hit, v, ROCK, 1.2);
      st.freeze(hit, 90);
      flash(ctx, ROCK[2], hit, 0.3);
      shake(ctx, 10, hit);
      return hit;
    }
    if (!evolved) {
      // Batu: "Saisho wa gu" — nen dipadatkan di tinju, lalu satu pukulan yang menghempas sekitarnya.
      const go = t0 + GON.rock, hit = go + GON.dash - 40;
      veil(st, t0, GON.rock + 900, '24,12,0', 0.5);
      nen(t0, GON.rock + 100, ROCK, 1.35);
      shout(t0 + 40, 'SAISHO WA GU...', ROCK[1]);
      shout(t0 + 560, 'JAN KEN... GU!', ROCK[2]);
      st.act(t0 + 100, GON.rock - 100, (g, p, ms) => {
        const r = S * 0.45 * ease.out(p);
        inflow(g, hand.x, hand.y, r, p, ROCK[1], 24, 9);
        spiralOrb(g, hand.x, hand.y, r, ms, { color: ROCK[1], core: ROCK[2], arms: 4, twist: 3, spin: 3 });
        g.globalCompositeOperation = 'source-over';
        fist(g, hand.x, hand.y, S * 0.26, ang);
      });
      punch(go, ROCK, 0.36);
      st.freeze(hit, 140);
      smash(hit, to, ROCK, 2.2);
      st.act(hit, 900, fading((g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.2, size: S * 0.11, count: 20, life: 850, color: '#6a4a2a' })));
      for (const [pushed] of ctx.shoved) {
        const ps = ctx.spot(pushed.square);
        if (ps) st.act(hit, 520, (g, p) => shockRing(g, ps.x, ps.y, p, S * 1.1, ROCK[2], 5));
      }
      flash(ctx, ROCK[2], hit, 0.5);
      shake(ctx, 14, hit);
      return hit;
    }
    if (tier === 0) {
      // Nen Strike: tinju beraura hijau pekat.
      const go = t0 + GON.cast, hit = go + GON.dash - 40;
      nen(t0, GON.cast + 160, VOW, 1.3);
      punch(go, VOW, 0.38);
      st.freeze(hit, 100);
      smash(hit, to, VOW, 1.8);
      shake(ctx, 11, hit);
      return hit;
    }
    if (tier === 1) {
      // Kertas: bola nen dari telapak, meledak dan menghempas yang di sekitar sasaran.
      const fire = t0 + 700;
      const hit = fire + 180 + (dist(to) / S) * 30;
      nen(t0, 900, VOW, 1.3);
      shout(t0 + 40, 'JAN KEN... PA!', PAPER[1]);
      st.act(t0 + 100, 600, (g, p, ms) => {
        const r = S * 0.55 * ease.out(p);
        inflow(g, hand.x, hand.y, r, p, PAPER[1], 24, 3);
        spiralOrb(g, hand.x, hand.y, r, ms, { color: PAPER[1], core: PAPER[2], arms: 6, twist: 4, spin: 2 });
      });
      st.act(fire, hit - fire, (g, p, ms) => {
        const k = ease.in(p);
        const x = lerp(hand.x, to.x, k), y = lerp(hand.y, to.y, k);
        bladeLine(g, hand.x, hand.y, x, y, 1, 0.7, { color: PAPER[0], width: S * 0.8 });
        spiralOrb(g, x, y, S * 0.55, ms, { color: PAPER[1], core: PAPER[2], arms: 6, twist: 4, spin: 5 });
      });
      st.freeze(hit, 100);
      smash(hit, to, PAPER, 2.1);
      st.act(hit, 800, (g, p) => ripple(g, to.x, to.y + S * 0.15, p, S * 2.2, PAPER[1], 4));
      flash(ctx, PAPER[2], hit, 0.5);
      shake(ctx, 11, hit);
      return hit;
    }
    // Gu Raksasa: seluruh nen ke satu tinju sebesar 3x3, lalu kawahnya.
    const go = t0 + GON.giant, hit = go + GON.dash - 40;
    veil(st, t0, GON.giant + 1300, '0,14,4', 0.7);
    nen(t0, GON.giant + 100, VOW, 1.7);
    shout(t0 + 40, 'SAISHO WA GU...', VOW[1]);
    shout(t0 + 700, 'JAN KEN... GU!!', ROCK[2]);
    st.act(t0 + 150, GON.giant - 150, (g, p, ms) => {
      const r = S * 0.75 * ease.out(p);
      inflow(g, hand.x, hand.y, r, p, VOW[1], 30, 5);
      spiralOrb(g, hand.x, hand.y, r, ms, { color: ROCK[1], core: ROCK[2], arms: 5, twist: 3, spin: 4 });
    });
    punch(go, ROCK, 0.62);
    st.freeze(hit, 180);
    smash(hit, to, ROCK, 3);
    for (const v of victims) smash(hit + 80, v, VOW, 1.3);
    st.act(hit, 1100, fading((g, ms) => debris(g, to.x, to.y, ms, { speed: S * 3, size: S * 0.15, count: 34, life: 1000, color: '#54401f' })));
    st.act(hit, 900, (g, p) => smokeCloud(g, to.x, to.y, p, S * 1.7, 19, '#c8e8c0'));
    flash(ctx, ROCK[2], hit, 0.75);
    shake(ctx, 18, hit);
    return hit;
  },
};

/** Bekal bersama jurus Yuji dan Asta: petak, sasaran, tulisan, dan ledakan hantaman. */
function duel(ctx: FxContext) {
  const from = ctx.spot(ctx.me.square) ?? ctx.spot(ctx.target);
  const to = ctx.spot(ctx.target);
  if (!from || !to) return null;
  const st = ctx.stage();
  const S = from.size;
  const dist = (p: Point) => Math.hypot(p.x - from.x, p.y - from.y);
  const victims = ctx.victims.map((v) => ctx.spot(v.square)).filter((v): v is Point => !!v);
  return {
    from, to, st, S, victims, t0: ctx.start,
    ang: Math.atan2(to.y - from.y, to.x - from.x),
    hand: aim(from, to, 0.35),
    last: victims.reduce((far, v) => (dist(v) > dist(far) ? v : far), to),
    dist,
    shout(at: number, text: string, color: string) {
      st.named = true;
      st.act(at, 900, (g, p) => bang(g, text, st.w / 2, Math.max(S * 0.6, from.y - S), p, { size: Math.min(S * 0.34, st.w / (text.length * 0.7)), color }));
    },
    aura(at: number, dur: number, colors: readonly string[], size = 1) {
      st.act(at, dur, (g, p, ms) => {
        g.globalAlpha = ease.pulse(p, 0.12, 0.82);
        glow(g, from.x, from.y, S * 1.05 * size, colors[0]!, 0.65);
        flames(g, from.x, from.y + S * 0.4, ms, { colors: [...colors], width: S * 0.9 * size, rise: S * 1.5 * size, size: S * 0.12, count: 22, alpha: 0.9 });
      });
    },
    smash(at: number, v: Point, colors: readonly string[], size: number) {
      st.act(at, 450, (g, p) => shockRing(g, v.x, v.y, p, S * size, colors[1]!, 7));
      st.act(at, 320, (g, p) => speedLines(g, v.x, v.y, p, { inner: S * 0.25, outer: S * (size + 0.5), color: colors[2]!, count: 30, width: 2.2, seed: 83 }));
      st.act(at, 650, fading((g, ms) => burst(g, v.x, v.y, ms, { colors: [...colors], count: 20, speed: S * 1.4, life: 600, seed: 89 })));
    },
  };
}

// ----- Yuji -----
const CURSED = ['#1a4ad8', '#4f9aff', '#e0eeff'] as const;
const FLASH_RED = ['#14040a', '#ff2a3a', '#ffd0d0'] as const;
const YUJI = { go: 320, dash: 190, flash: 620 };

const yuji: HeroFx = {
  moveAt: (tier, evolved) => (tier === 0 ? YUJI.go : !evolved && tier === 1 ? YUJI.flash : !evolved && tier === 2 ? YUJI.go : undefined),
  slide: (tier, evolved) => (tier === 0 || !evolved ? YUJI.dash : undefined),
  knockback: (tier, evolved) => !evolved && tier === 2,
  evolve: (ctx, _piece, at, delay) => evolveFx(ctx, 'yuji', 'BLACK FLASH AWAKENING', '#ff2a3a', at, delay),

  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, hand, victims, shout, aura, smash } = d;
    const punch = (at: number, colors: readonly string[], size = 0.32) =>
      st.act(at, YUJI.dash + 140, (g, p) => {
        const t = p * (YUJI.dash + 140);
        const k = 1 - (1 - clamp(t / YUJI.dash)) ** 2;
        const x = lerp(hand.x, to.x, k), y = lerp(hand.y, to.y, k);
        g.globalAlpha = 1 - clamp((t - YUJI.dash) / 140);
        bladeLine(g, hand.x, hand.y, x, y, 1, 0.85 * g.globalAlpha, { color: colors[1]!, width: S * size * 1.2 });
        glow(g, x, y, S * size * 1.7, colors[1]!, 0.9);
        g.globalCompositeOperation = 'source-over';
        fist(g, x, y, S * size, ang);
      });
    /** Kilat hitam bertepi merah: patahan tajam bercabang yang berganti bentuk tiap kedipan. */
    const blackSparks = (at: number, v: Point, size: number) =>
      st.act(at, 420, (g, p, ms) => {
        const rand = rng(131 + Math.floor(ms / 55) * 17);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
        g.lineJoin = 'miter';
        g.lineCap = 'butt';
        const paths: { pts: [number, number][]; w: number }[] = [];
        const zig = (x: number, y: number, a: number, len: number, w: number) => {
          const pts: [number, number][] = [[x, y]];
          for (let k = 1; k <= 3; k++) {
            const off = (k % 2 ? 1 : -1) * (0.08 + rand() * 0.14) * len;
            pts.push([x + Math.cos(a) * len * (k / 3) - Math.sin(a) * off * (k < 3 ? 1 : 0.3), y + Math.sin(a) * len * (k / 3) + Math.cos(a) * off * (k < 3 ? 1 : 0.3)]);
          }
          paths.push({ pts, w });
          return pts;
        };
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + rand() * 0.9;
          const pts = zig(v.x, v.y, a, S * size * (0.55 + rand() * 0.8), 1);
          const [bx, by] = pts[1 + Math.floor(rand() * 2)]!;
          zig(bx, by, a + (rand() < 0.5 ? -1 : 1) * (0.7 + rand() * 0.5), S * size * (0.25 + rand() * 0.3), 0.6);
        }
        for (const [color, width] of [['#ff2a3a', 0.09], ['#0a0004', 0.045]] as const) {
          g.strokeStyle = color;
          for (const { pts, w } of paths) {
            g.lineWidth = Math.max(1, S * width * w);
            g.beginPath();
            for (const [x, y] of pts) g.lineTo(x, y);
            g.stroke();
          }
        }
      });

    if (tier === 0) {
      // Pukulan: hantaman pertama, lalu energi kutukan yang terlambat menyusul (Divergent Fist).
      const go = t0 + YUJI.go, hit = go + YUJI.dash - 40;
      aura(t0, YUJI.go + 200, CURSED, evolved ? 1.25 : 1);
      punch(go, CURSED);
      smash(hit, to, CURSED, 1.1);
      smash(hit + 190, to, CURSED, evolved ? 2 : 1.6);
      shake(ctx, 6, hit);
      shake(ctx, 10, hit + 190);
      return hit + 190;
    }
    if (!evolved && tier === 1) {
      // Black Flash: tinju ditarik, layar menggelap, lalu kilat hitam saat mengenai.
      const go = t0 + YUJI.flash, hit = go + YUJI.dash - 40;
      veil(st, t0, YUJI.flash + 900, '10,0,4', 0.65);
      aura(t0, YUJI.flash + 60, FLASH_RED, 1.3);
      shout(hit, 'BLACK FLASH!', FLASH_RED[1]);
      st.act(t0 + 150, YUJI.flash - 150, (g, p) => {
        inflow(g, hand.x, hand.y, S * 0.4, p, FLASH_RED[1], 22, 4);
        glow(g, hand.x, hand.y, S * 0.6 * p, FLASH_RED[1], 1);
      });
      punch(go, FLASH_RED, 0.36);
      st.freeze(hit, 190);
      blackSparks(hit, to, 1.5);
      smash(hit, to, FLASH_RED, 2.1);
      flash(ctx, '#2a0006', hit, 0.75);
      flash(ctx, '#ff5a5a', hit + 90, 0.45);
      shake(ctx, 16, hit);
      return hit;
    }
    if (!evolved) {
      // Manji Kick: merunduk, lalu kaki Yuji menyapu dari samping dan menghantam dengan punggung sepatu.
      const go = t0 + YUJI.go, hit = go + YUJI.dash - 40;
      aura(t0, YUJI.go + 200, CURSED);
      shout(t0 + 40, 'MANJI KICK!', CURSED[1]);
      kickLeg(st, hit - 190, to, ang, 1, S * 0.88, { pants: '#1c2448', shoe: '#c8242e', sole: '#f4f6fb' });
      smash(hit, to, CURSED, 1.7);
      st.freeze(hit, 110);
      for (const [pushed] of ctx.shoved) {
        const ps = ctx.spot(pushed.square);
        if (ps) st.act(hit, 520, (g, p) => shockRing(g, ps.x, ps.y, p, S * 1.1, '#ffffff', 5));
      }
      shake(ctx, 10, hit);
      return hit;
    }
    if (tier === 1) {
      // Shrine: tak ada gerakan, sasaran langsung tercabik sayatan bertubi.
      const hit = t0 + 520;
      veil(st, t0, 1500, '12,0,4', 0.6);
      aura(t0, 800, FLASH_RED, 1.2);
      shout(t0 + 40, 'SHRINE', FLASH_RED[1]);
      for (const [n, v] of (victims.length ? victims : [to]).entries()) {
        for (let i = 0; i < 6; i++) arcCut(st, hit + n * 120 + i * 60, v, i * 1.9, S * (1.5 + (i % 3) * 0.4), '#ff2a3a', i % 2 ? -1 : 1, true);
        smash(hit + n * 120 + 300, v, FLASH_RED, 1.3);
      }
      shake(ctx, 9, hit);
      shake(ctx, 9, hit + 250);
      return hit + 300;
    }
    // Domain Expansion: barier hitam menutup, di dalamnya senja di stasiun kampung halaman Yuji,
    // jiwa setiap musuh tersayat, lalu bariernya pecah.
    const open = t0 + 650, cut = open + 850, burstAt = cut + 750;
    const R = S * 3.1;
    const frozen = ctx.after.pieces
      .filter((v) => v.frozen && !ctx.before.pieces.find((b) => b.id === v.id)?.frozen && v.color !== ctx.me.color)
      .map((v) => ctx.spot(v.square))
      .filter((v): v is Point => !!v);
    veil(st, t0, burstAt - t0 + 1000, '10,0,8', 0.8);
    aura(t0, 800, FLASH_RED, 1.5);
    shout(t0 + 40, 'DOMAIN EXPANSION', '#ffffff');
    // Segel tangan: cincin mengerut ke Yuji.
    for (let i = 0; i < 3; i++) st.act(t0 + i * 160, 380, (g, p) => shockRing(g, from.x, from.y, 1 - p, S * 2.2, i % 2 ? '#ffffff' : FLASH_RED[1], 5));
    const sphere = (g: CanvasRenderingContext2D, r: number) => {
      g.beginPath();
      g.arc(from.x, from.y, Math.max(0, r), 0, TAU);
    };
    const FADE = 700;
    st.act(open, burstAt - open + FADE, (g, p, ms) => {
      // Sesudah pecah, pemandangannya memudar sambil sedikit mengembang, tidak lenyap mendadak.
      const out = ease.io(clamp((ms - (burstAt - open)) / FADE));
      const r = R * ease.out(clamp(ms / 320)) * (1 + 0.12 * out);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - out;
      g.save();
      sphere(g, r);
      g.clip();
      // Sebelum pemandangan muncul bariernya hitam pekat.
      g.fillStyle = '#07020a';
      g.fillRect(from.x - R, from.y - R, R * 2, R * 2);
      g.globalAlpha = ease.out(clamp((ms - 260) / 380)) * (1 - out);
      const horizon = from.y - S * 0.2;
      const sky = g.createLinearGradient(0, from.y - R, 0, horizon);
      sky.addColorStop(0, '#2a1650');
      sky.addColorStop(0.55, '#c8486a');
      sky.addColorStop(1, '#ffc070');
      g.fillStyle = sky;
      g.fillRect(from.x - R, from.y - R, R * 2, horizon - from.y + R);
      const sunX = from.x + S * 1.3;
      glow(g, sunX, horizon - S * 0.35, S * 1.5, '#ffd080', 0.9);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#fff0c0';
      g.beginPath();
      g.arc(sunX, horizon, S * 0.55, Math.PI, TAU);
      g.fill();
      g.fillStyle = '#1a0c1c';
      g.fillRect(from.x - R, horizon, R * 2, R + from.y - horizon);
      // Rel menuju cakrawala.
      g.strokeStyle = '#d89a70';
      g.lineWidth = S * 0.06;
      for (const side of [-1, 1]) {
        g.beginPath();
        g.moveTo(from.x + side * S * 0.12, horizon);
        g.lineTo(from.x + side * S * 1.7, from.y + R);
        g.stroke();
      }
      for (let i = 1; i <= 9; i++) {
        const k = (i / 9) ** 2;
        g.beginPath();
        g.moveTo(from.x - S * (0.2 + 2 * k), lerp(horizon, from.y + R, k));
        g.lineTo(from.x + S * (0.2 + 2 * k), lerp(horizon, from.y + R, k));
        g.stroke();
      }
      // Tiang listrik dan kabelnya.
      g.strokeStyle = '#1a0c1c';
      for (const x of [-2.3, -1.45, -0.85]) {
        const h = S * (-x) * 0.95, bx = from.x + x * S;
        g.lineWidth = S * 0.035 * -x;
        g.beginPath();
        g.moveTo(bx, horizon + S * 0.15);
        g.lineTo(bx, horizon - h);
        g.moveTo(bx - h * 0.18, horizon - h * 0.9);
        g.lineTo(bx + h * 0.18, horizon - h * 0.9);
        g.stroke();
      }
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(from.x - R, horizon - S * 2.5);
      g.quadraticCurveTo(from.x - S * 1.6, horizon - S * 1.5, from.x, horizon - S * 0.2);
      g.stroke();
      // Kereta melintas di cakrawala, jendelanya menyala.
      const tx = from.x - R - S * 2.6 + (R * 2 + S * 3) * clamp((ms - 500) / 1100);
      g.fillStyle = '#12081a';
      g.fillRect(tx, horizon - S * 0.42, S * 2.6, S * 0.42);
      g.fillStyle = '#ffd890';
      for (let i = 0; i < 7; i++) g.fillRect(tx + S * (0.14 + i * 0.35), horizon - S * 0.32, S * 0.2, S * 0.16);
      g.restore();
      // Tepi barier: cincin merah berdenyut dengan percikan.
      g.strokeStyle = FLASH_RED[1];
      g.lineWidth = S * (0.11 + 0.03 * Math.sin(ms / 70));
      g.shadowColor = FLASH_RED[1];
      g.shadowBlur = S * 0.5;
      sphere(g, r);
      g.stroke();
      g.shadowBlur = 0;
      g.strokeStyle = '#ffd0d0';
      g.lineWidth = 1.5;
      for (let i = 0; i < 14; i++) {
        const a0 = i * 0.449 + ms / (i % 2 ? 700 : -900);
        g.beginPath();
        g.arc(from.x, from.y, r * (0.96 + (i % 3) * 0.035), a0, a0 + 0.22);
        g.stroke();
      }
    });
    // Sayatan jiwa: dua garis tajam menyilang pada setiap musuh yang terperangkap.
    frozen.forEach((v, i) => {
      const at = cut + (i % 6) * 55;
      st.act(at, 520, (g, p) => {
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
        for (const [j, dir] of [-1, 1].entries()) {
          const k = ease.out(clamp(p * 4 - j * 0.7));
          if (k <= 0) continue;
          const x1 = v.x - S * 0.55, y1 = v.y - dir * S * 0.55;
          const x2 = lerp(x1, v.x + S * 0.55, k), y2 = lerp(y1, v.y + dir * S * 0.55, k);
          for (const [color, width] of [['#ff2a3a', 0.11], ['#ffffff', 0.035]] as const) {
            g.strokeStyle = color;
            g.lineWidth = S * width;
            g.lineCap = 'round';
            g.beginPath();
            g.moveTo(x1, y1);
            g.lineTo(x2, y2);
            g.stroke();
          }
        }
      });
      st.act(at + 120, 500, fading((g, ms) => burst(g, v.x, v.y, ms, { colors: ['#ffffff', '#ff8a90'], count: 10, speed: S * 0.9, life: 450, seed: 140 + i })));
    });
    st.freeze(cut + 150, 140);
    flash(ctx, '#ffffff', cut + 150, 0.4);
    shake(ctx, 10, cut + 150);
    // Barier pecah jadi serpihan.
    st.act(burstAt, 900, (g, p) => {
      const rand = rng(151);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - ease.io(p);
      for (let i = 0; i < 46; i++) {
        const a = rand() * TAU, d = R * (0.35 + rand() * 0.65) + S * 1.4 * ease.out(p), size = S * (0.1 + rand() * 0.22);
        g.save();
        g.translate(from.x + Math.cos(a) * d, from.y + Math.sin(a) * d + S * 1.2 * p * p);
        g.rotate(rand() * TAU + p * 4);
        g.fillStyle = i % 3 ? '#12041a' : '#ff2a3a';
        g.beginPath();
        g.moveTo(-size, -size * 0.4);
        g.lineTo(size * 0.8, -size * 0.7);
        g.lineTo(size * 0.2, size);
        g.fill();
        g.restore();
      }
    });
    shake(ctx, 12, burstAt);
    return cut + 150;
  },
};

// ----- Asta -----
const ANTI = ['#5a0014', '#ff2a3a', '#ffd0c8'] as const;
const DIVIDER = ['#ff2a3a', '#14060c', '#ff8a90'] as const;
const ASTA = { go: 340, dash: 200 };
const METEOR = { at: 340, up: 300, down: 240, lift: 2.6 };

/** Pedang raksasa Asta: bilah lebar berkarat dengan gagang pendek; `edge` menyala di tepinya. */
function greatSword(g: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number, edge: string, alpha = 1) {
  if (len <= 2 || alpha <= 0) return;
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.scale(len, len);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  g.lineJoin = 'round';
  g.fillStyle = '#4a3020';
  g.fillRect(-0.02, -0.025, 0.2, 0.05);
  g.fillStyle = '#17121c';
  g.strokeStyle = edge;
  g.lineWidth = 0.025;
  g.shadowColor = edge;
  g.shadowBlur = len * 0.1;
  g.beginPath();
  g.moveTo(0.17, -0.13);
  g.lineTo(0.86, -0.11);
  g.lineTo(1.04, 0);
  g.lineTo(0.86, 0.11);
  g.lineTo(0.17, 0.13);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

const asta: HeroFx = {
  moveAt: (tier, evolved) => (tier === 0 || (!evolved && tier === 1) ? ASTA.go : undefined),
  slide: (tier, evolved) => (tier === 0 || (!evolved && tier === 1) ? ASTA.dash : undefined),
  leap: (tier, evolved) => (evolved && tier === 1 ? METEOR : undefined),
  evolve(ctx, _piece, at, delay) {
    // Devil Union: grimoire semanggi lima daun terbuka, sihir hitam Liebe diserap, lalu tanduk,
    // mata merah, dan satu sayap iblis muncul di sisi kanan.
    const st = ctx.stage();
    const S = at.size;
    const born = 520; // setelah kilatan penutup
    veil(st, delay, 2100, '14,0,4', 0.6);
    // Grimoire: dua halaman membuka di atas kepala, semanggi lima daun menyala.
    st.act(delay, 620, (g, p) => {
      const q = ease.back(clamp(p * 2.4)), y = at.y - S * 1.45;
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - ease.in(clamp((p - 0.8) / 0.2));
      for (const m of [-1, 1]) {
        g.beginPath();
        g.moveTo(at.x, y - S * 0.34);
        g.quadraticCurveTo(at.x + m * S * 0.45 * q, y - S * 0.55, at.x + m * S * 0.95 * q, y - S * 0.36);
        g.lineTo(at.x + m * S * 0.95 * q, y + S * 0.36);
        g.quadraticCurveTo(at.x + m * S * 0.45 * q, y + S * 0.2, at.x, y + S * 0.42);
        g.closePath();
        g.fillStyle = '#e8dcc0';
        g.strokeStyle = '#1c1014';
        g.lineWidth = S * 0.07;
        g.fill();
        g.stroke();
      }
      glow(g, at.x, y, S * 0.9 * q, ANTI[1], 0.8);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#14060c';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU - Math.PI / 2;
        g.beginPath();
        g.ellipse(at.x + Math.cos(a) * S * 0.15 * q, y + Math.sin(a) * S * 0.15 * q, S * 0.15 * q, S * 0.09 * q, a, 0, TAU);
        g.fill();
      }
    });
    // Sulur sihir hitam mengalir dari grimoire dan sekeliling ke tubuh Asta.
    st.act(delay + 100, 620, (g, p, ms) => {
      const rand = rng(163);
      g.globalCompositeOperation = 'source-over';
      g.lineCap = 'round';
      for (let i = 0; i < 14; i++) {
        const a = rand() * TAU, far = S * (1.4 + rand() * 1.2);
        const k = clamp(p * 1.6 - rand() * 0.5);
        const pt = (u: number) => {
          const d = far * (1 - u), bend = a + Math.sin(u * 5 + i + ms / 140) * 0.5;
          return [at.x + Math.cos(bend) * d, at.y + Math.sin(bend) * d] as const;
        };
        for (const [color, w] of [[ANTI[1], 0.11], ['#0c0408', 0.065]] as const) {
          g.strokeStyle = color;
          g.lineWidth = S * w * (1 - p * 0.4);
          g.beginPath();
          for (let j = 0; j <= 6; j++) g.lineTo(...pt(Math.max(0, k - 0.45) + (j / 6) * Math.min(k, 0.45)));
          g.stroke();
        }
      }
    });
    // Pilar anti-sihir dan lingkaran iblis di lantai.
    st.act(delay + 150, 1500, (g, p) => lightPillar(g, at.x, at.y + S * 0.35, p, S * 0.8, S * 3.4, ANTI[0]));
    st.act(delay + born, 1300, (g, p) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = ANTI[1];
      g.lineWidth = S * 0.05;
      const r = S * 1.35 * ease.back(clamp(p * 2.5));
      for (const k of [1, 0.78]) {
        g.beginPath();
        g.ellipse(at.x, at.y + S * 0.35, r * k, r * k * 0.34, 0, 0, TAU);
        g.stroke();
      }
      g.beginPath();
      for (let i = 0; i <= 5; i++) {
        const a = ((i * 2) / 5) * TAU + p * 1.5;
        g.lineTo(at.x + Math.cos(a) * r * 0.78, at.y + S * 0.35 + Math.sin(a) * r * 0.265);
      }
      g.stroke();
    });
    // Wujud Devil Union: sayap, tanduk, tanda hitam, dan mata merah.
    st.act(delay + born, 1400, (g, p, ms) => {
      const q = ease.back(clamp(p * 3)), flap = 1 + Math.sin(ms / 130) * 0.07;
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - ease.in(clamp((p - 0.78) / 0.22));
      g.lineJoin = 'round';
      const part = (pts: number[], fill: string, edge: string, w: number) => {
        g.beginPath();
        for (let i = 0; i < pts.length; i += 2) g.lineTo(at.x + pts[i]! * S, at.y + pts[i + 1]! * S);
        g.closePath();
        g.fillStyle = fill;
        g.strokeStyle = edge;
        g.lineWidth = S * w;
        g.fill();
        g.stroke();
      };
      const x = (v: number) => 0.3 + v * q, y = (v: number) => v * q * flap;
      // Sayap bertulang dengan selaput berlekuk.
      part([0.3, 0, x(0.7), y(-1.5), x(1.6), y(-1.9), x(2.5), y(-1.35), x(1.95), y(-1), x(2.35), y(-0.45), x(1.7), y(-0.4), x(1.9), y(0.3), x(1.15), y(0.05), x(1.1), y(0.65), x(0.45), y(0.2)], '#0e0a14', ANTI[1], 0.06);
      for (const [tx, ty] of [[2.5, -1.35], [2.35, -0.45], [1.9, 0.3], [1.1, 0.65]] as const) {
        g.strokeStyle = ANTI[0];
        g.lineWidth = S * 0.06;
        g.beginPath();
        g.moveTo(at.x + 0.3 * S, at.y);
        g.quadraticCurveTo(at.x + x(0.75) * S, at.y + y(-1.3) * S, at.x + x(tx) * S, at.y + y(ty) * S);
        g.stroke();
      }
      // Tanduk melengkung di sisi kanan, rambut hitam runcing di belakangnya.
      part([0.12, -0.45, 0.12 + 0.3 * q, -0.45 - 0.75 * q, 0.12 + 0.95 * q, -0.45 - 1 * q, 0.2 + 0.55 * q, -0.45 - 0.55 * q, 0.45, -0.28], '#14060c', '#ff8a90', 0.04);
      // Tanda iblis merayap di pipi kanan.
      for (const [dy, len] of [[-0.2, 0.5], [0.05, 0.62], [0.3, 0.42]] as const) part([0.48, dy - 0.06, 0.48 - len * q, dy, 0.48, dy + 0.07], '#0c0408', ANTI[0], 0.015);
      glow(g, at.x + S * 0.2, at.y - S * 0.12, S * 0.3 * q, ANTI[1], 1);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#ffd0c8';
      g.beginPath();
      g.ellipse(at.x + S * 0.2, at.y - S * 0.12, S * 0.13 * q, S * 0.045 * q, -0.2, 0, TAU);
      g.fill();
    });
    // Pedang Pembunuh Iblis jatuh dan menancap di sisi kiri.
    st.act(delay + born + 60, 1300, (g, p) => {
      const k = ease.in(clamp(p * 5));
      greatSword(g, at.x - S * 1.25, lerp(at.y - S * 3.6, at.y - S * 1.3, k), Math.PI / 2, S * 1.75, ANTI[1], 1 - ease.in(clamp((p - 0.75) / 0.25)));
    });
    st.act(delay + born + 300, 500, (g, p) => shockRing(g, at.x - S * 1.25, at.y + S * 0.45, p, S * 1.2, ANTI[1], 6));
    for (let i = 0; i < 3; i++) st.act(delay + born + i * 140, 700, (g, p) => shockRing(g, at.x, at.y, p, S * (1.9 + i * 0.6), i % 2 ? '#ffffff' : ANTI[1], 7 - i * 2));
    st.act(delay + born, 450, (g, p) => speedLines(g, at.x, at.y, p, { inner: S * 0.4, outer: S * 2.4, color: ANTI[1], count: 40, width: 2.4, seed: 61 }));
    st.act(delay + born, 1100, fading((g, ms) => burst(g, at.x, at.y, ms, { colors: ['#14060c', '#3a0a14', ANTI[1]], count: 34, speed: S * 2, life: 1000, size: 4, seed: 71 })));
    st.act(delay + born + 250, 1150, (g, p) => bang(g, 'DEVIL UNION', at.x, at.y - S * 2.3, p, { size: S * 0.4, color: ANTI[1] }));
    flash(ctx, '#ff5a5a', delay + born, 0.45);
    shake(ctx, 11, delay + born);
  },

  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, last, victims, dist, shout, aura, smash } = d;
    /** Ayunan pedang di atas `c`, dari angkatan sampai menghantam. */
    const swing = (at: number, c: Point, len: number, edge: string) =>
      st.act(at, 460, (g, p) => {
        const k = ease.in(clamp(p * 2.2));
        const a = ang - 2.2 + 2.9 * k;
        greatSword(g, c.x - Math.cos(ang) * S * 0.35, c.y - Math.sin(ang) * S * 0.35, a, len, edge, 1 - ease.in(clamp((p - 0.7) / 0.3)));
      });
    const feathers = (at: number) =>
      st.act(at, 900, fading((g, ms) => burst(g, from.x, from.y, ms, { colors: ['#14060c', '#3a0a14', '#ff2a3a'], count: 26, speed: S * 1.5, life: 800, size: 4, seed: 97 })));

    if (tier === 0) {
      // Satu tebasan pedang raksasa sambil menerjang (Devil Union: dua lapis, berbulu hitam).
      const go = t0 + ASTA.go, hit = go + ASTA.dash - 40;
      aura(t0, ASTA.go + 160, ANTI, evolved ? 1.3 : 0.9);
      swing(hit - 220, to, S * (evolved ? 1.7 : 1.45), evolved ? ANTI[1] : '#c8d0e0');
      circleSlash(st, hit - 60, to, S * 1.15, ang + Math.PI, 1, evolved ? DIVIDER : ['#6a7490', '#c8d0e0', '#ffffff']);
      if (evolved) { feathers(t0); circleSlash(st, hit + 70, to, S * 1.35, ang, -1, DIVIDER); }
      smash(hit, to, ANTI, evolved ? 1.8 : 1.3);
      shake(ctx, evolved ? 11 : 8, hit);
      return hit;
    }
    if (!evolved && tier === 1) {
      // Anti-Sihir: tebasan lalu kubah hampa yang melenyapkan semua sihir di 3x3.
      const go = t0 + ASTA.go, hit = go + ASTA.dash - 40;
      veil(st, t0, 1500, '14,0,4', 0.5);
      aura(t0, ASTA.go + 200, ANTI, 1.3);
      shout(t0 + 40, 'ANTI-MAGIC!', ANTI[1]);
      swing(hit - 220, to, S * 1.6, ANTI[1]);
      smash(hit, to, ANTI, 1.5);
      st.act(hit, 800, (g, p) => {
        g.globalAlpha = 1 - ease.in(clamp((p - 0.4) / 0.6));
        g.globalCompositeOperation = 'source-over';
        const r = S * 1.7 * ease.out(clamp(p * 2));
        g.fillStyle = 'rgba(20,4,10,0.35)';
        g.strokeStyle = ANTI[1];
        g.lineWidth = S * 0.08;
        g.beginPath();
        g.arc(to.x, to.y, r, 0, TAU);
        g.fill();
        g.stroke();
      });
      flash(ctx, '#ff5a5a', hit, 0.35);
      shake(ctx, 10, hit);
      return hit;
    }
    if (!evolved) {
      // Black Divider: pedang memanjang jadi raksasa lalu diayunkan ke seluruh barisan.
      const chop = t0 + 700, hit = chop + 200;
      veil(st, t0, 1800, '14,0,4', 0.55);
      aura(t0, 1000, ANTI, 1.35);
      shout(t0 + 40, 'BLACK DIVIDER!', ANTI[1]);
      const len = dist(last) + S * 0.7;
      st.act(t0 + 80, 1350, (g, p) => {
        const t = 80 + p * 1350;
        const grow = ease.out(clamp((t - 100) / 500));
        const k = ease.in(clamp((t - 700) / 200));
        greatSword(g, from.x, from.y, lerp(ang - 1.9, ang, k), lerp(S * 1.2, len, grow), ANTI[1], 1 - clamp((t - 1150) / 250));
      });
      circleSlash(st, chop + 60, from, len * 0.6, ang - 0.7, 1, DIVIDER);
      st.freeze(hit, 120);
      for (const v of victims) smash(hit, v, ANTI, 1.4);
      flash(ctx, '#ff5a5a', hit, 0.45);
      shake(ctx, 13, hit);
      return hit;
    }
    if (tier === 1) {
      // Black Meteorite: Asta melompat ke langit, lalu jatuh sebagai komet hitam. Lintasannya sama dengan
      // lompatan avatar (lihat `leap` di fx.ts), jadi berlaku ke segala arah.
      const lift = t0 + METEOR.at, fall = lift + METEOR.up, hit = fall + METEOR.down;
      veil(st, t0, 1800, '14,0,4', 0.6);
      aura(t0, METEOR.at + 100, ANTI, 1.4);
      feathers(t0);
      shout(t0 + 40, 'BLACK METEORITE!', ANTI[1]);
      const sky = { x: (from.x + to.x) / 2, y: Math.max(S * 0.5, (from.y + to.y) / 2 - METEOR.lift * S) };
      const pathAt = (ms: number) => {
        const up = clamp(ms / METEOR.up), down = clamp((ms - METEOR.up) / METEOR.down);
        const a = ms < METEOR.up ? from : sky, b = ms < METEOR.up ? sky : to;
        const k = ms < METEOR.up ? 1 - (1 - up) ** 2 : down * down;
        return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) };
      };
      st.act(lift, METEOR.up + METEOR.down + 160, (g, p) => {
        const ms = p * (METEOR.up + METEOR.down + 160);
        const head = pathAt(ms);
        g.globalAlpha = 1 - clamp((ms - METEOR.up - METEOR.down) / 160);
        // Ekor komet mengikuti lintasan; bagian kepala dibiarkan tipis supaya avatar tetap kelihatan.
        for (let i = 8; i >= 1; i--) {
          const q = pathAt(ms - i * 24), r = pathAt(ms - (i - 1) * 24);
          bladeLine(g, q.x, q.y, r.x, r.y, 1, 0.85 * (1 - i / 9), { color: i % 2 ? ANTI[1] : ANTI[0], width: S * (0.85 - i * 0.07) });
        }
        shockRing(g, head.x, head.y, 0.55, S * 0.95, ANTI[1], 4);
        const next = pathAt(ms + 20);
        const dir = Math.atan2(next.y - head.y, next.x - head.x) || Math.atan2(to.y - sky.y, to.x - sky.x);
        greatSword(g, head.x - Math.sin(dir) * S * 0.45, head.y + Math.cos(dir) * S * 0.45, dir, S * 1.25, ANTI[1], g.globalAlpha);
      });
      st.freeze(hit, 140);
      smash(hit, to, ANTI, 2.3);
      for (const v of victims) smash(hit + 80, v, ANTI, 1.2);
      st.act(hit, 900, fading((g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.4, size: S * 0.12, count: 24, life: 850, color: '#3a2a2a' })));
      st.act(hit, 800, (g, p) => smokeCloud(g, to.x, to.y, p, S * 1.4, 27, '#6a3a3a'));
      flash(ctx, '#ff5a5a', hit, 0.6);
      shake(ctx, 16, hit);
      return hit;
    }
    // Black Divider: Origin: pedang diayunkan sekali, gelombang sabit hitam raksasa melintasi papan.
    const release = t0 + 800;
    const reach = dist(last) + S * 1.5;
    const end = { x: from.x + Math.cos(ang) * reach, y: from.y + Math.sin(ang) * reach };
    const fly = 220 + (reach / S) * 40;
    veil(st, t0, 2000, '14,0,4', 0.65);
    aura(t0, 1100, ANTI, 1.6);
    feathers(t0);
    shout(t0 + 40, 'BLACK DIVIDER: ORIGIN', ANTI[1]);
    swing(release - 220, from, S * 2.2, ANTI[1]);
    st.act(release, fly + 160, (g, p) => {
      const k = ease.io(clamp((p * (fly + 160)) / fly));
      g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
      g.globalCompositeOperation = 'source-over';
      for (let i = 3; i >= 0; i--) {
        const q = Math.max(0, k - i * 0.08);
        g.save();
        g.globalAlpha *= 1 - i * 0.22;
        crescent(g, lerp(from.x, end.x, q), lerp(from.y, end.y, q), S * 1.5 * (1 - i * 0.08), ang, DIVIDER);
        g.restore();
      }
    });
    const hitAt = (v: Point) => release + fly * clamp(dist(v) / reach);
    for (const v of victims) smash(hitAt(v), v, ANTI, 1.5);
    shake(ctx, 14, hitAt(to));
    return hitAt(to);
  },
};

// ----- Zenitsu -----
const THUNDER = ['#b06a00', '#ffd21a', '#fffbe0'] as const;
const ZEN = { go: 420, dash: 130, six: 780, god: 950 };

/**
 * Petir bergerigi halus dari `a` ke `b`: jalurnya dipecah berulang (titik tengah digeser acak), menebal di
 * pangkal dan meruncing di ujung, dengan ranting tipis yang bercabang lagi serta titik percikan.
 */
type XY = { x: number; y: number };
function zap(g: CanvasRenderingContext2D, a: XY, b: XY, S: number, seed: number, width = 1) {
  const rand = rng(seed);
  const jag = (p: XY, q: XY, levels: number, sway: number): XY[] => {
    if (!levels) return [p, q];
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const off = (rand() - 0.5) * Math.min(len * 0.55, sway);
    const mid = { x: (p.x + q.x) / 2 - ((q.y - p.y) / len) * off, y: (p.y + q.y) / 2 + ((q.x - p.x) / len) * off };
    return [...jag(p, mid, levels - 1, sway * 0.55), ...jag(mid, q, levels - 1, sway * 0.55).slice(1)];
  };
  const main = jag(a, b, 4, S * 1.1);
  const twigs: { pts: XY[]; w: number }[] = [];
  const sprout = (from: XY, dir: number, reach: number, w: number, depth: number) => {
    const turn = dir + (rand() < 0.5 ? -1 : 1) * (0.45 + rand() * 0.7);
    const pts = jag(from, { x: from.x + Math.cos(turn) * reach, y: from.y + Math.sin(turn) * reach }, 2, reach * 0.6);
    twigs.push({ pts, w });
    if (depth) sprout(pts[2]!, turn, reach * 0.55, w * 0.6, depth - 1);
  };
  const dir = Math.atan2(b.y - a.y, b.x - a.x);
  for (let i = 3; i < main.length - 3; i += 4) if (rand() < 0.55) sprout(main[i]!, dir, S * (0.25 + rand() * 0.55), 0.45, 1);

  g.lineCap = 'round';
  g.lineJoin = 'round';
  const path = (pts: XY[]) => {
    g.moveTo(pts[0]!.x, pts[0]!.y);
    for (const q of pts) g.lineTo(q.x, q.y);
  };
  const stroke = (color: string, w: number, draw: () => void) => {
    g.strokeStyle = color;
    g.lineWidth = Math.max(0.6, S * w * width);
    g.beginPath();
    draw();
    g.stroke();
  };
  // shortcut: tanpa shadowBlur dan tanpa goresan per ruas karena berat; pendarnya satu goresan tembus pandang.
  // Meruncing cukup dua potong: pangkal tebal, ujung lebih tipis.
  const half = main.length >> 1;
  const head = main.slice(0, half + 1), tail = main.slice(half);
  stroke('rgba(255,210,26,0.28)', 0.3, () => path(main));
  for (const [color, w] of [['#5a3000', 0.13], [THUNDER[1], 0.085], [THUNDER[2], 0.032]] as const) {
    stroke(color, w, () => path(head));
    stroke(color, w * 0.65, () => path(tail));
    stroke(color, w * 0.45, () => twigs.forEach((t) => path(t.pts)));
  }
  g.fillStyle = THUNDER[2];
  g.beginPath();
  for (let i = 0; i < 4; i++) {
    const at = main[Math.floor(rand() * main.length)]!;
    const x = at.x + (rand() - 0.5) * S * 0.6, y = at.y + (rand() - 0.5) * S * 0.6, r = S * (0.012 + rand() * 0.022);
    g.moveTo(x + r, y);
    g.arc(x, y, r, 0, TAU);
  }
  g.fill();
}

/** Petir yang berganti bentuk selama `dur` ms lalu memudar. */
function zapAct(st: Stage, at: number, dur: number, a: XY, b: XY, S: number, seed: number, width = 1) {
  st.act(at, dur, (g, p, ms) => {
    g.globalCompositeOperation = 'source-over';
    const fade = 1 - ease.in(clamp((p - 0.55) / 0.45));
    g.globalAlpha = fade;
    zap(g, a, b, S, seed + Math.floor(ms / 75) * 13, width);
  });
}

/** Sisa listrik di titik hantam: ranting pendek merayap di lantai, percikan jatuh, dan bekas gosong. */
function crackle(st: Stage, at: number, v: XY, S: number, seed: number, size = 1) {
  st.act(at, 750, (g, p, ms) => {
    g.globalCompositeOperation = 'source-over';
    const fade = 1 - ease.in(clamp((p - 0.4) / 0.6));
    g.globalAlpha = 0.45 * fade;
    g.fillStyle = '#2a1400';
    g.beginPath();
    g.ellipse(v.x, v.y + S * 0.3, S * 0.5 * size, S * 0.2 * size, 0, 0, TAU);
    g.fill();
    g.globalAlpha = fade;
    const rand = rng(seed + Math.floor(ms / 75));
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * TAU + rand() * 0.9, d = S * size * (0.55 + rand() * 0.5);
      zap(g, v, { x: v.x + Math.cos(ang) * d, y: v.y + S * 0.2 + Math.sin(ang) * d * 0.45 }, S, seed + i * 7 + Math.floor(ms / 75), 0.32);
    }
  });
  st.act(at, 800, fading((g, ms) => burst(g, v.x, v.y, ms, { colors: [THUNDER[1], THUNDER[2]], count: 8, speed: S * 1.5 * size, life: 550, size: S * 0.04, seed, gravity: S * 3 })));
}

const zenitsu: HeroFx = {
  moveAt: (tier, evolved) => (tier === 2 ? (evolved ? ZEN.god : ZEN.six) : ZEN.go),
  slide: () => ZEN.dash,
  evolve(ctx, _piece, at, delay) {
    // Honoikazuchi: listrik terkumpul, api petir menyelimuti, lalu naga guntur melingkar.
    const st = ctx.stage();
    const S = at.size;
    const born = 520;
    veil(st, delay, 2200, '18,10,0', 0.6);
    // Listrik terkumpul dari sekeliling ke tubuhnya, makin lama makin kuat.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.4;
      zapAct(st, delay + i * 75, 260, { x: at.x + Math.cos(a) * S * 1.7, y: at.y + Math.sin(a) * S * 1.3 }, at, S, 191 + i, 0.6 + i * 0.08);
    }
    st.act(delay + born, 1500, (g, p, ms) => {
      g.globalAlpha = ease.pulse(p, 0.1, 0.75);
      flames(g, at.x, at.y + S * 0.45, ms, { colors: [...THUNDER], width: S * 1.3, rise: S * 2.4, size: S * 0.17, count: 30, alpha: 0.95 });
      for (let i = 0; i < 4; i++) {
        const a = ms / 130 + (i * TAU) / 4;
        g.globalCompositeOperation = 'source-over';
        zap(g, { x: at.x + Math.cos(a) * S * 0.8, y: at.y + Math.sin(a) * S * 0.8 }, { x: at.x + Math.cos(a + 1.2) * S * 1.1, y: at.y + Math.sin(a + 1.2) * S * 1.1 }, S, 200 + i + Math.floor(ms / 70), 0.45);
      }
    });
    // Naga guntur naik melingkari Zenitsu.
    st.act(delay + born + 80, 1300, (g, p) => {
      const pos = (u: number) => ({ x: at.x + Math.sin(u * TAU * 1.7) * S * (1.3 - u * 0.5), y: at.y + S * 0.7 - u * S * 2.9 });
      const head = ease.io(clamp(p * 1.35));
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
      g.lineCap = 'round';
      for (const [color, w] of [['#7a4a00', 0.36], [THUNDER[1], 0.26], [THUNDER[2], 0.09]] as const) {
        g.strokeStyle = color;
        for (let i = 0; i < 24; i++) {
          const u = head - i * 0.022;
          if (u <= 0) break;
          g.lineWidth = S * w * (1 - i / 30);
          g.beginPath();
          g.moveTo(pos(u).x, pos(u).y);
          g.lineTo(pos(Math.max(0, u - 0.022)).x, pos(Math.max(0, u - 0.022)).y);
          g.stroke();
        }
      }
      const h = pos(head), back = pos(Math.max(0, head - 0.03));
      g.translate(h.x, h.y);
      g.rotate(Math.atan2(h.y - back.y, h.x - back.x));
      g.fillStyle = THUNDER[1];
      g.strokeStyle = '#7a4a00';
      g.lineWidth = S * 0.04;
      for (const m of [-1, 1]) {
        g.beginPath();
        g.moveTo(-S * 0.15, m * S * 0.08);
        g.lineTo(S * 0.55, m * S * 0.26);
        g.lineTo(S * 0.3, m * S * 0.05);
        g.lineTo(-S * 0.45, m * S * 0.5);
        g.lineTo(-S * 0.25, m * S * 0.1);
        g.closePath();
        g.fill();
        g.stroke();
      }
    });
    for (let i = 0; i < 3; i++) st.act(delay + born + i * 150, 700, (g, p) => shockRing(g, at.x, at.y, p, S * (1.9 + i * 0.6), THUNDER[1], 7 - i * 2));
    st.act(delay + born, 450, (g, p) => speedLines(g, at.x, at.y, p, { inner: S * 0.4, outer: S * 2.4, color: THUNDER[2], count: 40, width: 2.4, seed: 67 }));
    st.act(delay + born + 250, 1200, (g, p) => bang(g, 'HONOIKAZUCHI', at.x, at.y - S * 2.3, p, { size: S * 0.4, color: THUNDER[1] }));
    flash(ctx, '#fff6a0', delay + born, 0.55);
    shake(ctx, 12, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, last, victims, shout, aura, smash } = d;
    const big = tier === 2;
    const go = t0 + (big ? (evolved ? ZEN.god : ZEN.six) : ZEN.go);
    const hit = go + ZEN.dash - 20;
    // Kuda-kuda tidur: gelembung napas dan huruf Z, lalu percikan di kaki.
    st.act(t0, go - t0, (g, p, ms) => {
      g.globalCompositeOperation = 'source-over';
      g.font = `bold ${S * 0.34}px sans-serif`;
      g.lineWidth = S * 0.07;
      g.strokeStyle = '#14110f';
      g.fillStyle = THUNDER[2];
      for (let i = 0; i < 3; i++) {
        const k = (p * 1.6 + i / 3) % 1;
        g.globalAlpha = Math.sin(Math.PI * k) * (1 - ease.in(clamp((p - 0.7) / 0.3)));
        g.strokeText('z', from.x + S * (0.35 + k * 0.5), from.y - S * (0.3 + k * 0.9));
        g.fillText('z', from.x + S * (0.35 + k * 0.5), from.y - S * (0.3 + k * 0.9));
      }
      g.globalAlpha = ease.in(p);
      for (const m of [-1, 1]) zap(g, { x: from.x, y: from.y + S * 0.4 }, { x: from.x + m * S * 0.75, y: from.y + S * 0.2 }, S, 210 + m + Math.floor(ms / 70), 0.35);
    });
    aura(t0, go - t0 + 100, THUNDER, big ? 1.4 : 0.9);
    veil(st, t0, go - t0 + (big ? 900 : 650), '18,10,0', big ? 0.6 : 0.42);
    if (tier === 0) {
      zapAct(st, go, 420, from, to, S, 221, evolved ? 1.2 : 0.95);
      crackle(st, hit, to, S, 350, evolved ? 1.3 : 1);
      arcCut(st, hit - 70, to, ang + Math.PI / 2, S * (evolved ? 2.6 : 2), THUNDER[1]);
      smash(hit, to, THUNDER, evolved ? 1.7 : 1.3);
      shake(ctx, 8, hit);
      return hit;
    }
    if (tier === 1) {
      shout(t0 + 40, evolved ? 'GODSPEED!' : 'THUNDERCLAP AND FLASH!', THUNDER[1]);
      zapAct(st, go, 580, from, to, S, 231, 1.4);
      crackle(st, hit, to, S, 360, 1.4);
      if (evolved) for (const m of [-1, 1]) {
        const side = { x: (from.x + to.x) / 2 - Math.sin(ang) * S * 0.8 * m, y: (from.y + to.y) / 2 + Math.cos(ang) * S * 0.8 * m };
        zapAct(st, go + 40, 420, from, side, S, 241 + m, 0.7);
        zapAct(st, go + 90, 420, side, to, S, 251 + m, 0.7);
      }
      arcCut(st, hit - 60, to, ang + Math.PI / 2, S * 3, THUNDER[1]);
      arcCut(st, hit + 30, to, ang - Math.PI / 4, S * 2.2, THUNDER[2], -1);
      smash(hit, to, THUNDER, 2);
      flash(ctx, '#fff6a0', hit, 0.45);
      shake(ctx, 12, hit);
      return hit;
    }
    if (!evolved) {
      // Six-Fold: enam kilatan zigzag menyeberangi jalur, baru Zenitsu menembusnya.
      shout(t0 + 40, 'SIXFOLD!', THUNDER[1]);
      const side = (k: number, m: number) => ({ x: lerp(from.x, last.x, k) - Math.sin(ang) * S * 0.75 * m, y: lerp(from.y, last.y, k) + Math.cos(ang) * S * 0.75 * m });
      let prev: { x: number; y: number } = from;
      for (let i = 1; i <= 6; i++) {
        const next = i === 6 ? last : side(i / 6, i % 2 ? 1 : -1);
        zapAct(st, t0 + 300 + i * 80, 520 - i * 30, prev, next, S, 260 + i, 0.85);
        prev = next;
      }
      for (const [i, v] of victims.entries()) {
        arcCut(st, hit - 80 + i * 40, v, ang + (i % 2 ? 0.9 : -0.9), S * 2.2, THUNDER[1], i % 2 ? -1 : 1);
        crackle(st, hit + i * 40, v, S, 380 + i);
        smash(hit + i * 40, v, THUNDER, 1.4);
      }
    } else {
      // Dewa Api Petir: naga guntur menyapu seluruh jalur, tiap korban ikut tersetrum.
      shout(t0 + 40, 'HONOIKAZUCHI NO KAMI', THUNDER[1]);
      const reach = Math.hypot(last.x - from.x, last.y - from.y) + S * 1.2;
      const end = { x: from.x + Math.cos(ang) * reach, y: from.y + Math.sin(ang) * reach, size: S };
      st.act(go - 60, 700, (g, p, ms) => {
        const k = ease.out(clamp((p * 700) / 260));
        g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
        const head = { x: lerp(from.x, end.x, k), y: lerp(from.y, end.y, k) };
        flames(g, head.x, head.y + S * 0.4, ms, { colors: [...THUNDER], width: S * 1.3, rise: S * 1.6, size: S * 0.16, count: 22 });
        g.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 3; i++) zap(g, from, { ...head }, S, 280 + i * 7 + Math.floor(ms / 55), 1.7 - i * 0.5);
        g.translate(head.x, head.y);
        g.rotate(ang);
        g.fillStyle = THUNDER[1];
        g.strokeStyle = '#7a4a00';
        g.lineWidth = S * 0.06;
        for (const m of [-1, 1]) {
          g.beginPath();
          g.moveTo(-S * 0.3, m * S * 0.12);
          g.lineTo(S * 1.1, m * S * 0.5);
          g.lineTo(S * 0.55, m * S * 0.1);
          g.lineTo(-S * 0.8, m * S * 0.95);
          g.lineTo(-S * 0.5, m * S * 0.2);
          g.closePath();
          g.fill();
          g.stroke();
        }
      });
      for (const [i, v] of victims.entries()) {
        crackle(st, hit + i * 60, v, S, 390 + i, 1.2);
        smash(hit + i * 60, v, THUNDER, 1.6);
      }
    }
    st.freeze(hit, 110);
    flash(ctx, '#fff6a0', hit, 0.55);
    shake(ctx, 15, hit);
    return hit;
  },
};

/**
 * Potret korban jurus tarik (dipakai bersama `takes`): diam sampai `catchAt`, tersentak, diseret dari `to`
 * ke `beside` (terangkat `lift` petak di tengah jalan), lalu hancur pada `hit`. Waktu absolut dalam ms.
 */
function haul(ctx: FxContext, to: Point, beside: Point, catchAt: number, landed: number, hit: number, lift = 0) {
  const prey = ctx.before.pieces.find((v) => v.square === ctx.target);
  if (!prey) return;
  const el = put(ctx, 'ghost', to, 1, ctx.art(prey));
  ctx.layer.prepend(el); // di bawah kanvas, supaya rantai/tentakelnya melilit di atasnya
  const t0 = ctx.start, total = hit - t0 + 320;
  const at = (ms: number) => (ms - t0) / total;
  const dx = beside.x - to.x, dy = beside.y - to.y, up = lift * to.size;
  const move = (k: number, rise: number, more = '') => `translate(${dx * k}px, ${dy * k - rise}px) ${more}`;
  el.animate(
    [
      { transform: move(0, 0), opacity: 1, offset: 0 },
      { transform: move(0, 0, 'scale(1)'), opacity: 1, offset: at(catchAt) },
      { transform: move(-0.08, up * 0.3, 'scale(1.2) rotate(-14deg)'), opacity: 1, offset: at(catchAt + 90) },
      { transform: move(0.12, up * 0.7, 'scale(1.05) rotate(12deg)'), opacity: 1, offset: at(catchAt + 190) },
      { transform: move(0.55, up, 'scale(1.15) rotate(-4deg)'), opacity: 1, offset: at((catchAt + 190 + landed) / 2) },
      { transform: move(1, 0, 'scale(1.1) rotate(-8deg)'), opacity: 1, offset: at(landed) },
      { transform: move(1, 0, 'scale(1.25)'), opacity: 1, offset: at(hit + 60) },
      { transform: move(1, 0, 'scale(.3) rotate(40deg)'), opacity: 0, offset: 1 },
    ],
    { duration: total, delay: t0, fill: 'both', easing: 'linear' },
  );
}

// ----- Denji -----
const GORE = ['#6a0008', '#ff5a1a', '#ffd8b0'] as const;
const DENJI = { go: 480, dash: 190, rampage: 700, pulled: 1100 };

/** Bilah gergaji mesin dari (x, y) menghadap `a`, panjang `len`; giginya berputar mengikuti `ms`. */
function sawBar(g: CanvasRenderingContext2D, x: number, y: number, a: number, len: number, ms: number, alpha = 1) {
  if (len <= 4 || alpha <= 0) return;
  const h = len * 0.13;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  g.lineJoin = 'round';
  g.strokeStyle = '#14110f';
  g.lineWidth = len * 0.02;
  g.fillStyle = '#d4dbe6';
  g.beginPath();
  g.moveTo(len * 0.2, -h);
  g.lineTo(len * 0.9, -h);
  g.quadraticCurveTo(len * 1.08, 0, len * 0.9, h);
  g.lineTo(len * 0.2, h);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#6a6e78';
  for (let i = 0; i < 9; i++) {
    const k = ((i + ms / 45) % 9) / 9;
    for (const m of [-1, 1]) {
      const tx = len * (0.22 + 0.68 * (m < 0 ? k : 1 - k));
      g.beginPath();
      g.moveTo(tx, m * h);
      g.lineTo(tx + len * 0.06, m * h * 1.7);
      g.lineTo(tx + len * 0.075, m * h);
      g.fill();
      g.stroke();
    }
  }
  // Rumah mesin jingga.
  g.fillStyle = GORE[1];
  g.fillRect(0, -h * 1.45, len * 0.26, h * 2.9);
  g.strokeRect(0, -h * 1.45, len * 0.26, h * 2.9);
  g.restore();
}

const denji: HeroFx = {
  // Tarikan rantai: Denji baru maju ke petak korban setelah gergajinya kena.
  moveAt: (tier, evolved) => (tier === 1 ? DENJI.pulled : evolved && tier === 2 ? DENJI.rampage : DENJI.go),
  slide: () => DENJI.dash,
  takes: (tier) => tier === 1, // potret korban diseret efeknya sendiri
  evolve(ctx, _piece, at, delay) {
    // Chainsaw Man: tali starter ditarik, mesin meraung, bilah gergaji mencuat dari kepala dan lengan.
    const st = ctx.stage();
    const S = at.size;
    const born = 520;
    veil(st, delay, 2100, '20,0,0', 0.6);
    st.act(delay, born, (g, p) => {
      // Tali starter di dada ditarik tiga kali.
      const pull = Math.abs(Math.sin(p * Math.PI * 3));
      const hx = at.x + S * (0.3 + pull * 1.1), hy = at.y + S * (0.35 + pull * 0.5);
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = '#e8e0d0';
      g.lineWidth = S * 0.05;
      g.beginPath();
      g.moveTo(at.x, at.y + S * 0.25);
      g.lineTo(hx, hy);
      g.stroke();
      g.strokeStyle = '#14110f';
      g.lineWidth = S * 0.14;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(hx - S * 0.1, hy + S * 0.14);
      g.lineTo(hx + S * 0.1, hy - S * 0.14);
      g.stroke();
    });
    for (let i = 0; i < 3; i++) st.act(delay + i * 170, 300, (g, p) => bang(g, 'VROOM', at.x - S * (1.2 - i * 0.3), at.y - S * (0.4 + i * 0.45), p, { size: S * (0.22 + i * 0.06), color: GORE[1] }));
    st.act(delay + born, 1500, (g, p, ms) => {
      const q = ease.back(clamp(p * 3.2)), fade = 1 - ease.in(clamp((p - 0.78) / 0.22));
      const shudder = Math.sin(ms / 14) * S * 0.025;
      sawBar(g, at.x + shudder, at.y - S * 0.2, -Math.PI / 2, S * 2.1 * q, ms, fade);
      sawBar(g, at.x - S * 0.3, at.y + S * 0.2 + shudder, Math.PI + 0.35, S * 1.7 * q, ms, fade);
      sawBar(g, at.x + S * 0.3, at.y + S * 0.2 - shudder, -0.35, S * 1.7 * q, ms, fade);
      // Mulut bergerigi dan mata jingga.
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = fade;
      g.fillStyle = '#fff4e0';
      g.strokeStyle = '#14110f';
      g.lineWidth = S * 0.03;
      g.beginPath();
      for (let i = 0; i <= 8; i++) g.lineTo(at.x + S * (i / 8 - 0.5) * q, at.y + S * (i % 2 ? 0.36 : 0.18));
      for (let i = 8; i >= 0; i--) g.lineTo(at.x + S * (i / 8 - 0.5) * q, at.y + S * (i % 2 ? 0.42 : 0.56));
      g.closePath();
      g.fill();
      g.stroke();
      for (const m of [-1, 1]) glow(g, at.x + m * S * 0.25, at.y - S * 0.12, S * 0.22 * q, GORE[1], fade);
    });
    st.act(delay + born, 900, fading((g, ms) => droplets(g, at.x, at.y, ms, { colors: ['#ff1a2a', '#8a0010'], count: 30, speed: S * 2.2, life: 800, size: S * 0.07 })));
    for (let i = 0; i < 3; i++) st.act(delay + born + i * 140, 650, (g, p) => shockRing(g, at.x, at.y, p, S * (1.9 + i * 0.6), i % 2 ? GORE[2] : GORE[1], 7 - i * 2));
    st.act(delay + born, 450, (g, p) => speedLines(g, at.x, at.y, p, { inner: S * 0.4, outer: S * 2.4, color: GORE[1], count: 40, width: 2.4, seed: 73 }));
    st.act(delay + born + 250, 1200, (g, p) => bang(g, 'CHAINSAW MAN', at.x, at.y - S * 2.6, p, { size: S * 0.4, color: GORE[1] }));
    flash(ctx, '#ff7a3a', delay + born, 0.45);
    shake(ctx, 12, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    /** Gergaji menyayat di `c`: diayunkan turun sambil bergetar. */
    const carve = (at: number, c: Point, a: number, len: number) => {
      st.act(at - 150, 520, (g, p, ms) => {
        const swing = a - 1.3 + 1.6 * ease.in(clamp(p * 3.4));
        const sx = c.x - Math.cos(a) * len * 0.62 + Math.sin(ms / 12) * S * 0.04;
        const sy = c.y - Math.sin(a) * len * 0.62;
        sawBar(g, sx, sy, swing, len, ms, 1 - ease.in(clamp((p - 0.75) / 0.25)));
      });
      st.act(at, 600, fading((g, ms) => droplets(g, c.x, c.y, ms, { colors: ['#ff1a2a', '#8a0010'], count: 18, speed: S * 1.7, life: 520, size: S * 0.06 })));
    };
    aura(t0, 560, GORE, evolved ? 1.3 : 0.9);
    st.act(t0, 420, (g, p) => bang(g, 'VROOM!', from.x - S * 0.8, from.y - S * 0.3, p, { size: S * 0.26, color: GORE[1] }));
    if (tier === 1) {
      // Rantai diputar, dilempar, mengait sasaran, lalu menyeret bidaknya ke hadapan Denji.
      const throwAt = t0 + 260, catchAt = t0 + 500, landed = t0 + 940, hit = landed + 40;
      const step = (v: number) => Math.sign(Math.round(v / S)) * S;
      const beside = { x: from.x + step(to.x - from.x), y: from.y + step(to.y - from.y), size: S };
      veil(st, t0, 1800, '20,0,0', 0.55);
      shout(t0 + 40, evolved ? 'HELL CHAIN!' : 'CHAIN REEL!', GORE[1]);
      haul(ctx, to, beside, catchAt, landed, hit);
      if (evolved) {
        // Gerbang neraka: empat pusaran api di sekeliling korban, masing-masing menembakkan rantai membara
        // yang ikut mencengkeram sampai korban habis diseret.
        st.act(t0 + 200, hit - t0 + 200, (g, p, ms) => {
          const now = t0 + 200 + p * (hit - t0 + 200);
          const open = ease.back(clamp(ms / 260));
          const shoot = ease.out(clamp((now - catchAt + 140) / 160));
          const back = ease.in(clamp((now - catchAt - 190) / (landed - catchAt - 190)));
          const end = { x: lerp(to.x, beside.x, back), y: lerp(to.y, beside.y, back) };
          g.globalAlpha = 1 - ease.in(clamp((now - hit) / 200));
          for (let i = 0; i < 4; i++) {
            const a = Math.PI / 4 + (i * Math.PI) / 2;
            const gate = { x: to.x + Math.cos(a) * S * 1.75, y: to.y + Math.sin(a) * S * 1.75, size: S * 1.5 };
            glow(g, gate.x, gate.y, S * 0.9 * open, '#ff3a0a', 0.9);
            g.globalCompositeOperation = 'source-over';
            g.fillStyle = '#160204';
            g.beginPath();
            g.arc(gate.x, gate.y, Math.max(0, S * 0.4 * open), 0, TAU);
            g.fill();
            g.strokeStyle = '#ff5a1a';
            g.lineWidth = S * 0.08;
            for (let j = 0; j < 3; j++) {
              g.beginPath();
              g.arc(gate.x, gate.y, Math.max(0, S * (0.18 + j * 0.13) * open), now / 90 + j * 2, now / 90 + j * 2 + 4);
              g.stroke();
            }
            if (shoot <= 0) continue;
            g.shadowColor = '#ff3a0a';
            g.shadowBlur = S * 0.3;
            chain(g, gate, { ...end, size: S }, shoot, '#ffb060', 1, Math.sin(now / 30 + i) * S * 0.18 * (1 - back));
            g.shadowBlur = 0;
          }
        });
        // Pemakan Iblis: kolam neraka terbuka di bawah korban, rahang berbola mata jingga mengatup dari atas-bawah.
        st.act(landed - 160, 960, (g, p, ms) => {
          const t = p * 960;
          const rise = ease.out(clamp(t / 180));
          const bite = ease.in(clamp((t - 200) / 120));
          g.globalAlpha = 1 - ease.in(clamp((t - 700) / 260));
          g.globalCompositeOperation = 'source-over';
          g.fillStyle = '#160204';
          g.strokeStyle = '#ff5a1a';
          g.lineWidth = S * 0.08;
          g.beginPath();
          g.ellipse(beside.x, beside.y + S * 0.3, S * 1.25 * rise, S * 0.5 * rise, 0, 0, TAU);
          g.fill();
          g.stroke();
          g.lineJoin = 'round';
          for (const m of [-1, 1]) {
            const y = beside.y + m * S * (1.45 - 1.2 * bite) * rise;
            g.fillStyle = '#3a060a';
            g.strokeStyle = '#14060a';
            g.lineWidth = S * 0.05;
            g.beginPath();
            g.moveTo(beside.x - S * 1.1 * rise, y);
            g.quadraticCurveTo(beside.x, y + m * S * 1.25 * rise, beside.x + S * 1.1 * rise, y);
            g.closePath();
            g.fill();
            g.stroke();
            g.fillStyle = '#fff4e0';
            for (let i = 0; i < 6; i++) {
              const x = beside.x + S * (-0.95 + i * 0.33) * rise, long = i === 1 || i === 4 ? 0.62 : 0.4;
              g.beginPath();
              g.moveTo(x, y);
              g.lineTo(x + S * 0.14, y - m * S * long * rise);
              g.lineTo(x + S * 0.28, y);
              g.closePath();
              g.fill();
              g.stroke();
            }
          }
          for (const m of [-1, 1]) {
            const ex = beside.x + m * S * 0.45, ey = beside.y - S * (1.75 - 1.2 * bite) * rise;
            glow(g, ex, ey, S * 0.3 * rise, '#ff8a1a', 1);
          }
          if (t > 320) bang(g, 'CHOMP!', beside.x, beside.y - S * 1.15, clamp((t - 320) / 500), { size: S * 0.34, color: '#ff8a1a' });
        });
        shake(ctx, 13, landed + 160);
        flash(ctx, '#8a0008', landed + 160, 0.45);
      }
      st.act(t0, hit - t0 + 260, (g, p) => {
        const now = t0 + p * (hit - t0 + 260);
        const out = ease.out(clamp((now - throwAt) / (catchAt - throwAt)));
        const back = ease.in(clamp((now - catchAt - 190) / (landed - catchAt - 190)));
        const end = { x: lerp(to.x, beside.x, back), y: lerp(to.y, beside.y, back), size: S };
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1 - ease.in(clamp((now - hit) / 260));
        g.shadowColor = '#000';
        g.shadowBlur = S * 0.12;
        if (now < throwAt) {
          // Kait diputar di atas kepala sebelum dilempar.
          const a = ang + (now - t0) / 38;
          const tip = { x: from.x + Math.cos(a) * S * 0.95, y: from.y + Math.sin(a) * S * 0.95, size: S };
          chain(g, { ...from, size: S * 1.7 }, tip, 1, '#e4e9f2');
          return;
        }
        // Rantai bergetar saat tegang menyeret.
        const taut = back > 0 && back < 1 ? Math.sin(now / 16) * S * 0.07 : 0;
        chain(g, { ...from, size: S * 1.9 }, end, out, evolved ? '#ff8a1a' : '#e4e9f2', 1, taut);
        const tipX = lerp(from.x, end.x, out), tipY = lerp(from.y, end.y, out);
        // Kepala kait bercakar.
        g.save();
        g.translate(tipX, tipY);
        g.rotate(ang);
        g.fillStyle = '#e4e9f2';
        g.strokeStyle = '#14110f';
        g.lineWidth = S * 0.04;
        for (const m of [-1, 1]) {
          g.beginPath();
          g.moveTo(-S * 0.1, m * S * 0.06);
          g.quadraticCurveTo(S * 0.5, m * S * 0.62, -S * 0.22, m * S * 0.55);
          g.quadraticCurveTo(S * 0.18, m * S * 0.36, -S * 0.05, m * S * 0.18);
          g.closePath();
          g.fill();
          g.stroke();
        }
        g.restore();
        // Lilitan di badan korban.
        if (out >= 1) {
          g.strokeStyle = '#e4e9f2';
          g.lineWidth = S * 0.09;
          g.setLineDash([S * 0.2, S * 0.07]);
          for (const [r, tilt] of [[0.52, 0.35], [0.5, -0.35]] as const) {
            g.beginPath();
            g.ellipse(end.x, end.y, S * r, S * r * 0.34, tilt, 0, TAU);
            g.stroke();
          }
        }
      });
      smash(catchAt, to, GORE, 0.9);
      shake(ctx, 5, catchAt);
      // Debu dan percikan di jalur seretan.
      for (let i = 0; i < 4; i++) {
        const k = (i + 0.5) / 4;
        const spot = { x: lerp(to.x, beside.x, k), y: lerp(to.y, beside.y, k) };
        const when = catchAt + 190 + (landed - catchAt - 190) * Math.sqrt(k);
        st.act(when, 500, (g, p) => smokeCloud(g, spot.x, spot.y + S * 0.3, p, S * 0.6, 310 + i, '#8a6a5a'));
        st.act(when, 380, fading((g, ms) => burst(g, spot.x, spot.y + S * 0.35, ms, { colors: ['#ffd23a', '#ff8a1a'], count: 9, speed: S * 1.2, life: 340, size: S * 0.05, seed: 320 + i })));
      }
      if (!evolved) carve(hit, beside, ang, S * 1.8);
      st.freeze(hit, 100);
      smash(hit, beside, GORE, evolved ? 1.8 : 1.4);
      shake(ctx, evolved ? 13 : 9, hit);
      return hit;
    }
    const rampage = evolved && tier === 2;
    const go = t0 + (rampage ? DENJI.rampage : DENJI.go);
    const hit = go + DENJI.dash - 40;
    if (tier === 0) {
      carve(hit, to, ang, S * (evolved ? 2.1 : 1.7));
      if (evolved) for (const m of [-1, 1]) carve(hit + 90, to, ang + m * 1.4, S * 1.7);
      smash(hit, to, GORE, evolved ? 1.8 : 1.3);
      shake(ctx, evolved ? 11 : 8, hit);
      return hit;
    }
    veil(st, t0, rampage ? 2000 : 1500, '20,0,0', rampage ? 0.65 : 0.45);
    shout(t0 + 40, rampage ? 'RAMPAGE!' : 'FERAL MODE!', GORE[1]);
    // Gergaji berputar mengelilingi sasaran, mencabik semua yang menempel.
    st.act(go, rampage ? 900 : 600, (g, p, ms) => {
      const q = ease.back(clamp(p * 4)), fade = 1 - ease.in(clamp((p - 0.7) / 0.3));
      const arms = rampage ? 4 : 2;
      for (let i = 0; i < arms; i++) {
        const a = ms / (rampage ? 55 : 75) + (i * TAU) / arms;
        sawBar(g, to.x + Math.cos(a) * S * 0.25, to.y + Math.sin(a) * S * 0.25, a, S * (rampage ? 1.9 : 1.45) * q, ms, fade);
      }
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 0.7 * fade;
      g.strokeStyle = GORE[1];
      g.lineWidth = S * 0.1;
      g.beginPath();
      g.arc(to.x, to.y, S * (rampage ? 1.9 : 1.4) * q, ms / 60, ms / 60 + 4.5);
      g.stroke();
    });
    for (const [i, v] of victims.entries()) {
      smash(hit + i * 70, v, GORE, rampage ? 1.6 : 1.3);
      st.act(hit + i * 70, 700, fading((g, ms) => droplets(g, v.x, v.y, ms, { colors: ['#ff1a2a', '#8a0010'], count: 20, speed: S * 1.8, life: 560, size: S * 0.06 })));
    }
    if (rampage) {
      st.freeze(hit, 160);
      flash(ctx, '#8a0008', hit, 0.6);
    }
    shake(ctx, rampage ? 16 : 11, hit);
    return hit;
  },
};

// ----- Kirito -----
const SAO = ['#0a4a8a', '#3ad0ff', '#e8fbff'] as const;
const KIRITO = { go: 380, dash: 170, stream: 760 };

/** Pedang lurus berujung di (x, y) menghadap `a`: Elucidator (gelap) atau Dark Repulser (biru es). */
function saoSword(g: CanvasRenderingContext2D, x: number, y: number, a: number, len: number, blade: string, edge: string) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(len, len);
  g.lineJoin = 'round';
  g.fillStyle = blade;
  g.strokeStyle = edge;
  g.lineWidth = 0.022;
  g.beginPath();
  for (const [px, py] of [[0, 0], [-0.13, -0.06], [-0.74, -0.06], [-0.74, 0.06], [-0.13, 0.06]] as const) g.lineTo(px, py);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#d8b040';
  g.fillRect(-0.78, -0.14, 0.04, 0.28);
  g.fillStyle = '#2a1c14';
  g.fillRect(-0.98, -0.03, 0.2, 0.06);
  g.restore();
}

/** Kotak-kotak data biru yang berhamburan saat korban "pecah" seperti di dalam permainan. */
function voxels(st: Stage, at: number, v: Point, S: number, seed: number) {
  st.act(at, 650, (g, p) => {
    const rand = rng(seed);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1 - ease.in(p);
    for (let i = 0; i < 16; i++) {
      const a = rand() * TAU, d = S * (0.2 + rand() * 1.3) * ease.out(p), size = S * (0.05 + rand() * 0.09) * (1 - p * 0.5);
      g.fillStyle = i % 3 ? SAO[1] : SAO[2];
      g.fillRect(v.x + Math.cos(a) * d - size, v.y + Math.sin(a) * d - size - S * 0.5 * p, size * 2, size * 2);
    }
  });
}

const kirito: HeroFx = {
  moveAt: (tier, evolved) => (tier === 2 ? KIRITO.stream : evolved && tier === 1 ? KIRITO.stream : KIRITO.go),
  slide: () => KIRITO.dash,
  evolve(ctx, _piece, at, delay) {
    // Dual Blades: jendela menu terbuka, dua pedang turun menyilang, cincin data berputar.
    const st = ctx.stage();
    const S = at.size;
    const born = 520;
    veil(st, delay, 2100, '0,10,24', 0.6);
    st.act(delay, 640, (g, p) => {
      const q = ease.back(clamp(p * 3));
      g.globalAlpha = 1 - ease.in(clamp((p - 0.8) / 0.2));
      for (let i = 0; i < 4; i++) {
        const y = at.y - S * 1.9 + i * S * 0.32;
        g.fillStyle = i === Math.floor(p * 4) ? '#f0a020' : 'rgba(232,251,255,0.9)';
        g.fillRect(at.x + S * 0.7, y, S * 1.5 * clamp(q * 1.4 - i * 0.12), S * 0.24);
      }
      g.strokeStyle = SAO[1];
      g.lineWidth = S * 0.05;
      g.beginPath();
      g.arc(at.x, at.y, S * 0.75, -Math.PI / 2, -Math.PI / 2 + TAU * p);
      g.stroke();
    });
    st.act(delay + born, 1500, (g, p) => {
      const k = ease.in(clamp(p * 5));
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - ease.in(clamp((p - 0.78) / 0.22));
      for (const [m, blade, edge] of [[-1, '#1c1c26', SAO[1]], [1, '#bff0ff', '#ffffff']] as const) {
        const a = Math.PI / 2 + m * 0.6;
        saoSword(g, at.x - m * S * 0.95, lerp(at.y - S * 3.5, at.y + S * 0.6, k), a, S * 2.6, blade, edge);
      }
    });
    st.act(delay + born, 1400, (g, p, ms) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
      for (let j = 0; j < 2; j++) {
        const r = S * (1.3 + j * 0.45) * ease.out(clamp(p * 2.5));
        g.strokeStyle = j ? SAO[0] : SAO[1];
        g.lineWidth = S * 0.06;
        g.setLineDash([S * 0.3, S * 0.14]);
        g.beginPath();
        g.ellipse(at.x, at.y + S * 0.3, r, r * 0.36, 0, ms / 300 * (j ? -1 : 1), ms / 300 * (j ? -1 : 1) + TAU);
        g.stroke();
      }
    });
    voxels(st, delay + born, at, S * 1.6, 401);
    for (let i = 0; i < 2; i++) st.act(delay + born + i * 160, 650, (g, p) => shockRing(g, at.x, at.y, p, S * (2 + i * 0.7), SAO[1], 6));
    st.act(delay + born + 250, 1200, (g, p) => bang(g, 'DUAL BLADES', at.x, at.y - S * 2.4, p, { size: S * 0.4, color: SAO[1] }));
    flash(ctx, '#bff0ff', delay + born, 0.45);
    shake(ctx, 9, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const colors = evolved ? [SAO[2], '#3a3a52'] : [SAO[1], SAO[1]];
    const long = tier === 2 || (evolved && tier === 1);
    const go = t0 + (long ? KIRITO.stream : KIRITO.go);
    const hit = go + KIRITO.dash - 30;
    /** Satu sayatan pendek lewat `c` dengan sudut `a`: garis meruncing berinti putih. */
    const streak = (at: number, c: Point, a: number, len: number, color: string) =>
      st.act(at, 300, (g, p) => {
        const k = ease.out(clamp(p * 3.5));
        const x1 = c.x - Math.cos(a) * len / 2, y1 = c.y - Math.sin(a) * len / 2;
        g.globalCompositeOperation = 'source-over';
        bladeLine(g, x1, y1, x1 + Math.cos(a) * len * k, y1 + Math.sin(a) * len * k, 1, 1 - ease.in(p), { color, width: S * 0.16 });
      });
    // Pedang bersinar (Sword Skill) saat ancang-ancang.
    aura(t0, go - t0 + 80, SAO, long ? 1.1 : 0.7);
    st.act(t0, go - t0 + 60, (g, p) => {
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - ease.in(clamp((p - 0.85) / 0.15));
      const q = ease.back(clamp(p * 2.5));
      const blades = evolved ? [[1, '#1c1c26'], [-1, '#bff0ff']] as const : [[1, '#1c1c26']] as const;
      for (const [m, blade] of blades) saoSword(g, from.x + Math.cos(ang + m * 1.9) * S * 1.1 * q, from.y + Math.sin(ang + m * 1.9) * S * 1.1 * q, ang + m * 1.9, S * 1.25, blade, SAO[1]);
    });
    if (tier === 0) {
      streak(hit - 40, to, ang, S * 3, colors[0]!);
      if (evolved) streak(hit + 40, to, ang + Math.PI / 2, S * 2.4, colors[1]!);
      arcCut(st, hit - 60, to, ang + Math.PI / 2, S * 2.1, SAO[1]);
      voxels(st, hit, to, S, 411);
      smash(hit, to, SAO, 1.3);
      shake(ctx, 8, hit);
      return hit;
    }
    veil(st, t0, long ? 2000 : 1500, '0,10,24', long ? 0.6 : 0.45);
    const eclipse = evolved && tier === 2;
    shout(t0 + 40, !evolved && tier === 1 ? 'HORIZONTAL SQUARE!' : eclipse ? 'THE ECLIPSE!' : 'STARBURST STREAM!', SAO[1]);
    let last = hit;
    if (!evolved && tier === 1) {
      // Empat sayatan membentuk kotak mengelilingi sasaran, lalu kotaknya menyala.
      const r = S * 0.95;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        streak(hit + i * 80, { x: to.x + Math.cos(a) * r, y: to.y + Math.sin(a) * r, size: S }, a + Math.PI / 2, r * 2.3, SAO[1]);
      }
      last = hit + 320;
      st.act(last, 500, (g, p) => {
        g.globalAlpha = 1 - ease.in(p);
        g.strokeStyle = SAO[2];
        g.lineWidth = S * 0.12 * (1 - p * 0.6);
        const half = r * (1 + p * 0.35);
        g.strokeRect(to.x - half, to.y - half, half * 2, half * 2);
      });
    } else {
      // Rentetan sayatan bergantian dua warna; The Eclipse lebih panjang dan berakhir dengan gerhana.
      const n = eclipse ? 22 : 12;
      const gap = eclipse ? 38 : 48;
      const all = [to, ...victims.filter((v) => v !== to)];
      for (let i = 0; i < n; i++) {
        const c = all[i % all.length]!;
        streak(hit - 120 + i * gap, c, ang + i * 2.4, S * (2 + (i % 3) * 0.4), colors[i % 2]!);
      }
      last = hit - 120 + n * gap;
      if (eclipse) {
        st.act(last - 200, 900, (g, p) => {
          const r = S * 1.5 * ease.out(clamp(p * 2.2));
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
          g.fillStyle = 'rgba(4,8,20,0.85)';
          g.strokeStyle = SAO[1];
          g.lineWidth = S * 0.14;
          g.beginPath();
          g.arc(to.x, to.y, r, 0, TAU);
          g.fill();
          g.stroke();
          g.strokeStyle = SAO[2];
          g.lineWidth = S * 0.07;
          g.beginPath();
          g.arc(to.x + r * 0.12, to.y - r * 0.12, r, -1.9, 0.6);
          g.stroke();
        });
      }
    }
    st.freeze(last, 120);
    for (const [i, v] of victims.entries()) {
      voxels(st, last + i * 40, v, S, 420 + i);
      smash(last + i * 40, v, SAO, eclipse ? 1.6 : 1.3);
    }
    flash(ctx, '#bff0ff', last, 0.45);
    shake(ctx, eclipse ? 15 : 11, last);
    return last;
  },
};

// ----- Todoroki -----
const FROST = ['#2a6a9a', '#9fe4ff', '#f0fcff'] as const;
const HELL = ['#b01800', '#ff6a1a', '#ffe8a0'] as const;
const TODO = { go: 360, dash: 180 };
const ICE_EDGE = '#2a6a9a';

/** Deretan kristal es tumbuh berurutan dari `a` ke `b`. */
function iceRow(st: Stage, at: number, a: Point, b: Point, S: number, height: number, dur: number) {
  const n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (S * 0.5)));
  for (let i = 1; i <= n; i++) {
    const c = { x: lerp(a.x, b.x, i / n) + (i % 2 ? 1 : -1) * S * 0.16, y: lerp(a.y, b.y, i / n) + S * 0.25, size: S * (0.6 + (i % 3) * 0.12) };
    iceSpire(st, at + i * 45, c, S * height * (0.55 + (i / n) * 0.6), dur - i * 45);
  }
}

const todoroki: HeroFx = {
  moveAt: (tier) => (tier === 0 ? TODO.go : undefined),
  slide: () => TODO.dash,
  evolve(ctx, _piece, at, delay) {
    // Phosphor: es merambat di kiri, api menyembur di kanan, lalu keduanya menyatu jadi pendar putih.
    const st = ctx.stage();
    const S = at.size;
    const born = 520;
    veil(st, delay, 2100, '10,8,24', 0.6);
    for (let i = 0; i < 4; i++) iceSpire(st, delay + i * 100, { x: at.x - S * (0.45 + i * 0.42), y: at.y + S * 0.5, size: S * 0.75 }, S * (2.2 - i * 0.35), 1800 - i * 100);
    st.act(delay + 120, 1700, (g, p, ms) => {
      g.globalAlpha = ease.pulse(p, 0.15, 0.8);
      for (let i = 0; i < 3; i++) flames(g, at.x + S * (0.55 + i * 0.5), at.y + S * 0.55, ms, { colors: [...HELL], width: S * 0.8, rise: S * (2.4 - i * 0.55), size: S * 0.16, count: 14, seed: 31 + i });
    });
    st.act(delay + born, 1300, (g, p, ms) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
      // Dua pita melingkar, dingin dan panas, berputar berlawanan.
      for (const [color, dir] of [[FROST[1], 1], [HELL[1], -1]] as const) {
        g.strokeStyle = color;
        g.lineWidth = S * 0.13;
        g.lineCap = 'round';
        const r = S * 1.25 * ease.back(clamp(p * 2.6));
        const a = (ms / 170) * dir;
        g.beginPath();
        g.arc(at.x, at.y, Math.max(0, r), a, a + 2.4);
        g.stroke();
      }
      glow(g, at.x, at.y, S * 1.3 * ease.out(clamp(p * 3)), '#ffffff', 0.7 * (1 - p));
    });
    for (let i = 0; i < 2; i++) st.act(delay + born + i * 160, 650, (g, p) => shockRing(g, at.x, at.y, p, S * (2 + i * 0.7), i ? HELL[1] : FROST[1], 6));
    st.act(delay + born + 250, 1200, (g, p) => bang(g, 'PHOSPHOR', at.x, at.y - S * 2.6, p, { size: S * 0.42, color: FROST[2] }));
    flash(ctx, '#f0fcff', delay + born, 0.5);
    shake(ctx, 10, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, last, victims, dist, shout, aura, smash } = d;
    /** Embun beku memecah di `v`. */
    const chill = (at: number, v: Point, size: number) => {
      st.act(at, 450, (g, p) => shockRing(g, v.x, v.y, p, S * size, FROST[1], 6));
      st.act(at, 600, fading((g, ms) => burst(g, v.x, v.y, ms, { colors: [...FROST], count: 14, speed: S * 1.3, life: 550, size: S * 0.06, seed: 431 })));
    };
    const end = { x: from.x + Math.cos(ang) * (dist(last) + S * 0.4), y: from.y + Math.sin(ang) * (dist(last) + S * 0.4), size: S };
    if (evolved && tier === 0) {
      // Phosphor: tubuhnya berpendar putih, lalu melesat sebagai garis cahaya.
      const go = t0 + TODO.go, hit = go + TODO.dash - 30;
      veil(st, t0, 900, '10,8,24', 0.45);
      st.act(t0, TODO.go + TODO.dash, (g, p) => {
        const k = 1 - (1 - clamp((p * (TODO.go + TODO.dash) - TODO.go) / TODO.dash)) ** 2;
        const x = lerp(from.x, to.x, k), y = lerp(from.y, to.y, k);
        glow(g, x, y, S * (0.7 + 0.5 * p), '#ffffff', 0.9);
        for (let n = 0; n < 2; n++) shockRing(g, x, y, 1 - ((p * 2 + n * 0.5) % 1), S * 1.2, n ? HELL[2] : FROST[1], 4);
      });
      st.act(go, 380, (g, p) => {
        g.globalCompositeOperation = 'source-over';
        bladeLine(g, from.x, from.y, lerp(from.x, to.x, ease.out(clamp(p * 2.5))), lerp(from.y, to.y, ease.out(clamp(p * 2.5))), 1, 1 - ease.in(p), { color: '#ffffff', width: S * 0.55 });
      });
      st.act(hit, 500, (g, p) => {
        glow(g, to.x, to.y, S * (1.2 + p), '#ffffff', 1 - p);
        speedLines(g, to.x, to.y, p, { inner: S * 0.3, outer: S * 2.4, color: '#ffffff', count: 36, width: 2.4, seed: 449 });
      });
      smash(hit, to, FROST, 1.6);
      flash(ctx, '#ffffff', hit, 0.5);
      shake(ctx, 9, hit);
      return hit;
    }
    if (evolved && tier === 1) {
      // Glacier: satu gunung es raksasa menyeruak dari kaki Todoroki dan menelan seluruh jalur.
      const grow = t0 + 500, hit = grow + 300;
      veil(st, t0, 2100, '6,16,32', 0.6);
      aura(t0, 700, FROST, 1.4);
      shout(t0 + 40, 'GLACIER!', FROST[1]);
      st.act(grow - 120, 500, (g, p) => shockRing(g, from.x, from.y + S * 0.35, p, S * 1.6, FROST[1], 9));
      // Puncak-puncak tegak di sepanjang jalur, makin tinggi ke ujung; digambar dari yang paling belakang.
      const rand = rng(457);
      const peaks = Array.from({ length: 16 }, (_, n) => {
        const q = n / 15;
        return { q, x: lerp(from.x, end.x, q) + (rand() - 0.5) * S * 1.1, y: lerp(from.y, end.y, q) + S * 0.35 + (rand() - 0.5) * S * 0.3, w: S * (0.45 + q * 0.4), h: S * (0.9 + q * 2 + rand() * 0.6) };
      }).sort((a, b) => a.y - b.y);
      st.act(grow, 1500, (g, p) => {
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 0.95 * (1 - ease.in(clamp((p - 0.72) / 0.28)));
        g.lineJoin = 'round';
        g.strokeStyle = ICE_EDGE;
        g.lineWidth = S * 0.035;
        for (const c of peaks) {
          const h = c.h * ease.back(clamp((p * 1500 - c.q * 260) / 240));
          if (h <= 1) continue;
          const tipX = c.x + (c.q - 0.5) * S * 0.3;
          // Sisi terang di kiri, sisi gelap di kanan, supaya berbentuk bongkah.
          for (const [color, side] of [[FROST[2], -1], [FROST[1], 1]] as const) {
            g.fillStyle = color;
            g.beginPath();
            g.moveTo(c.x, c.y + S * 0.12);
            g.lineTo(c.x + side * c.w, c.y);
            g.lineTo(c.x + side * c.w * 0.45, c.y - h * 0.55);
            g.lineTo(tipX, c.y - h);
            g.closePath();
            g.fill();
            g.stroke();
          }
        }
      });
      for (const [i, v] of (victims.length ? victims : [to]).entries()) chill(hit + i * 40, v, 1.6);
      st.act(hit, 900, (g, p) => {
        for (const k of [0.35, 0.7, 1]) smokeCloud(g, lerp(from.x, end.x, k), lerp(from.y, end.y, k) + S * 0.3, p, S * 0.9, 461, '#dff4ff');
      });
      st.freeze(hit, 140);
      flash(ctx, '#e8faff', hit, 0.5);
      shake(ctx, 15, hit);
      return hit;
    }
    if (evolved) {
      // Great Glacial Heatwave: es mengurung area 3x3, lalu panas menembusnya dan semuanya meledak.
      const trap = t0 + 420, fire = t0 + 1100, hit = fire + 180;
      veil(st, t0, 2500, '24,8,6', 0.6);
      aura(t0, 500, FROST, 1.2);
      aura(t0 + 500, fire - t0 - 400, HELL, 1.5);
      shout(t0 + 40, 'GREAT GLACIAL HEATWAVE!', HELL[1]);
      st.act(trap, hit - trap, (g, p) => {
        const k = ease.back(clamp(p * 3)), hot = ease.in(clamp((p - 0.6) / 0.4));
        g.globalCompositeOperation = 'source-over';
        g.lineJoin = 'round';
        const half = S * 1.5 * k;
        g.fillStyle = 'rgba(159,228,255,0.35)';
        g.strokeStyle = hot > 0.3 ? HELL[1] : FROST[2];
        g.lineWidth = S * 0.09;
        g.fillRect(to.x - half, to.y - half, half * 2, half * 2);
        g.strokeRect(to.x - half, to.y - half, half * 2, half * 2);
      });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        iceSpire(st, trap + i * 35, { x: to.x + Math.cos(a) * S * 1.45, y: to.y + Math.sin(a) * S * 1.3, size: S * 0.7 }, S * 1.3, hit - trap - i * 35);
      }
      st.act(fire, hit - fire + 60, (g, p) => {
        const k = ease.in(clamp(p * 1.3));
        const x = lerp(from.x, to.x, k), y = lerp(from.y, to.y, k);
        fireball(g, x, y, 0.35, S * 0.9, HELL[1]);
        g.globalCompositeOperation = 'source-over';
        bladeLine(g, lerp(from.x, x, 0.3), lerp(from.y, y, 0.3), x, y, 1, 0.8, { color: HELL[1], width: S * 0.4 });
      });
      st.act(hit, 700, (g, p) => {
        fireball(g, to.x, to.y, p, S * 2.6, '#ff6a1a');
        for (let n = 0; n < 2; n++) shockRing(g, to.x, to.y, clamp(p * 1.4 - n * 0.2), S * (2.6 + n * 0.8), n ? '#ffffff' : HELL[1], 10);
      });
      st.act(hit, 900, fading((g, ms) => debris(g, to.x, to.y, ms, { speed: S * 3, size: S * 0.13, count: 30, life: 850, color: '#bfeaff' })));
      st.act(hit + 100, 1100, (g, p) => smokeCloud(g, to.x, to.y, p, S * 1.9, 467, '#e8e0e0'));
      st.freeze(hit, 180);
      for (const v of victims) smash(hit + 60, v, HELL, 1.6);
      flash(ctx, '#ffffff', hit, 0.75);
      shake(ctx, 17, hit);
      return hit;
    }
    if (tier === 0) {
      // Meluncur di atas jalur es lalu memukul.
      const go = t0 + TODO.go, hit = go + TODO.dash - 30;
      aura(t0, TODO.go + 100, FROST, 0.8);
      iceRow(st, go - 140, from, to, S, 0.6, 800);
      chill(hit, to, 1.2);
      smash(hit, to, FROST, 1.1);
      shake(ctx, 7, hit);
      return hit;
    }
    if (tier === 1) {
      // Dinding Es: hentakan kaki, lalu deretan kristal menjalar menelan seluruh jalur.
      const grow = t0 + 420, hit = grow + 320;
      veil(st, t0, 1600, '6,16,32', 0.5);
      aura(t0, 600, FROST, 1);
      shout(t0 + 40, 'ICE WALL!', FROST[1]);
      st.act(grow - 100, 500, (g, p) => shockRing(g, from.x, from.y + S * 0.35, p, S * 1.2, FROST[1], 7));
      iceRow(st, grow, from, end, S, 1.7, 1200);
      for (const [i, v] of (victims.length ? victims : [to]).entries()) chill(hit + i * 50, v, 1.4);
      chill(hit, to, 1.4);
      flash(ctx, '#e8faff', hit, 0.4);
      shake(ctx, 9, hit);
      return hit;
    }
    // Semburan Api: lidah api bergulung dari tangan kiri.
    const fire = t0 + 480, hit = fire + 300;
    veil(st, t0, 1600, '24,8,6', 0.55);
    aura(t0, fire - t0 + 100, HELL, 1.1);
    shout(t0 + 40, 'FLAME BURST!', HELL[1]);
    // Semburan: lidah api bergulung dilepas beruntun dari tangan kiri, makin lebar makin jauh.
    st.act(fire, 820, (g, p, ms) => {
      const reach = dist(to) + S * 0.35;
      const rand = rng(439);
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 34; i++) {
        const born = (i / 34) * 420, side = rand() - 0.5, speed = 0.8 + rand() * 0.4, size = 0.7 + rand() * 0.6;
        const k = ((ms - born) / 300) * speed;
        if (k <= 0 || k >= 1.25) continue;
        const d = S * 0.3 + Math.min(1, k) * reach;
        const off = side * S * (0.25 + 1.1 * k) + Math.sin(ms / 45 + i) * S * 0.08;
        const x = from.x + Math.cos(ang) * d - Math.sin(ang) * off, y = from.y + Math.sin(ang) * d + Math.cos(ang) * off;
        const r = S * (0.14 + 0.34 * k) * size;
        // Muda: putih kekuningan; menua jadi jingga, merah, lalu memudar.
        g.globalAlpha = 1 - clamp((k - 0.75) / 0.5);
        const color = k < 0.25 ? HELL[2] : k < 0.6 ? HELL[1] : HELL[0];
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r);
        g.quadraticCurveTo(x - Math.sin(ang) * r, y + Math.cos(ang) * r, x - Math.cos(ang) * r * 2.1, y - Math.sin(ang) * r * 2.1);
        g.quadraticCurveTo(x + Math.sin(ang) * r, y - Math.cos(ang) * r, x + Math.cos(ang) * r, y + Math.sin(ang) * r);
        g.fill();
        if (k < 0.6) glow(g, x, y, r * 1.5, color, 0.45);
        g.globalCompositeOperation = 'source-over';
      }
    });
    st.act(fire, 800, (g, p, ms) => flames(g, from.x + Math.cos(ang) * S * 0.45, from.y + Math.sin(ang) * S * 0.45 + S * 0.2, ms, { colors: [...HELL], width: S * 0.6, rise: S, size: S * 0.12, count: 10, alpha: 1 - ease.in(p) }));
    st.act(fire + 150, 900, fading((g, ms) => burst(g, to.x, to.y, ms, { colors: [...HELL], count: 22, speed: S * 1.6, life: 750, size: S * 0.05, seed: 443, gravity: -S * 2 })));
    const burnAt = 1.3;
    st.act(hit, 700, (g, p) => {
      glow(g, to.x, to.y, S * burnAt * (1 + p * 0.4), HELL[1], 1 - p);
      shockRing(g, to.x, to.y, p, S * (burnAt + 0.4), HELL[1], 9);
    });
    st.act(hit, 900, (g, p, ms) => flames(g, to.x, to.y + S * 0.5, ms, { colors: [...HELL], width: S * burnAt, rise: S * burnAt * 1.3, size: S * 0.19, count: 26, alpha: 1 - ease.in(p) }));
    st.act(hit, 900, (g, p) => smokeCloud(g, to.x, to.y - S * 0.3, p, S * burnAt * 0.8, 441, '#7a6a68'));
    st.freeze(hit, 90);
    for (const v of victims) smash(hit, v, HELL, 1.2);
    flash(ctx, '#ff8a3a', hit, 0.4);
    shake(ctx, 10, hit);
    return hit;
  },
};

// ----- Mob -----
const PSY = ['#3a1a7a', '#8a5cff', '#d8fff6'] as const;
const MOB = { go: 420, dash: 180, pulled: 1100 };

/** Cincin psikis lonjong yang berdenyut mengelilingi `c`. */
function psyRings(g: CanvasRenderingContext2D, c: Point, r: number, ms: number, width: number) {
  for (let i = 0; i < 3; i++) {
    g.strokeStyle = i % 2 ? PSY[2] : PSY[1];
    g.lineWidth = width;
    g.beginPath();
    g.ellipse(c.x, c.y, Math.max(0, r * (0.7 + i * 0.22)), Math.max(0, r * (0.34 + i * 0.1)), i * 1.05 + ms / (260 + i * 90), 0, TAU);
    g.stroke();
  }
}

/** Kerikil yang terangkat dari lantai oleh tenaga psikis. */
function pebbles(st: Stage, at: number, dur: number, c: Point, S: number, spread: number, seed: number) {
  st.act(at, dur, (g, p) => {
    const rand = rng(seed);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = ease.pulse(p, 0.15, 0.75);
    g.fillStyle = '#6a6078';
    g.strokeStyle = PSY[2];
    g.lineWidth = S * 0.02;
    for (let i = 0; i < 12; i++) {
      const x = c.x + (rand() - 0.5) * S * spread, y = c.y + S * 0.6 - ease.out(p) * S * (0.5 + rand() * 1.8), r = S * (0.06 + rand() * 0.11);
      g.beginPath();
      g.moveTo(x - r, y);
      g.lineTo(x - r * 0.2, y - r);
      g.lineTo(x + r, y - r * 0.3);
      g.lineTo(x + r * 0.5, y + r * 0.8);
      g.closePath();
      g.fill();
      g.stroke();
    }
  });
}

const mob: HeroFx = {
  moveAt: (tier, evolved) => (tier === 2 && evolved ? undefined : tier === 1 && !evolved ? MOB.pulled : MOB.go),
  slide: (tier, evolved) => (tier === 2 && evolved ? undefined : MOB.dash),
  takes: (tier, evolved) => !evolved && tier === 1,
  knockback: (tier, evolved) => !evolved && tier === 2,
  evolve(ctx, _piece, at, delay) {
    // ???%: meteran emosi penuh, kerikil terangkat, rambut berdiri, lalu aura meledak.
    const st = ctx.stage();
    const S = at.size;
    const born = 520;
    veil(st, delay, 2200, '14,6,34', 0.65);
    st.act(delay, born + 60, (g, p) => {
      const percent = Math.min(100, Math.round(ease.in(p) * 110));
      bang(g, `${percent}%`, at.x, at.y - S * 1.3, 0.35, { size: S * (0.3 + percent / 260), color: percent >= 100 ? '#ff5a7a' : PSY[2] });
    });
    pebbles(st, delay, 1900, at, S, 4.5, 471);
    st.act(delay + born, 1500, (g, p, ms) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
      const q = ease.back(clamp(p * 3));
      // Aura bergelombang dan rambut yang berdiri.
      flames(g, at.x, at.y + S * 0.45, ms, { colors: [...PSY], width: S * 1.5, rise: S * 2.6 * q, size: S * 0.18, count: 34, alpha: 0.95 });
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#14101c';
      g.strokeStyle = PSY[1];
      g.lineWidth = S * 0.035;
      for (let i = -3; i <= 3; i++) {
        const sway = Math.sin(ms / 90 + i) * S * 0.08;
        g.beginPath();
        g.moveTo(at.x + i * S * 0.16 - S * 0.13, at.y - S * 0.35);
        g.quadraticCurveTo(at.x + i * S * 0.22, at.y - S * (0.9 - Math.abs(i) * 0.06) * q, at.x + i * S * 0.3 + sway, at.y - S * (1.55 - Math.abs(i) * 0.18) * q);
        g.lineTo(at.x + i * S * 0.16 + S * 0.13, at.y - S * 0.35);
        g.fill();
        g.stroke();
      }
      psyRings(g, at, S * 1.8 * q, ms, S * 0.05);
    });
    for (let i = 0; i < 3; i++) st.act(delay + born + i * 140, 700, (g, p) => shockRing(g, at.x, at.y, p, S * (2 + i * 0.7), i % 2 ? PSY[2] : PSY[1], 7 - i * 2));
    st.act(delay + born + 250, 1200, (g, p) => bang(g, '??? %', at.x, at.y - S * 2.2, p, { size: S * 0.45, color: PSY[2] }));
    flash(ctx, '#d8c8ff', delay + born, 0.5);
    shake(ctx, 12, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    aura(t0, MOB.go + 200, PSY, evolved ? 1.3 : 0.8);
    pebbles(st, t0, 900, from, S, 2.6, 473);
    st.act(t0, MOB.go, (g, p, ms) => psyRings(g, from, S * (1.5 - 0.5 * p), ms, S * 0.035));
    if (tier === 0) {
      const go = t0 + MOB.go, hit = go + MOB.dash - 30;
      st.act(go, 600, (g, p, ms) => {
        g.globalAlpha = 1 - ease.in(p);
        psyRings(g, to, S * (0.5 + p), ms, S * 0.07);
      });
      smash(hit, to, PSY, evolved ? 1.7 : 1.2);
      shake(ctx, 7, hit);
      return hit;
    }
    if (!evolved && tier === 1) {
      // Tarikan Psikis: sasaran dicengkeram cincin, terangkat, lalu ditarik ke depan Mob dan diremas.
      const catchAt = t0 + 500, landed = t0 + 940, hit = landed + 40;
      const step = (v: number) => Math.sign(Math.round(v / S)) * S;
      const beside = { x: from.x + step(to.x - from.x), y: from.y + step(to.y - from.y), size: S };
      veil(st, t0, 1700, '14,6,34', 0.55);
      shout(t0 + 40, 'PSYCHIC PULL!', PSY[2]);
      haul(ctx, to, beside, catchAt, landed, hit, 0.7);
      st.act(t0 + 200, hit - t0 - 200, (g, p) => {
        const now = t0 + 200 + p * (hit - t0 - 200);
        const back = ease.in(clamp((now - catchAt - 190) / (landed - catchAt - 190)));
        const rise = Math.sin(Math.PI * clamp((now - catchAt) / (landed - catchAt))) * S * 0.7;
        const c = { x: lerp(to.x, beside.x, back), y: lerp(to.y, beside.y, back) - rise, size: S };
        g.globalCompositeOperation = 'source-over';
        // Untaian tenaga dari tangan Mob ke korban.
        g.strokeStyle = PSY[1];
        for (const m of [-1, 0, 1]) {
          g.lineWidth = S * (m ? 0.05 : 0.11);
          g.beginPath();
          g.moveTo(from.x, from.y);
          const bow = m * S * 0.55 + Math.sin(now / 45 + m * 2) * S * 0.14;
          g.quadraticCurveTo((from.x + c.x) / 2 - Math.sin(ang) * bow, (from.y + c.y) / 2 + Math.cos(ang) * bow, c.x, c.y);
          g.stroke();
        }
        psyRings(g, c, S * (1.1 - 0.35 * back), now, S * 0.06);
      });
      for (let i = 0; i < 3; i++) st.act(catchAt + i * 130, 300, (g, p) => shockRing(g, to.x, to.y, 1 - p, S * 1.4, PSY[2], 4));
      smash(hit, beside, PSY, 1.7);
      st.freeze(hit, 90);
      shake(ctx, 9, hit);
      return hit;
    }
    if (tier === 2 && evolved) {
      // Tekanan Dahsyat: kubah psikis menekan 5x5, semua musuh di dalamnya tertindih.
      const press = t0 + 700, hit = press + 250;
      veil(st, t0, 2200, '14,6,34', 0.65);
      shout(t0 + 40, 'OVERWHELMING PRESSURE!', PSY[2]);
      st.act(t0 + 300, 1600, (g, p, ms) => {
        const r = S * 2.6 * ease.out(clamp(p * 2.2));
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
        g.fillStyle = 'rgba(138,92,255,0.22)';
        g.strokeStyle = PSY[1];
        g.lineWidth = S * 0.09;
        g.beginPath();
        g.arc(from.x, from.y, r, 0, TAU);
        g.fill();
        g.stroke();
        psyRings(g, from, r, ms, S * 0.04);
        // Garis tekanan jatuh dari atas kubah.
        g.strokeStyle = PSY[2];
        g.lineWidth = S * 0.04;
        const rand = rng(479);
        g.beginPath();
        for (let i = 0; i < 22; i++) {
          const x = from.x + (rand() - 0.5) * r * 1.7, fall = ((ms / 280 + rand()) % 1);
          const y = from.y - r * 0.8 + fall * r * 1.4;
          g.moveTo(x, y);
          g.lineTo(x, y + S * 0.45);
        }
        g.stroke();
      });
      pebbles(st, t0 + 300, 1400, from, S, 5, 481);
      st.act(hit, 600, (g, p) => shockRing(g, from.x, from.y, p, S * 3, PSY[2], 12));
      st.freeze(hit, 140);
      flash(ctx, '#d8c8ff', hit, 0.45);
      shake(ctx, 13, hit);
      return hit;
    }
    // Ledakan Emosi / Remukan Psikis: bola tenaga menyusut di sasaran lalu meledak.
    const go = t0 + MOB.go, hit = go + MOB.dash + 180;
    veil(st, t0, 1700, '14,6,34', 0.55);
    shout(t0 + 40, evolved ? 'PSYCHIC CRUSH!' : 'EMOTIONAL BURST!', PSY[2]);
    if (evolved) {
      // Cengkeraman: cincin mengatup pada setiap korban.
      for (const [i, v] of victims.entries()) st.act(go - 100 + i * 60, hit - go + 100, (g, p, ms) => psyRings(g, v, S * (1.6 - 1.2 * ease.in(p)), ms * 2, S * 0.08));
      pebbles(st, go, 1100, to, S, 3, 483);
    } else {
      st.act(go, hit - go, (g, p) => {
        glow(g, to.x, to.y, S * 1.6 * (1 - p * 0.6), PSY[1], 0.9);
        shockRing(g, to.x, to.y, 1 - p, S * 1.8, PSY[2], 6);
      });
    }
    st.act(hit, 800, (g, p, ms) => {
      g.globalAlpha = 1 - ease.in(p);
      psyRings(g, to, S * (0.6 + 2 * ease.out(p)), ms, S * 0.1);
    });
    for (const v of victims) smash(hit, v, PSY, 1.4);
    smash(hit, to, PSY, 2);
    st.freeze(hit, 120);
    flash(ctx, '#d8c8ff', hit, 0.5);
    shake(ctx, 13, hit);
    return hit;
  },
};

// ----- Kaneki -----
const GHOUL = ['#4a0010', '#d01830', '#ff8a94'] as const;
const KEN = { go: 380, dash: 180, pulled: 1100 };

/**
 * Satu kagune dari `a` ke `b` (sejauh `reach` 0–1): satu bentuk utuh meliuk S, tebal di pangkal dan
 * runcing di ujung, bersisik duri di satu sisi. `bow` = besar liukan (px).
 */
function kagune(g: CanvasRenderingContext2D, a: { x: number; y: number }, b: { x: number; y: number }, reach: number, S: number, bow: number, width = 0.28) {
  if (reach <= 0.02) return;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
  const c1 = { x: lerp(a.x, b.x, 0.3) + nx * bow, y: lerp(a.y, b.y, 0.3) + ny * bow };
  const c2 = { x: lerp(a.x, b.x, 0.7) - nx * bow * 0.6, y: lerp(a.y, b.y, 0.7) - ny * bow * 0.6 };
  const N = 22;
  const spine = Array.from({ length: N + 1 }, (_, i) => {
    const u = (i / N) * reach, v = 1 - u;
    return {
      x: v ** 3 * a.x + 3 * v * v * u * c1.x + 3 * v * u * u * c2.x + u ** 3 * b.x,
      y: v ** 3 * a.y + 3 * v * v * u * c1.y + 3 * v * u * u * c2.y + u ** 3 * b.y,
    };
  });
  /** Titik di tepi ruas ke-i, sejauh `k` kali setengah tebalnya dari tulang tengah. */
  const side = (i: number, k: number) => {
    const p = spine[Math.max(0, i - 1)]!, q = spine[Math.min(N, i + 1)]!;
    const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    // Gemuk di sepertiga awal, lalu menyusut sampai lancip.
    const t = i / N, half = (S * width * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.6))) * (1 - t ** 1.6)) / 1.4;
    return { x: spine[i]!.x - ((q.y - p.y) / d) * half * k, y: spine[i]!.y + ((q.x - p.x) / d) * half * k };
  };
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(side(0, 1).x, side(0, 1).y);
  for (let i = 1; i <= N; i++) g.lineTo(side(i, 1).x, side(i, 1).y);
  for (let i = N - 1; i >= 0; i--) {
    // Duri: tiap ruas ketiga di sisi ini mencuat ke luar, miring ke arah pangkal.
    const thorn = i % 4 === 2 && i > 3 && i < N - 3;
    const q = side(i, thorn ? -2.1 : -1);
    g.lineTo(q.x, q.y);
  }
  g.closePath();
  g.fillStyle = GHOUL[0];
  g.strokeStyle = '#14060a';
  g.lineWidth = S * 0.05;
  g.stroke();
  g.fill();
  // Badan merah di dalam tepi gelap, lalu guratan terang sedikit ke samping.
  g.beginPath();
  g.moveTo(side(0, 0.6).x, side(0, 0.6).y);
  for (let i = 1; i <= N; i++) g.lineTo(side(i, 0.6).x, side(i, 0.6).y);
  for (let i = N - 1; i >= 0; i--) g.lineTo(side(i, -0.45).x, side(i, -0.45).y);
  g.closePath();
  g.fillStyle = GHOUL[1];
  g.fill();
  g.strokeStyle = GHOUL[2];
  g.lineWidth = S * width * 0.09;
  g.beginPath();
  for (let i = 1; i < N - 2; i++) g.lineTo(side(i, 0.3).x, side(i, 0.3).y);
  g.stroke();
}

const kaneki: HeroFx = {
  moveAt: (tier, evolved) => (tier === 2 && evolved ? undefined : tier === 1 && !evolved ? KEN.pulled : KEN.go),
  slide: (tier, evolved) => (tier === 2 && evolved ? undefined : KEN.dash),
  takes: (tier, evolved) => !evolved && tier === 1,
  evolve(ctx, _piece, at, delay) {
    // Kakuja Naga: mata ghoul terbuka, kagune mencuat ke segala arah, lalu naga lipan naik.
    const st = ctx.stage();
    const S = at.size;
    const born = 520;
    veil(st, delay, 2200, '30,0,6', 0.65);
    st.act(delay, born + 100, (g, p) => {
      const open = ease.back(clamp(p * 2));
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#0a0204';
      g.beginPath();
      g.ellipse(at.x, at.y - S * 1.3, S * 0.9, Math.max(0, S * 0.42 * open), 0, 0, TAU);
      g.fill();
      glow(g, at.x, at.y - S * 1.3, S * 0.45 * open, GHOUL[1], 1);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = GHOUL[1];
      g.beginPath();
      g.arc(at.x, at.y - S * 1.3, Math.max(0, S * 0.2 * open), 0, TAU);
      g.fill();
    });
    st.act(delay + born, 1500, (g, p, ms) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * (0.95 + i * 0.22), wave = Math.sin(ms / 130 + i) * S * 0.25;
        const tip = { x: at.x + Math.cos(a) * S * 2.3, y: at.y + Math.sin(a) * S * 2 + wave };
        kagune(g, at, tip, ease.back(clamp(p * 3 - i * 0.12)), S, (i < 3 ? -1 : 1) * S * 0.8);
      }
      // Ruas-ruas lipan naik di belakang.
      const rise = ease.out(clamp(p * 1.8));
      for (let i = 0; i < 9; i++) {
        const u = i / 9;
        if (u > rise) break;
        const x = at.x + Math.sin(u * 7 + ms / 200) * S * 0.45, y = at.y - u * S * 3;
        g.fillStyle = GHOUL[0];
        g.strokeStyle = GHOUL[2];
        g.lineWidth = S * 0.035;
        g.beginPath();
        g.ellipse(x, y, S * (0.42 - u * 0.2), S * 0.18, 0, 0, TAU);
        g.fill();
        g.stroke();
        for (const m of [-1, 1]) {
          g.beginPath();
          g.moveTo(x + m * S * 0.35, y);
          g.lineTo(x + m * S * (0.75 - u * 0.2), y + S * 0.22);
          g.stroke();
        }
      }
    });
    for (let i = 0; i < 3; i++) st.act(delay + born + i * 140, 650, (g, p) => shockRing(g, at.x, at.y, p, S * (1.9 + i * 0.6), GHOUL[1], 7 - i * 2));
    st.act(delay + born, 900, fading((g, ms) => droplets(g, at.x, at.y, ms, { colors: ['#ff1a2a', '#8a0010'], count: 28, speed: S * 2.2, life: 800, size: S * 0.07 })));
    st.act(delay + born + 250, 1200, (g, p) => bang(g, 'DRAGON KAKUJA', at.x, at.y - S * 2.8, p, { size: S * 0.38, color: GHOUL[2] }));
    flash(ctx, '#ff3a4a', delay + born, 0.45);
    shake(ctx, 12, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const blood = (at: number, v: Point, count = 18) => st.act(at, 600, fading((g, ms) => droplets(g, v.x, v.y, ms, { colors: ['#ff1a2a', '#8a0010'], count, speed: S * 1.7, life: 520, size: S * 0.06 })));
    aura(t0, KEN.go + 160, GHOUL, evolved ? 1.3 : 0.8);
    if (tier === 0) {
      const go = t0 + KEN.go, hit = go + KEN.dash - 30;
      const jaws = evolved ? [-1, 1] : [1];
      st.act(go - 160, 620, (g, p) => {
        const t = p * 620;
        g.globalAlpha = 1 - ease.in(clamp((t - 420) / 200));
        for (const m of jaws) kagune(g, from, to, ease.out(clamp(t / 220)), S, m * S * (evolved ? 1.1 : 0.7), evolved ? 0.36 : 0.28);
      });
      blood(hit, to);
      smash(hit, to, GHOUL, evolved ? 1.6 : 1.2);
      shake(ctx, 8, hit);
      return hit;
    }
    if (!evolved && tier === 1) {
      // Tentakel: kagune melesat, melilit, lalu menyeret korban ke depan Kaneki.
      const catchAt = t0 + 500, landed = t0 + 940, hit = landed + 40;
      const step = (v: number) => Math.sign(Math.round(v / S)) * S;
      const beside = { x: from.x + step(to.x - from.x), y: from.y + step(to.y - from.y), size: S };
      veil(st, t0, 1700, '30,0,6', 0.5);
      shout(t0 + 40, 'TENTACLE!', GHOUL[2]);
      haul(ctx, to, beside, catchAt, landed, hit);
      st.act(t0 + 250, hit - t0 + 50, (g, p) => {
        const now = t0 + 250 + p * (hit - t0 + 50);
        const out = ease.out(clamp((now - t0 - 250) / 250));
        const back = ease.in(clamp((now - catchAt - 190) / (landed - catchAt - 190)));
        const c = { x: lerp(to.x, beside.x, back), y: lerp(to.y, beside.y, back) };
        g.globalAlpha = 1 - ease.in(clamp((now - hit) / 200));
        const root = { x: from.x - Math.cos(ang) * S * 0.25, y: from.y - Math.sin(ang) * S * 0.25 };
        // m: liukan, w: tebal, lag: kecepatan, off/tip: jarak menyamping pangkal dan ujung (petak).
        for (const [m, w, lag, off, tip] of [[-0.45, 0.24, 0.85, -0.3, -0.55], [0.55, 0.34, 1, 0, 0], [0.3, 0.2, 0.7, 0.3, 0.65]] as const) {
          const nx = -Math.sin(ang) * S, ny = Math.cos(ang) * S;
          const wave = Math.sin(now / 70 + m * 5) * 0.2;
          const a = { x: root.x + nx * off, y: root.y + ny * off };
          const b = { x: c.x + nx * tip * (1 - back * 0.6), y: c.y + ny * tip * (1 - back * 0.6) };
          kagune(g, a, b, Math.min(1, out / lag), S, (m + wave) * S * (1 - back * 0.45), w);
        }
        if (out < 1) return;
        // Lilitan di badan korban.
        g.lineCap = 'round';
        for (const [color, w] of [['#14060a', 0.15], [GHOUL[1], 0.09]] as const) {
          g.strokeStyle = color;
          g.lineWidth = S * w;
          // Kumparan: tiga lengkung depan bertingkat, bukan cincin tertutup.
          for (let i = 0; i < 3; i++) {
            g.beginPath();
            g.ellipse(c.x, c.y + (i - 1) * S * 0.24, S * (0.52 - Math.abs(i - 1) * 0.07), S * 0.17, -0.22, -0.3, Math.PI + 0.35);
            g.stroke();
          }
        }
      });
      smash(catchAt, to, GHOUL, 0.9);
      blood(hit, beside, 24);
      smash(hit, beside, GHOUL, 1.6);
      st.freeze(hit, 90);
      shake(ctx, 9, hit);
      return hit;
    }
    if (tier === 2 && evolved) {
      // Naga Tak Terkendali: kagune mengamuk ke delapan arah, melahap semua di 3x3.
      const burstAt = t0 + 650, hit = burstAt + 260;
      veil(st, t0, 2200, '30,0,6', 0.65);
      aura(t0, 900, GHOUL, 1.7);
      shout(t0 + 40, 'UNCONTROLLED DRAGON!', GHOUL[2]);
      st.act(burstAt, 1100, (g, p, ms) => {
        const out = ease.back(clamp(p * 3.2));
        g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + ms / 500;
          kagune(g, from, { x: from.x + Math.cos(a) * S * 2, y: from.y + Math.sin(a) * S * 2 }, out, S, Math.sin(ms / 90 + i * 2) * S * 0.9, 0.36);
        }
      });
      for (const [i, v] of victims.entries()) {
        blood(hit + i * 45, v);
        smash(hit + i * 45, v, GHOUL, 1.5);
      }
      st.freeze(hit, 160);
      flash(ctx, '#8a0008', hit, 0.6);
      shake(ctx, 16, hit);
      return hit;
    }
    // Kakuja / Tentakel Naga: beberapa kagune menusuk bergantian dari segala sisi.
    const go = t0 + KEN.go, hit = go + KEN.dash + 60;
    veil(st, t0, 1700, '30,0,6', 0.5);
    shout(t0 + 40, evolved ? 'DRAGON TENTACLES!' : 'KAKUJA!', GHOUL[2]);
    const marks = victims.length ? victims : [to];
    const count = evolved ? 7 : 5;
    st.act(go - 120, 800, (g, p) => {
      const t = p * 800;
      g.globalAlpha = 1 - ease.in(clamp((t - 580) / 220));
      for (let i = 0; i < count; i++) {
        const v = marks[i % marks.length]!;
        kagune(g, from, v, ease.out(clamp((t - i * 60) / 200)), S, (i % 2 ? 1 : -1) * S * (0.4 + (i % 3) * 0.45), evolved ? 0.34 : 0.26);
      }
    });
    for (const [i, v] of marks.entries()) {
      blood(hit + i * 80, v, 22);
      smash(hit + i * 80, v, GHOUL, evolved ? 1.6 : 1.3);
    }
    if (!evolved) {
      // Cangkang Kakuja menutup Kaneki sebagai perisai.
      st.act(hit + 100, 800, (g, p) => {
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
        g.strokeStyle = GHOUL[1];
        g.lineWidth = S * 0.09;
        const r = S * 0.75 * ease.back(clamp(p * 2.5));
        for (let i = 0; i < 6; i++) {
          g.beginPath();
          g.arc(to.x, to.y, Math.max(0, r), (i * TAU) / 6 + 0.12, ((i + 1) * TAU) / 6 - 0.12);
          g.stroke();
        }
      });
    }
    st.freeze(hit, 110);
    flash(ctx, '#ff3a4a', hit, 0.35);
    shake(ctx, 12, hit);
    return hit;
  },
};

// ----- Anya -----
const STELLA = ['#c83a6a', '#ff8ac0', '#fff3c0'] as const;
const ANYA = { go: 460, dash: 190 };

/** Bintang berujung `points` berpusat di (x, y). */
function starShape(g: CanvasRenderingContext2D, x: number, y: number, r: number, points: number, a: number, fill: string) {
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = fill;
  g.strokeStyle = '#6a2a3a';
  g.lineWidth = Math.max(1, r * 0.08);
  g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const q = a + (i * Math.PI) / points - Math.PI / 2, d = Math.max(0, i % 2 ? r * 0.46 : r);
    g.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d);
  }
  g.closePath();
  g.fill();
  g.stroke();
}

/** Mata besar Anya: `smug` setengah terpejam dengan senyum miring, selain itu berbinar. */
function anyaEyes(g: CanvasRenderingContext2D, x: number, y: number, S: number, smug: boolean, open: number) {
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  for (const m of [-1, 1]) {
    const cx = x + m * S * 0.5, h = Math.max(0, S * (smug ? 0.22 : 0.36) * open);
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#3a1a20';
    g.lineWidth = S * 0.06;
    g.beginPath();
    if (smug) g.ellipse(cx, y, S * 0.34, h, 0, 0, Math.PI);
    else g.ellipse(cx, y, S * 0.34, h, 0, 0, TAU);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#3fae6a';
    g.beginPath();
    g.ellipse(cx + (smug ? S * 0.08 : 0), y + (smug ? h * 0.45 : 0), S * 0.17, h * (smug ? 0.45 : 0.75), 0, 0, TAU);
    g.fill();
    if (!smug) starShape(g, cx - S * 0.07, y - h * 0.3, S * 0.13 * open, 4, 0, '#ffffff');
  }
  g.strokeStyle = '#3a1a20';
  g.lineWidth = S * 0.07;
  g.beginPath();
  if (smug) {
    g.moveTo(x - S * 0.3, y + S * 0.55);
    g.quadraticCurveTo(x + S * 0.1, y + S * 0.75, x + S * 0.42, y + S * 0.42);
  } else g.arc(x, y + S * 0.42, Math.max(0, S * 0.24 * open), 0.1, Math.PI - 0.1);
  g.stroke();
}

/** Kepala Bond: anjing putih berbulu dengan dasi kupu-kupu. */
function bondHead(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.strokeStyle = '#4a4a5a';
  g.lineWidth = r * 0.07;
  const blob = (cx: number, cy: number, rx: number, ry: number, fill: string, tilt = 0) => {
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(cx, cy, Math.max(0, rx), Math.max(0, ry), tilt, 0, TAU);
    g.fill();
    g.stroke();
  };
  for (const m of [-1, 1]) blob(x + m * r * 0.85, y, r * 0.34, r * 0.72, '#d8d8e0', -m * 0.35);
  blob(x, y, r * 0.88, r * 0.82, '#ffffff');
  blob(x, y + r * 0.32, r * 0.5, r * 0.38, '#f0f0f4');
  for (const m of [-1, 1]) blob(x + m * r * 0.34, y - r * 0.18, r * 0.09, r * 0.11, '#1a1a22');
  blob(x, y + r * 0.16, r * 0.16, r * 0.11, '#1a1a22');
  g.fillStyle = '#1a1a22';
  g.beginPath();
  g.moveTo(x, y + r * 0.86);
  for (const m of [-1, 1]) {
    g.lineTo(x + m * r * 0.45, y + r * 0.7);
    g.lineTo(x + m * r * 0.45, y + r * 1.05);
    g.lineTo(x, y + r * 0.86);
  }
  g.fill();
}

/** Bintang-bintang kecil menyembur dari `c`. */
function sparkle(st: Stage, at: number, c: Point, S: number, count: number, reach: number, seed: number) {
  st.act(at, 750, (g, p) => {
    const rand = rng(seed);
    g.globalAlpha = 1 - ease.in(p);
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU, d = S * reach * (0.3 + rand() * 0.7) * ease.out(p);
      starShape(g, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, S * (0.08 + rand() * 0.12), i % 3 ? 5 : 4, p * 3 + i, i % 2 ? STELLA[2] : STELLA[1]);
    }
  });
}

const anya: HeroFx = {
  moveAt: () => ANYA.go,
  slide: () => ANYA.dash,
  evolve(ctx, _piece, at, delay) {
    // Prekognisi: mata Anya berbinar, Bond datang, lalu potongan masa depan berputar.
    const st = ctx.stage();
    const S = at.size;
    const born = 520;
    veil(st, delay, 2200, '30,8,24', 0.6);
    st.act(delay, born + 200, (g, p) => {
      g.globalAlpha = ease.pulse(p, 0.15, 0.8);
      anyaEyes(g, at.x, at.y - S * 1.5, S * 1.2, false, ease.back(clamp(p * 2.2)));
    });
    st.act(delay + born, 1500, (g, p, ms) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
      const q = ease.back(clamp(p * 3));
      glow(g, at.x, at.y, S * 1.8 * q, '#8fffc8', 0.6);
      bondHead(g, at.x + S * 1.25, at.y - S * 0.1, S * 0.8 * q);
      // Kartu penglihatan yang mengorbit.
      for (let i = 0; i < 5; i++) {
        const a = ms / 420 + (i / 5) * TAU, x = at.x + Math.cos(a) * S * 2.1 * q, y = at.y + Math.sin(a) * S * 0.9 * q;
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = 'rgba(143,255,200,0.35)';
        g.strokeStyle = '#e8fff4';
        g.lineWidth = S * 0.035;
        g.fillRect(x - S * 0.22, y - S * 0.3, S * 0.44, S * 0.6);
        g.strokeRect(x - S * 0.22, y - S * 0.3, S * 0.44, S * 0.6);
        starShape(g, x, y, S * 0.13, 5, a, STELLA[2]);
      }
    });
    sparkle(st, delay + born, at, S, 26, 3, 491);
    for (let i = 0; i < 3; i++) st.act(delay + born + i * 150, 650, (g, p) => shockRing(g, at.x, at.y, p, S * (1.8 + i * 0.6), i % 2 ? STELLA[1] : '#8fffc8', 6 - i));
    st.act(delay + born + 250, 1200, (g, p) => bang(g, 'PRECOGNITION', at.x, at.y - S * 1.9, p, { size: S * 0.4, color: '#8fffc8' }));
    flash(ctx, '#e8fff4', delay + born, 0.4);
    shake(ctx, 8, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const go = t0 + ANYA.go, hit = go + ANYA.dash - 30;
    const above = Math.max(S * 0.9, from.y - S * 1.5);
    if (tier === 0 && !evolved) {
      const dir = to.x < from.x ? -1 : 1;
      kickLeg(st, hit - 190, to, ang, dir, S * 0.8, { pants: '#f4b8c8', shoe: '#1a1a22', sole: '#ffffff' });
      sparkle(st, hit, to, S, 10, 1.4, 493);
      smash(hit, to, STELLA, 1.1);
      shake(ctx, 6, hit);
      return hit;
    }
    if (tier === 0) {
      // Borf: Bond menerjang di depan Anya.
      st.act(t0 + 80, hit - t0 + 300, (g, p) => {
        const now = p * (hit - t0 + 300);
        const k = ease.in(clamp((now - ANYA.go + 80) / ANYA.dash));
        g.globalAlpha = 1 - ease.in(clamp((now - (hit - t0 - 80)) / 300));
        bondHead(g, lerp(from.x, to.x, k), lerp(from.y - S * 0.6, to.y, k), S * 0.65 * ease.back(clamp(now / 250)));
      });
      st.act(hit, 700, (g, p) => bang(g, 'BORF!', to.x, to.y - S * 0.8, p, { size: S * 0.45, color: '#ffffff' }));
      smash(hit, to, ['#4a6a8a', '#bfe0ff', '#ffffff'], 1.3);
      shake(ctx, 8, hit);
      return hit;
    }
    veil(st, t0, 1700, '30,8,24', 0.5);
    aura(t0, ANYA.go + 150, STELLA, 0.9);
    if (!evolved && tier === 1) {
      shout(t0 + 40, 'HEH!', STELLA[1]);
      st.act(t0 + 60, ANYA.go + 100, (g, p) => {
        g.globalAlpha = ease.pulse(p, 0.15, 0.8);
        anyaEyes(g, from.x, above, S * 1.1, true, ease.back(clamp(p * 2.5)));
      });
      // Tiap musuh yang terpaku: titik-titik bingung dan setetes keringat.
      for (const [i, v] of victims.entries()) {
        st.act(hit + 80 + i * 60, 900, (g, p) => {
          g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
          g.globalCompositeOperation = 'source-over';
          g.fillStyle = '#ffffff';
          for (let n = 0; n < 3; n++) {
            if (p < n * 0.15) continue;
            g.beginPath();
            g.arc(v.x + (n - 1) * S * 0.2, v.y - S * 0.55, S * 0.06, 0, TAU);
            g.fill();
          }
          g.fillStyle = '#9fd8ff';
          g.beginPath();
          g.ellipse(v.x + S * 0.38, v.y - S * 0.2 + p * S * 0.3, S * 0.08, S * 0.13, 0, 0, TAU);
          g.fill();
        });
      }
      smash(hit, to, STELLA, 1.3);
      st.freeze(hit, 110);
      shake(ctx, 7, hit);
      return hit;
    }
    if (!evolved) {
      shout(t0 + 40, 'WAKU WAKU!', STELLA[2]);
      st.act(t0 + 60, ANYA.go + 300, (g, p) => {
        g.globalAlpha = ease.pulse(p, 0.12, 0.8);
        anyaEyes(g, from.x, above, S * 1.3, false, ease.back(clamp(p * 2.5)) * (1 + Math.sin(p * 30) * 0.06));
      });
      for (let i = 0; i < 3; i++) sparkle(st, t0 + 80 + i * 130, from, S, 12, 2, 497 + i);
      st.act(go, ANYA.dash + 120, (g, p) => {
        const k = ease.in(clamp(p * 1.5));
        g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
        starShape(g, lerp(from.x, to.x, k), lerp(from.y, to.y, k), S * 0.55, 5, p * 8, STELLA[2]);
      });
      sparkle(st, hit, to, S, 28, 2.6, 499);
      smash(hit, to, STELLA, 1.7);
      flash(ctx, '#ffd8ec', hit, 0.4);
      shake(ctx, 9, hit);
      return hit;
    }
    if (tier === 1) {
      // Stella Star: bintang penghargaan raksasa jatuh menimpa target.
      const drop = hit - 260;
      shout(t0 + 40, 'STELLA STAR!', '#ffd23a');
      st.act(t0 + 150, hit - t0 + 550, (g, p) => {
        const now = t0 + 150 + p * (hit - t0 + 550);
        const k = ease.in(clamp((now - drop) / (hit - drop)));
        const y = lerp(to.y - S * 2.4, to.y, k);
        g.globalAlpha = 1 - ease.in(clamp((now - hit - 200) / 350));
        glow(g, to.x, y, S * 1.5, '#ffd23a', 0.7);
        starShape(g, to.x, y, S * 1.05 * ease.back(clamp((now - t0 - 150) / 300)), 8, (1 - k) * 2, '#ffd23a');
        starShape(g, to.x, y, S * 0.5 * ease.back(clamp((now - t0 - 150) / 300)), 8, 0.4, '#fff3c0');
      });
      sparkle(st, hit, to, S, 30, 2.8, 503);
      smash(hit, to, ['#a86a00', '#ffd23a', '#fff7c0'], 1.8);
      st.freeze(hit, 120);
      flash(ctx, '#fff0a0', hit, 0.5);
      shake(ctx, 11, hit);
      return hit;
    }
    // Ramalan Bond: penglihatan masa depan membekukan 3x3 di sekitar target.
    shout(t0 + 40, 'BOND PROPHECY!', '#8fffc8');
    st.act(t0 + 80, 1500, (g, p) => {
      g.globalAlpha = ease.pulse(p, 0.12, 0.75);
      bondHead(g, to.x, Math.max(S * 0.9, to.y - S * 1.7), S * 0.85 * ease.back(clamp(p * 4)));
    });
    st.act(go - 100, 1100, (g, p, ms) => {
      const half = S * 1.5 * ease.back(clamp(p * 3));
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
      g.fillStyle = 'rgba(143,255,200,0.2)';
      g.strokeStyle = '#8fffc8';
      g.lineWidth = S * 0.07;
      g.fillRect(to.x - half, to.y - half, half * 2, half * 2);
      g.strokeRect(to.x - half, to.y - half, half * 2, half * 2);
      // Jam penglihatan yang jarumnya berputar cepat.
      g.lineWidth = S * 0.05;
      g.beginPath();
      g.arc(to.x, to.y, Math.max(0, half * 0.8), 0, TAU);
      for (const [speed, len] of [[90, 0.7], [320, 0.45]] as const) {
        g.moveTo(to.x, to.y);
        g.lineTo(to.x + Math.cos(ms / speed) * half * len, to.y + Math.sin(ms / speed) * half * len);
      }
      g.stroke();
    });
    for (const v of victims) smash(hit + 60, v, ['#1a7a5a', '#8fffc8', '#e8fff4'], 1.1);
    smash(hit, to, ['#1a7a5a', '#8fffc8', '#e8fff4'], 1.6);
    st.freeze(hit, 140);
    flash(ctx, '#e8fff4', hit, 0.4);
    shake(ctx, 9, hit);
    return hit;
  },
};

// ----- Natsu -----
const BLAZE = ['#c81a00', '#ff7a1a', '#ffe27a'] as const;
const NATSU = { go: 380, dash: 180, roar: 560 };

/** Sepasang sayap api di punggung `c`; `r` = panjang satu helai. */
function fireWings(g: CanvasRenderingContext2D, c: Point, r: number) {
  if (r <= 1) return;
  g.globalCompositeOperation = 'source-over';
  for (const [scale, color] of [[1, BLAZE[0]], [0.72, BLAZE[1]], [0.42, BLAZE[2]]] as const) {
    g.fillStyle = color;
    for (const m of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const lift = 1.5 - i * 0.55, len = r * (2.2 - i * 0.32) * scale;
        const tx = c.x + m * Math.cos(lift * 0.55) * len, ty = c.y - Math.sin(lift * 0.55) * len;
        g.beginPath();
        g.moveTo(c.x, c.y - r * 0.15);
        g.quadraticCurveTo(c.x + m * len * 0.45, c.y - len * (0.75 - i * 0.14), tx, ty);
        g.quadraticCurveTo(c.x + m * len * 0.5, c.y - len * (0.2 - i * 0.1), c.x, c.y + r * 0.2);
        g.fill();
      }
    }
  }
}

/** Bola api kecil terhisap ke `c`, makin terang di tengah. */
function inflowFire(st: Stage, at: number, dur: number, c: Point, S: number) {
  st.act(at, dur, (g, p) => {
    const rand = rng(561);
    for (let i = 0; i < 16; i++) {
      const a = rand() * TAU, d = S * (0.8 + rand() * 1.2) * (1 - ease.in(clamp(p * 1.3 - rand() * 0.3)));
      fireball(g, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 0.35, S * 0.18, BLAZE[i % 3]!);
    }
    g.globalAlpha = p;
    glow(g, c.x, c.y, S * 0.8 * p, BLAZE[2], 0.9);
  });
}

/** Lidah api bergulung dari `a` ke `b`, makin lebar di ujung. */
function fireStream(st: Stage, at: number, a: Point, b: Point, S: number, seed: number) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  st.act(at, 780, (g, p) => {
    const t = p * 780;
    const rand = rng(seed);
    for (let i = 0; i < 34; i++) {
      const born = rand() * 320, side = (rand() - 0.5) * 2, size = 0.7 + rand() * 0.6;
      const age = t - born;
      if (age <= 0 || age >= 420) continue;
      const k = age / 420;
      const u = ease.out(clamp(age / 300));
      const off = side * S * (0.12 + 0.8 * u) + Math.sin(age / 45 + i) * S * 0.12;
      const x = lerp(a.x, b.x, u) - Math.sin(ang) * off;
      const y = lerp(a.y, b.y, u) + Math.cos(ang) * off - k * S * 0.3;
      const r = S * (0.14 + 0.36 * k) * size;
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - ease.in(k);
      g.fillStyle = k < 0.2 ? BLAZE[2] : k < 0.55 ? BLAZE[1] : BLAZE[0];
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
  });
}

/** Teratai api mekar di `c`: tiga tingkat kelopak dilihat agak dari atas, yang dalam lebih tegak. */
function fireLotus(st: Stage, at: number, c: Point, r: number) {
  st.act(at, 1100, (g, p) => {
    const bloom = ease.back(clamp(p * 2.2));
    const fade = 1 - ease.in(clamp((p - 0.62) / 0.38));
    const base = c.y + r * 0.2;
    g.globalAlpha = fade;
    glow(g, c.x, base, r * 1.1, BLAZE[1], 0.75);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = fade;
    g.lineJoin = 'round';
    g.lineWidth = Math.max(1, r * 0.018);
    // [jumlah, panjang, angkat ujung, putaran awal, warna pangkal, warna ujung]
    for (const [n, length, rise, turn, root, tip] of [
      [9, 1, 0.22, 0, BLAZE[1], BLAZE[0]],
      [7, 0.76, 0.55, 0.45, BLAZE[2], BLAZE[1]],
      [5, 0.5, 0.85, 0.9, '#ffffff', BLAZE[2]],
    ] as const) {
      const len = r * length * bloom;
      const angles = Array.from({ length: n }, (_, i) => turn + (i / n) * TAU + p * 0.5).sort((a, b) => Math.sin(a) - Math.sin(b));
      for (const a of angles) {
        // Titik di lantai miring: sumbu tegak dipipihkan.
        const spot = (ang: number, d: number, up: number) => ({ x: c.x + Math.cos(ang) * d, y: base + Math.sin(ang) * d * 0.45 - up });
        const end = spot(a, len, len * rise);
        const left = spot(a - 0.55, len * 0.66, len * rise * 0.2);
        const right = spot(a + 0.55, len * 0.66, len * rise * 0.2);
        const fill = g.createLinearGradient(c.x, base, end.x, end.y);
        fill.addColorStop(0, root);
        fill.addColorStop(1, tip);
        g.fillStyle = fill;
        g.strokeStyle = BLAZE[2];
        g.beginPath();
        g.moveTo(c.x, base);
        g.quadraticCurveTo(left.x, left.y, end.x, end.y);
        g.quadraticCurveTo(right.x, right.y, c.x, base);
        g.fill();
        g.stroke();
      }
    }
    glow(g, c.x, base - r * 0.25 * bloom, r * 0.4, '#ffffff', 0.9 * fade);
  });
  st.act(at + 120, 900, fading((g, ms) => burst(g, c.x, c.y, ms, { colors: [...BLAZE], count: 14, speed: r * 0.9, life: 750, seed: 563 })));
}

const natsu: HeroFx = {
  moveAt: (tier) => (tier === 1 ? undefined : NATSU.go),
  slide: (tier) => (tier === 1 ? undefined : NATSU.dash),
  evolve(ctx, _piece, at, delay) {
    // Dragon Force: api memusar, teratai api mekar, lalu sayap api mengembang.
    const st = ctx.stage();
    const S = at.size;
    const born = 520;
    veil(st, delay, 2200, '32,8,0', 0.65);
    st.act(delay, born + 100, (g, p, ms) => {
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU + ms / 160, r = S * 2.4 * (1 - ease.in(p));
        fireball(g, at.x + Math.cos(a) * r, at.y + Math.sin(a) * r * 0.6, 0.35, S * 0.3, BLAZE[1]);
      }
    });
    fireLotus(st, delay + born, at, S * 2.4);
    st.act(delay + born, 1500, (g, p, ms) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
      const q = ease.back(clamp(p * 3));
      flames(g, at.x, at.y + S * 0.45, ms, { colors: [...BLAZE], width: S * 1.6, rise: S * 2.6 * q, size: S * 0.19, count: 34, alpha: 0.95 });
      fireWings(g, at, S * 1.3 * q);
    });
    for (let i = 0; i < 3; i++) st.act(delay + born + i * 140, 650, (g, p) => shockRing(g, at.x, at.y, p, S * (1.9 + i * 0.6), BLAZE[1], 7 - i * 2));
    st.act(delay + born + 250, 1200, (g, p) => bang(g, 'DRAGON FORCE', at.x, at.y - S * 3.2, p, { size: S * 0.42, color: BLAZE[2] }));
    flash(ctx, '#ffd27a', delay + born, 0.55);
    shake(ctx, 13, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const embers = (at: number, v: Point, size: number) => st.act(at, 900, fading((g, ms) => burst(g, v.x, v.y, ms, { colors: [...BLAZE], count: 30, speed: S * size, life: 800, seed: 509 })));
    aura(t0, NATSU.go + 200, BLAZE, evolved ? 1.5 : 1);
    if (tier === 0) {
      const go = t0 + NATSU.go, hit = go + NATSU.dash - 30;
      st.act(go - 100, NATSU.dash + 220, (g, p, ms) => {
        const k = ease.in(clamp((p * (NATSU.dash + 220) - 100) / NATSU.dash));
        const x = lerp(from.x, to.x, k), y = lerp(from.y, to.y, k);
        g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
        flames(g, x, y + S * 0.3, ms, { colors: [...BLAZE], width: S * 0.8, rise: S * 0.9, size: S * 0.13, count: 18, alpha: 1 });
        fireball(g, x, y, 0.35, S * (evolved ? 0.85 : 0.6), BLAZE[1]);
      });
      st.act(hit, 600, (g, p) => fireball(g, to.x, to.y, p, S * (evolved ? 1.8 : 1.3), BLAZE[1]));
      embers(hit, to, 1.6);
      smash(hit, to, BLAZE, evolved ? 1.6 : 1.2);
      shake(ctx, 8, hit);
      return hit;
    }
    if (tier === 1) {
      // Raungan: Natsu menarik napas (api terhisap ke mulutnya) lalu menyemburkannya.
      const fire = t0 + NATSU.roar, hit = fire + 280;
      const big = evolved ? 1.5 : 1;
      veil(st, t0, 1700, '32,8,0', 0.55);
      shout(t0 + 40, evolved ? "DRAGON'S ROAR!" : "FIRE DRAGON'S ROAR!", BLAZE[2]);
      inflowFire(st, t0 + 80, NATSU.roar - 80, from, S * big);
      const end = { x: to.x + Math.cos(ang) * S * 0.3, y: to.y + Math.sin(ang) * S * 0.3, size: S };
      fireStream(st, fire, from, end, S * big, 521);
      if (evolved) {
        fireStream(st, fire + 60, from, end, S * 1.1, 523);
        st.act(fire, 500, (g, p) => {
          g.globalCompositeOperation = 'source-over';
          bladeLine(g, from.x, from.y, lerp(from.x, end.x, ease.out(clamp(p * 3))), lerp(from.y, end.y, ease.out(clamp(p * 3))), 1, 1 - ease.in(p), { color: BLAZE[2], width: S * 0.55 });
        });
        for (const v of victims) smash(hit, v, BLAZE, 1.4);
      }
      st.act(hit, 700, (g, p) => fireball(g, to.x, to.y, p, S * 1.4 * big, BLAZE[1]));
      embers(hit, to, 1.8 * big);
      st.act(hit + 100, 900, (g, p) => smokeCloud(g, to.x, to.y, p, S, 541, '#3a2420'));
      smash(hit, to, BLAZE, 1.4 * big);
      flash(ctx, '#ff8a3a', hit, 0.45);
      shake(ctx, evolved ? 14 : 9, hit);
      return hit;
    }
    const go = t0 + NATSU.go + (evolved ? 0 : 120), hit = go + NATSU.dash;
    veil(st, t0, 1800, '32,8,0', 0.6);
    shout(t0 + 40, evolved ? 'DRAGON SLAYER!' : 'CRIMSON LOTUS!', BLAZE[2]);
    if (evolved) {
      // Sayap api mengembang, Natsu menerjang seperti komet, lalu pilar api menyapu 3x3.
      st.act(t0 + 80, go - t0 - 80, (g, p) => fireWings(g, from, S * ease.back(clamp(p * 1.6))));
      st.act(go - 40, NATSU.dash + 260, (g, p, ms) => {
        const k = ease.in(clamp((p * (NATSU.dash + 260) - 40) / NATSU.dash));
        const x = lerp(from.x, to.x, k), y = lerp(from.y, to.y, k);
        g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
        fireWings(g, { x, y, size: S }, S * 0.8);
        g.globalCompositeOperation = 'source-over';
        for (const [color, w] of [[BLAZE[0], 0.95], [BLAZE[1], 0.6], [BLAZE[2], 0.25]] as const) {
          bladeLine(g, lerp(from.x, x, 0.15), lerp(from.y, y, 0.15), x, y, 1, 1 - ease.in(p), { color, width: S * w });
        }
        flames(g, x, y + S * 0.35, ms, { colors: [...BLAZE], width: S, rise: S * 1.1, size: S * 0.16, count: 20, alpha: 1 });
      });
      st.act(hit, 950, (g, p, ms) => {
        const q = ease.back(clamp(p * 3));
        g.globalAlpha = 1 - ease.in(clamp((p - 0.65) / 0.35));
        for (const dx of [-1, 0, 1]) {
          flames(g, to.x + dx * S, to.y + S * 1.3, ms + dx * 200, { colors: [...BLAZE], width: S * 1.1, rise: S * (dx ? 2.8 : 4) * q, size: S * 0.24, count: 30, alpha: 1 });
        }
      });
      st.act(hit, 700, (g, p) => shockRing(g, to.x, to.y, p, S * 3, BLAZE[2], 12));
      for (const [i, v] of victims.entries()) smash(hit + 60 + i * 30, v, BLAZE, 1.2);
    } else {
      // Dua pusaran api dari kedua tangan menyatu di sasaran.
      st.act(t0 + 160, hit - t0 - 160, (g, p) => {
        for (const m of [-1, 1]) {
          for (let i = 8; i >= 0; i--) {
            const u = clamp(ease.in(p) - i * 0.04), off = m * Math.sin(Math.PI * u) * S * 1.2;
            fireball(g, lerp(from.x, to.x, u) - Math.sin(ang) * off, lerp(from.y, to.y, u) + Math.cos(ang) * off, 0.35, S * (0.42 - i * 0.032), BLAZE[i ? 1 : 2]);
          }
        }
      });
    }
    fireLotus(st, hit, to, S * (evolved ? 1.6 : 1.8));
    // Versi dasar tidak diberi bola ledakan supaya teratainya kelihatan.
    if (evolved) st.act(hit, 650, (g, p) => fireball(g, to.x, to.y, p, S * 2.4, BLAZE[1]));
    embers(hit, to, evolved ? 3 : 2.2);
    st.act(hit + (evolved ? 150 : 850), 1000, (g, p) => smokeCloud(g, to.x, to.y, p, S * (evolved ? 1.8 : 1.3), 547, '#3a2420'));
    smash(hit, to, BLAZE, evolved ? 2.4 : 1.2);
    st.freeze(hit, evolved ? 170 : 110);
    flash(ctx, '#ffd27a', hit, evolved ? 0.7 : 0.45);
    shake(ctx, evolved ? 17 : 12, hit);
    return hit;
  },
};

// ----- Armin -----
const STEAM = ['#b84a1a', '#ffb04a', '#fff6e0'] as const;
const ARMIN = { go: 420, dash: 190, boom: 900, stomp: 700 };

/** Gumpalan uap putih mengembang dari `c` sampai radius `r`. */
function steam(st: Stage, at: number, dur: number, c: Point, r: number, seed: number) {
  st.act(at, dur, (g, p) => {
    const rand = rng(seed);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 30; i++) {
      const a = rand() * TAU, d = r * Math.sqrt(rand()) * ease.out(clamp(p * 1.8));
      g.globalAlpha = 0.55 * (1 - ease.in(clamp((p - 0.45) / 0.55)));
      g.fillStyle = i % 3 ? '#ffffff' : '#e8e0d8';
      g.beginPath();
      g.arc(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d - p * r * 0.25, Math.max(0, r * (0.1 + rand() * 0.14) * (0.5 + p)), 0, TAU);
      g.fill();
    }
  });
}

/** Uap panas bergulung keluar dari tubuh titan: gumpalan awan acak yang terus mengembang dan naik. */
function geysers(st: Stage, at: number, c: Point, S: number) {
  st.act(at, 1400, (g, p, ms) => {
    const fade = 1 - ease.in(clamp((p - 0.6) / 0.4));
    const reach = ease.out(clamp(p * 2.4));
    g.globalAlpha = fade;
    glow(g, c.x, c.y, S * 1.8, STEAM[1], 0.75);
    g.globalCompositeOperation = 'source-over';
    const rand = rng(577);
    for (let i = 0; i < 90; i++) {
      // Tiap gumpalan punya arah, umur, dan ukuran sendiri supaya tidak berbaris.
      const a = rand() * TAU, born = rand(), size = 0.6 + rand() * 0.8, sway = rand() * 6;
      const u = (born + ms / 900) % 1;
      if (u > reach) continue;
      const d = S * (0.3 + u * 1.9);
      const x = c.x + Math.cos(a) * d + Math.sin(ms / 160 + sway) * S * 0.18 * u;
      const y = c.y + Math.sin(a) * d * 0.8 - u * u * S * 0.9;
      const r = S * (0.12 + u * 0.42) * size;
      const puff = g.createRadialGradient(x, y, 0, x, y, r);
      puff.addColorStop(0, u < 0.2 ? 'rgba(255,214,150,0.95)' : 'rgba(255,255,255,0.9)');
      puff.addColorStop(0.6, 'rgba(240,232,226,0.55)');
      puff.addColorStop(1, 'rgba(220,210,205,0)');
      g.globalAlpha = fade * (1 - u * 0.7);
      g.fillStyle = puff;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
  });
}

/** Wajah Titan Kolosal: otot merah berserat, barisan gigi, mata menyala; `q` = skala muncul. */
function titanHead(g: CanvasRenderingContext2D, x: number, y: number, S: number, q: number, ms: number) {
  const w = S * 1.05 * q, h = S * 1.3 * q;
  if (w <= 1) return;
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  g.fillStyle = '#a82a18';
  g.strokeStyle = '#3a0a04';
  g.lineWidth = S * 0.06;
  g.beginPath();
  g.ellipse(x, y, w, h, 0, 0, TAU);
  g.fill();
  g.stroke();
  // Serat otot: dahi, pelipis, dan rahang.
  for (const [color, width] of [['#6a1408', 0.09], ['#e87a5a', 0.045]] as const) {
    g.strokeStyle = color;
    g.lineWidth = S * width;
    for (let i = -4; i <= 4; i++) {
      g.beginPath();
      g.moveTo(x + (i / 5) * w, y + h * 0.1);
      g.quadraticCurveTo(x + (i / 4) * w * 1.05, y + h * 0.5, x + (i / 7) * w, y + h * 0.92);
      g.moveTo(x + (i / 9) * w, y - h * 0.3);
      g.quadraticCurveTo(x + (i / 5) * w, y - h * 0.62, x + (i / 6) * w, y - h * 0.86);
      g.stroke();
    }
  }
  // Rongga mata, hidung, dan gigi atas-bawah.
  for (const m of [-1, 1]) {
    g.fillStyle = '#2a0600';
    g.beginPath();
    g.ellipse(x + m * w * 0.38, y - h * 0.12, w * 0.24, h * 0.13, m * 0.25, 0, TAU);
    g.fill();
    glow(g, x + m * w * 0.38, y - h * 0.12, S * (0.24 + 0.04 * Math.sin(ms / 70)) * q, '#fff27a', 1);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#2a0600';
    g.beginPath();
    g.ellipse(x + m * w * 0.09, y + h * 0.2, w * 0.045, h * 0.05, 0, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#e8dcc8';
  g.strokeStyle = '#3a0a04';
  g.lineWidth = S * 0.022;
  for (const row of [0.4, 0.55]) {
    for (let i = -5; i <= 4; i++) {
      g.beginPath();
      g.rect(x + i * w * 0.12, y + h * row, w * 0.12, h * 0.14);
      g.fill();
      g.stroke();
    }
  }
}

/** Kaki Titan Kolosal dari atas layar sampai telapaknya di `(x, y)`: serat otot, urat putih, lima jari. */
function titanLeg(g: CanvasRenderingContext2D, x: number, y: number, S: number, ms: number) {
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const top = y - S * 6;
  const skin = g.createLinearGradient(x - S, 0, x + S, 0);
  skin.addColorStop(0, '#6a1408');
  skin.addColorStop(0.45, '#c8422a');
  skin.addColorStop(1, '#7a1a0c');
  g.fillStyle = skin;
  g.strokeStyle = '#2a0600';
  g.lineWidth = S * 0.07;
  // Betis mengecil ke pergelangan, lalu melebar jadi telapak.
  g.beginPath();
  g.moveTo(x - S * 0.75, top);
  g.bezierCurveTo(x - S * 1.15, y - S * 3.2, x - S * 0.4, y - S * 1.6, x - S * 0.45, y - S * 0.9);
  g.bezierCurveTo(x - S * 0.5, y - S * 0.3, x - S * 1.05, y - S * 0.2, x - S * 1, y + S * 0.3);
  g.lineTo(x + S * 1, y + S * 0.3);
  g.bezierCurveTo(x + S * 1.05, y - S * 0.2, x + S * 0.5, y - S * 0.3, x + S * 0.45, y - S * 0.9);
  g.bezierCurveTo(x + S * 0.4, y - S * 1.6, x + S * 1.15, y - S * 3.2, x + S * 0.75, top);
  g.closePath();
  g.fill();
  g.stroke();
  // Serat otot sepanjang betis dan urat menuju jari.
  for (const [color, width] of [['#4a0c04', 0.08], ['#f09070', 0.035]] as const) {
    g.strokeStyle = color;
    g.lineWidth = S * width;
    for (let i = -3; i <= 3; i++) {
      g.beginPath();
      g.moveTo(x + i * S * 0.2, top);
      g.bezierCurveTo(x + i * S * 0.33, y - S * 3, x + i * S * 0.08, y - S * 1.5, x + i * S * 0.1, y - S * 0.85);
      g.stroke();
    }
  }
  g.strokeStyle = '#f4e0d0';
  g.lineWidth = S * 0.05;
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.moveTo(x + i * S * 0.1, y - S * 0.85);
    g.quadraticCurveTo(x + i * S * 0.2, y - S * 0.25, x + i * S * 0.4, y + S * 0.18);
    g.stroke();
  }
  // Jari-jari dengan kuku.
  for (let i = -2; i <= 2; i++) {
    const tx = x + i * S * 0.4, ty = y + S * 0.34 - Math.abs(i) * S * 0.07, r = S * (i === 0 ? 0.25 : 0.22 - Math.abs(i) * 0.015);
    g.fillStyle = '#b83a24';
    g.strokeStyle = '#2a0600';
    g.lineWidth = S * 0.05;
    g.beginPath();
    g.ellipse(tx, ty, r * 0.85, r, 0, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = '#f0d8c8';
    g.beginPath();
    g.ellipse(tx, ty + r * 0.45, r * 0.45, r * 0.32, 0, 0, TAU);
    g.fill();
    g.stroke();
  }
  // Uap mengepul dari kulit.
  const rand = rng(683);
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1, born = rand(), h = rand() * 3.4;
    const u = (born + ms / 600) % 1;
    const px = x + side * S * (0.6 + u * 0.7), py = y - S * (0.4 + h + u * 0.6), pr = S * (0.12 + u * 0.28);
    const puff = g.createRadialGradient(px, py, 0, px, py, pr);
    puff.addColorStop(0, `rgba(255,255,255,${0.75 * (1 - u)})`);
    puff.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = puff;
    g.beginPath();
    g.arc(px, py, pr, 0, TAU);
    g.fill();
  }
}

/** Pusaran uap melengkung yang berputar keluar dari `c`. */
function curls(st: Stage, at: number, c: Point, S: number) {
  st.act(at, 1300, (g, p, ms) => {
    g.globalCompositeOperation = 'source-over';
    g.lineCap = 'round';
    g.globalAlpha = 1 - ease.in(clamp((p - 0.55) / 0.45));
    for (let j = 0; j < 7; j++) {
      const a = (j / 7) * TAU + ms / 700, d = S * (0.6 + 1.4 * ease.out(p));
      const x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d * 0.8;
      for (const [color, width] of [['#8a7a70', 0.11], ['#ffffff', 0.065]] as const) {
        g.strokeStyle = color;
        g.lineWidth = S * width;
        g.beginPath();
        for (let i = 0; i <= 22; i++) {
          const t = i / 22, turn = a + Math.PI + t * 4.6, r = S * 0.45 * (1 - t * 0.8);
          g.lineTo(x + Math.cos(turn) * r, y + Math.sin(turn) * r);
        }
        g.stroke();
      }
    }
  });
}

const armin: HeroFx = {
  moveAt: (tier, evolved) => (evolved && tier > 0 ? undefined : evolved ? ARMIN.stomp : ARMIN.go),
  slide: (tier, evolved) => (evolved && tier > 0 ? undefined : ARMIN.dash),
  evolve(ctx, _piece, at, delay) {
    // Petir kuning menyambar, uap meledak, lalu wajah Titan Kolosal menjulang.
    const st = ctx.stage();
    const S = at.size;
    const born = 520;
    veil(st, delay, 2300, '28,12,4', 0.65);
    for (const [i, dx] of [0, -0.9, 0.9].entries()) {
      st.act(delay + born - 200 + i * 70, 320, (g, p) => {
        const rand = rng(571 + i);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1 - ease.in(p);
        g.lineJoin = 'miter';
        for (const [color, w] of [['#ffc21a', 0.22], ['#fffbe0', 0.08]] as const) {
          const r2 = rng(571 + i);
          g.strokeStyle = color;
          g.lineWidth = S * w;
          g.beginPath();
          g.moveTo(at.x + dx * S, at.y - S * 5);
          for (let n = 1; n <= 7; n++) g.lineTo(at.x + dx * S * (1 - n / 7) + (n < 7 ? (r2() - 0.5) * S : 0), at.y - S * 5 * (1 - n / 7));
          g.stroke();
        }
        glow(g, at.x, at.y, S * (1 + rand()), '#ffe27a', 0.8 * (1 - p));
      });
    }
    steam(st, delay + born, 1700, at, S * 2.8, 577);
    st.act(delay + born + 250, 1350, (g, p, ms) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
      titanHead(g, at.x, at.y - S * 1.9, S, ease.back(clamp(p * 2.6)), ms);
    });
    st.act(delay + born, 700, (g, p) => shockRing(g, at.x, at.y, p, S * 3, STEAM[2], 9));
    st.act(delay + born + 300, 1200, (g, p) => bang(g, 'COLOSSAL TITAN', at.x, at.y - S * 3.6, p, { size: S * 0.4, color: STEAM[1] }));
    flash(ctx, '#ffe9a0', delay + born, 0.6);
    shake(ctx, 16, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, smash } = d;
    const go = t0 + ARMIN.go, hit = go + ARMIN.dash - 30;
    const cross = (at: number) => st.act(at, 320, (g, p) => {
      g.globalCompositeOperation = 'source-over';
      for (const a of [0.8, -0.8]) {
        const k = ease.out(clamp(p * 2.5)), x = Math.cos(a) * S * 0.8, y = Math.sin(a) * S * 0.8;
        bladeLine(g, to.x - x, to.y - y, to.x - x + 2 * x * k, to.y - y + 2 * y * k, 1, 1 - ease.in(p), { color: '#dfe8f0', width: S * 0.18 });
      }
    });
    if (evolved && tier === 2) {
      // Ledakan Transformasi: bola cahaya, pilar api, jamur asap, gelombang sebesar 5x5.
      const boom = t0 + ARMIN.boom;
      veil(st, t0, 3000, '28,12,4', 0.7);
      shout(t0 + 40, 'TRANSFORMATION BLAST!', STEAM[1]);
      st.act(t0 + 100, ARMIN.boom - 100, (g, p, ms) => {
        glow(g, from.x, from.y, S * (0.6 + p), '#ffe27a', 0.9);
        for (let i = 0; i < 3; i++) shockRing(g, from.x, from.y, 1 - ((p * 3 + i / 3) % 1), S * 2, i % 2 ? STEAM[2] : STEAM[1], 5);
        flames(g, from.x, from.y + S * 0.4, ms, { colors: [...STEAM], width: S, rise: S * 2 * p, size: S * 0.14, count: 20, alpha: p });
      });
      st.act(boom, 700, (g, p) => {
        fireball(g, from.x, from.y, p, S * 3.6, STEAM[1]);
        for (let n = 0; n < 3; n++) shockRing(g, from.x, from.y, clamp(p * 1.5 - n * 0.2), S * (3.2 + n * 0.5), n % 2 ? STEAM[1] : STEAM[2], 14);
      });
      st.act(boom + 100, 1500, (g, p) => {
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
        const q = ease.out(clamp(p * 2)), top = from.y - S * 3 * q;
        g.fillStyle = '#c8b8a8';
        g.fillRect(from.x - S * 0.5 * q, top, S * q, from.y - top);
        const rand = rng(587);
        for (let i = 0; i < 18; i++) {
          g.fillStyle = i % 3 ? '#e8ddd0' : STEAM[1];
          g.beginPath();
          g.arc(from.x + (rand() - 0.5) * S * 3 * q, top + (rand() - 0.5) * S, Math.max(0, S * (0.25 + rand() * 0.4) * q), 0, TAU);
          g.fill();
        }
      });
      for (const v of victims) smash(boom + 80, v, STEAM, 1.4);
      st.act(boom, 1100, fading((g, ms) => debris(g, from.x, from.y, ms, { speed: S * 4, size: S * 0.14, count: 36, life: 1000, color: '#8a6a50' })));
      st.freeze(boom, 200);
      flash(ctx, '#ffffff', boom, 0.9);
      shake(ctx, 22, boom);
      return boom;
    }
    if (evolved && tier === 1) {
      const out = t0 + 450;
      veil(st, t0, 1800, '28,12,4', 0.45);
      shout(t0 + 40, 'SCALDING STEAM!', STEAM[2]);
      // Wajah titan muncul di atas, lalu uap menyembur dari tubuhnya.
      st.act(t0 + 80, 1600, (g, p, ms) => {
        g.globalAlpha = ease.pulse(p, 0.12, 0.72);
        titanHead(g, from.x, Math.max(S * 1.2, from.y - S * 2), S * 0.85, ease.back(clamp(p * 3.4)), ms);
      });
      geysers(st, out, from, S);
      curls(st, out, from, S);
      st.act(out, 1200, fading((g, ms) => burst(g, from.x, from.y, ms, { colors: ['#ff8a2a', '#ffd27a', '#ffffff'], count: 34, speed: S * 2.4, life: 1000, seed: 691 })));
      for (const [i, v] of victims.entries()) steam(st, out + 250 + i * 60, 800, v, S * 0.6, 697 + i);
      for (let i = 1; i < 3; i++) st.act(out + i * 170, 700, (g, p) => shockRing(g, from.x, from.y, p, S * 2.2, STEAM[2], 6));
      st.act(out, 600, (g, p) => shockRing(g, from.x, from.y, p, S * 2.1, STEAM[1], 11));
      for (const v of victims) smash(out + 150, v, STEAM, 1);
      shake(ctx, 8, out);
      return out + 150;
    }
    if (evolved) {
      // Injakan: kaki titan turun dari langit, menghantam, lalu tanah terangkat.
      const hit = t0 + ARMIN.stomp + ARMIN.dash - 30;
      veil(st, t0, 1900, '28,12,4', 0.45);
      shout(t0 + 40, 'COLOSSAL STOMP!', STEAM[1]);
      st.act(t0 + 80, hit - t0 + 900, (g, p, ms) => {
        const now = t0 + 80 + p * (hit - t0 + 900);
        const k = ease.in(clamp((now - hit + 420) / 420));
        const lift = ease.in(clamp((now - hit - 520) / 300));
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 0.4 * clamp((now - t0 - 80) / 300) * (1 - lift);
        g.fillStyle = '#000000';
        g.beginPath();
        g.ellipse(to.x, to.y + S * 0.3, S * (0.5 + 0.7 * k), S * (0.22 + 0.3 * k), 0, 0, TAU);
        g.fill();
        g.globalAlpha = 1 - lift;
        titanLeg(g, to.x, to.y - S * 5 * (1 - k) - S * 2.5 * lift, S, ms);
      });
      slabs(st, hit, to, S, 16, 1.4);
      st.act(hit, 700, (g, p) => shockRing(g, to.x, to.y, p, S * 2.6, '#ffe0c0', 13));
      for (const dx of [-1.2, 0, 1.2]) st.act(hit + 30, 900, (g, p) => smokeCloud(g, to.x + dx * S, to.y + S * 0.45, p, S * 1.1, 599, '#c8a880'));
      st.act(hit, 1000, fading((g, ms) => debris(g, to.x, to.y, ms, { speed: S * 3.2, size: S * 0.14, count: 30, life: 900, color: '#8a6a50' })));
      smash(hit, to, STEAM, 1);
      st.freeze(hit, 130);
      shake(ctx, 16, hit);
      return hit;
    }
    // Kawat ODM menancap di sasaran, Armin meluncur sambil menyemburkan gas.
    st.act(t0 + 80, hit - t0 + 100, (g, p) => {
      const now = p * (hit - t0 + 100);
      const out = ease.out(clamp(now / 200)), k = ease.in(clamp((now + 80 - ARMIN.go) / ARMIN.dash));
      const x = lerp(from.x, to.x, k), y = lerp(from.y, to.y, k);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - ease.in(clamp((p - 0.85) / 0.15));
      g.strokeStyle = '#2a3038';
      g.lineWidth = S * 0.035;
      for (const m of [-1, 1]) {
        g.beginPath();
        g.moveTo(x - Math.sin(ang) * m * S * 0.22, y + Math.cos(ang) * m * S * 0.22);
        g.lineTo(lerp(from.x, to.x - Math.sin(ang) * m * S * 0.18, out), lerp(from.y, to.y + Math.cos(ang) * m * S * 0.18, out));
        g.stroke();
      }
    });
    steam(st, go - 60, 600, from, S * 0.7, 597);
    cross(hit);
    smash(hit, to, ['#4a6a7a', '#c8dce8', '#ffffff'], tier ? 1.4 : 1.1);
    if (tier === 1) {
      shout(t0 + 40, 'SIGNAL FLARE!', '#7affa0');
      st.act(t0 + 80, 1500, (g, p) => {
        const k = ease.out(clamp(p * 2.4)), top = from.y - S * 3.2 * k;
        const rand = rng(599);
        g.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 22; i++) {
          const u = i / 22;
          g.globalAlpha = 0.6 * (1 - ease.in(p));
          g.fillStyle = '#3ad870';
          g.beginPath();
          g.arc(from.x + (rand() - 0.5) * S * 0.4 * (1 + p * 2), lerp(from.y, top, u), S * (0.1 + 0.16 * p), 0, TAU);
          g.fill();
        }
        g.globalAlpha = 1 - ease.in(p);
        glow(g, from.x, top, S * 0.8, '#7affa0', 1);
      });
    }
    if (tier === 2) {
      // Coretan peta taktik: lingkaran dan panah kapur, lalu korban terkunci.
      shout(t0 + 40, 'CRAZY PLAN!', '#ffe27a');
      st.act(t0 + 80, hit - t0 + 700, (g, p) => {
        const now = p * (hit - t0 + 700);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
        g.strokeStyle = '#ffe27a';
        g.lineWidth = S * 0.06;
        g.lineCap = 'round';
        for (const [i, v] of [to, ...victims].entries()) {
          const k = clamp((now - i * 110) / 260);
          if (!k) continue;
          g.beginPath();
          g.arc(v.x, v.y, S * 0.56, -1.6, -1.6 + TAU * k);
          g.stroke();
          g.setLineDash([S * 0.14, S * 0.12]);
          g.beginPath();
          g.moveTo(from.x, from.y);
          g.lineTo(lerp(from.x, v.x, k * 0.82), lerp(from.y, v.y, k * 0.82));
          g.stroke();
          g.setLineDash([]);
        }
      });
      for (const v of victims) smash(hit + 80, v, STEAM, 0.9);
    }
    shake(ctx, 7, hit);
    return hit;
  },
};

// ----- Rock Lee -----
const YOUTH = ['#1a7a2a', '#4ae06a', '#eaffd8'] as const;
const GATES = ['#a81410', '#ff5a3a', '#ffe0c8'] as const;
const LEE = { go: 340, dash: 170 };
const DIVE = { at: LEE.go, dash: 200, bind: 460, up: 340, down: 220, lift: 2.2 };

/** Pukulan beruntun: bintang benturan bermunculan di sekitar `c`. */
function flurry(st: Stage, at: number, c: Point, S: number, count: number, gap: number, color: string) {
  const rand = rng(601);
  for (let i = 0; i < count; i++) {
    const v = { x: c.x + (rand() - 0.5) * S, y: c.y + (rand() - 0.5) * S };
    st.act(at + i * gap, 200, (g, p) => {
      starShape(g, v.x, v.y, S * 0.34 * ease.out(p) * (1 - ease.in(p) * 0.6), 7, i, color);
      speedLines(g, v.x, v.y, p, { inner: S * 0.15, outer: S * 0.7, color: '#ffffff', count: 10, width: 2, seed: 607 + i });
    });
  }
}

/** Sapuan tendangan memutar mengelilingi `c`. */
function whirl(st: Stage, at: number, c: Point, r: number, color: string) {
  st.act(at, 420, (g, p) => {
    g.globalCompositeOperation = 'source-over';
    g.lineCap = 'round';
    g.globalAlpha = 1 - ease.in(p);
    for (let i = 0; i < 3; i++) {
      const a = p * 11 + (i * TAU) / 3;
      g.strokeStyle = i % 2 ? '#ffffff' : color;
      g.lineWidth = r * (0.16 - i * 0.03);
      g.beginPath();
      g.arc(c.x, c.y, r * (1 - i * 0.18), a, a + 2.2);
      g.stroke();
    }
  });
}

const lee: HeroFx = {
  moveAt: (tier, evolved) => (tier === 2 && evolved ? undefined : LEE.go),
  slide: (tier, evolved) => (tier === 2 && evolved ? undefined : LEE.dash),
  leap: (tier, evolved) => (!evolved && tier === 1 ? DIVE : undefined),
  knockback: (tier, evolved) => !evolved && tier === 1,
  takes: (tier, evolved) => !evolved && tier === 1,
  evolve(ctx, _piece, at, delay) {
    // Delapan Gerbang: gerbang terbuka satu per satu, lalu uap merah meledak.
    const st = ctx.stage();
    const S = at.size;
    const born = 620;
    veil(st, delay, 2300, '30,4,0', 0.65);
    for (let i = 1; i <= 7; i++) {
      st.act(delay + i * 80, 260, (g, p) => {
        shockRing(g, at.x, at.y, p, S * (0.7 + i * 0.16), i < 4 ? YOUTH[1] : GATES[1], 5);
        bang(g, `GATE ${i}`, at.x, at.y - S * 1.4, 0.3 + p * 0.3, { size: S * (0.24 + i * 0.025), color: i < 4 ? YOUTH[2] : GATES[2] });
      });
    }
    st.act(delay + born, 1500, (g, p, ms) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
      const q = ease.back(clamp(p * 3));
      flames(g, at.x, at.y + S * 0.45, ms, { colors: [...GATES], width: S * 1.7, rise: S * 3 * q, size: S * 0.2, count: 38, alpha: 0.95 });
      whirlRings(g, at, S * 1.6 * q, ms, GATES[1]);
    });
    st.act(delay + born, 700, (g, p) => shockRing(g, at.x, at.y, p, S * 3, GATES[1], 12));
    st.act(delay + born, 900, fading((g, ms) => debris(g, at.x, at.y, ms, { speed: S * 3, size: S * 0.11, count: 24, life: 850, color: '#8a6a50' })));
    st.act(delay + born + 200, 1200, (g, p) => bang(g, 'SEVENTH GATE', at.x, at.y - S * 2.3, p, { size: S * 0.44, color: GATES[1] }));
    flash(ctx, '#ff6a4a', delay + born, 0.5);
    shake(ctx, 16, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const tone = evolved ? GATES : YOUTH;
    const go = t0 + LEE.go, hit = go + LEE.dash - 30;
    aura(t0, LEE.go + 150, tone, evolved ? 1.5 : 0.8);
    if (tier === 0) {
      if (evolved) {
        st.act(go - 40, 420, (g, p) => {
          const k = ease.out(clamp(p * 3));
          g.globalCompositeOperation = 'source-over';
          bladeLine(g, from.x, from.y, lerp(from.x, to.x, k), lerp(from.y, to.y, k), 1, 1 - ease.in(p), { color: GATES[1], width: S * 0.6 });
        });
        st.act(hit, 500, (g, p) => fireball(g, to.x, to.y, p, S * 1.4, GATES[1]));
      } else {
        whirl(st, hit - 200, to, S * 0.95, YOUTH[1]);
        kickLeg(st, hit - 190, to, ang, to.x < from.x ? -1 : 1, S, { pants: '#2a8a3a', shoe: '#1a1a22', sole: '#e88a2a' });
      }
      smash(hit, to, tone, evolved ? 1.7 : 1.2);
      shake(ctx, evolved ? 11 : 7, hit);
      return hit;
    }
    veil(st, t0, 1900, '20,14,4', 0.5);
    if (!evolved && tier === 1) {
      // Lotus Utama: datangi musuh, lilit dengan perban, bawa naik, lalu banting.
      const reach = t0 + DIVE.at + DIVE.dash, up = reach + DIVE.bind, top = up + DIVE.up, slam = top + DIVE.down;
      const d1 = Math.hypot(to.x - from.x, to.y - from.y) || 1;
      const hx = ((from.x - to.x) / d1) * S * 0.45, hy = ((from.y - to.y) / d1) * S * 0.45;
      const lift = DIVE.lift * S;
      /** Tinggi angkatan pada waktu `now`, sama dengan lompatan avatar. */
      const height = (now: number) => (now < up ? 0 : now < top ? ease.out(clamp((now - up) / DIVE.up)) : 1 - ease.in(clamp((now - top) / DIVE.down))) * lift;
      shout(t0 + 40, 'PRIMARY LOTUS!', YOUTH[2]);
      smash(reach, to, YOUTH, 0.8);
      // Potret korban: ikut terangkat dan dibanting; kanvas (perban) tetap di atasnya.
      const prey = ctx.before.pieces.find((v) => v.square === ctx.target);
      if (prey) {
        const el = put(ctx, 'ghost', to, 1, ctx.art(prey));
        ctx.layer.prepend(el);
        const total = slam - t0 + 350;
        const at = (ms: number) => (ms - t0) / total;
        el.animate(
          [
            { transform: 'translate(0px, 0px) rotate(0deg)', opacity: 1, offset: 0 },
            { transform: 'translate(0px, 0px) rotate(0deg)', opacity: 1, offset: at(up), easing: 'cubic-bezier(.2,.8,.4,1)' },
            { transform: `translate(0px, ${-lift}px) rotate(0deg)`, opacity: 1, offset: at(top), easing: 'cubic-bezier(.6,0,1,.6)' },
            { transform: 'translate(0px, 0px) rotate(180deg)', opacity: 1, offset: at(slam) },
            { transform: 'translate(0px, 0px) scale(1.2, .5) rotate(180deg)', opacity: 1, offset: at(slam + 120) },
            { transform: 'translate(0px, 0px) scale(.4) rotate(200deg)', opacity: 0, offset: 1 },
          ],
          { duration: total, delay: t0, fill: 'both' },
        );
      }
      st.act(reach, slam - reach + 120, (g, p) => {
        const now = reach + p * (slam - reach + 120);
        const y = to.y - height(now);
        const wrap = clamp((now - reach) / (DIVE.bind * 0.8));
        g.globalCompositeOperation = 'source-over';
        g.lineCap = 'round';
        // Perban dari tangan Lee ke korban, lalu melilit badannya satu per satu.
        for (const [color, w] of [['#6a5a48', 0.13], ['#f4ead8', 0.085]] as const) {
          g.strokeStyle = color;
          g.lineWidth = S * w;
          g.beginPath();
          g.moveTo(to.x + hx, to.y + hy - height(now));
          g.quadraticCurveTo(to.x + hx * 0.4 + Math.sin(now / 60) * S * 0.45 * (1 - wrap), y - S * 0.55, to.x + S * 0.3, y - S * 0.3);
          g.stroke();
          for (let i = 0; i < 5; i++) {
            const k = clamp(wrap * 5 - i);
            if (!k) continue;
            g.beginPath();
            g.ellipse(to.x, y - S * 0.34 + i * S * 0.17, S * 0.44, S * 0.11, (i % 2 ? 0.14 : -0.14), 0, Math.PI * 1.25 * k);
            g.stroke();
          }
        }
      });
      // Pusaran saat menukik dan jejaknya.
      st.act(top, DIVE.down + 100, (g, p, ms) => {
        const y = to.y - height(top + p * (DIVE.down + 100));
        g.globalCompositeOperation = 'source-over';
        bladeLine(g, to.x, y - S * 1.8, to.x, y - S * 0.4, 1, 1 - p * 0.6, { color: YOUTH[1], width: S * 0.55 });
        whirlRings(g, { x: to.x, y, size: S }, S * 0.75, ms * 2, YOUTH[1]);
      });
      st.act(slam, 650, (g, p) => shockRing(g, to.x, to.y, p, S * 2.2, '#ffffff', 11));
      st.act(slam, 900, fading((g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.6, size: S * 0.12, count: 24, life: 800, color: '#8a6a50' })));
      st.act(slam, 800, (g, p) => smokeCloud(g, to.x, to.y + S * 0.3, p, S * 1.4, 613, '#c8b090'));
      smash(slam, to, YOUTH, 2);
      st.freeze(slam, 140);
      shake(ctx, 17, slam);
      return slam;
    }
    if (!evolved) {
      // Lotus Belakang: hujan pukulan, lalu satu hantaman pamungkas.
      const last = go + 560;
      shout(t0 + 40, 'REVERSE LOTUS!', GATES[2]);
      flurry(st, go + 40, to, S, 9, 52, GATES[1]);
      st.act(go, last - go, (g, p, ms) => whirlRings(g, to, S * (0.8 + 0.3 * p), ms, YOUTH[1]));
      for (const v of victims) smash(last, v, GATES, 1.4);
      smash(last, to, GATES, 2);
      st.act(last, 600, (g, p) => fireball(g, to.x, to.y, p, S * 1.6, GATES[1]));
      st.freeze(last, 150);
      flash(ctx, '#ffd0b0', last, 0.4);
      shake(ctx, 15, last);
      return last;
    }
    if (tier === 1) {
      // Morning Peacock: ekor merak dari bulu api mengembang, lalu tinju-tinju api menghujani sasaran.
      const last = go + 700;
      const root = { x: to.x, y: to.y + S * 0.35 };
      shout(t0 + 40, 'MORNING PEACOCK!', '#ffb02e');
      st.act(go - 120, 1300, (g, p, ms) => {
        g.globalAlpha = 1 - ease.in(clamp((p - 0.72) / 0.28));
        for (let i = 0; i < 9; i++) {
          const open = ease.back(clamp(p * 3.4 - Math.abs(i - 4) * 0.12));
          feather(g, root, -Math.PI / 2 + (i - 4) * 0.36 * open + Math.sin(ms / 140 + i) * 0.04, S * (2.7 - Math.abs(i - 4) * 0.12) * open, S);
        }
      });
      for (let i = 0; i < 14; i++) {
        const a = -Math.PI / 2 + ((i * 5) % 9 - 4) * 0.36;
        const start = { x: root.x + Math.cos(a) * S * 2.3, y: root.y + Math.sin(a) * S * 2.3 };
        st.act(go + i * 46, 190, (g, p) => {
          const k = ease.in(p), tail = Math.max(0, k - 0.35);
          g.globalCompositeOperation = 'source-over';
          bladeLine(g, lerp(start.x, to.x, tail), lerp(start.y, to.y, tail), lerp(start.x, to.x, k), lerp(start.y, to.y, k), 1, 1, { color: '#ff9a1a', width: S * 0.26 });
          fireball(g, lerp(start.x, to.x, k), lerp(start.y, to.y, k), 0.35, S * 0.3, GATES[1]);
        });
      }
      flurry(st, go + 180, to, S, 9, 50, '#ffb02e');
      st.act(last, 650, (g, p) => fireball(g, to.x, to.y, p, S * 2, '#ff7a1a'));
      for (const v of victims) smash(last, v, GATES, 1.4);
      smash(last, to, GATES, 2);
      st.freeze(last, 130);
      flash(ctx, '#ffd27a', last, 0.45);
      shake(ctx, 14, last);
      return last;
    }
    // Hirudora: udara dimampatkan di kepalan, lalu dilepas sebagai meriam tekanan.
    const fire = t0 + 760, land = fire + 220;
    shout(t0 + 40, 'HIRUDORA!', '#ffffff');
    aura(t0 + 300, fire - t0 - 300, GATES, 1.8);
    st.act(t0 + 200, fire - t0 - 200, (g, p) => {
      for (let i = 0; i < 4; i++) shockRing(g, from.x, from.y, 1 - ((p * 2 + i / 4) % 1), S * 1.8, '#ffffff', 4);
      glow(g, from.x + Math.cos(ang) * S * 0.45, from.y + Math.sin(ang) * S * 0.45, S * (0.2 + 0.6 * p), '#ffffff', 1);
    });
    const end = d.last;
    st.act(fire, 700, (g, p) => {
      const k = ease.out(clamp(p * 2.4));
      const x = lerp(from.x, end.x, k), y = lerp(from.y, end.y, k);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - ease.in(clamp((p - 0.5) / 0.5));
      bladeLine(g, from.x, from.y, x, y, 1, 0.8, { color: '#d8ecff', width: S * 1.1 });
      // Cincin tekanan tegak lurus lintasan, makin besar di depan.
      g.strokeStyle = '#ffffff';
      g.lineWidth = S * 0.08;
      for (let i = 1; i <= 5; i++) {
        const u = (i / 5) * k;
        g.beginPath();
        g.ellipse(lerp(from.x, end.x, u), lerp(from.y, end.y, u), S * 0.22, S * (0.35 + u * 0.75 + p * 0.3), ang, 0, TAU);
        g.stroke();
      }
      glow(g, x, y, S * 1.2, '#ffffff', 0.9);
    });
    // Kepala harimau dari udara bertekanan, membesar sambil menerjang.
    st.act(fire - 60, 900, (g, p) => {
      const k = ease.out(clamp((p * 900 - 60) / 300));
      g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
      tigerHead(g, lerp(from.x, end.x, k), lerp(from.y, end.y, k), S * (0.6 + 0.35 * ease.out(clamp(p * 2.2))), clamp(p * 4));
    });
    // Gelombang kejut: di titik lepas, sepanjang terjangan, lalu ledakan berlapis saat mengenai.
    st.act(fire, 600, (g, p) => shockRing(g, from.x, from.y, p, S * 2, '#ffffff', 10));
    for (let i = 1; i <= 3; i++) st.act(fire + i * 70, 500, (g, p) => shockRing(g, lerp(from.x, end.x, i / 3), lerp(from.y, end.y, i / 3), p, S * 1.7, '#bfe0ff', 7));
    for (let i = 0; i < 3; i++) st.act(land + i * 110, 700, (g, p) => shockRing(g, end.x, end.y, p, S * (2.2 + i * 0.8), i % 2 ? '#bfe0ff' : '#ffffff', 13 - i * 3));
    for (const v of victims) smash(land, v, ['#4a6a8a', '#d8ecff', '#ffffff'], 1.8);
    smash(land, to, GATES, 1.6);
    st.freeze(land, 160);
    flash(ctx, '#ffffff', land, 0.6);
    shake(ctx, 19, land);
    return land;
  },
};

/** Bulu ekor merak dari api: helai meruncing dari `root` ke arah `a`, dengan "mata" di dekat ujung. */
function feather(g: CanvasRenderingContext2D, root: { x: number; y: number }, a: number, len: number, S: number) {
  if (len <= 1) return;
  g.save();
  g.translate(root.x, root.y);
  g.rotate(a);
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  for (const [w, color] of [[0.34, GATES[0]], [0.24, '#ff7a1a'], [0.1, '#ffc23a']] as const) {
    const h = S * w;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(len * 0.35, -h * 0.4, len * 0.62, -h * 1.5, len, 0);
    g.bezierCurveTo(len * 0.62, h * 1.5, len * 0.35, h * 0.4, 0, 0);
    g.fill();
  }
  for (const [rx, color] of [[0.24, '#ffe27a'], [0.16, GATES[0]], [0.07, '#ffffff']] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(len * 0.74, 0, S * rx, S * rx * 0.7, 0, 0, TAU);
    g.fill();
  }
  g.restore();
}

/** Kepala harimau menghadap penonton, terbentuk dari udara putih kebiruan; `roar` 0–1 = bukaan mulut. */
function tigerHead(g: CanvasRenderingContext2D, x: number, y: number, r: number, roar: number) {
  if (r <= 1) return;
  g.save();
  g.translate(x, y);
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const ink = '#1c3a5a';
  g.strokeStyle = ink;
  g.lineWidth = r * 0.05;
  const poly = (fill: string, pts: number[], mirror = true) => {
    for (const m of mirror ? [1, -1] : [1]) {
      g.fillStyle = fill;
      g.beginPath();
      for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i]! * r * m, pts[i + 1]! * r);
      g.closePath();
      g.fill();
      g.stroke();
    }
  };
  // Surai pipi bergerigi, telinga, lalu wajah.
  poly('#cfe6fa', [0.55, -0.4, 1.35, -0.15, 0.95, 0.08, 1.3, 0.38, 0.85, 0.45, 1.02, 0.82, 0.45, 0.66]);
  poly('#e8f5ff', [0.35, -0.72, 0.92, -1.15, 0.9, -0.45]);
  poly('#5a86b0', [0.52, -0.73, 0.79, -0.95, 0.78, -0.6]);
  poly('#f4fbff', [0, -0.85, 0.55, -0.75, 0.88, -0.3, 0.82, 0.3, 0.48, 0.72, 0, 0.82, -0.48, 0.72, -0.82, 0.3, -0.88, -0.3, -0.55, -0.75], false);
  // Loreng dahi dan pipi.
  poly(ink, [0, -0.82, 0.07, -0.5, -0.07, -0.5], false);
  poly(ink, [0.2, -0.72, 0.52, -0.62, 0.24, -0.55]);
  poly(ink, [0.86, -0.16, 0.5, -0.02, 0.85, 0.04]);
  poly(ink, [0.82, 0.2, 0.52, 0.24, 0.74, 0.36]);
  // Mata menyala di bawah alis miring.
  poly('#ffe27a', [0.16, -0.2, 0.58, -0.4, 0.5, -0.13, 0.25, -0.08]);
  poly(ink, [0.33, -0.28, 0.4, -0.3, 0.38, -0.11, 0.33, -0.1]);
  poly('#5a86b0', [0.08, -0.26, 0.66, -0.55, 0.6, -0.42, 0.14, -0.17]);
  // Hidung, mulut mengaum, dan taring.
  poly(ink, [-0.19, 0.06, 0.19, 0.06, 0, 0.24], false);
  const jaw = 0.34 + roar * 0.42;
  poly('#2a0e18', [0, 0.28, 0.45, 0.38, 0.3, 0.34 + jaw, 0, 0.42 + jaw, -0.3, 0.34 + jaw, -0.45, 0.38], false);
  poly('#ffffff', [0.2, 0.33, 0.37, 0.38, 0.27, 0.66]);
  poly('#ffffff', [0.14, 0.38 + jaw, 0.27, 0.34 + jaw, 0.22, 0.12 + jaw]);
  poly('#e0607a', [0, 0.24 + jaw, 0.14, 0.36 + jaw, -0.14, 0.36 + jaw], false);
  g.restore();
}

/** Lingkaran tenaga lonjong yang berputar di sekitar `c`. */
function whirlRings(g: CanvasRenderingContext2D, c: Point, r: number, ms: number, color: string) {
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 3; i++) {
    g.strokeStyle = i % 2 ? '#ffffff' : color;
    g.lineWidth = r * 0.05;
    g.beginPath();
    g.ellipse(c.x, c.y + (i - 1) * r * 0.35, Math.max(0, r), Math.max(0, r * 0.3), 0, ms / 90 + i * 2, ms / 90 + i * 2 + 4.4);
    g.stroke();
  }
}

// ----- Nezuko -----
const BLOOD = ['#8a0a4a', '#ff4a9a', '#ffd8ec'] as const;
const NEZUKO = { go: 380, dash: 180 };

/** Tiga goresan cakar menyilang di `c`. */
function claws(st: Stage, at: number, c: Point, S: number) {
  for (let i = -1; i <= 1; i++) {
    st.act(at + (i + 1) * 45, 420, (g, p) => {
      const k = ease.out(clamp(p * 3));
      const x1 = c.x - S * 0.65 + i * S * 0.3, y1 = c.y - S * 0.8 + i * S * 0.1;
      g.globalCompositeOperation = 'source-over';
      for (const [color, w] of [[BLOOD[0], 0.22], [BLOOD[1], 0.12], ['#ffffff', 0.04]] as const) {
        bladeLine(g, x1, y1, x1 + S * 1.3 * k, y1 + S * 1.55 * k, 1, 1 - ease.in(p), { color, width: S * w });
      }
    });
  }
}

/** Api darah: merah muda, berkobar di `c`. */
function pyre(st: Stage, at: number, c: Point, S: number, size: number, dur = 800) {
  st.act(at, dur, (g, p, ms) => {
    g.globalAlpha = ease.pulse(p, 0.15, 0.7);
    glow(g, c.x, c.y, S * size, BLOOD[1], 0.6);
    flames(g, c.x, c.y + S * 0.4, ms, { colors: [...BLOOD], width: S * size, rise: S * 1.6 * size, size: S * 0.15, count: 22, alpha: 1 });
  });
}

const nezuko: HeroFx = {
  moveAt: (tier, evolved) => (evolved && tier > 0 ? undefined : NEZUKO.go),
  slide: (tier, evolved) => (evolved && tier > 0 ? undefined : NEZUKO.dash),
  evolve(ctx, _piece, at, delay) {
    // Darah iblis bangkit: api merah muda memusar, tanduk tumbuh, sulur merambat.
    const st = ctx.stage();
    const S = at.size;
    const born = 520;
    veil(st, delay, 2200, '32,0,18', 0.65);
    st.act(delay, born + 80, (g, p, ms) => {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + ms / 150, r = S * 2.2 * (1 - ease.in(p));
        fireball(g, at.x + Math.cos(a) * r, at.y + Math.sin(a) * r * 0.7, 0.35, S * 0.26, BLOOD[1]);
      }
    });
    pyre(st, delay + born, at, S, 1.8, 1500);
    st.act(delay + born, 1500, (g, p) => {
      const q = ease.back(clamp(p * 3));
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
      // Tanduk di dahi kanan.
      g.fillStyle = '#fff0f4';
      g.strokeStyle = BLOOD[0];
      g.lineWidth = S * 0.05;
      g.beginPath();
      g.moveTo(at.x + S * 0.08, at.y - S * 0.4);
      g.quadraticCurveTo(at.x + S * 0.2, at.y - S * (0.4 + 0.8 * q), at.x + S * 0.52, at.y - S * (0.4 + 1.1 * q));
      g.quadraticCurveTo(at.x + S * 0.45, at.y - S * (0.4 + 0.5 * q), at.x + S * 0.34, at.y - S * 0.34);
      g.closePath();
      g.fill();
      g.stroke();
      // Sulur bercabang merambat di sekeliling.
      g.strokeStyle = '#2aa870';
      g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.4, len = S * 1.7 * ease.out(clamp(p * 2.4));
        g.lineWidth = S * 0.08;
        g.beginPath();
        g.moveTo(at.x + Math.cos(a) * S * 0.55, at.y + Math.sin(a) * S * 0.55);
        g.quadraticCurveTo(at.x + Math.cos(a + 0.6) * len, at.y + Math.sin(a + 0.6) * len, at.x + Math.cos(a + 0.15) * (S * 0.55 + len), at.y + Math.sin(a + 0.15) * (S * 0.55 + len));
        g.stroke();
      }
    });
    st.act(delay + born, 700, (g, p) => shockRing(g, at.x, at.y, p, S * 2.8, BLOOD[1], 10));
    st.act(delay + born, 900, fading((g, ms) => burst(g, at.x, at.y, ms, { colors: [...BLOOD], count: 30, speed: S * 2.2, life: 800, seed: 617 })));
    st.act(delay + born + 250, 1200, (g, p) => bang(g, 'DEMON AWAKENING', at.x, at.y - S * 2.4, p, { size: S * 0.4, color: BLOOD[2] }));
    flash(ctx, '#ff8ac0', delay + born, 0.45);
    shake(ctx, 12, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const go = t0 + NEZUKO.go, hit = go + NEZUKO.dash - 30;
    if (evolved && tier === 1) {
      const out = t0 + 500;
      veil(st, t0, 1800, '32,0,18', 0.5);
      shout(t0 + 40, 'CRIMSON BLOOD FIRE!', BLOOD[2]);
      aura(t0, 700, BLOOD, 1.3);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        pyre(st, out + i * 25, { x: from.x + Math.cos(a) * S * 1.2, y: from.y + Math.sin(a) * S * 1.1, size: S }, S, 0.9, 900);
      }
      st.act(out, 650, (g, p) => shockRing(g, from.x, from.y, p, S * 2.2, BLOOD[1], 10));
      for (const v of victims) smash(out + 140, v, BLOOD, 1.2);
      flash(ctx, '#ff8ac0', out, 0.35);
      shake(ctx, 10, out);
      return out + 140;
    }
    if (evolved && tier === 2) {
      // Matahari terbit di belakang Nezuko dan menyelimutinya.
      const rise = t0 + 420;
      veil(st, t0, 1900, '30,14,4', 0.45);
      shout(t0 + 40, 'SUN CONQUEST!', '#ffe27a');
      st.act(t0 + 100, 1600, (g, p, ms) => {
        const k = ease.out(clamp(p * 2.2)), y = from.y + S * 0.6 - S * 1.6 * k;
        g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
        glow(g, from.x, y, S * 2.2 * k, '#ffd23a', 0.85);
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = '#ffd23a';
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU + ms / 900;
          g.beginPath();
          g.moveTo(from.x + Math.cos(a - 0.1) * S * 0.75, y + Math.sin(a - 0.1) * S * 0.75);
          g.lineTo(from.x + Math.cos(a) * S * 1.6 * k, y + Math.sin(a) * S * 1.6 * k);
          g.lineTo(from.x + Math.cos(a + 0.1) * S * 0.75, y + Math.sin(a + 0.1) * S * 0.75);
          g.fill();
        }
      });
      for (let i = 0; i < 2; i++) st.act(rise + i * 220, 700, (g, p) => shockRing(g, from.x, from.y, p, S * 1.6, '#fff3c0', 7));
      flash(ctx, '#fff0a0', rise, 0.4);
      return rise;
    }
    aura(t0, NEZUKO.go + 180, BLOOD, evolved ? 1.3 : 0.8);
    if (tier === 0) {
      if (evolved) claws(st, hit - 90, to, S);
      else kickLeg(st, hit - 190, to, ang, to.x < from.x ? -1 : 1, S, { pants: '#f08ab0', shoe: '#4a2a20', sole: '#e8d8c8' });
      smash(hit, to, BLOOD, evolved ? 1.6 : 1.2);
      shake(ctx, evolved ? 10 : 7, hit);
      return hit;
    }
    veil(st, t0, 1700, '32,0,18', 0.5);
    shout(t0 + 40, tier === 1 ? 'BLOOD DEMON ART!' : 'EXPLODING BLOOD!', BLOOD[2]);
    // Tetesan darah melayang ke sasaran.
    st.act(t0 + 120, hit - t0 - 120, (g, p) => {
      const rand = rng(619);
      for (let i = 0; i < 9; i++) {
        const k = clamp(p * 1.5 - rand() * 0.5), off = (rand() - 0.5) * S * 2 * Math.sin(Math.PI * k);
        if (k >= 1) continue;
        fireball(g, lerp(from.x, to.x, k) - Math.sin(ang) * off, lerp(from.y, to.y, k) + Math.cos(ang) * off, 0.35, S * 0.17, BLOOD[1]);
      }
    });
    pyre(st, hit, to, S, 1.3);
    smash(hit, to, BLOOD, 1.5);
    if (tier === 1) {
      // Api melompat dari sasaran ke korban di sebelahnya.
      for (const v of victims) {
        st.act(hit + 100, 260, (g, p) => {
          const k = ease.io(p);
          fireball(g, lerp(to.x, v.x, k), lerp(to.y, v.y, k) - Math.sin(Math.PI * k) * S * 0.6, 0.35, S * 0.28, BLOOD[1]);
        });
        pyre(st, hit + 340, v, S, 0.9);
      }
    } else {
      st.act(hit, 600, (g, p) => fireball(g, to.x, to.y, p, S * 1.7, BLOOD[1]));
      st.act(hit, 900, fading((g, ms) => burst(g, to.x, to.y, ms, { colors: [...BLOOD], count: 34, speed: S * 2.4, life: 800, seed: 631 })));
      // Perisai melingkari Nezuko dan sekutu di dekatnya.
      st.act(hit + 220, 900, (g, p) => {
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
        g.fillStyle = 'rgba(255,74,154,0.16)';
        g.strokeStyle = BLOOD[2];
        g.lineWidth = S * 0.07;
        const r = S * 1.5 * ease.back(clamp(p * 2.5));
        g.beginPath();
        for (let i = 0; i < 6; i++) g.lineTo(to.x + Math.cos((i * TAU) / 6) * r, to.y + Math.sin((i * TAU) / 6) * r);
        g.closePath();
        g.fill();
        g.stroke();
      });
    }
    st.freeze(hit, 100);
    flash(ctx, '#ff8ac0', hit, 0.35);
    shake(ctx, 11, hit);
    return hit;
  },
};

// ----- Sakura -----
const PETAL = ['#a82a6a', '#ff7ab8', '#ffe8f4'] as const;
const MEDIC = ['#0a7a4a', '#4affb0', '#e8fff4'] as const;
const SAKURA = { go: 440, dash: 180 };

/** Kelopak sakura berhamburan dari `c`. */
function blossom(st: Stage, at: number, c: Point, S: number, count: number, reach: number, seed: number) {
  st.act(at, 1100, (g, p) => {
    const rand = rng(seed);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1 - ease.in(clamp((p - 0.5) / 0.5));
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU, d = S * reach * (0.3 + rand() * 0.7) * ease.out(p);
      g.fillStyle = i % 3 ? PETAL[1] : PETAL[2];
      g.beginPath();
      g.ellipse(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d + p * p * S * 0.8, S * 0.13, S * 0.07, p * 7 + i, 0, TAU);
      g.fill();
    }
  });
}

/** Bongkah tanah menyembul melingkar di sekitar `c` lalu tenggelam lagi. */
function slabs(st: Stage, at: number, c: Point, S: number, count: number, radius: number) {
  st.act(at, 1000, (g, p) => {
    const rand = rng(641);
    g.globalCompositeOperation = 'source-over';
    g.lineJoin = 'round';
    g.strokeStyle = '#3a2618';
    g.lineWidth = S * 0.04;
    const up = ease.back(clamp(p * 4)) * (1 - ease.in(clamp((p - 0.6) / 0.4)));
    const list = Array.from({ length: count }, (_, i) => {
      const a = (i / count) * TAU + rand() * 0.4, d = S * radius * (0.75 + rand() * 0.5);
      return { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d * 0.7 + S * 0.35, w: S * (0.2 + rand() * 0.18), h: S * (0.4 + rand() * 0.5), tilt: Math.cos(a) * 0.45 };
    }).sort((a, b) => a.y - b.y);
    for (const k of list) {
      const h = k.h * up;
      if (h <= 1) continue;
      for (const [color, side] of [['#b08a60', -1], ['#7a5a3a', 1]] as const) {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(k.x, k.y + S * 0.1);
        g.lineTo(k.x + side * k.w, k.y);
        g.lineTo(k.x + side * k.w * 0.7 + k.tilt * h, k.y - h * 0.75);
        g.lineTo(k.x + k.tilt * h, k.y - h);
        g.closePath();
        g.fill();
        g.stroke();
      }
    }
  });
}

/** Tanda plus medis yang melayang naik. */
function crosses(st: Stage, at: number, c: Point, S: number) {
  st.act(at, 1000, (g, p) => {
    const rand = rng(643);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = MEDIC[1];
    g.strokeStyle = MEDIC[0];
    g.lineWidth = S * 0.025;
    for (let i = 0; i < 9; i++) {
      const x = c.x + (rand() - 0.5) * S * 2, y = c.y + S * 0.6 - (p + rand() * 0.3) * S * 2, r = S * (0.1 + rand() * 0.1);
      g.globalAlpha = 1 - ease.in(p);
      for (const [w, h] of [[r, r * 0.36], [r * 0.36, r]] as const) {
        g.fillRect(x - w, y - h, w * 2, h * 2);
        g.strokeRect(x - w, y - h, w * 2, h * 2);
      }
    }
  });
}

/** Segel Byakugō: belah ketupat ungu di `(x, y)` dengan garis hitam menjalar ke bawah. */
function seal100(g: CanvasRenderingContext2D, x: number, y: number, r: number, spread: number) {
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  g.strokeStyle = '#2a1040';
  g.lineWidth = r * 0.22;
  for (const m of [-1, 1]) {
    g.beginPath();
    g.moveTo(x, y + r);
    g.bezierCurveTo(x + m * r * 1.6 * spread, y + r * (1 + spread), x + m * r * 0.4, y + r * (1 + 3 * spread), x + m * r * 2.2 * spread, y + r * (1 + 4.5 * spread));
    g.stroke();
  }
  g.fillStyle = '#8a3ad8';
  g.strokeStyle = '#f0d8ff';
  g.lineWidth = r * 0.14;
  g.beginPath();
  g.moveTo(x, y - r);
  g.lineTo(x + r * 0.65, y);
  g.lineTo(x, y + r);
  g.lineTo(x - r * 0.65, y);
  g.closePath();
  g.fill();
  g.stroke();
}

/** Tinju Sakura: kepalan bercahaya melesat searah `a`, sampai di `at` pada `hit`, menekan sebentar lalu pudar. */
function sakuraFist(st: Stage, hit: number, at: Point, S: number, a: number, size: number, glowColor: string = PETAL[1], wind = 170) {
  const ux = Math.cos(a), uy = Math.sin(a);
  st.act(hit - wind, wind + 320, (g, p) => {
    const t = p * (wind + 320);
    const k = ease.in(clamp(t / wind));
    const push = ease.out(clamp((t - wind) / 120)) * S * 0.18;
    const back = S * 1.7 * (1 - k) - push;
    const x = at.x - ux * (back + S * size * 0.6), y = at.y - uy * (back + S * size * 0.6);
    g.globalAlpha = 1 - ease.in(clamp((t - wind - 140) / 180));
    g.globalCompositeOperation = 'source-over';
    bladeLine(g, x - ux * S * 1.3 * (1 - k * 0.5), y - uy * S * 1.3 * (1 - k * 0.5), x, y, 1, 0.8, { color: glowColor, width: S * size * 1.1 });
    glow(g, x, y, S * size * 1.6, glowColor, 0.85);
    fist(g, x, y, S * size * ease.back(clamp(t / 90)), a);
  });
}

const sakura: HeroFx = {
  moveAt: (tier, evolved) => (evolved && tier === 1 ? undefined : SAKURA.go),
  slide: (tier, evolved) => (evolved && tier === 1 ? undefined : SAKURA.dash),
  evolve(ctx, _piece, at, delay) {
    // Segel Seratus Tanda terbuka, chakra hijau meledak, kelopak beterbangan.
    const st = ctx.stage();
    const S = at.size;
    const born = 560;
    veil(st, delay, 2200, '24,4,30', 0.65);
    st.act(delay, born + 300, (g, p) => {
      g.globalAlpha = ease.pulse(p, 0.15, 0.85);
      seal100(g, at.x, at.y - S * 0.9, S * 0.45 * ease.back(clamp(p * 2.4)), ease.io(clamp(p * 1.4 - 0.3)));
    });
    st.act(delay + born, 1500, (g, p, ms) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
      const q = ease.back(clamp(p * 3));
      flames(g, at.x, at.y + S * 0.45, ms, { colors: [...MEDIC], width: S * 1.5, rise: S * 2.4 * q, size: S * 0.17, count: 30, alpha: 0.9 });
    });
    for (let i = 0; i < 3; i++) blossom(st, delay + born + i * 180, at, S, 22, 2.6 + i * 0.4, 647 + i);
    st.act(delay + born, 700, (g, p) => shockRing(g, at.x, at.y, p, S * 2.8, PETAL[1], 10));
    st.act(delay + born + 250, 1200, (g, p) => bang(g, 'BYAKUGO', at.x, at.y - S * 2.2, p, { size: S * 0.48, color: PETAL[2] }));
    flash(ctx, '#f0d8ff', delay + born, 0.45);
    shake(ctx, 11, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const go = t0 + SAKURA.go, hit = go + SAKURA.dash - 30;
    if (evolved && tier === 1) {
      const rise = t0 + 560;
      veil(st, t0, 2000, '4,24,16', 0.5);
      shout(t0 + 40, 'CREATION REBIRTH!', MEDIC[1]);
      aura(t0, 1100, MEDIC, 1.4);
      st.act(t0 + 80, 1500, (g, p) => {
        g.globalAlpha = ease.pulse(p, 0.12, 0.8);
        seal100(g, from.x, from.y - S * 1.1, S * 0.36 * ease.back(clamp(p * 3)), clamp(p * 2));
      });
      for (let i = 0; i < 3; i++) st.act(rise + i * 160, 750, (g, p) => shockRing(g, from.x, from.y, p, S * (1.6 + i * 0.7), MEDIC[1], 8 - i * 2));
      crosses(st, rise, from, S);
      blossom(st, rise, from, S, 30, 3, 653);
      flash(ctx, '#d8fff0', rise, 0.4);
      return rise;
    }
    aura(t0, SAKURA.go + 180, evolved || tier !== 2 ? PETAL : MEDIC, evolved ? 1.4 : 0.9);
    // Ground Smash tanpa bola ledakan supaya bongkah tanahnya kelihatan.
    if (evolved || tier !== 1) st.act(hit, 400, (g, p) => fireball(g, to.x, to.y, p, S * (evolved ? 1.5 : 0.9), PETAL[1]));
    blossom(st, hit, to, S, evolved ? 26 : 12, evolved ? 2.2 : 1.3, 659);
    if (tier === 0) {
      sakuraFist(st, hit, to, S, ang, evolved ? 0.4 : 0.32);
      st.act(hit, 700, (g, p) => bang(g, 'SHANNARO!', to.x, to.y - S * 0.9, p, { size: S * 0.4, color: PETAL[2] }));
      if (evolved) slabs(st, hit, to, S, 8, 0.8);
      smash(hit, to, PETAL, evolved ? 1.7 : 1.3);
      shake(ctx, evolved ? 13 : 9, hit);
      return hit;
    }
    veil(st, t0, 1900, '28,6,18', 0.45);
    if (!evolved && tier === 1) {
      shout(t0 + 40, 'GROUND SMASH!', PETAL[2]);
      slabs(st, hit, to, S, 14, 1.3);
      st.act(hit, 650, (g, p) => shockRing(g, to.x, to.y, p, S * 2.2, '#ffe0c0', 12));
      st.act(hit + 60, 900, (g, p) => smokeCloud(g, to.x, to.y + S * 0.4, p, S * 1.4, 661, '#c8a880'));
      st.act(hit, 900, fading((g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.8, size: S * 0.13, count: 26, life: 850, color: '#8a6a50' })));
      for (const v of victims) smash(hit + 80, v, PETAL, 1);
      smash(hit, to, PETAL, 2);
      sakuraFist(st, hit, { x: to.x, y: to.y + S * 0.3, size: S }, S, Math.PI / 2, 0.45);
      st.freeze(hit, 130);
      shake(ctx, 17, hit);
      return hit;
    }
    if (!evolved) {
      shout(t0 + 40, 'MEDICAL NINJUTSU!', MEDIC[1]);
      crosses(st, hit + 100, to, S);
      for (let i = 0; i < 2; i++) st.act(hit + 100 + i * 200, 700, (g, p) => shockRing(g, to.x, to.y, p, S * 1.6, MEDIC[1], 6));
      smash(hit, to, PETAL, 1.3);
      sakuraFist(st, hit, to, S, ang, 0.3, MEDIC[1]);
      shake(ctx, 8, hit);
      return hit;
    }
    // Hantaman Seratus Tanda: hujan pukulan lalu ledakan bongkah.
    const last = hit + 420;
    shout(t0 + 40, 'HUNDRED STRIKE!', PETAL[2]);
    for (let i = 0; i < 8; i++) sakuraFist(st, hit + i * 50, to, S, ang + ((i * 3) % 8 - 3.5) * 0.55, 0.23, PETAL[1], 110);
    flurry(st, hit, to, S, 8, 50, PETAL[1]);
    slabs(st, last, to, S, 14, 1.3);
    blossom(st, last, to, S, 34, 3, 673);
    for (const v of victims) smash(last, v, PETAL, 1.4);
    smash(last, to, PETAL, 2.2);
    st.act(last, 600, (g, p) => fireball(g, to.x, to.y, p, S * 1.8, PETAL[1]));
    sakuraFist(st, last, to, S, ang, 0.52);
    st.freeze(last, 150);
    flash(ctx, '#ffd8ec', last, 0.5);
    shake(ctx, 17, last);
    return last;
  },
};

// ----- Rem -----
const ONI = ['#1a4ab8', '#5ab8ff', '#e8faff'] as const;
const REM = { go: 440, dash: 180, pulled: 1100 };

/** Rantai dari `a` ke `b`: mata rantai selang-seling. */
function links(g: CanvasRenderingContext2D, a: { x: number; y: number }, b: { x: number; y: number }, S: number) {
  const len = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
  g.globalCompositeOperation = 'source-over';
  for (let d = S * 0.08, i = 0; d < len; d += S * 0.15, i++) {
    for (const [color, w] of [['#1c2028', 0.07], ['#b8c4d0', 0.03]] as const) {
      g.strokeStyle = color;
      g.lineWidth = S * w;
      g.beginPath();
      g.ellipse(a.x + Math.cos(ang) * d, a.y + Math.sin(ang) * d, S * 0.1, S * (i % 2 ? 0.07 : 0.022), ang, 0, TAU);
      g.stroke();
    }
  }
}

/** Bola gada berduri. */
function mace(g: CanvasRenderingContext2D, x: number, y: number, r: number, spin: number) {
  if (r <= 1) return;
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.fillStyle = '#9aa6b4';
  g.strokeStyle = '#1c2028';
  g.lineWidth = r * 0.09;
  for (let i = 0; i < 9; i++) {
    const a = spin + (i / 9) * TAU;
    g.beginPath();
    g.moveTo(x + Math.cos(a - 0.22) * r * 0.9, y + Math.sin(a - 0.22) * r * 0.9);
    g.lineTo(x + Math.cos(a) * r * 1.6, y + Math.sin(a) * r * 1.6);
    g.lineTo(x + Math.cos(a + 0.22) * r * 0.9, y + Math.sin(a + 0.22) * r * 0.9);
    g.closePath();
    g.fill();
    g.stroke();
  }
  const shine = g.createRadialGradient(x - r * 0.35, y - r * 0.35, 0, x, y, r);
  shine.addColorStop(0, '#d8e0ea');
  shine.addColorStop(1, '#454f5c');
  g.fillStyle = shine;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.stroke();
}

/** Gada diayun melengkung dari sisi `from` dan menghantam `to` pada `hit`. */
function swing(st: Stage, hit: number, from: Point, to: Point, S: number, size: number, turns = 0.6) {
  const ang = Math.atan2(to.y - from.y, to.x - from.x), reach = Math.hypot(to.x - from.x, to.y - from.y);
  st.act(hit - 300, 520, (g, p, ms) => {
    const t = p * 520;
    const k = ease.in(clamp(t / 300));
    const a = ang - TAU * turns * (1 - k), d = reach * (0.45 + 0.55 * k);
    const head = { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d };
    g.globalAlpha = 1 - ease.in(clamp((t - 380) / 140));
    // Jejak ayunan.
    g.strokeStyle = 'rgba(90,184,255,0.55)';
    g.lineWidth = S * size * 1.2;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(from.x, from.y, Math.max(0, d), a - 1.2 * (1 - clamp((t - 300) / 120)), a);
    g.stroke();
    links(g, from, head, S);
    mace(g, head.x, head.y, S * size, ms / 80);
  });
}

const rem: HeroFx = {
  moveAt: (tier, evolved) => (tier === 1 ? undefined : evolved && tier === 2 ? REM.pulled : REM.go),
  slide: (tier) => (tier === 1 ? undefined : REM.dash),
  takes: (tier, evolved) => evolved && tier === 2,
  knockback: (tier, evolved) => !evolved && tier === 2,
  evolve(ctx, _piece, at, delay) {
    // Tanduk oni menyala di dahi, mana biru-putih meledak, gada berputar mengelilinginya.
    const st = ctx.stage();
    const S = at.size;
    const born = 520;
    veil(st, delay, 2200, '4,12,34', 0.65);
    st.act(delay, born + 80, (g, p, ms) => {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + ms / 170, r = S * 2.3 * (1 - ease.in(p));
        glow(g, at.x + Math.cos(a) * r, at.y + Math.sin(a) * r * 0.7, S * 0.3, ONI[1], 0.9);
      }
    });
    st.act(delay + born, 1500, (g, p, ms) => {
      const q = ease.back(clamp(p * 3));
      g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
      flames(g, at.x, at.y + S * 0.45, ms, { colors: [...ONI], width: S * 1.4, rise: S * 2.3 * q, size: S * 0.16, count: 30, alpha: 0.85 });
      const a = ms / 150, c = { x: at.x + Math.cos(a) * S * 1.9 * q, y: at.y + Math.sin(a) * S * 0.9 * q };
      links(g, at, c, S);
      mace(g, c.x, c.y, S * 0.28 * q, ms / 90);
      // Tanduk cahaya.
      g.globalCompositeOperation = 'source-over';
      glow(g, at.x, at.y - S * 0.85, S * 0.7 * q, ONI[1], 0.95);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#ffffff';
      g.strokeStyle = ONI[0];
      g.lineWidth = S * 0.045;
      g.beginPath();
      g.moveTo(at.x - S * 0.16, at.y - S * 0.4);
      g.quadraticCurveTo(at.x - S * 0.1, at.y - S * (0.4 + 0.7 * q), at.x + S * 0.05, at.y - S * (0.4 + 1.15 * q));
      g.quadraticCurveTo(at.x + S * 0.1, at.y - S * (0.4 + 0.6 * q), at.x + S * 0.16, at.y - S * 0.4);
      g.closePath();
      g.fill();
      g.stroke();
    });
    for (let i = 0; i < 3; i++) st.act(delay + born + i * 140, 650, (g, p) => shockRing(g, at.x, at.y, p, S * (1.8 + i * 0.6), i % 2 ? ONI[2] : ONI[1], 8 - i * 2));
    st.act(delay + born + 250, 1200, (g, p) => bang(g, 'ONI MODE', at.x, at.y - S * 2.4, p, { size: S * 0.46, color: ONI[2] }));
    flash(ctx, '#bfe4ff', delay + born, 0.45);
    shake(ctx, 11, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const go = t0 + REM.go, hit = go + REM.dash - 30;
    const shards = (at: number, v: Point, size: number) => {
      st.act(at, 800, fading((g, ms) => debris(g, v.x, v.y, ms, { speed: S * 2, size: S * 0.11 * size, count: 16, life: 700, color: '#bfeaff' })));
    };
    aura(t0, REM.go + 160, ONI, evolved ? 1.4 : 0.8);
    if (tier === 0) {
      swing(st, hit, from, to, S, evolved ? 0.36 : 0.27, evolved ? 1 : 0.6);
      smash(hit, to, ONI, evolved ? 1.7 : 1.3);
      st.act(hit, 700, (g, p) => smokeCloud(g, to.x, to.y + S * 0.3, p, S * 0.9, 701, '#c8d0d8'));
      shake(ctx, evolved ? 12 : 9, hit);
      return hit;
    }
    veil(st, t0, evolved ? 2100 : 1600, '4,12,34', 0.5);
    if (tier === 1) {
      // El Huma: pecahan es melesat. Al Huma: barisan kristal menelan seluruh garis.
      const fire = t0 + (evolved ? 620 : 420), land = fire + 260;
      shout(t0 + 40, evolved ? 'AL HUMA!' : 'EL HUMA!', ONI[2]);
      st.act(t0 + 80, fire - t0, (g, p, ms) => {
        for (let i = 0; i < 3; i++) shockRing(g, from.x, from.y, 1 - ((p * 2 + i / 3) % 1), S * 1.4, ONI[2], 4);
        glow(g, from.x, from.y, S * (0.3 + p * 0.5), ONI[1], 0.9);
        for (let i = 0; i < 6; i++) {
          const a = ms / 130 + (i / 6) * TAU;
          needle(g, from.x + Math.cos(a) * S * 0.75, from.y + Math.sin(a) * S * 0.75, from.x + Math.cos(a) * S * 1.1, from.y + Math.sin(a) * S * 1.1, S * 0.07, ONI[2]);
        }
      });
      const end = { x: to.x + Math.cos(ang) * S * 0.3, y: to.y + Math.sin(ang) * S * 0.3, size: S };
      for (let i = -2; i <= 2; i++) {
        st.act(fire + Math.abs(i) * 30, 230, (g, p) => {
          const k = ease.in(p), off = i * S * 0.22 * (1 - k);
          const x = lerp(from.x, to.x, k) - Math.sin(ang) * off, y = lerp(from.y, to.y, k) + Math.cos(ang) * off;
          g.globalCompositeOperation = 'source-over';
          needle(g, x - Math.cos(ang) * S * 0.55, y - Math.sin(ang) * S * 0.55, x + Math.cos(ang) * S * 0.2, y + Math.sin(ang) * S * 0.2, S * 0.1, ONI[2]);
        });
      }
      if (evolved) {
        iceRow(st, fire, from, end, S, 1.9, 1200);
        for (const [i, v] of victims.entries()) iceSpire(st, land + i * 40, v, S * 1.4, 900);
      }
      iceSpire(st, land, to, S * (evolved ? 1.6 : 1.3), 900);
      smash(land, to, ONI, evolved ? 1.7 : 1.3);
      shards(land, to, evolved ? 1.3 : 1);
      st.freeze(land, 100);
      flash(ctx, '#e8faff', land, 0.4);
      shake(ctx, evolved ? 12 : 7, land);
      return land;
    }
    if (!evolved) {
      // Ayunan Oni: gada memutar penuh lalu menyapu semua di sekitar target.
      shout(t0 + 40, 'ONI SWING!', ONI[2]);
      swing(st, hit, from, to, S, 0.36, 1.4);
      for (let i = 0; i < 2; i++) st.act(hit + i * 100, 650, (g, p) => shockRing(g, to.x, to.y, p, S * (1.9 + i * 0.5), i ? ONI[2] : ONI[1], 10 - i * 3));
      st.act(hit + 40, 800, (g, p) => smokeCloud(g, to.x, to.y + S * 0.3, p, S * 1.4, 703, '#c8d0d8'));
      smash(hit, to, ONI, 1.8);
      st.freeze(hit, 110);
      shake(ctx, 13, hit);
      return hit;
    }
    // Rantai Gada: rantai melesat, menyeret korban, lalu dihantam bersama tetangganya.
    const catchAt = t0 + 500, landed = t0 + 940, crush = landed + 60;
    const step = (v: number) => Math.sign(Math.round(v / S)) * S;
    const beside = { x: from.x + step(to.x - from.x), y: from.y + step(to.y - from.y), size: S };
    shout(t0 + 40, 'CHAIN MACE!', ONI[2]);
    haul(ctx, to, beside, catchAt, landed, crush);
    st.act(t0 + 220, crush - t0 - 180, (g, p, ms) => {
      const now = t0 + 220 + p * (crush - t0 - 180);
      const out = ease.out(clamp((now - t0 - 220) / 280));
      const back = ease.in(clamp((now - catchAt - 190) / (landed - catchAt - 190)));
      const c = { x: lerp(to.x, beside.x, back), y: lerp(to.y, beside.y, back) };
      const head = { x: lerp(from.x, c.x, out), y: lerp(from.y, c.y, out) };
      links(g, from, head, S);
      if (out < 1) mace(g, head.x, head.y, S * 0.26, ms / 70);
      else for (const tilt of [0.4, -0.4]) links(g, { x: c.x - S * 0.45, y: c.y - tilt * S * 0.4 }, { x: c.x + S * 0.45, y: c.y + tilt * S * 0.4 }, S);
    });
    swing(st, crush + 60, from, beside, S, 0.34, 0.9);
    for (const v of victims) smash(crush + 60, v, ONI, 1.4);
    smash(crush + 60, beside, ONI, 2);
    shards(crush + 60, beside, 1.3);
    st.freeze(crush + 60, 120);
    flash(ctx, '#bfe4ff', crush + 60, 0.4);
    shake(ctx, 14, crush + 60);
    return crush + 60;
  },
};

// ----- Yor -----
const THORN = ['#5a0018', '#e01a48', '#ffd0d8'] as const;
const YOR = { go: 380, dash: 160 };

/** Stiletto Yor: bilah jarum emas, pelindung bulat, gagang hitam; ujungnya di `(x, y)` mengarah ke `a`. */
function stiletto(g: CanvasRenderingContext2D, x: number, y: number, a: number, len: number) {
  if (len <= 1) return;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.strokeStyle = '#2a1a08';
  g.lineWidth = len * 0.025;
  g.fillStyle = '#ffd86a';
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(-len * 0.66, -len * 0.06);
  g.lineTo(-len * 0.66, len * 0.06);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#c8922a';
  g.beginPath();
  g.ellipse(-len * 0.68, 0, len * 0.035, len * 0.13, 0, 0, TAU);
  g.fill();
  g.stroke();
  g.fillStyle = '#1a1418';
  g.fillRect(-len, -len * 0.04, len * 0.3, len * 0.08);
  g.strokeRect(-len, -len * 0.04, len * 0.3, len * 0.08);
  g.restore();
}

/** Tusukan yang meluncur searah `a` dan menancap di `at` pada `hit`. */
function thrust(st: Stage, hit: number, at: Point, S: number, a: number, size = 1, wind = 150) {
  st.act(hit - wind, wind + 320, (g, p) => {
    const t = p * (wind + 320);
    const back = S * 1.6 * (1 - ease.in(clamp(t / wind))) - ease.out(clamp((t - wind) / 100)) * S * 0.25;
    const x = at.x - Math.cos(a) * back, y = at.y - Math.sin(a) * back;
    g.globalAlpha = 1 - ease.in(clamp((t - wind - 150) / 170));
    g.globalCompositeOperation = 'source-over';
    bladeLine(g, x - Math.cos(a) * S * 1.6, y - Math.sin(a) * S * 1.6, x, y, 1, 0.7, { color: THORN[1], width: S * 0.16 * size });
    stiletto(g, x, y, a, S * size);
  });
}

/** Sulur berduri merambat dari `a` ke `b`. */
function briar(st: Stage, at: number, a: Point, b: Point, S: number, seed: number) {
  st.act(at, 900, (g, p) => {
    const reach = ease.out(clamp(p * 2.6));
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
    const rand = rng(seed), phase = rand() * TAU;
    const pt = (u: number) => ({ x: lerp(a.x, b.x, u) + nx * Math.sin(u * 7 + phase) * S * 0.22, y: lerp(a.y, b.y, u) + ny * Math.sin(u * 7 + phase) * S * 0.22 });
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
    g.lineCap = 'round';
    g.strokeStyle = '#1a3a1a';
    g.lineWidth = S * 0.08;
    g.beginPath();
    for (let i = 0; i <= 24; i++) g.lineTo(pt((i / 24) * reach).x, pt((i / 24) * reach).y);
    g.stroke();
    g.fillStyle = '#2a5a2a';
    for (let i = 2; i < 24; i += 3) {
      const u = i / 24;
      if (u > reach) break;
      const c = pt(u), m = i % 2 ? 1 : -1;
      g.beginPath();
      g.moveTo(c.x - (ny * S) / 24, c.y + (nx * S) / 24);
      g.lineTo(c.x + nx * m * S * 0.2, c.y + ny * m * S * 0.2);
      g.lineTo(c.x + (ny * S) / 12, c.y - (nx * S) / 12);
      g.fill();
    }
  });
}

/** Mawar mekar: kelopak bertumpuk. */
function rose(st: Stage, at: number, c: Point, r: number, dur = 900) {
  st.act(at, dur, (g, p) => {
    const q = ease.back(clamp(p * 2.6));
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
    g.strokeStyle = THORN[0];
    g.lineWidth = Math.max(1, r * 0.04);
    for (const [n, k, color] of [[6, 1, '#b00830'], [5, 0.72, THORN[1]], [4, 0.46, '#ff5a78'], [3, 0.24, THORN[0]]] as const) {
      g.fillStyle = color;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + k * 4 + p * 0.8;
        g.beginPath();
        g.ellipse(c.x + Math.cos(a) * r * k * q * 0.45, c.y + Math.sin(a) * r * k * q * 0.45, Math.max(0, r * k * q * 0.55), Math.max(0, r * k * q * 0.42), a, 0, TAU);
        g.fill();
        g.stroke();
      }
    }
  });
}

const yor: HeroFx = {
  moveAt: (tier, evolved) => ((evolved ? tier === 1 : tier === 2) ? undefined : YOR.go),
  slide: (tier, evolved) => ((evolved ? tier === 1 : tier === 2) ? undefined : YOR.dash),
  knockback: (tier, evolved) => !evolved && tier === 1,
  evolve(ctx, _piece, at, delay) {
    // Thorn Princess: sulur berduri merambat ke segala arah, mawar mekar, dua stiletto menyilang.
    const st = ctx.stage();
    const S = at.size;
    const born = 480;
    veil(st, delay, 2200, '26,0,8', 0.7);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      briar(st, delay + i * 40, at, { x: at.x + Math.cos(a) * S * 2.6, y: at.y + Math.sin(a) * S * 2.2, size: S }, S, 709 + i);
    }
    rose(st, delay + born, at, S * 2.2, 1500);
    st.act(delay + born + 100, 1300, (g, p) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
      const q = ease.back(clamp(p * 3));
      stiletto(g, at.x + S * 1.2 * q, at.y - S * 1.2 * q, -Math.PI / 4, S * 1.9 * q);
      stiletto(g, at.x - S * 1.2 * q, at.y - S * 1.2 * q, (-Math.PI * 3) / 4, S * 1.9 * q);
      for (const m of [-1, 1]) glow(g, at.x + m * S * 0.22, at.y - S * 0.12, S * 0.22 * q, '#ff1a3a', 1);
    });
    blossomRed(st, delay + born, at, S, 40);
    st.act(delay + born, 700, (g, p) => shockRing(g, at.x, at.y, p, S * 2.8, THORN[1], 10));
    st.act(delay + born + 250, 1200, (g, p) => bang(g, 'THORN PRINCESS', at.x, at.y - S * 2.5, p, { size: S * 0.4, color: THORN[2] }));
    flash(ctx, '#ff4a6a', delay + born, 0.4);
    shake(ctx, 10, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const go = t0 + YOR.go, hit = go + YOR.dash - 30;
    const blood = (at: number, v: Point) => st.act(at, 600, fading((g, ms) => droplets(g, v.x, v.y, ms, { colors: ['#ff1a3a', '#8a0018'], count: 16, speed: S * 1.8, life: 500, size: S * 0.055 })));
    aura(t0, YOR.go + 120, THORN, evolved ? 1.1 : 0.7);
    if (tier === 0) {
      thrust(st, hit, to, S, ang);
      if (evolved) rose(st, hit, to, S * 0.9);
      blood(hit, to);
      smash(hit, to, THORN, evolved ? 1.5 : 1.1);
      shake(ctx, 7, hit);
      return hit;
    }
    veil(st, t0, 1700, '26,0,8', 0.55);
    if (!evolved && tier === 1) {
      shout(t0 + 40, 'THORN KICK!', THORN[2]);
      kickLeg(st, hit - 190, to, ang, to.x < from.x ? -1 : 1, S * 1.1, { pants: '#1a1418', shoe: '#8a0a24', sole: '#e8c060' });
      briar(st, hit - 200, from, to, S, 719);
      rose(st, hit, to, S * 0.9);
      smash(hit, to, THORN, 1.5);
      blood(hit, to);
      shake(ctx, 10, hit);
      return hit;
    }
    if (!evolved) {
      // Pembunuhan Senyap: Yor tidak bergerak; stiletto berputar dilempar dan menembus sasaran.
      const fire = t0 + 520, land = fire + 190;
      shout(t0 + 40, 'SILENT ASSASSINATION', THORN[2]);
      st.act(t0 + 100, fire - t0 - 100, (g, p) => {
        g.globalAlpha = p;
        glow(g, from.x, from.y, S * 0.9, THORN[1], 0.7);
        for (const m of [-1, 1]) stiletto(g, from.x + m * S * 0.55, from.y - S * 0.35, -Math.PI / 2 + m * 0.35, S * 0.9);
      });
      st.act(fire, 200, (g, p) => {
        const x = lerp(from.x, to.x, p), y = lerp(from.y, to.y, p);
        g.globalCompositeOperation = 'source-over';
        bladeLine(g, from.x, from.y, x, y, 1, 0.8, { color: THORN[1], width: S * 0.12 });
        stiletto(g, x + Math.cos(ang) * S * 0.4, y + Math.sin(ang) * S * 0.4, ang, S);
      });
      thrust(st, land, to, S, ang, 1.1, 60);
      st.act(land, 500, (g, p) => {
        g.globalCompositeOperation = 'source-over';
        for (const a of [0.7, -0.7]) bladeLine(g, to.x - Math.cos(a) * S, to.y - Math.sin(a) * S, to.x + Math.cos(a) * S, to.y + Math.sin(a) * S, 1, 1 - ease.in(p), { color: '#ffffff', width: S * 0.14 });
      });
      blood(land, to);
      smash(land, to, THORN, 1.3);
      st.freeze(land, 120);
      shake(ctx, 8, land);
      return land;
    }
    if (tier === 1) {
      // Tarian Belati: tusukan beruntun dari segala sisi pada tiap korban.
      const marks = victims.length ? victims : [to];
      const first = t0 + 560, last = first + 420;
      shout(t0 + 40, 'DAGGER DANCE!', THORN[2]);
      for (const [n, v] of marks.entries()) {
        briar(st, t0 + 160 + n * 60, from, v, S, 727 + n);
        for (let i = 0; i < 6; i++) thrust(st, first + i * 70 + n * 35, v, S, (i * TAU) / 6 + n + i * 1.3, 0.85, 120);
        rose(st, last + n * 60, v, S * 0.95);
        blood(last + n * 60, v);
        smash(last + n * 60, v, THORN, 1.5);
      }
      st.freeze(last, 130);
      flash(ctx, '#ff4a6a', last, 0.35);
      shake(ctx, 12, last);
      return last;
    }
    // Pembunuhan Sempurna: lompatan L dengan jejak duri, lalu satu tusukan mematikan.
    const corner = Math.abs(to.x - from.x) > Math.abs(to.y - from.y) ? { x: to.x, y: from.y, size: S } : { x: from.x, y: to.y, size: S };
    shout(t0 + 40, 'PERFECT ASSASSINATION!', THORN[2]);
    briar(st, t0 + 180, from, corner, S, 733);
    briar(st, t0 + 280, corner, to, S, 739);
    thrust(st, hit, to, S, Math.atan2(to.y - corner.y, to.x - corner.x), 1.4);
    rose(st, hit, to, S * 1.4);
    blossomRed(st, hit, to, S, 26);
    blood(hit, to);
    smash(hit, to, THORN, 1.9);
    st.freeze(hit, 140);
    flash(ctx, '#ff4a6a', hit, 0.4);
    shake(ctx, 13, hit);
    return hit;
  },
};

/** Kelopak mawar merah berhamburan. */
function blossomRed(st: Stage, at: number, c: Point, S: number, count: number) {
  st.act(at, 1100, (g, p) => {
    const rand = rng(743);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1 - ease.in(clamp((p - 0.5) / 0.5));
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU, d = S * 2.6 * (0.3 + rand() * 0.7) * ease.out(p);
      g.fillStyle = i % 3 ? THORN[1] : '#8a0424';
      g.beginPath();
      g.ellipse(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d + p * p * S, S * 0.13, S * 0.08, p * 6 + i, 0, TAU);
      g.fill();
    }
  });
}

// ----- Hinata -----
const BYAKU = ['#4a3aa8', '#a89aff', '#f0ecff'] as const;
const HINATA = { go: 400, dash: 180 };

/** Telapak tangan terbuka (jari ke arah `a`): satu siluet utuh dengan garis telapak, dibalut chakra. */
function palm(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  if (r <= 1) return;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(r, Math.cos(a) < 0 ? -r : r);
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-1.05, -0.34);
  g.quadraticCurveTo(-0.55, -0.62, -0.05, -0.62);
  // Empat jari: [pangkal y atas, pangkal y bawah, panjang].
  for (const [y1, y2, len] of [[-0.62, -0.32, 0.78], [-0.31, -0.01, 1.05], [0, 0.3, 0.98], [0.31, 0.58, 0.72]] as const) {
    const mid = (y1 + y2) / 2;
    g.lineTo(0.12, y1 + 0.02);
    g.lineTo(len, y1 + 0.04);
    g.quadraticCurveTo(len + 0.22, mid, len, y2 - 0.04);
    g.lineTo(0.14, y2 - 0.01);
  }
  // Ibu jari mencuat ke bawah, lalu kembali ke pergelangan.
  g.quadraticCurveTo(0.02, 0.66, 0.34, 0.92);
  g.quadraticCurveTo(0.34, 1.16, 0.08, 1.08);
  g.quadraticCurveTo(-0.35, 0.82, -0.55, 0.55);
  g.quadraticCurveTo(-0.75, 0.38, -1.05, 0.34);
  g.closePath();
  g.strokeStyle = BYAKU[0];
  g.lineWidth = 0.16;
  g.stroke();
  g.fillStyle = '#ffe2cc';
  g.fill();
  g.strokeStyle = '#b07860';
  g.lineWidth = 0.045;
  g.beginPath();
  g.moveTo(-0.45, -0.3);
  g.quadraticCurveTo(-0.05, -0.05, 0.1, 0.42);
  g.moveTo(-0.6, -0.05);
  g.quadraticCurveTo(-0.25, 0.1, -0.2, 0.55);
  g.moveTo(0.05, -0.45);
  g.quadraticCurveTo(-0.05, -0.05, 0.08, 0.3);
  g.stroke();
  g.restore();
}

/** Telapak yang menghantam `at` searah `a` pada `hit`. */
function jab(st: Stage, hit: number, at: Point, S: number, a: number, size: number, wind = 120) {
  st.act(hit - wind, wind + 260, (g, p) => {
    const t = p * (wind + 260);
    const back = S * 1.2 * (1 - ease.in(clamp(t / wind))) + S * size * 0.4;
    const x = at.x - Math.cos(a) * back, y = at.y - Math.sin(a) * back;
    g.globalAlpha = 1 - ease.in(clamp((t - wind - 90) / 170));
    glow(g, x, y, S * size * 2, BYAKU[1], 0.85);
    palm(g, x, y, S * size, a);
  });
}

/** Angin berdebu dari `a` ke `b`: garis angin memanjang, pusaran melintang, dan gumpalan debu yang terseret. */
function gust(st: Stage, at: number, a: Point, b: Point, S: number) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x), len = Math.hypot(b.x - a.x, b.y - a.y);
  st.act(at, 950, (g, p, ms) => {
    const head = ease.out(clamp(p * 2.6));
    const fade = 1 - ease.in(clamp((p - 0.45) / 0.55));
    g.save();
    g.translate(a.x, a.y);
    g.rotate(ang);
    g.globalCompositeOperation = 'source-over';
    const rand = rng(761);
    // Debu: gumpalan lunak yang makin lebar ke ujung.
    for (let i = 0; i < 60; i++) {
      const u = (rand() + ms / 700) % 1, side = (rand() - 0.5) * 2, size = 0.6 + rand() * 0.8;
      if (u > head) continue;
      const x = u * len, y = side * S * (0.2 + u * 0.75), r = S * (0.14 + u * 0.3) * size;
      const puff = g.createRadialGradient(x, y, 0, x, y, r);
      puff.addColorStop(0, 'rgba(214,190,150,0.9)');
      puff.addColorStop(1, 'rgba(214,190,150,0)');
      g.globalAlpha = fade * (0.85 - u * 0.3);
      g.fillStyle = puff;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    g.lineCap = 'round';
    // Garis angin lurus yang melesat.
    for (let i = 0; i < 16; i++) {
      const u = (rand() + ms / 320) % 1, side = (rand() - 0.5) * 2;
      const x = u * len * head, y = side * S * (0.15 + u * 0.7);
      g.globalAlpha = fade * Math.sin(Math.PI * u);
      g.strokeStyle = i % 3 ? '#ffffff' : '#c8b48c';
      g.lineWidth = S * (0.03 + rand() * 0.05);
      g.beginPath();
      g.moveTo(x - S * (0.5 + rand() * 0.7), y * 0.85);
      g.lineTo(x, y);
      g.stroke();
    }
    // Lengkung tekanan di sepanjang lintasan, terbesar di ujung.
    g.strokeStyle = '#ffffff';
    for (let i = 1; i <= 4; i++) {
      const u = (i / 4) * head;
      g.globalAlpha = fade * 0.9;
      g.lineWidth = S * 0.07;
      g.beginPath();
      g.ellipse(u * len, 0, S * 0.3, S * (0.3 + u * 0.75), 0, -1.25, 1.25);
      g.stroke();
    }
    g.restore();
  });
}

/** Cincin delapan trigram di lantai. */
function trigram(g: CanvasRenderingContext2D, c: Point, r: number, spin: number) {
  if (r <= 1) return;
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = BYAKU[2];
  g.lineCap = 'butt';
  for (const k of [1, 0.62]) {
    g.lineWidth = r * 0.025;
    g.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = spin + (i / 8) * TAU;
      g.lineTo(c.x + Math.cos(a) * r * k, c.y + Math.sin(a) * r * k);
    }
    g.stroke();
  }
  g.lineWidth = r * 0.055;
  for (let i = 0; i < 8; i++) {
    const a = spin + ((i + 0.5) / 8) * TAU;
    for (let n = 0; n < 3; n++) {
      const d = r * (0.69 + n * 0.09), broken = (i >> n) & 1;
      g.beginPath();
      for (const [a1, a2] of broken ? [[-0.2, -0.05], [0.05, 0.2]] : [[-0.2, 0.2]]) {
        g.moveTo(c.x + Math.cos(a + a1!) * d, c.y + Math.sin(a + a1!) * d);
        g.lineTo(c.x + Math.cos(a + a2!) * d, c.y + Math.sin(a + a2!) * d);
      }
      g.stroke();
    }
  }
}

/** Kepala singa chakra menghadap penonton: surai lebar bergerigi, alis tajam, mulut mengaum `roar` 0–1. */
function lionHead(g: CanvasRenderingContext2D, x: number, y: number, r: number, roar: number, ms: number) {
  if (r <= 1) return;
  g.save();
  g.translate(x, y);
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const ink = '#24185a';
  g.strokeStyle = ink;
  g.lineWidth = r * 0.05;
  for (const [k, color, turn] of [[1.55, BYAKU[0], 0], [1.2, BYAKU[1], 0.13]] as const) {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < 26; i++) {
      const a = turn + (i / 26) * TAU, tip = i % 2 === 0;
      const d = r * k * (tip ? 1 + 0.09 * Math.sin(ms / 70 + i * 2) : 0.7);
      // Surai lebih panjang ke bawah, seperti janggut.
      g.lineTo(Math.cos(a) * d, Math.sin(a) * d * (Math.sin(a) > 0 ? 1.12 : 0.95));
    }
    g.closePath();
    g.fill();
    g.stroke();
  }
  const poly = (fill: string, pts: number[], mirror = true) => {
    for (const m of mirror ? [1, -1] : [1]) {
      g.fillStyle = fill;
      g.beginPath();
      for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i]! * r * m, pts[i + 1]! * r);
      g.closePath();
      g.fill();
      g.stroke();
    }
  };
  poly(BYAKU[2], [0.42, -0.68, 0.82, -0.92, 0.78, -0.42]);
  poly(BYAKU[2], [0, -0.78, 0.46, -0.68, 0.72, -0.26, 0.6, 0.3, 0.36, 0.68, 0, 0.8, -0.36, 0.68, -0.6, 0.3, -0.72, -0.26, -0.46, -0.68], false);
  // Batang hidung, mata menyala di bawah alis miring.
  poly(BYAKU[1], [0, -0.42, 0.14, -0.3, 0.12, 0.08, -0.12, 0.08, -0.14, -0.3], false);
  poly('#ffffff', [0.18, -0.2, 0.55, -0.37, 0.47, -0.12, 0.26, -0.09]);
  poly(ink, [0.32, -0.26, 0.4, -0.29, 0.38, -0.12]);
  poly(BYAKU[0], [0.08, -0.28, 0.66, -0.55, 0.6, -0.4, 0.14, -0.17]);
  poly(ink, [-0.19, 0.08, 0.19, 0.08, 0, 0.26], false);
  const jaw = 0.22 + roar * 0.36;
  poly('#1c0c34', [0, 0.3, 0.36, 0.38, 0.26, 0.36 + jaw, 0, 0.44 + jaw, -0.26, 0.36 + jaw, -0.36, 0.38], false);
  poly('#ffffff', [0.16, 0.34, 0.3, 0.38, 0.22, 0.62]);
  poly('#ffffff', [0.11, 0.4 + jaw, 0.22, 0.37 + jaw, 0.18, 0.18 + jaw]);
  g.restore();
}

/** Kepala singa dari kepalan Hinata menerjang tiap korban, sampai pada `hit`. */
function lions(st: Stage, hit: number, from: Point, marks: Point[], S: number, size: number) {
  for (const [i, v] of marks.entries()) {
    // Tiap singa keluar dari tangan di sisi korbannya, supaya tidak saling menyilang.
    const side = { x: from.x + (Math.sign(v.x - from.x) || (i % 2 ? 1 : -1)) * S * 0.7, y: from.y };
    st.act(hit - 380, 820, (g, p, ms) => {
      const t = p * 820;
      const k = ease.in(clamp((t - 180) / 200));
      g.globalAlpha = 1 - ease.in(clamp((t - 560) / 260));
      const x = lerp(side.x, v.x, k), y = lerp(side.y, v.y, k);
      glow(g, x, y, S * size * 1.6, BYAKU[1], 0.6);
      lionHead(g, x, y, S * size * ease.back(clamp(t / 220)), clamp((t - 180) / 160), ms);
    });
  }
}

const hinata: HeroFx = {
  moveAt: (tier, evolved) => (tier === 0 || (!evolved && tier === 1) ? HINATA.go : undefined),
  slide: (tier, evolved) => (tier === 0 || (!evolved && tier === 1) ? HINATA.dash : undefined),
  evolve(ctx, _piece, at, delay) {
    // Byakugan penuh: mata berurat terbuka, kubah putaran Kaiten, dua singa muncul.
    const st = ctx.stage();
    const S = at.size;
    const born = 520;
    veil(st, delay, 2200, '12,8,40', 0.65);
    st.act(delay, born + 260, (g, p) => {
      const open = ease.back(clamp(p * 2.4));
      g.globalAlpha = ease.pulse(p, 0.12, 0.85);
      for (const m of [-1, 1]) {
        const cx = at.x + m * S * 0.75, cy = at.y - S * 1.5;
        g.globalCompositeOperation = 'source-over';
        g.strokeStyle = '#d8d0f0';
        g.lineWidth = S * 0.04;
        for (let i = 0; i < 5; i++) {
          g.beginPath();
          g.moveTo(cx + m * S * 0.5, cy);
          g.lineTo(cx + m * S * 0.72, cy + (i - 2) * S * 0.12);
          g.lineTo(cx + m * S * 0.95, cy + (i - 2) * S * 0.26);
          g.stroke();
        }
        g.fillStyle = '#f4f0ff';
        g.strokeStyle = '#2a1a4a';
        g.lineWidth = S * 0.05;
        g.beginPath();
        g.ellipse(cx, cy, S * 0.52, Math.max(0, S * 0.24 * open), 0, 0, TAU);
        g.fill();
        g.stroke();
        for (const r of [0.14, 0.06]) {
          g.strokeStyle = BYAKU[1];
          g.beginPath();
          g.arc(cx, cy, Math.max(0, S * r * open), 0, TAU);
          g.stroke();
        }
      }
    });
    st.act(delay + born, 1500, (g, p, ms) => {
      const q = ease.back(clamp(p * 3));
      g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
      glow(g, at.x, at.y, S * 1.9 * q, BYAKU[1], 0.5);
      trigram(g, at, S * 2.1 * q, ms / 700);
      whirlRings(g, at, S * 1.5 * q, ms * 1.6, BYAKU[1]);
      for (const m of [-1, 1]) lionHead(g, at.x + m * S * 1.35 * q, at.y - S * 0.25, S * 0.55 * q, 0.7 + 0.3 * Math.sin(ms / 90), ms);
    });
    for (let i = 0; i < 3; i++) st.act(delay + born + i * 140, 650, (g, p) => shockRing(g, at.x, at.y, p, S * (1.8 + i * 0.6), BYAKU[2], 8 - i * 2));
    st.act(delay + born + 250, 1200, (g, p) => bang(g, 'BYAKUGAN', at.x, at.y - S * 2.5, p, { size: S * 0.46, color: BYAKU[2] }));
    flash(ctx, '#e8e0ff', delay + born, 0.45);
    shake(ctx, 10, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const go = t0 + HINATA.go, hit = go + HINATA.dash - 30;
    const pierce = (at: number, v: Point, a: number) => st.act(at, 380, (g, p) => {
      // Chakra menembus ke belakang sasaran.
      g.globalCompositeOperation = 'source-over';
      bladeLine(g, v.x, v.y, v.x + Math.cos(a) * S * 1.6 * ease.out(p), v.y + Math.sin(a) * S * 1.6 * ease.out(p), 1, 1 - p, { color: BYAKU[1], width: S * 0.4 });
    });
    aura(t0, HINATA.go + 140, BYAKU, evolved ? 1.2 : 0.7);
    if (tier === 0) {
      jab(st, hit, to, S, ang, evolved ? 0.42 : 0.34);
      pierce(hit, to, ang);
      smash(hit, to, BYAKU, evolved ? 1.5 : 1.1);
      shake(ctx, 7, hit);
      return hit;
    }
    veil(st, t0, 1900, '12,8,40', 0.5);
    if (!evolved && tier === 1) {
      const first = hit, last = first + 8 * 52 + 90;
      shout(t0 + 40, '64 PALMS!', BYAKU[2]);
      st.act(t0 + 120, last - t0 + 500, (g, p, ms) => {
        g.globalAlpha = 1 - ease.in(clamp((p - 0.82) / 0.18));
        trigram(g, to, S * 1.7 * ease.back(clamp(p * 4)), ms / 900);
      });
      for (let i = 0; i < 8; i++) jab(st, first + i * 52, to, S, ang + ((i * 3) % 8 - 3.5) * 0.5, 0.22, 90);
      jab(st, last, to, S, ang, 0.46);
      // Titik chakra tertutup pada musuh yang membeku.
      for (const v of victims) {
        st.act(last + 40, 800, (g, p) => {
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
          g.fillStyle = BYAKU[2];
          for (let i = 0; i < 5; i++) {
            if (p * 8 < i) break;
            g.beginPath();
            g.arc(v.x + ((i % 2) - 0.5) * S * 0.35, v.y + (i - 2) * S * 0.18, S * 0.06, 0, TAU);
            g.fill();
          }
        });
      }
      smash(last, to, BYAKU, 1.8);
      pierce(last, to, ang);
      st.freeze(last, 130);
      shake(ctx, 11, last);
      return last;
    }
    if (evolved && tier === 1) {
      // Telapak Udara: hentakan telapak melepaskan angin berdebu yang menyapu lurus ke depan.
      const fire = t0 + 520, land = fire + 260;
      shout(t0 + 40, 'AIR PALM!', BYAKU[2]);
      jab(st, fire, { x: from.x + Math.cos(ang) * S * 0.6, y: from.y + Math.sin(ang) * S * 0.6, size: S }, S, ang, 0.36);
      gust(st, fire, from, { x: to.x + Math.cos(ang) * S * 0.8, y: to.y + Math.sin(ang) * S * 0.8, size: S }, S);
      st.act(land, 900, (g, p, ms) => {
        g.globalAlpha = 1 - ease.in(clamp((p - 0.55) / 0.45));
        whirlRings(g, from, S * 0.85 * ease.back(clamp(p * 3)), ms, BYAKU[1]);
      });
      smash(land, to, BYAKU, 1.6);
      pierce(land, to, ang);
      flash(ctx, '#e8e0ff', land, 0.35);
      shake(ctx, 9, land);
      return land;
    }
    // Singa Kembar: kepala singa dari kedua kepalan menerjang dua korban.
    const marks = victims.length ? victims : [to];
    const land = t0 + 820;
    shout(t0 + 40, evolved ? 'FULL TWIN LIONS!' : 'TWIN LION FISTS!', BYAKU[2]);
    for (const m of [-1, 1]) st.act(t0 + 100, land - t0 - 200, (g, p) => glow(g, from.x + m * S * 0.7, from.y, S * (0.3 + 0.5 * p), BYAKU[1], 0.95));
    lions(st, land, from, marks, S, evolved ? 0.75 : 0.6);
    for (const v of marks) {
      smash(land, v, BYAKU, evolved ? 1.8 : 1.4);
      st.act(land, 600, (g, p) => shockRing(g, v.x, v.y, p, S * 1.7, BYAKU[2], 9));
    }
    st.freeze(land, 130);
    flash(ctx, '#e8e0ff', land, 0.4);
    shake(ctx, 12, land);
    return land;
  },
};

// ----- Megumi -----
const SHADE = ['#05040c', '#2a2460', '#8a7aff'] as const;
const MEGUMI = { go: 420, dash: 180 };

/** Genangan bayangan bergerigi di `(x, y)`. */
function pool(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number) {
  if (r <= 1) return;
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = SHADE[0];
  g.strokeStyle = SHADE[2];
  g.lineWidth = r * 0.04;
  g.beginPath();
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU, k = 1 + 0.12 * Math.sin(a * 5 + ms / 160) + 0.07 * Math.sin(a * 9 - ms / 110);
    g.lineTo(x + Math.cos(a) * r * k, y + Math.sin(a) * r * 0.45 * k);
  }
  g.closePath();
  g.fill();
  g.stroke();
}

/** Kepala serigala dari samping menghadap `ang`; rahangnya terbuka `jaw` 0–1. */
function wolfHead(g: CanvasRenderingContext2D, x: number, y: number, r: number, ang: number, jaw: number, fur: string, line: string) {
  if (r <= 1) return;
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.scale(r, Math.cos(ang) < 0 ? -r : r);
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.strokeStyle = line;
  g.lineWidth = 0.06;
  const poly = (fill: string, pts: number[]) => {
    g.fillStyle = fill;
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
    g.closePath();
    g.fill();
    g.stroke();
  };
  const open = jaw * 0.35;
  poly(fur, [-0.45, -0.42, -0.5, -1.15, -0.05, -0.55]); // telinga
  poly(fur, [-1.25, -0.2, -0.75, -0.55, 0.05, -0.55, 0.45, -0.28, 1.2, -0.2, 1.25, -0.02, 0.3, 0.06, -0.3, 0.2, -0.9, 0.55, -0.85, 0.2, -1.35, 0.3, -1.05, 0]);
  poly(fur, [-0.35, 0.22, 0.3, 0.18, 1.02, 0.2 + open, 0.85, 0.38 + open, 0, 0.52, -0.55, 0.45]); // rahang bawah
  g.fillStyle = '#ffffff';
  for (const tx of [0.45, 0.72, 0.98]) {
    g.beginPath();
    g.moveTo(tx, 0.02);
    g.lineTo(tx + 0.06, 0.2);
    g.lineTo(tx + 0.12, 0);
    g.fill();
  }
  poly('#ffd23a', [-0.12, -0.3, 0.22, -0.3, 0.02, -0.18]); // mata
  poly(line, [1.12, -0.2, 1.3, -0.14, 1.2, -0.02]); // hidung
  g.restore();
}

/** Nue: burung bertopeng tengkorak dengan sayap mengepak; `flap` -1..1. */
function nueBird(g: CanvasRenderingContext2D, x: number, y: number, r: number, flap: number) {
  if (r <= 1) return;
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.strokeStyle = '#1a1020';
  g.lineWidth = r * 0.05;
  for (const m of [-1, 1]) {
    g.fillStyle = '#6a4a2a';
    g.beginPath();
    g.moveTo(x + m * r * 0.3, y - r * 0.2);
    g.quadraticCurveTo(x + m * r * 1.3, y - r * (1.2 + flap * 0.5), x + m * r * 2.3, y - r * (0.5 + flap * 0.8));
    for (let i = 4; i >= 0; i--) {
      g.lineTo(x + m * r * (0.55 + i * 0.36), y + r * (0.55 - i * 0.12 - flap * i * 0.15));
      g.lineTo(x + m * r * (0.45 + i * 0.34), y + r * (0.15 - i * 0.08 - flap * i * 0.12));
    }
    g.closePath();
    g.fill();
    g.stroke();
  }
  const blob = (fill: string, cy: number, rx: number, ry: number) => {
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(x, y + cy * r, rx * r, ry * r, 0, 0, TAU);
    g.fill();
    g.stroke();
  };
  blob('#8a6438', 0.25, 0.48, 0.65);
  blob('#f4ecd8', -0.35, 0.46, 0.4);
  g.fillStyle = '#1a1020';
  for (const m of [-1, 1]) {
    g.beginPath();
    g.ellipse(x + m * r * 0.2, y - r * 0.4, r * 0.12, r * 0.14, m * 0.4, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#e8a83a';
  g.beginPath();
  g.moveTo(x - r * 0.1, y - r * 0.2);
  g.lineTo(x + r * 0.1, y - r * 0.2);
  g.lineTo(x, y + r * 0.02);
  g.closePath();
  g.fill();
  g.stroke();
}

/** Max Elephant utuh dari samping (menghadap kanan; `flip` = kiri), pusat badan di `(x, y)`. */
function elephant(g: CanvasRenderingContext2D, x: number, y: number, r: number, flip: boolean) {
  if (r <= 1) return;
  g.save();
  g.translate(x, y);
  g.scale(flip ? -r : r, r);
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const ink = '#3a1c30', skin = '#d890a8', shade = '#a8607c';
  g.strokeStyle = ink;
  g.lineWidth = 0.055;
  const fill = (color: string, draw: () => void) => {
    g.fillStyle = color;
    g.beginPath();
    draw();
    g.closePath();
    g.fill();
    g.stroke();
  };
  const leg = (lx: number, color: string) => {
    fill(color, () => { g.moveTo(lx - 0.22, 0.2); g.lineTo(lx - 0.24, 1.05); g.lineTo(lx + 0.24, 1.05); g.lineTo(lx + 0.2, 0.2); });
    g.fillStyle = '#fff0e0';
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.ellipse(lx + i * 0.14, 1.02, 0.055, 0.07, 0, Math.PI, TAU);
      g.fill();
    }
  };
  leg(-0.75, shade); // kaki sisi jauh
  leg(0.35, shade);
  // Ekor, badan, lalu kaki sisi dekat.
  g.beginPath();
  g.moveTo(-1.2, -0.25);
  g.quadraticCurveTo(-1.6, 0, -1.45, 0.55);
  g.stroke();
  fill(shade, () => g.ellipse(-1.45, 0.62, 0.09, 0.14, 0.2, 0, TAU));
  fill(skin, () => g.ellipse(-0.2, -0.05, 1.12, 0.78, 0, 0, TAU));
  leg(-0.45, skin);
  leg(0.62, skin);
  // Kepala, belalai terangkat, gading.
  fill(skin, () => g.ellipse(0.85, -0.38, 0.58, 0.62, 0, 0, TAU));
  for (const [color, w] of [[ink, 0.36], [skin, 0.27]] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(1.2, -0.25);
    g.bezierCurveTo(1.75, 0.1, 1.55, 0.75, 1.95, 0.6);
    g.quadraticCurveTo(2.25, 0.45, 2.15, 0.1);
    g.stroke();
  }
  g.strokeStyle = ink;
  g.lineWidth = 0.025;
  for (const [wx, wy] of [[1.5, 0.12], [1.57, 0.32], [1.65, 0.52]] as const) {
    g.beginPath();
    g.moveTo(wx - 0.14, wy + 0.04);
    g.lineTo(wx + 0.12, wy - 0.06);
    g.stroke();
  }
  g.lineWidth = 0.055;
  fill('#fff6e0', () => { g.moveTo(1.05, -0.02); g.quadraticCurveTo(1.35, 0.55, 1.9, 0.35); g.quadraticCurveTo(1.4, 0.3, 1.28, -0.1); });
  // Telinga lebar, mata, dan tanda merah di dahi.
  fill(skin, () => { g.moveTo(0.72, -0.75); g.bezierCurveTo(-0.05, -1.15, -0.25, 0, 0.3, 0.3); g.bezierCurveTo(0.75, 0.45, 0.85, -0.2, 0.72, -0.75); });
  fill('#e8a8bc', () => { g.moveTo(0.62, -0.62); g.bezierCurveTo(0.12, -0.85, -0.02, -0.05, 0.35, 0.14); g.bezierCurveTo(0.65, 0.2, 0.72, -0.25, 0.62, -0.62); });
  fill('#1a0a14', () => g.ellipse(1.08, -0.45, 0.07, 0.09, 0, 0, TAU));
  fill('#c81a30', () => { g.moveTo(1.08, -0.92); g.lineTo(1.2, -0.72); g.lineTo(1.08, -0.6); g.lineTo(0.96, -0.72); });
  g.restore();
}

/** Roda delapan jari Mahoraga. */
function dharmaWheel(g: CanvasRenderingContext2D, x: number, y: number, r: number, spin: number) {
  if (r <= 1) return;
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  for (const [color, w] of [['#3a2a08', 0.17], ['#e8c050', 0.09]] as const) {
    g.strokeStyle = color;
    g.lineWidth = r * w;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.moveTo(x + r * 0.28, y);
    g.arc(x, y, r * 0.28, 0, TAU);
    for (let i = 0; i < 8; i++) {
      const a = spin + (i / 8) * TAU;
      g.moveTo(x + Math.cos(a) * r * 0.28, y + Math.sin(a) * r * 0.28);
      g.lineTo(x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35);
    }
    g.stroke();
  }
}

/** Mahoraga berdiri di `(x, y)` (telapak kaki); `arm` = sudut lengan pedang (-2.3 terangkat, 0.9 sudah menebas). */
function mahoraga(g: CanvasRenderingContext2D, x: number, y: number, S: number, arm: number, spin: number, ms: number) {
  g.save();
  g.translate(x, y);
  g.scale(S, S);
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const ink = '#2a2838', skin = '#eceaf2', shade = '#b8b6c8';
  g.strokeStyle = ink;
  g.lineWidth = 0.045;
  const poly = (fill: string, pts: number[]) => {
    g.fillStyle = fill;
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
    g.closePath();
    g.fill();
    g.stroke();
  };
  const limb = (w: number, pts: number[]) => {
    for (const [color, width] of [[ink, w + 0.07], [skin, w]] as const) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
      g.stroke();
    }
    g.strokeStyle = ink;
    g.lineWidth = 0.045;
  };
  // Ekor dari tengkuk.
  for (const [color, width] of [[ink, 0.22], [shade, 0.15]] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(0, -2.55);
    g.bezierCurveTo(-1.1, -2.9, -1.3 + Math.sin(ms / 160) * 0.15, -1.6, -1.05, -0.7);
    g.stroke();
  }
  g.strokeStyle = ink;
  g.lineWidth = 0.045;
  // Hakama gelap dengan lipatan, kaki, dan tali pinggang.
  for (const m of [-1, 1]) limb(0.24, [m * 0.34, -0.3, m * 0.42, -0.04, m * 0.6, 0]);
  poly('#2c2a44', [-0.5, -1.2, 0.5, -1.2, 0.78, -0.2, 0.16, -0.2, 0, -0.75, -0.16, -0.2, -0.78, -0.2]);
  g.strokeStyle = '#6a668a';
  g.beginPath();
  for (const m of [-1, 1]) {
    for (const k of [0.3, 0.5]) {
      g.moveTo(m * k * 0.7, -1.12);
      g.lineTo(m * (k + 0.12), -0.28);
    }
  }
  g.stroke();
  g.strokeStyle = ink;
  poly('#c8a050', [-0.54, -1.34, 0.54, -1.34, 0.5, -1.14, -0.5, -1.14]);
  // Badan berotot.
  poly(skin, [-0.82, -2.28, -0.3, -2.46, 0.3, -2.46, 0.82, -2.28, 0.52, -1.34, -0.52, -1.34]);
  g.strokeStyle = shade;
  g.lineWidth = 0.05;
  g.beginPath();
  for (const m of [-1, 1]) {
    g.moveTo(0, -2.02);
    g.quadraticCurveTo(m * 0.42, -1.86, m * 0.66, -2.16);
    for (const hy of [-1.82, -1.62]) {
      g.moveTo(0, hy);
      g.lineTo(m * 0.26, hy - 0.03);
    }
  }
  g.moveTo(0, -2.3);
  g.lineTo(0, -1.4);
  g.stroke();
  g.strokeStyle = ink;
  g.lineWidth = 0.045;
  // Lengan kiri dengan cakar.
  limb(0.27, [-0.76, -2.18, -1.08, -1.62, -1.02, -1.08]);
  for (const dx of [-0.14, 0, 0.14]) poly(shade, [-1.02 + dx - 0.06, -0.98, -1.02 + dx + 0.06, -0.98, -1.02 + dx * 1.6, -0.76]);
  // Kepala: rahang bergigi, lalu empat sayap dari rongga mata.
  poly(skin, [-0.3, -2.9, -0.18, -3.12, 0.18, -3.12, 0.3, -2.9, 0.24, -2.5, 0, -2.38, -0.24, -2.5]);
  poly('#3a0c14', [-0.19, -2.66, 0.19, -2.66, 0.13, -2.49, -0.13, -2.49]);
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 5; i++) {
    const tx = -0.16 + i * 0.068;
    g.fillRect(tx, -2.66, 0.05, 0.07);
    g.fillRect(tx + 0.01, -2.56, 0.045, 0.06);
  }
  const flap = Math.sin(ms / 110) * 0.06;
  for (const m of [-1, 1]) {
    for (const [lift, len] of [[-0.55, 1.05], [0.02, 0.8]] as const) {
      const tipX = m * len, tipY = -2.86 + lift - flap;
      poly('#ffffff', [m * 0.1, -2.9, tipX * 0.55, tipY - 0.16, tipX, tipY, tipX * 0.86, tipY + 0.1, tipX * 0.9, tipY + 0.2, tipX * 0.68, tipY + 0.18, tipX * 0.68, tipY + 0.3, m * 0.14, -2.76]);
    }
  }
  // Lengan kanan dengan Pedang Pemusnah yang terpasang di lengan bawah.
  g.save();
  g.translate(0.76, -2.16);
  g.rotate(arm);
  limb(0.29, [0, 0, 0.55, 0.06, 1.05, 0]);
  poly('#ffe9a0', [0.7, -0.14, 2.35, -0.2, 2.75, -0.02, 2.3, 0.04, 0.7, 0.06]);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 0.05;
  g.beginPath();
  g.moveTo(0.8, -0.08);
  g.lineTo(2.45, -0.1);
  g.stroke();
  g.strokeStyle = ink;
  g.lineWidth = 0.045;
  poly('#c8a050', [0.62, -0.19, 0.86, -0.19, 0.86, 0.17, 0.62, 0.17]);
  g.restore();
  g.restore();
  dharmaWheel(g, x, y - S * 3.75, S * 0.5, spin);
}

/** Duri bayangan mencuat dari genangan di `c`. */
function spikes(st: Stage, at: number, c: Point, S: number) {
  st.act(at, 800, (g, p, ms) => {
    const up = ease.back(clamp(p * 3.4)) * (1 - ease.in(clamp((p - 0.65) / 0.35)));
    pool(g, c.x, c.y + S * 0.4, S * 0.8 * clamp(up), ms);
    g.fillStyle = SHADE[0];
    g.strokeStyle = SHADE[2];
    g.lineWidth = S * 0.035;
    for (let i = -2; i <= 2; i++) {
      const h = S * (1.4 - Math.abs(i) * 0.3) * up;
      if (h <= 1) continue;
      const x = c.x + i * S * 0.27;
      g.beginPath();
      g.moveTo(x - S * 0.13, c.y + S * 0.42);
      g.quadraticCurveTo(x + i * S * 0.04, c.y + S * 0.4 - h * 0.6, x + i * S * 0.16, c.y + S * 0.4 - h);
      g.quadraticCurveTo(x + i * S * 0.08, c.y + S * 0.4 - h * 0.5, x + S * 0.13, c.y + S * 0.42);
      g.fill();
      g.stroke();
    }
  });
}

const megumi: HeroFx = {
  moveAt: (tier, evolved) => (tier === 1 || (evolved && tier === 2) ? undefined : MEGUMI.go),
  slide: (tier, evolved) => (tier === 1 || (evolved && tier === 2) ? undefined : MEGUMI.dash),
  knockback: (tier, evolved) => !evolved && tier === 2,
  evolve(ctx, _piece, at, delay) {
    // Chimera Shadow Garden: bayangan meluas, para shikigami muncul darinya.
    const st = ctx.stage();
    const S = at.size;
    const born = 520;
    veil(st, delay, 2300, '6,4,22', 0.7);
    st.act(delay + 100, 2000, (g, p, ms) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.8) / 0.2));
      pool(g, at.x, at.y + S * 0.5, S * 3.2 * ease.out(clamp(p * 2.4)), ms);
    });
    st.act(delay + born, 1450, (g, p, ms) => {
      const q = ease.back(clamp(p * 2.6));
      g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
      nueBird(g, at.x, at.y - S * (0.6 + 1.3 * q), S * 0.6 * q, Math.sin(ms / 90));
      wolfHead(g, at.x - S * 1.7 * q, at.y + S * 0.1, S * 0.7 * q, -0.35, 0.7 + 0.3 * Math.sin(ms / 100), '#f0f0f8', '#2a2a44');
      wolfHead(g, at.x + S * 1.7 * q, at.y + S * 0.1, S * 0.7 * q, Math.PI + 0.35, 0.7 + 0.3 * Math.cos(ms / 100), '#14101e', '#8a7aff');
    });
    for (const [i, dx] of [-2, 2].entries()) spikes(st, delay + born + i * 90, { x: at.x + dx * S, y: at.y + S * 0.6, size: S }, S);
    st.act(delay + born, 700, (g, p) => shockRing(g, at.x, at.y, p, S * 3, SHADE[2], 10));
    st.act(delay + born + 250, 1200, (g, p) => bang(g, 'CHIMERA SHADOW GARDEN', at.x, at.y - S * 2.9, p, { size: S * 0.32, color: '#d8d0ff' }));
    flash(ctx, '#5a4aa8', delay + born, 0.45);
    shake(ctx, 12, delay + born);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const go = t0 + MEGUMI.go, hit = go + MEGUMI.dash - 30;
    st.act(t0, MEGUMI.go + 300, (g, p, ms) => {
      g.globalAlpha = ease.pulse(p, 0.15, 0.8);
      pool(g, from.x, from.y + S * 0.45, S * 0.8, ms);
    });
    aura(t0, MEGUMI.go + 140, SHADE, 0.8);
    if (tier === 0) {
      // Anjing putih dan hitam menerkam dari dua sisi (evolusi: taring bayangan raksasa).
      for (const m of [-1, 1]) {
        const start = { x: from.x - Math.sin(ang) * m * S, y: from.y + Math.cos(ang) * m * S };
        st.act(hit - 320, 540, (g, p) => {
          const t = p * 540;
          const k = ease.in(clamp((t - 100) / 220));
          const x = lerp(start.x, to.x - Math.cos(ang) * S * 0.45, k), y = lerp(start.y, to.y - Math.sin(ang) * S * 0.45, k);
          g.globalAlpha = 1 - ease.in(clamp((t - 400) / 140));
          wolfHead(g, x, y, S * (evolved ? 0.66 : 0.5) * ease.back(clamp(t / 180)), Math.atan2(to.y - y, to.x - x), 1 - clamp((t - 320) / 80),
            m < 0 || evolved ? '#14101e' : '#f0f0f8', m < 0 || evolved ? SHADE[2] : '#2a2a44');
        });
      }
      smash(hit, to, SHADE, evolved ? 1.6 : 1.2);
      shake(ctx, 8, hit);
      return hit;
    }
    veil(st, t0, evolved && tier === 2 ? 2600 : 1800, '6,4,22', 0.6);
    if (!evolved && tier === 1) {
      const fire = t0 + 520, land = fire + 300;
      shout(t0 + 40, 'NUE!', '#ffe27a');
      st.act(t0 + 80, land - t0 + 420, (g, p, ms) => {
        const now = p * (land - t0 + 420);
        const k = ease.in(clamp((now - (fire - t0 - 80)) / 300));
        const up = { x: from.x, y: Math.max(S, from.y - S * 1.6) };
        const rise = ease.back(clamp(now / 320));
        g.globalAlpha = 1 - ease.in(clamp((now - (land - t0 + 100)) / 320));
        const x = lerp(lerp(from.x, up.x, rise), to.x, k), y = lerp(lerp(from.y, up.y, rise), to.y - S * 0.2, k);
        nueBird(g, x, y, S * 0.55 * rise, Math.sin(ms / 80));
        for (let i = 0; i < 3; i++) lightningBolt(g, x + (i - 1) * S * 0.7, y, x + (i - 1) * S * 0.4 + Math.sin(ms / 40 + i) * S * 0.3, y + S * 0.9, 1, ms + i * 90, { width: S * 0.05, color: '#ffe27a' });
      });
      st.act(land, 260, (g, p) => {
        g.globalAlpha = 1 - p;
        lightningBolt(g, to.x, to.y - S * 3.5, to.x, to.y, 1, 0, { width: S * 0.16, color: '#ffe27a' });
      });
      smash(land, to, ['#8a6a10', '#ffe27a', '#ffffff'], 1.7);
      st.freeze(land, 90);
      flash(ctx, '#fff0a0', land, 0.4);
      shake(ctx, 10, land);
      return land;
    }
    if (!evolved) {
      shout(t0 + 40, 'MAX ELEPHANT!', '#d8e0ff');
      const drop = t0 + 760;
      st.act(t0 + 150, drop - t0 + 550, (g, p, ms) => {
        const now = p * (drop - t0 + 550);
        const k = ease.in(clamp((now - (drop - t0 - 410)) / 260));
        g.globalAlpha = 1 - ease.in(clamp((now - (drop - t0 + 100)) / 300));
        pool(g, to.x, to.y + S * 0.4, S * 1.2 * clamp(now / 300), ms);
        // Badan sedikit gepeng sesaat setelah mendarat.
        const squash = Math.sin(Math.PI * clamp((now - (drop - t0 - 150)) / 200)) * 0.16;
        g.save();
        g.translate(to.x, to.y + S * 0.5);
        g.scale(1 + squash, 1 - squash);
        elephant(g, 0, lerp(-Math.min(S * 3.5, to.y - S) - S * 0.6, -S * 0.75, k), S * 0.75 * ease.back(clamp(now / 260)), to.x < from.x);
        g.restore();
      });
      st.act(drop, 900, fading((g, ms) => droplets(g, to.x, to.y, ms, { colors: ['#5ab8ff', '#e8faff'], count: 46, speed: S * 3, life: 800, size: S * 0.09 })));
      for (let i = 0; i < 3; i++) st.act(drop + i * 100, 650, (g, p) => shockRing(g, to.x, to.y, p, S * (1.8 + i * 0.5), i % 2 ? '#e8faff' : '#5ab8ff', 10 - i * 2));
      smash(drop, to, ['#1a4ab8', '#5ab8ff', '#e8faff'], 1.9);
      st.freeze(drop, 130);
      shake(ctx, 16, drop);
      return drop;
    }
    if (tier === 1) {
      const fire = t0 + 480, land = fire + 340;
      shout(t0 + 40, 'SHADOW SPIKES!', '#d8d0ff');
      st.act(fire, land - fire + 200, (g, p, ms) => {
        const k = ease.in(clamp((p * (land - fire + 200)) / (land - fire)));
        for (let i = 0; i <= 5; i++) {
          const u = (i / 5) * k;
          pool(g, lerp(from.x, to.x, u), lerp(from.y, to.y, u) + S * 0.4, S * 0.35, ms + i * 90);
        }
      });
      spikes(st, land, to, S);
      for (const v of victims) spikes(st, land + 90, v, S * 0.85);
      smash(land, to, SHADE, 1.5);
      st.freeze(land, 100);
      shake(ctx, 9, land);
      return land;
    }
    // Mahoraga: roda berputar di atas genangan, berhenti, lalu pedang pemusnah menyapu 3x3.
    const cleave = t0 + 1250;
    shout(t0 + 40, 'SUMMON MAHORAGA!', '#ffe27a');
    st.act(t0 + 100, cleave - t0 + 700, (g, p, ms) => {
      const now = p * (cleave - t0 + 700);
      g.globalAlpha = 1 - ease.in(clamp((now - (cleave - t0 + 250)) / 350));
      pool(g, from.x, from.y + S * 0.4, S * 2 * ease.out(clamp(now / 600)), ms);
      const rise = ease.back(clamp((now - 200) / 600));
      // Roda berdetak satu takik demi satu takik.
      const click = Math.floor(now / 260) + ease.out(clamp((now % 260) / 90));
      // Lengan terangkat, lalu menebas tepat saat `cleave`.
      const swingNow = ease.in(clamp((now - (cleave - t0 - 260)) / 170));
      const lift = ease.out(clamp((now - 650) / 300));
      const arm = lerp(lerp(0.9, -2.2, lift), 0.9, swingNow);
      if (rise > 0.02) mahoraga(g, from.x, Math.max(S * 3.6, from.y + S * 0.5), S * 0.85 * rise, arm, (click * TAU) / 8, ms);
    });
    for (const [i, a] of [0.5, -0.5].entries()) {
      st.act(cleave - 60 + i * 110, 480, (g, p) => {
        const k = ease.out(clamp(p * 3));
        const x = Math.cos(a) * S * 2.1, y = Math.sin(a) * S * 2.1;
        g.globalCompositeOperation = 'source-over';
        for (const [color, w] of [['#3a2a08', 0.55], ['#ffe27a', 0.3], ['#ffffff', 0.1]] as const) {
          bladeLine(g, from.x - x, from.y - y, from.x - x + 2 * x * k, from.y - y + 2 * y * k, 1, 1 - ease.in(p), { color, width: S * w });
        }
      });
    }
    for (const v of victims) {
      smash(cleave + 80, v, ['#3a2a08', '#e8c050', '#ffffff'], 1.3);
      spikes(st, cleave + 80, v, S * 0.8);
    }
    st.act(cleave + 60, 700, (g, p) => shockRing(g, from.x, from.y, p, S * 2.8, '#ffe27a', 13));
    st.freeze(cleave + 80, 180);
    flash(ctx, '#ffffff', cleave + 80, 0.6);
    shake(ctx, 18, cleave + 80);
    return cleave + 80;
  },
};

/** Kerangka bersama animasi evolusi: layar gelap, gelombang, nama wujud. Gambar khasnya lewat `draw`. */
function awaken(ctx: FxContext, at: Point, delay: number, title: string, dark: string, colors: readonly string[], draw: (g: CanvasRenderingContext2D, q: number, ms: number) => void) {
  const st = ctx.stage();
  const S = at.size;
  const born = 500;
  veil(st, delay, 2200, dark, 0.65);
  st.act(delay, born + 80, (g, p, ms) => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + ms / 170, r = S * 2.3 * (1 - ease.in(p));
      glow(g, at.x + Math.cos(a) * r, at.y + Math.sin(a) * r * 0.7, S * 0.3, colors[1]!, 0.9);
    }
  });
  st.act(delay + born, 1500, (g, p, ms) => {
    g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
    glow(g, at.x, at.y, S * 2 * ease.out(clamp(p * 4)), colors[1]!, 0.55);
    g.globalCompositeOperation = 'source-over';
    draw(g, ease.back(clamp(p * 3)), ms);
  });
  for (let i = 0; i < 3; i++) st.act(delay + born + i * 140, 650, (g, p) => shockRing(g, at.x, at.y, p, S * (1.8 + i * 0.6), colors[i % 2 ? 2 : 1]!, 8 - i * 2));
  st.act(delay + born + 250, 1200, (g, p) => bang(g, title, at.x, at.y - S * 2.8, p, { size: S * 0.4, color: colors[2]! }));
  flash(ctx, colors[2]!, delay + born, 0.4);
  shake(ctx, 11, delay + born);
}

/** Poligon bergaris tepi; `pts` berpasangan x,y. */
function shard(g: CanvasRenderingContext2D, fill: string, pts: number[]) {
  g.fillStyle = fill;
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
  g.closePath();
  g.fill();
  g.stroke();
}

/** Elips bergaris tepi. */
function oval(g: CanvasRenderingContext2D, fill: string, x: number, y: number, rx: number, ry: number, tilt = 0) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), tilt, 0, TAU);
  g.fill();
  g.stroke();
}

/** Siapkan sistem koordinat satuan `r` di `(x, y)` diputar `a`, dengan garis tepi `ink`. */
function inked(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, ink: string, draw: () => void) {
  if (r <= 1) return;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(r, r);
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = ink;
  g.lineWidth = 0.055;
  draw();
  g.restore();
}

/** Benda yang meluncur dari `a` ke `b` mulai `at` selama `dur`. */
function fly(st: Stage, at: number, dur: number, a: Point, b: Point, draw: (g: CanvasRenderingContext2D, x: number, y: number, ang: number, k: number, ms: number) => void) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  st.act(at, dur, (g, p, ms) => {
    g.globalCompositeOperation = 'source-over';
    draw(g, lerp(a.x, b.x, p), lerp(a.y, b.y, p), ang, p, ms);
  });
}

// ----- Usopp -----
const POP = ['#1a6a20', '#6ad040', '#eaffd0'] as const;
const FIRE = ['#c82a08', '#ff8a1a', '#fff0a0'] as const;
const USOPP = { go: 380, dash: 170 };

/** Ketapel Kabuto: gagang Y, karet ditarik sejauh `pull` 0–1; menghadap `a`. */
function slingshot(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, pull: number) {
  inked(g, x, y, r, a, '#2a1606', () => {
    const band = -0.15 - pull * 0.75;
    g.strokeStyle = '#d8a860';
    g.lineWidth = 0.07;
    g.beginPath();
    g.moveTo(0.15, -0.55);
    g.lineTo(band, 0);
    g.lineTo(0.15, 0.55);
    g.stroke();
    for (const [color, w] of [['#2a1606', 0.24], ['#a86a28', 0.15]] as const) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(0.15, -0.55);
      g.quadraticCurveTo(0.2, -0.1, 0.55, 0);
      g.quadraticCurveTo(0.2, 0.1, 0.15, 0.55);
      g.moveTo(0.55, 0);
      g.lineTo(1.05, 0);
      g.stroke();
    }
    g.lineWidth = 0.05;
    g.strokeStyle = '#2a1606';
    oval(g, '#6ad040', band, 0, 0.14, 0.14);
  });
}

/** Palu raksasa; pivot gagang di `(x, y)`, sudut gagang `a`, panjang `len`. */
function hammer(g: CanvasRenderingContext2D, x: number, y: number, len: number, a: number) {
  inked(g, x, y, len, a, '#241608', () => {
    g.lineWidth = 0.035;
    shard(g, '#a86a28', [0, -0.05, 0.75, -0.05, 0.75, 0.05, 0, 0.05]);
    shard(g, '#8a929c', [0.68, -0.36, 1.08, -0.36, 1.08, 0.36, 0.68, 0.36]);
    for (const yy of [-0.36, 0.25]) shard(g, '#d8b048', [0.65, yy, 1.11, yy, 1.11, yy + 0.11, 0.65, yy + 0.11]);
    g.fillStyle = '#241608';
    g.font = '900 0.2px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.translate(0.88, 0);
    g.rotate(Math.PI / 2);
    g.fillText('5t', 0, 0);
  });
}

/** Palu diayun dari atas dan menghantam `to` pada `hit`. */
function pound(st: Stage, hit: number, to: Point, S: number, side: number, size: number) {
  st.act(hit - 340, 620, (g, p) => {
    const t = p * 620, k = ease.in(clamp((t - 100) / 240));
    g.globalAlpha = 1 - ease.in(clamp((t - 480) / 140));
    // Gagang berputar dari tegak-belakang ke mendarat di target.
    const a = lerp(-Math.PI / 2 - side * 0.9, side > 0 ? 0.25 : Math.PI - 0.25, k);
    const len = S * size * ease.back(clamp(t / 160));
    hammer(g, to.x - side * len * 0.85, to.y + S * 0.1, len, a);
  });
}

/** Tanaman pop green: sulur berdaun membelit dari bawah `c`. */
function sprout(st: Stage, at: number, c: Point, S: number, dur = 1100) {
  st.act(at, dur, (g, p) => {
    const q = ease.back(clamp(p * 2.6));
    g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
    g.globalCompositeOperation = 'source-over';
    g.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const m = i % 2 ? 1 : -1, x = c.x + (i - 2) * S * 0.28, top = c.y + S * 0.45 - S * (1.5 - Math.abs(i - 2) * 0.25) * q;
      for (const [color, w] of [[POP[0], 0.16], [POP[1], 0.08]] as const) {
        g.strokeStyle = color;
        g.lineWidth = S * w;
        g.beginPath();
        g.moveTo(c.x + (i - 2) * S * 0.12, c.y + S * 0.45);
        g.bezierCurveTo(x + m * S * 0.5, c.y, x - m * S * 0.4, (c.y + top) / 2, x + m * S * 0.15, top);
        g.stroke();
      }
      g.strokeStyle = POP[0];
      g.lineWidth = S * 0.03;
      for (const dir of [-1, 1]) oval(g, POP[1], x + m * S * 0.15 + dir * S * 0.16 * q, top, S * 0.19 * q, S * 0.09 * q, dir * 0.5);
    }
  });
}

/** Burung api: badan, dua sayap mengepak, ekor lidah api; menghadap `a`. */
function firebird(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, ms: number) {
  inked(g, x, y, r, a, '#8a1a04', () => {
    const flap = Math.sin(ms / 60) * 0.25;
    for (const m of [-1, 1]) {
      shard(g, FIRE[1], [0.25, m * 0.15, 0.05, m * (1.1 + flap), -0.35, m * (1.5 + flap), -0.3, m * (1.0 + flap), -0.75, m * (1.15 + flap), -0.55, m * 0.65, -1.0, m * 0.6, -0.4, m * 0.15]);
      shard(g, FIRE[2], [0.1, m * 0.18, -0.15, m * (0.8 + flap), -0.45, m * 0.4, -0.35, m * 0.15]);
    }
    shard(g, FIRE[0], [-0.4, -0.18, -1.5, -0.35 - flap, -0.95, 0, -1.7, 0.1 + flap, -0.4, 0.18]);
    oval(g, FIRE[1], 0.05, 0, 0.55, 0.22);
    oval(g, FIRE[2], 0.6, 0, 0.22, 0.18);
    shard(g, '#ffd23a', [0.75, -0.1, 1.1, 0, 0.75, 0.1]);
    oval(g, '#1a0a04', 0.65, -0.07, 0.04, 0.04);
  });
}

const usopp: HeroFx = {
  moveAt: (tier) => (tier === 0 ? USOPP.go : undefined),
  slide: (tier) => (tier === 0 ? USOPP.dash : undefined),
  evolve(ctx, _piece, at, delay) {
    // God Usopp: topeng Sogeking turun, jubah berkibar, ketapel Kabuto.
    const S = at.size;
    awaken(ctx, at, delay, 'SOGEKING!', '8,26,6', ['#a87808', '#ffd23a', '#fff6c0'], (g, q, ms) => {
      const wave = Math.sin(ms / 130) * 0.18;
      inked(g, at.x, at.y, S * q, 0, '#2a1606', () => {
        shard(g, '#c82a20', [-0.5, -0.1, 0.5, -0.1, 1.5 + wave, 1.5, 0.6, 1.2 + wave, 0, 1.6, -0.6, 1.2 - wave, -1.5 + wave, 1.5]);
        // Topeng: sirip-sirip matahari, wajah kuning, lensa bulat, hidung panjang.
        for (let i = -3; i <= 3; i++) {
          const a = -Math.PI / 2 + i * 0.36;
          shard(g, '#ff8a1a', [Math.cos(a - 0.17) * 0.6, -0.9 + Math.sin(a - 0.17) * 0.6, Math.cos(a) * 1.25, -0.9 + Math.sin(a) * 1.25, Math.cos(a + 0.17) * 0.6, -0.9 + Math.sin(a + 0.17) * 0.6]);
        }
        oval(g, '#ffd23a', 0, -0.9, 0.62, 0.66);
        for (const m of [-1, 1]) {
          oval(g, '#f4f0e8', m * 0.24, -1.05, 0.2, 0.2);
          oval(g, '#2a4a8a', m * 0.24, -1.05, 0.12, 0.12);
        }
        shard(g, '#c89a60', [-0.08, -0.85, 0.08, -0.85, 0.55, -0.55, 0.48, -0.45]);
      });
      slingshot(g, at.x + S * 1.6 * q, at.y, S * 0.9 * q, -0.5, 0.6 + wave);
    });
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    aura(t0, 400, POP, 0.7);
    if (tier === 0) {
      const hit = t0 + USOPP.go + USOPP.dash - 30;
      shout(t0 + 20, evolved ? 'SOGEKING HAMMER!' : 'USOPP HAMMER!', '#fff6c0');
      pound(st, hit, to, S, to.x < from.x ? -1 : 1, evolved ? 2.1 : 1.6);
      smash(hit, to, ['#6a707a', '#d8b048', '#fff6e0'], evolved ? 1.9 : 1.5);
      st.act(hit, 700, (g, p) => smokeCloud(g, to.x, to.y + S * 0.35, p, S, 769, '#d8d0c0'));
      st.freeze(hit, 100);
      shake(ctx, evolved ? 14 : 10, hit);
      return hit;
    }
    veil(st, t0, 1700, '8,20,6', 0.45);
    const fire = t0 + 620, land = fire + (tier === 2 ? 300 : 240);
    // Ketapel ditarik lalu dilepas.
    const hold = { x: from.x + Math.cos(ang) * S * 0.45, y: from.y + Math.sin(ang) * S * 0.45 };
    st.act(t0 + 80, fire - t0 + 120, (g, p) => {
      const now = p * (fire - t0 + 120);
      g.globalAlpha = 1 - ease.in(clamp((now - (fire - t0 - 60)) / 180));
      slingshot(g, hold.x, hold.y, S * 0.85 * ease.back(clamp(now / 180)), ang, now < fire - t0 - 80 ? ease.out(clamp((now - 160) / 300)) : 0);
    });
    if (tier === 1) {
      shout(t0 + 40, evolved ? 'POP GREEN!' : 'MIDORI BOSHI!', POP[2]);
      fly(st, fire, land - fire, from, to, (g, x, y, a, k) => {
        bladeLine(g, from.x, from.y, x, y, 1, 0.6 * (1 - k * 0.5), { color: POP[1], width: S * 0.14 });
        inked(g, x, y, S * 0.34, k * 14, POP[0], () => {
          const pts: number[] = [];
          for (let i = 0; i < 10; i++) pts.push(Math.cos((i / 10) * TAU) * (i % 2 ? 0.45 : 1), Math.sin((i / 10) * TAU) * (i % 2 ? 0.45 : 1));
          shard(g, POP[1], pts);
          oval(g, POP[2], 0, 0, 0.25, 0.25);
        });
      });
      sprout(st, land, to, S * (evolved ? 1.3 : 1), evolved ? 1400 : 1000);
      st.act(land, 700, fading((g, ms) => droplets(g, to.x, to.y, ms, { colors: ['#6ad040', '#eaffd0'], count: 24, speed: S * 2, life: 600, size: S * 0.07 })));
      smash(land, to, POP, 1.3);
      shake(ctx, 8, land);
      return land;
    }
    shout(t0 + 40, evolved ? 'SOGEKING SNIPE!' : 'FIREBIRD STAR!', FIRE[2]);
    const far = victims.length ? victims.reduce((m, v) => (Math.hypot(v.x - from.x, v.y - from.y) > Math.hypot(m.x - from.x, m.y - from.y) ? v : m), to) : to;
    const end = evolved ? { x: far.x + Math.cos(ang) * S, y: far.y + Math.sin(ang) * S, size: S } : to;
    if (evolved) {
      // Bidikan terkunci dulu, lalu peluru emas menembus seluruh garis.
      st.act(t0 + 250, fire - t0 - 150, (g, p) => {
        g.strokeStyle = '#ff3a2a';
        g.lineWidth = S * 0.05;
        const r = S * (1.1 - 0.6 * ease.out(p));
        g.beginPath();
        g.arc(to.x, to.y, r, 0, TAU);
        for (let i = 0; i < 4; i++) {
          g.moveTo(to.x + Math.cos((i / 4) * TAU) * r * 0.6, to.y + Math.sin((i / 4) * TAU) * r * 0.6);
          g.lineTo(to.x + Math.cos((i / 4) * TAU) * r * 1.4, to.y + Math.sin((i / 4) * TAU) * r * 1.4);
        }
        g.stroke();
      });
    }
    fly(st, fire, land - fire, from, end, (g, x, y, a, k, ms) => {
      for (let i = 1; i <= 6; i++) glow(g, x - Math.cos(a) * S * 0.3 * i, y - Math.sin(a) * S * 0.3 * i, S * (0.4 - i * 0.045), FIRE[1], 0.8);
      firebird(g, x, y, S * (evolved ? 0.75 : 0.6), a, ms);
      if (evolved) bladeLine(g, from.x, from.y, x, y, 1, 1 - k * 0.3, { color: '#ffd23a', width: S * 0.16 });
    });
    for (const v of evolved ? [to, ...victims] : [to]) {
      smash(land, v, FIRE, 1.6);
      st.act(land, 700, (g, p, ms) => {
        g.globalAlpha = 1 - ease.in(p);
        flames(g, v.x, v.y + S * 0.4, ms, { colors: [...FIRE], width: S * 1.1, rise: S * 1.8, size: S * 0.13, count: 26, alpha: 0.95 });
      });
    }
    if (evolved) {
      // Cincin api di delapan petak sekitar target.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU, k = i % 2 ? 1.3 : 1;
        const c = { x: to.x + Math.round(Math.cos(a)) * S, y: to.y + Math.round(Math.sin(a)) * S };
        st.act(land + 80 + k * 60, 900, (g, p, ms) => {
          g.globalAlpha = 1 - ease.in(clamp((p - 0.55) / 0.45));
          flames(g, c.x, c.y + S * 0.4, ms, { colors: [...FIRE], width: S * 0.85, rise: S * 1.2 * ease.back(clamp(p * 3)), size: S * 0.12, count: 16, seed: 31 + i, alpha: 0.95 });
        });
      }
      st.act(land + 80, 700, (g, p) => shockRing(g, to.x, to.y, p, S * 1.9, FIRE[1], 12));
    }
    st.freeze(land, 110);
    flash(ctx, '#ffd080', land, 0.35);
    shake(ctx, 12, land);
    return land;
  },
};

// ----- Inosuke -----
const FERAL = ['#2a4a7a', '#8ac0ff', '#eaf4ff'] as const;
const INOSUKE = { go: 320, dash: 160 };
const LEAP = { at: 420, up: 280, down: 170, lift: 2.2 };

/** Pedang Nichirin bergerigi; pangkal di `(x, y)`, mengarah `a`. */
function jagged(g: CanvasRenderingContext2D, x: number, y: number, len: number, a: number) {
  inked(g, x, y, len, a, '#141c2c', () => {
    g.lineWidth = 0.022;
    const pts = [0.22, -0.05];
    // Mata pedang atas bergerigi tak rata, punggung bawah lurus.
    for (let i = 0; i < 9; i++) pts.push(0.28 + i * 0.075, -0.115 - (i % 2) * 0.01, 0.31 + i * 0.075, -0.05);
    pts.push(1.04, -0.02, 0.95, 0.06, 0.22, 0.05);
    shard(g, '#a8c4e0', pts);
    shard(g, '#4a5a78', [0.22, 0.0, 0.95, 0.01, 0.92, 0.05, 0.22, 0.05]);
    shard(g, '#d8d0b8', [0, -0.045, 0.22, -0.045, 0.22, 0.045, 0, 0.045]);
    for (const xx of [0.04, 0.1, 0.16]) shard(g, '#8a8068', [xx, -0.05, xx + 0.025, -0.05, xx + 0.015, 0.05, xx - 0.01, 0.05]);
  });
}

/** Dua tebasan bergerigi menyilang di `c`. */
function fangs(st: Stage, at: number, c: Point, S: number, size: number) {
  for (const [i, a] of [0.75, Math.PI - 0.75].entries()) {
    st.act(at + i * 70, 420, (g, p) => {
      const k = ease.out(clamp(p * 3)), len = S * 1.25 * size;
      const x0 = c.x - Math.cos(a) * len, y0 = c.y - Math.sin(a) * len;
      const x = lerp(x0, c.x + Math.cos(a) * len, k), y = lerp(y0, c.y + Math.sin(a) * len, k);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - ease.in(clamp((p - 0.55) / 0.45));
      bladeLine(g, x0, y0, x, y, 1, 1, { color: FERAL[1], width: S * 0.3 * size });
      // Gerigi di sepanjang bekas tebasan.
      g.fillStyle = FERAL[2];
      const nx = -Math.sin(a), ny = Math.cos(a);
      for (let n = 1; n < 8; n++) {
        const u = (n / 8) * k, px = lerp(x0, c.x + Math.cos(a) * len, u), py = lerp(y0, c.y + Math.sin(a) * len, u);
        g.beginPath();
        g.moveTo(px - Math.cos(a) * S * 0.1, py - Math.sin(a) * S * 0.1);
        g.lineTo(px + nx * S * 0.28 * size, py + ny * S * 0.28 * size);
        g.lineTo(px + Math.cos(a) * S * 0.1, py + Math.sin(a) * S * 0.1);
        g.fill();
      }
      jagged(g, x - Math.cos(a) * S * size, y - Math.sin(a) * S * size, S * size, a);
    });
  }
}

/** Topeng babi hutan: kepala abu, moncong, taring, mata. */
function boarMask(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  inked(g, x, y, r, a, '#1c1410', () => {
    for (const m of [-1, 1]) {
      shard(g, '#6a6660', [m * 0.45, -0.5, m * 1.0, -0.95, m * 0.9, -0.2]);
      shard(g, '#c89890', [m * 0.6, -0.52, m * 0.88, -0.75, m * 0.82, -0.35]);
    }
    oval(g, '#8a8680', 0, 0, 0.82, 0.78);
    for (const m of [-1, 1]) {
      oval(g, '#ffffff', m * 0.36, -0.18, 0.18, 0.13, m * 0.3);
      oval(g, '#2a6ad8', m * 0.34, -0.17, 0.07, 0.08);
      g.beginPath();
      g.moveTo(m * 0.12, -0.3);
      g.lineTo(m * 0.6, -0.46);
      g.lineWidth = 0.09;
      g.stroke();
      g.lineWidth = 0.055;
    }
    oval(g, '#d8a098', 0, 0.35, 0.42, 0.32);
    for (const m of [-1, 1]) oval(g, '#3a1c18', m * 0.16, 0.35, 0.08, 0.12);
    for (const m of [-1, 1]) shard(g, '#fff6e0', [m * 0.38, 0.45, m * 0.85, 0.3, m * 0.72, 0.0, m * 0.68, 0.3, m * 0.3, 0.62]);
  });
}

const inosuke: HeroFx = {
  moveAt: (tier, evolved) => (evolved && tier > 0 ? undefined : INOSUKE.go),
  slide: (tier, evolved) => (evolved && tier > 0 ? undefined : INOSUKE.dash),
  leap: (tier, evolved) => (evolved && tier === 1 ? LEAP : undefined),
  knockback: (tier, evolved) => evolved && tier === 1,
  evolve(ctx, _piece, at, delay) {
    // Tanpa topeng: topeng babi terlempar ke atas, dua pedang bergerigi menyilang, napas buas.
    const S = at.size;
    const st = ctx.stage();
    awaken(ctx, at, delay, 'BEAST BREATHING', '6,14,32', FERAL, (g, q, ms) => {
      flames(g, at.x, at.y + S * 0.45, ms, { colors: [...FERAL], width: S * 1.5, rise: S * 2.2 * q, size: S * 0.15, count: 30, alpha: 0.8 });
      g.globalCompositeOperation = 'source-over';
      for (const m of [-1, 1]) jagged(g, at.x - m * S * 1.1 * q, at.y + S * 0.9 * q, S * 2.6 * q, -Math.PI / 2 + m * 0.72);
      const fly = ease.out(clamp((q - 0.4) * 1.4));
      boarMask(g, at.x + S * 0.5 * fly, at.y - S * (0.7 + 1.2 * fly), S * 0.75 * q, fly * 0.5 + Math.sin(ms / 200) * 0.08);
    });
    for (let i = 0; i < 3; i++) fangs(st, delay + 700 + i * 220, at, S, 1.3 + i * 0.25);
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const hit = t0 + INOSUKE.go + INOSUKE.dash - 30;
    aura(t0, INOSUKE.go + 120, FERAL, evolved ? 1.2 : 0.8);
    if (tier === 0) {
      fangs(st, hit - 80, to, S, evolved ? 1.15 : 0.9);
      smash(hit, to, FERAL, 1.3);
      shake(ctx, 9, hit);
      return hit;
    }
    veil(st, t0, 1500, '6,14,32', 0.4);
    if (!evolved && tier === 1) {
      // Gigitan Gila: dua pedang menjadi rahang yang mengatup.
      shout(t0 + 40, 'CRAZY BITE!', FERAL[2]);
      st.act(hit - 260, 620, (g, p) => {
        const t = p * 620, shut = ease.in(clamp((t - 140) / 130));
        g.globalAlpha = 1 - ease.in(clamp((t - 420) / 200));
        for (const m of [-1, 1]) {
          const y = to.y + m * S * (1.1 - 0.95 * shut) * ease.back(clamp(t / 140));
          jagged(g, to.x - S * 0.9, y, S * 1.8, 0);
        }
      });
      for (let i = 0; i < 2; i++) st.act(hit + i * 80, 500, (g, p) => shockRing(g, to.x, to.y, p, S * (1.4 + i * 0.5), FERAL[i ? 2 : 1], 9));
      smash(hit, to, FERAL, 1.6);
      st.freeze(hit, 90);
      shake(ctx, 11, hit);
      return hit;
    }
    if (!evolved) {
      // Tusukan Raksasa: dua pedang menusuk tembus sampai musuh di belakang.
      shout(t0 + 40, 'GIANT THRUST!', FERAL[2]);
      const tail = victims.length ? victims[victims.length - 1]! : { x: to.x + Math.cos(ang) * S, y: to.y + Math.sin(ang) * S, size: S };
      st.act(hit - 220, 620, (g, p) => {
        const t = p * 620, k = ease.in(clamp(t / 220));
        g.globalAlpha = 1 - ease.in(clamp((t - 420) / 200));
        const x = lerp(from.x, tail.x, k), y = lerp(from.y, tail.y, k);
        bladeLine(g, from.x, from.y, x, y, 1, 1, { color: FERAL[1], width: S * 0.7 });
        for (const m of [-1, 1]) jagged(g, x - Math.cos(ang) * S * 1.6 - Math.sin(ang) * m * S * 0.24, y - Math.sin(ang) * S * 1.6 + Math.cos(ang) * m * S * 0.24, S * 1.8, ang);
      });
      for (const v of [to, ...victims]) smash(hit, v, FERAL, 1.6);
      st.freeze(hit, 120);
      shake(ctx, 13, hit);
      return hit;
    }
    if (tier === 1) {
      const land = t0 + LEAP.at + LEAP.up + LEAP.down;
      shout(t0 + 40, 'WILD LEAP!', FERAL[2]);
      fangs(st, land - 90, to, S, 1.3);
      for (let i = 0; i < 3; i++) st.act(land + i * 90, 600, (g, p) => shockRing(g, to.x, to.y, p, S * (1.7 + i * 0.5), FERAL[i % 2 ? 2 : 1], 10 - i * 2));
      st.act(land, 800, (g, p) => smokeCloud(g, to.x, to.y + S * 0.35, p, S * 1.4, 773, '#c8d0d8'));
      st.act(land, 700, fading((g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.2, size: S * 0.11, count: 22, life: 650, color: '#a89878' })));
      smash(land, to, FERAL, 1.9);
      st.freeze(land, 110);
      shake(ctx, 15, land);
      return land;
    }
    const marks = victims.length ? victims : [to];
    const first = t0 + 560;
    shout(t0 + 40, 'DOUBLE FANG!', FERAL[2]);
    for (const [i, v] of marks.entries()) {
      fly(st, first - 220 + i * 120, 220, from, v, (g, x, y, a) => jagged(g, x - Math.cos(a) * S * 0.6, y - Math.sin(a) * S * 0.6, S * 1.2, a));
      fangs(st, first + i * 120, v, S, 1.1);
      smash(first + i * 120 + 90, v, FERAL, 1.5);
    }
    const last = first + (marks.length - 1) * 120 + 90;
    st.freeze(last, 100);
    shake(ctx, 12, last);
    return last;
  },
};

// ----- Bakugo -----
const NITRO = ['#8a2a04', '#ff9a1a', '#fff4b0'] as const;
const BAKUGO = { go: 330, dash: 160 };

/** Ledakan: kilat bergerigi, bola api singkat, asap, percikan. */
function boom(st: Stage, at: number, c: Point, S: number, size: number, seed = 1) {
  st.act(at, 340, (g, p) => {
    const r = S * size * ease.out(clamp(p * 2.2));
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1 - ease.in(clamp((p - 0.45) / 0.55));
    const rand = rng(787 + seed);
    for (const [k, color] of [[1, NITRO[1]], [0.68, NITRO[2]], [0.34, '#ffffff']] as const) {
      g.fillStyle = color;
      g.beginPath();
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU, d = r * k * (i % 2 ? 0.55 : 0.85 + rand() * 0.35);
        g.lineTo(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d);
      }
      g.closePath();
      g.fill();
    }
  });
  st.act(at + 120, 700, (g, p) => smokeCloud(g, c.x, c.y, p, S * size * 0.8, 797 + seed, '#5a5048'));
  st.act(at, 700, fading((g, ms) => droplets(g, c.x, c.y, ms, { colors: [NITRO[2], NITRO[1]], count: 18, speed: S * 2 * size, life: 600, size: S * 0.06 })));
}

/** Sarung tangan granat Bakugo: tabung granat hijau dengan pin. */
function gauntlet(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  inked(g, x, y, r, a, '#10180c', () => {
    shard(g, '#2a2a30', [-1.0, -0.3, -0.55, -0.34, -0.55, 0.34, -1.0, 0.3]);
    oval(g, '#4a7a34', 0, 0, 0.72, 0.46);
    for (const xx of [-0.3, 0, 0.3]) {
      g.beginPath();
      g.moveTo(xx, -0.43);
      g.lineTo(xx, 0.43);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(-0.66, 0);
    g.lineTo(0.66, 0);
    g.stroke();
    shard(g, '#8a929c', [0.62, -0.26, 0.95, -0.26, 0.95, 0.26, 0.62, 0.26]);
    oval(g, '#1a1410', 0.95, 0, 0.09, 0.2);
    g.strokeStyle = '#d8b048';
    g.lineWidth = 0.09;
    g.beginPath();
    g.arc(-0.2, -0.62, 0.17, 0, TAU);
    g.stroke();
  });
}

const bakugo: HeroFx = {
  moveAt: (tier, evolved) => (tier === 0 || (!evolved && tier === 2) ? BAKUGO.go : undefined),
  slide: (tier, evolved) => (tier === 0 || (!evolved && tier === 2) ? BAKUGO.dash : undefined),
  evolve(ctx, _piece, at, delay) {
    // Cluster: dua sarung tangan granat, bola-bola ledakan mengitari lalu meletus berantai.
    const S = at.size;
    const st = ctx.stage();
    awaken(ctx, at, delay, 'CLUSTER!', '34,12,0', NITRO, (g, q, ms) => {
      flames(g, at.x, at.y + S * 0.45, ms, { colors: [...NITRO], width: S * 1.4, rise: S * 2 * q, size: S * 0.15, count: 28, alpha: 0.85 });
      for (const m of [-1, 1]) gauntlet(g, at.x + m * S * 1.5 * q, at.y + S * 0.1, S * 0.95 * q, -Math.PI / 2 + m * 0.4);
      for (let i = 0; i < 8; i++) {
        const a = ms / 220 + (i / 8) * TAU;
        glow(g, at.x + Math.cos(a) * S * 2.2 * q, at.y + Math.sin(a) * S * 1.3 * q, S * 0.3, NITRO[2], 1);
      }
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      boom(st, delay + 900 + i * 90, { x: at.x + Math.cos(a) * S * 2.3, y: at.y + Math.sin(a) * S * 1.7, size: S }, S, 0.75, i);
    }
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const hit = t0 + BAKUGO.go + BAKUGO.dash - 30;
    aura(t0, 420, NITRO, evolved ? 1.1 : 0.8);
    if (tier === 0) {
      // Dorongan ledakan di belakang, lalu ledakan telapak di sasaran.
      boom(st, t0 + BAKUGO.go - 60, from, S, 0.8, 3);
      boom(st, hit, to, S, evolved ? 1.5 : 1.15, 5);
      smash(hit, to, NITRO, 1.3);
      shake(ctx, 11, hit);
      return hit;
    }
    veil(st, t0, evolved ? 2100 : 1700, '34,12,0', 0.45);
    if (!evolved && tier === 1) {
      const fire = t0 + 560, land = fire + 170;
      shout(t0 + 40, 'AP SHOT!', NITRO[2]);
      st.act(t0 + 100, fire - t0 - 60, (g, p) => {
        const x = from.x + Math.cos(ang) * S * 0.5, y = from.y + Math.sin(ang) * S * 0.5;
        glow(g, x, y, S * (0.2 + 0.6 * p), NITRO[1], 1);
        for (let i = 1; i <= 2; i++) shockRing(g, x, y, 1 - ((p * 2 + i / 2) % 1), S, NITRO[2], 4);
      });
      st.act(fire, 520, (g, p) => {
        const k = ease.out(clamp(p * 3));
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1 - ease.in(clamp((p - 0.45) / 0.55));
        const x = lerp(from.x, to.x + Math.cos(ang) * S * 0.9, k), y = lerp(from.y, to.y + Math.sin(ang) * S * 0.9, k);
        for (const [color, w] of [[NITRO[1], 0.32], [NITRO[2], 0.18], ['#ffffff', 0.07]] as const) bladeLine(g, from.x, from.y, x, y, 1, 1, { color, width: S * w });
      });
      boom(st, land, to, S, 0.9, 7);
      smash(land, to, NITRO, 1.3);
      shake(ctx, 9, land);
      return land;
    }
    if (!evolved) {
      // Howitzer Impact: berputar di udara membentuk pusaran api, lalu satu ledakan besar.
      shout(t0 + 40, 'HOWITZER IMPACT!', NITRO[2]);
      st.act(t0 + 60, BAKUGO.go + 100, (g, p, ms) => {
        g.globalAlpha = ease.pulse(p, 0.15, 0.85);
        whirlRings(g, from, S * (0.7 + 0.5 * p), ms * 2, NITRO[1]);
        for (let i = 0; i < 6; i++) {
          const a = ms / 60 + (i / 6) * TAU;
          glow(g, from.x + Math.cos(a) * S, from.y + Math.sin(a) * S * 0.5, S * 0.28, NITRO[2], 1);
        }
      });
      boom(st, hit, to, S, 2, 11);
      for (const [i, v] of victims.entries()) {
        boom(st, hit + 140 + i * 80, v, S, 1.1, 13 + i);
        smash(hit + 140 + i * 80, v, NITRO, 1.3);
      }
      smash(hit, to, NITRO, 2.2);
      st.freeze(hit, 130);
      flash(ctx, '#ffd080', hit, 0.4);
      shake(ctx, 16, hit);
      return hit;
    }
    if (tier === 1) {
      const fire = t0 + 560, land = fire + 300;
      shout(t0 + 40, 'CLUSTER!', NITRO[2]);
      // Butir-butir nitro melesat berkelompok lalu meledak beruntun.
      for (let i = 0; i < 9; i++) {
        const off = ((i % 3) - 1) * S * 0.45;
        const end = { x: to.x - Math.sin(ang) * off + Math.cos(ang) * S * 0.6, y: to.y + Math.cos(ang) * off + Math.sin(ang) * S * 0.6, size: S };
        fly(st, fire + i * 28, 240, from, end, (g, x, y, a) => {
          bladeLine(g, x - Math.cos(a) * S * 0.6, y - Math.sin(a) * S * 0.6, x, y, 1, 0.8, { color: NITRO[1], width: S * 0.09 });
          glow(g, x, y, S * 0.22, NITRO[2], 1);
        });
        boom(st, fire + i * 28 + 240, end, S, 0.6, 17 + i);
      }
      for (const [i, v] of [to, ...victims].entries()) {
        boom(st, land + i * 70, v, S, 1.3, 31 + i);
        smash(land + i * 70, v, NITRO, 1.4);
      }
      st.freeze(land, 110);
      shake(ctx, 14, land);
      return land;
    }
    // Star and Stripe: kumpulkan seluruh keringat, lalu kubah ledakan di sekeliling diri.
    const blast = t0 + 1000;
    shout(t0 + 40, 'STAR AND STRIPE!', NITRO[2]);
    st.act(t0 + 100, blast - t0 - 100, (g, p, ms) => {
      glow(g, from.x, from.y, S * (0.4 + 1.2 * p), NITRO[1], 0.9);
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU + ms / 300, r = S * 2.4 * (1 - ((p * 2 + i * 0.13) % 1));
        glow(g, from.x + Math.cos(a) * r, from.y + Math.sin(a) * r, S * 0.16, NITRO[2], 1);
      }
      for (const m of [-1, 1]) gauntlet(g, from.x + m * S * 0.8, from.y, S * 0.6, -Math.PI / 2 + m * 0.6);
    });
    st.act(blast, 600, (g, p) => {
      g.globalAlpha = 1 - ease.in(p);
      glow(g, from.x, from.y, S * 2.6 * ease.out(clamp(p * 3)), NITRO[1], 0.9);
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      boom(st, blast + (i % 3) * 50, { x: from.x + Math.cos(a) * S * 1.2, y: from.y + Math.sin(a) * S * 1.2, size: S }, S, 1.1, 41 + i);
    }
    boom(st, blast, from, S, 1.6, 53);
    for (let i = 0; i < 3; i++) st.act(blast + i * 110, 650, (g, p) => shockRing(g, from.x, from.y, p, S * (2.4 + i * 0.7), NITRO[i % 2 ? 2 : 1], 13 - i * 3));
    for (const v of victims) smash(blast + 60, v, NITRO, 1.4);
    st.freeze(blast + 60, 170);
    flash(ctx, '#fff0c0', blast, 0.55);
    shake(ctx, 20, blast);
    return blast + 60;
  },
};

// ----- Chopper -----
const BLOOM = ['#a8285a', '#ff8ab0', '#ffe4ee'] as const;
const CHOPPER = { go: 340, dash: 170 };
const FUR = '#8a5a34';

/** Kuku rusa terbelah dua di ujung lengan berbulu, meninju searah `a`. */
function hoof(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  inked(g, x, y, r, a, '#2a1406', () => {
    // Lengan meruncing dengan pinggiran bulu.
    shard(g, FUR, [-1.6, -0.22, -0.55, -0.46, -0.1, -0.56, -0.28, -0.32, 0.02, -0.2, -0.24, 0, 0.02, 0.2, -0.28, 0.32, -0.1, 0.56, -0.55, 0.46, -1.6, 0.22]);
    // Dua belah kuku hitam mengilap yang runcing membuka ke depan.
    for (const m of [-1, 1]) {
      g.fillStyle = '#2c1a14';
      g.beginPath();
      g.moveTo(-0.2, m * 0.06);
      g.quadraticCurveTo(0.25, m * 0.68, 1.05, m * 0.3);
      g.quadraticCurveTo(0.6, m * 0.18, 0.32, m * 0.05);
      g.closePath();
      g.fill();
      g.stroke();
      g.strokeStyle = 'rgba(255,240,220,0.8)';
      g.beginPath();
      g.moveTo(0.12, m * 0.35);
      g.quadraticCurveTo(0.45, m * 0.46, 0.75, m * 0.33);
      g.stroke();
      g.strokeStyle = '#2a1406';
    }
  });
}

/** Tinju kuku yang meluncur dan mendarat di `at` pada `hit`. */
function hoofHit(st: Stage, hit: number, at: Point, S: number, a: number, size: number) {
  st.act(hit - 130, 380, (g, p) => {
    const t = p * 380, back = S * 1.4 * (1 - ease.in(clamp(t / 130))) + S * size * 0.5;
    g.globalAlpha = 1 - ease.in(clamp((t - 240) / 140));
    hoof(g, at.x - Math.cos(a) * back, at.y - Math.sin(a) * back, S * size, a);
  });
}

/** Chopper Monster Point berdiri dengan telapak kaki di `(x, y)`. */
function monster(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number) {
  inked(g, x, y, r, 0, '#2a1406', () => {
    const breathe = Math.sin(ms / 130) * 0.04;
    for (const m of [-1, 1]) {
      // Tanduk bercabang.
      for (const [color, w] of [['#2a1406', 0.2], ['#d8b888', 0.12]] as const) {
        g.strokeStyle = color;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(m * 0.25, -2.85);
        g.quadraticCurveTo(m * 0.9, -3.25, m * 1.25, -3.95);
        g.moveTo(m * 0.75, -3.25);
        g.lineTo(m * 1.35, -3.2);
        g.moveTo(m * 1.02, -3.6);
        g.lineTo(m * 0.65, -4.0);
        g.stroke();
      }
      g.strokeStyle = '#2a1406';
      g.lineWidth = 0.055;
      // Kaki dan lengan raksasa.
      shard(g, FUR, [m * 0.15, -0.9, m * 0.65, -0.95, m * 0.75, -0.15, m * 0.3, -0.15]);
      oval(g, '#4a2c1c', m * 0.55, -0.1, 0.36, 0.17);
      shard(g, FUR, [m * 0.6, -2.3, m * 1.25, -2.05 - breathe, m * 1.5, -1.0, m * 1.05, -0.9, m * 0.75, -1.65]);
      oval(g, '#4a2c1c', m * 1.3, -0.82, 0.32, 0.34);
    }
    oval(g, FUR, 0, -1.6, 0.95, 0.95 + breathe);
    oval(g, '#e8cca0', 0, -1.45, 0.5, 0.62);
    shard(g, '#c82a3a', [-0.62, -1.05, 0.62, -1.05, 0.55, -0.72, -0.55, -0.72]);
    // Kepala, mata menyala, hidung biru, topi merah muda.
    oval(g, FUR, 0, -2.6, 0.55, 0.5);
    oval(g, '#e8cca0', 0, -2.42, 0.33, 0.27);
    for (const m of [-1, 1]) oval(g, '#ff4a2a', m * 0.22, -2.66, 0.11, 0.06, m * 0.4);
    oval(g, '#3a7ad8', 0, -2.48, 0.11, 0.08);
    shard(g, '#ffffff', [-0.2, -2.3, -0.13, -2.18, -0.06, -2.3, 0.06, -2.3, 0.13, -2.18, 0.2, -2.3]);
    oval(g, '#ff8ab0', 0, -3.02, 0.68, 0.17);
    shard(g, '#ff8ab0', [-0.42, -3.05, -0.36, -3.55, 0.36, -3.55, 0.42, -3.05]);
    g.fillStyle = '#ffffff';
    g.fillRect(-0.06, -3.45, 0.12, 0.34);
    g.fillRect(-0.17, -3.34, 0.34, 0.12);
  });
}

/** Pil Rumble Ball kuning. */
function rumbleBall(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  inked(g, x, y, r, a, '#6a4a08', () => {
    oval(g, '#ffd23a', 0, 0, 1, 1);
    shard(g, '#c82a3a', [-0.98, -0.18, 0.98, -0.18, 0.98, 0.18, -0.98, 0.18]);
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.beginPath();
    g.arc(-0.35, -0.55, 0.22, 0, TAU);
    g.fill();
  });
}

const chopper: HeroFx = {
  moveAt: (tier, evolved) => (evolved && tier === 1 ? undefined : CHOPPER.go),
  slide: (tier, evolved) => (evolved && tier === 1 ? undefined : CHOPPER.dash),
  knockback: (tier, evolved) => evolved && tier > 0,
  evolve(ctx, _piece, at, delay) {
    // Monster Point: Rumble Ball ditelan, lalu sosok raksasa bangkit.
    const S = at.size;
    const st = ctx.stage();
    st.act(delay, 520, (g, p) => rumbleBall(g, at.x, at.y - S * 2.2 * (1 - ease.in(p)), S * 0.34, p * 9));
    awaken(ctx, at, delay, 'MONSTER POINT!', '30,4,16', BLOOM, (g, q, ms) => {
      monster(g, at.x, at.y + S * 0.6, S * 0.95 * q, ms);
    });
    st.act(delay + 500, 900, (g, p) => smokeCloud(g, at.x, at.y + S * 1.3, p, S * 1.1, 809, '#e8c8d8'));
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const hit = t0 + CHOPPER.go + CHOPPER.dash - 30;
    aura(t0, CHOPPER.go + 120, BLOOM, evolved ? 1.3 : 0.7);
    if (tier === 0) {
      hoofHit(st, hit, to, S, ang, evolved ? 0.8 : 0.52);
      smash(hit, to, BLOOM, evolved ? 1.9 : 1.3);
      shake(ctx, evolved ? 14 : 8, hit);
      return hit;
    }
    veil(st, t0, 1700, '30,4,16', 0.45);
    if (!evolved && tier === 1) {
      // Kokutei Roseo Metel: kuku bertubi-tubi, mawar mekar di tiap korban.
      const first = hit, last = first + 5 * 65 + 80;
      shout(t0 + 40, 'ROSEO METEL!', BLOOM[2]);
      for (let i = 0; i < 6; i++) hoofHit(st, first + i * 65, to, S, ang + ((i * 2) % 6 - 2.5) * 0.55, 0.36);
      for (const [i, v] of [to, ...victims].entries()) {
        st.act(last + i * 60, 900, (g, p) => {
          const q = ease.back(clamp(p * 2.6));
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
          g.strokeStyle = BLOOM[0];
          g.lineWidth = S * 0.035;
          for (let k = 0; k < 10; k++) {
            const a = (k / 10) * TAU + p;
            oval(g, k % 2 ? BLOOM[1] : BLOOM[2], v.x + Math.cos(a) * S * 0.62 * q, v.y + Math.sin(a) * S * 0.62 * q, S * 0.34 * q, S * 0.19 * q, a);
          }
          oval(g, '#ffd23a', v.x, v.y, S * 0.2 * q, S * 0.2 * q);
        });
        smash(last + i * 60, v, BLOOM, 1.4);
      }
      st.freeze(last, 120);
      shake(ctx, 11, last);
      return last;
    }
    if (!evolved) {
      // Rumble Ball: pil digigit, tanduk tumbuh, serudukan.
      shout(t0 + 20, 'RUMBLE BALL!', '#ffe27a');
      st.act(t0 + 20, CHOPPER.go - 20, (g, p) => rumbleBall(g, from.x, from.y - S * 1.3 * (1 - ease.in(p)), S * 0.3, p * 8));
      st.act(t0 + CHOPPER.go - 40, 600, (g, p) => smokeCloud(g, from.x, from.y, p, S * 1.3, 811, '#ffd8e8'));
      st.act(hit - 200, 600, (g, p) => {
        const t = p * 600, k = ease.in(clamp(t / 200));
        g.globalAlpha = 1 - ease.in(clamp((t - 420) / 180));
        const x = lerp(from.x, to.x, k), y = lerp(from.y, to.y, k);
        inked(g, x, y, S * 0.8, ang + Math.PI / 2, '#2a1406', () => {
          for (const m of [-1, 1]) {
            for (const [color, w] of [['#2a1406', 0.3], ['#d8b888', 0.18]] as const) {
              g.strokeStyle = color;
              g.lineWidth = w;
              g.beginPath();
              g.moveTo(m * 0.2, 0.3);
              g.quadraticCurveTo(m * 1.0, 0, m * 0.85, -0.9);
              g.moveTo(m * 0.75, -0.15);
              g.lineTo(m * 1.35, -0.45);
              g.moveTo(m * 0.88, -0.55);
              g.lineTo(m * 0.45, -0.95);
              g.stroke();
            }
          }
        });
      });
      smash(hit, to, BLOOM, 1.8);
      st.act(hit, 700, (g, p) => shockRing(g, to.x, to.y, p, S * 1.9, '#ffe27a', 10));
      st.freeze(hit, 90);
      shake(ctx, 11, hit);
      return hit;
    }
    // Wujud raksasa berdiri di tempatnya.
    st.act(t0 + 60, 1500, (g, p, ms) => {
      g.globalAlpha = 0.95 * (1 - ease.in(clamp((p - 0.75) / 0.25)));
      monster(g, from.x, Math.max(S * 3, from.y + S * 0.55), S * 0.72 * ease.back(clamp(p * 4)), ms);
    });
    if (tier === 1) {
      const marks = victims.length ? victims : [to];
      const first = t0 + 640;
      shout(t0 + 40, 'STOMP!', BLOOM[2]);
      for (const [i, v] of marks.slice(0, 2).entries()) {
        const at = first + i * 220;
        st.act(at - 220, 520, (g, p) => {
          const t = p * 520, k = ease.in(clamp(t / 220));
          g.globalAlpha = 1 - ease.in(clamp((t - 360) / 160));
          hoof(g, v.x, v.y - S * (0.55 + 2.4 * (1 - k)), S * 0.9, Math.PI / 2);
        });
        st.act(at, 750, (g, p) => smokeCloud(g, v.x, v.y + S * 0.35, p, S * 1.2, 821 + i, '#d8c8b8'));
        smash(at, v, BLOOM, 1.8);
        shake(ctx, 14, at);
      }
      return first + (Math.min(marks.length, 2) - 1) * 220;
    }
    const first = t0 + CHOPPER.go + CHOPPER.dash - 30, last = first + 4 * 100;
    shout(t0 + 40, 'RAMPAGE!', BLOOM[2]);
    for (let i = 0; i < 5; i++) {
      hoofHit(st, first + i * 100, to, S, ang + ((i * 2) % 5 - 2) * 0.7, 0.66);
      smash(first + i * 100, to, BLOOM, 1.3 + i * 0.2);
      shake(ctx, 8 + i * 2, first + i * 100);
    }
    // Hantaman penutup: gelombang yang melontarkan semua musuh di sekitar.
    for (let i = 0; i < 3; i++) st.act(last + i * 90, 650, (g, p) => shockRing(g, to.x, to.y, p, S * (1.8 + i * 0.5), BLOOM[i % 2 ? 2 : 1], 13 - i * 3));
    st.act(last, 800, (g, p) => smokeCloud(g, to.x, to.y + S * 0.4, p, S * 1.6, 827, '#d8c8b8'));
    st.freeze(last, 130);
    return last;
  },
};

// ----- Yuno -----
const SYLPH = ['#0a6a5a', '#4ae0b0', '#e0fff4'] as const;
const YUNO = { go: 350, dash: 170 };

/** Bilah sabit angin menghadap `a`. */
function windBlade(g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  inked(g, x, y, r, a, SYLPH[0], () => {
    for (const [k, color] of [[1, SYLPH[1]], [0.62, SYLPH[2]]] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(-0.35 * k, 0, k, -1.45, 1.45);
      g.quadraticCurveTo(0.15 * k, 0, -0.35 * k + Math.cos(-1.45) * k, Math.sin(-1.45) * k);
      g.closePath();
      g.fill();
      g.stroke();
    }
  });
}

/** Tornado: cincin-cincin pipih yang melebar ke atas, berdiri di `(x, y)`. */
function twister(g: CanvasRenderingContext2D, x: number, y: number, S: number, h: number, ms: number) {
  if (h <= 1) return;
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const u = i / 8, rx = S * (0.18 + u * 0.75), cx = x + Math.sin(ms / 90 + i) * S * 0.1 * u, cy = y - u * h;
    const spin = ms / 55 + i * 1.7;
    for (const [color, w, len] of [[SYLPH[0], 0.14, 4.4], [SYLPH[1], 0.09, 4.4], [SYLPH[2], 0.04, 2.2]] as const) {
      g.strokeStyle = color;
      g.lineWidth = S * w;
      g.beginPath();
      g.ellipse(cx, cy, rx, rx * 0.28, 0, spin, spin + len);
      g.stroke();
    }
  }
}

/** Sylph (Bell): peri angin kecil bersayap. */
function sylph(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number) {
  inked(g, x, y, r, 0, SYLPH[0], () => {
    const flap = Math.sin(ms / 70) * 0.15;
    for (const m of [-1, 1]) {
      oval(g, 'rgba(224,255,244,0.85)', m * 0.75, -0.35 - flap, 0.6, 0.27, -m * (0.6 + flap));
      oval(g, 'rgba(224,255,244,0.7)', m * 0.6, 0.15, 0.4, 0.18, m * 0.4);
    }
    shard(g, SYLPH[1], [-0.18, -0.15, 0.18, -0.15, 0.45, 0.8, 0, 0.6, -0.45, 0.8]);
    oval(g, '#ffe6d0', 0, -0.45, 0.3, 0.3);
    shard(g, SYLPH[1], [-0.36, -0.45, -0.25, -0.85, 0.1, -0.92, 0.42, -0.7, 0.62, -0.3, 0.3, -0.5, 0, -0.68]);
    for (const m of [-1, 1]) oval(g, '#14322a', m * 0.11, -0.44, 0.045, 0.065);
  });
}

/** Grimoire semanggi empat daun. */
function grimoire(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  inked(g, x, y, r, -0.12, '#1a1408', () => {
    shard(g, '#f4ecd0', [-0.58, -0.78, 0.68, -0.78, 0.68, 0.86, -0.58, 0.86]);
    shard(g, '#4a3a20', [-0.68, -0.86, 0.56, -0.86, 0.56, 0.78, -0.68, 0.78]);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.78;
      oval(g, SYLPH[1], -0.06 + Math.cos(a) * 0.2, -0.04 + Math.sin(a) * 0.2, 0.19, 0.15, a);
    }
    shard(g, '#d8b048', [-0.68, -0.86, -0.4, -0.86, -0.68, -0.58]);
    shard(g, '#d8b048', [0.56, 0.78, 0.28, 0.78, 0.56, 0.5]);
  });
}

/** Lingkaran sihir angin di lantai: cincin ganda, semanggi empat daun, dan rune berputar. */
function cloverSeal(st: Stage, at: number, c: Point, S: number, dur: number) {
  st.act(at, dur, (g, p, ms) => {
    const q = ease.back(clamp(p * 3));
    if (q <= 0.01) return;
    g.save();
    g.translate(c.x, c.y + S * 0.42);
    g.scale(q, q * 0.45);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
    g.strokeStyle = SYLPH[1];
    g.lineWidth = S * 0.06;
    for (const r of [1.25, 0.95]) {
      g.beginPath();
      g.arc(0, 0, S * r, 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + ms / 600;
      g.beginPath();
      g.moveTo(Math.cos(a) * S, Math.sin(a) * S);
      g.lineTo(Math.cos(a + 0.12) * S * 1.2, Math.sin(a + 0.12) * S * 1.2);
      g.stroke();
    }
    g.fillStyle = 'rgba(74,224,176,0.55)';
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU - ms / 500;
      g.beginPath();
      g.ellipse(Math.cos(a) * S * 0.48, Math.sin(a) * S * 0.48, S * 0.45, S * 0.3, a, 0, TAU);
      g.fill();
      g.stroke();
    }
    g.restore();
  });
}

/** Hembusan yang berputar mengitari `c`: garis angin melengkung dan helai daun semanggi terbawa. */
function breeze(st: Stage, at: number, c: Point, S: number, dur: number, reach = 1.4) {
  st.act(at, dur, (g, p, ms) => {
    const rand = rng(829);
    g.globalCompositeOperation = 'source-over';
    g.lineCap = 'round';
    g.globalAlpha = ease.pulse(p, 0.15, 0.75);
    for (let i = 0; i < 14; i++) {
      const r = S * reach * (0.45 + rand() * 0.75), a = rand() * TAU + ms / (90 + i * 6);
      g.strokeStyle = i % 3 ? SYLPH[2] : SYLPH[1];
      g.lineWidth = S * (0.025 + rand() * 0.04);
      g.beginPath();
      g.ellipse(c.x, c.y + (rand() - 0.5) * S, r, r * 0.42, 0, a, a + 0.9);
      g.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const r = S * reach * (0.5 + rand() * 0.7), a = rand() * TAU + ms / 160;
      const x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r * 0.5 - rand() * S * 0.7;
      g.fillStyle = i % 2 ? SYLPH[1] : '#1a9a6a';
      g.beginPath();
      g.ellipse(x, y, S * 0.13, S * 0.065, a * 2 + i, 0, TAU);
      g.fill();
    }
  });
}

/** Sayatan angin beruntun di sekeliling `c` sesaat setelah hantaman. */
function cuts(st: Stage, at: number, c: Point, S: number, count: number, size = 1) {
  const rand = rng(839);
  for (let i = 0; i < count; i++) {
    const a = rand() * TAU, dx = (rand() - 0.5) * S * 0.9, dy = (rand() - 0.5) * S * 0.9;
    st.act(at + i * 55, 260, (g, p) => {
      const k = ease.out(clamp(p * 2.5)), len = S * 1.1 * size;
      const x = c.x + dx - Math.cos(a) * len, y = c.y + dy - Math.sin(a) * len;
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - ease.in(clamp((p - 0.4) / 0.6));
      for (const [color, w] of [[SYLPH[0], 0.14], [SYLPH[1], 0.08], ['#ffffff', 0.03]] as const) {
        bladeLine(g, x, y, x + Math.cos(a) * len * 2 * k, y + Math.sin(a) * len * 2 * k, 1, 1, { color, width: S * w * size });
      }
    });
  }
}

/** Pedang angin Yuno: bilah panjang bercahaya dengan pelindung sayap; pangkal di `(x, y)`. */
function windSword(g: CanvasRenderingContext2D, x: number, y: number, len: number, a: number) {
  inked(g, x, y, len, a, SYLPH[0], () => {
    g.lineWidth = 0.02;
    shard(g, SYLPH[1], [0.22, -0.11, 0.8, -0.09, 1.1, 0, 0.8, 0.09, 0.22, 0.11]);
    shard(g, SYLPH[2], [0.24, -0.035, 0.85, -0.03, 1.02, 0, 0.85, 0.03, 0.24, 0.035]);
    for (const m of [-1, 1]) shard(g, SYLPH[2], [0.22, m * 0.04, 0.14, m * 0.3, 0.2, m * 0.2, 0.08, m * 0.24, 0.16, m * 0.13, 0.05, m * 0.12, 0.16, m * 0.03]);
    shard(g, '#d8b048', [0, -0.035, 0.18, -0.035, 0.18, 0.035, 0, 0.035]);
    oval(g, '#4ae0b0', 0.2, 0, 0.05, 0.05);
  });
}

const yuno: HeroFx = {
  moveAt: (tier) => (tier === 0 ? YUNO.go : undefined),
  slide: (tier) => (tier === 0 ? YUNO.dash : undefined),
  knockback: (tier, evolved) => !evolved && tier === 2,
  evolve(ctx, _piece, at, delay) {
    // Spirit Dive: grimoire terbuka, Sylph menyatu, sayap angin dan mahkota bintang.
    const S = at.size;
    awaken(ctx, at, delay, 'SPIRIT DIVE', '2,28,24', SYLPH, (g, q, ms) => {
      twister(g, at.x, at.y + S * 0.6, S * 1.3 * q, S * 2.4 * q, ms);
      for (const m of [-1, 1]) {
        for (let i = 0; i < 5; i++) windBlade(g, at.x + m * S * (0.9 + i * 0.36) * q, at.y - S * (0.5 + i * 0.3 - i * i * 0.04), S * (0.8 - i * 0.09) * q, (m > 0 ? -0.35 : Math.PI + 0.35) - m * i * 0.18);
      }
      grimoire(g, at.x - S * 1.7 * q, at.y + S * 0.7, S * 0.7 * q);
      const merge = ease.in(clamp(q - 0.2));
      sylph(g, lerp(at.x + S * 1.7, at.x, merge), at.y - S * 1.7, S * 0.55 * q, ms);
      g.globalCompositeOperation = 'source-over';
      for (let i = -2; i <= 2; i++) starShape(g, at.x + i * S * 0.42, at.y - S * (1.5 - Math.abs(i) * 0.18) - S * 0.9, S * 0.2 * q, 5, ms / 300, '#ffe27a');
    });
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    aura(t0, 420, SYLPH, evolved ? 1.1 : 0.7);
    const leaves = (at: number, v: Point) => st.act(at, 700, fading((g, ms) => droplets(g, v.x, v.y, ms, { colors: [SYLPH[1], SYLPH[2]], count: 22, speed: S * 2, life: 600, size: S * 0.065 })));
    if (tier === 0) {
      const hit = t0 + YUNO.go + YUNO.dash - 30;
      // Pedang angin diayun; evolusi mengayun dua kali menyilang.
      cloverSeal(st, t0, from, S * 0.8, 600);
      for (const [i, side] of (evolved ? [1, -1] : [1]).entries()) {
        const at = hit - 190 + i * 90;
        st.act(at, 480, (g, p) => {
          const t = p * 480, k = ease.in(clamp((t - 40) / 150));
          g.globalAlpha = 1 - ease.in(clamp((t - 300) / 180));
          const a = ang + side * lerp(-1.9, 0.7, k);
          const px = to.x - Math.cos(ang) * S * 1.15, py = to.y - Math.sin(ang) * S * 1.15;
          windSword(g, px, py, S * 2 * ease.back(clamp(t / 90)), a);
        });
        st.act(at + 150, 420, (g, p) => {
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = 1 - ease.in(clamp((p - 0.45) / 0.55));
          const sweep = 2.6 * ease.out(clamp(p * 3));
          arcBlade(g, to.x - Math.cos(ang) * S * 0.9, to.y - Math.sin(ang) * S * 0.9, S * 1.5, ang - side * 1.3 + side * sweep, sweep, side, [SYLPH[0], SYLPH[1], '#ffffff']);
        });
      }
      breeze(st, hit, to, S, 600, 1.1);
      cuts(st, hit, to, S, evolved ? 5 : 3, 0.8);
      leaves(hit, to);
      smash(hit, to, SYLPH, evolved ? 1.6 : 1.2);
      shake(ctx, 8, hit);
      return hit;
    }
    veil(st, t0, 1800, '2,28,24', 0.45);
    cloverSeal(st, t0 + 40, from, S * 1.1, 1500);
    breeze(st, t0 + 80, from, S, 800, 1.2);
    st.act(t0 + 60, 900, (g, p, ms) => {
      g.globalAlpha = ease.pulse(p, 0.2, 0.75);
      grimoire(g, from.x - S * 0.85, from.y - S * 0.35, S * 0.62);
      // Halaman terbang lepas dari grimoire.
      for (let i = 0; i < 5; i++) {
        const u = (p * 2.2 + i / 5) % 1;
        inked(g, from.x - S * 0.85 + u * S * (0.4 + i * 0.22), from.y - S * 0.4 - u * S * 1.3, S * 0.2, ms / 200 + i, SYLPH[0], () => shard(g, '#f4ecd0', [-0.6, -0.85, 0.6, -0.85, 0.6, 0.85, -0.6, 0.85]));
      }
    });
    if (tier === 1 && !evolved) {
      const rise = t0 + 420, land = rise + 420;
      shout(t0 + 40, 'WHIRLWIND!', SYLPH[2]);
      fly(st, rise, 280, from, to, (g, x, y, _a, _k, ms) => twister(g, x, y + S * 0.3, S * 0.6, S, ms));
      st.act(rise + 260, 900, (g, p, ms) => {
        g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
        twister(g, to.x, to.y + S * 0.5, S, S * 2.4 * ease.back(clamp(p * 3)), ms);
      });
      cloverSeal(st, rise + 240, to, S, 900);
      breeze(st, rise + 260, to, S, 900, 1.6);
      // Bilah angin ikut berputar di dalam pusaran.
      st.act(rise + 300, 800, (g, p, ms) => {
        g.globalAlpha = ease.pulse(p, 0.15, 0.7);
        for (let i = 0; i < 6; i++) {
          const a = ms / 75 + (i / 6) * TAU, u = i / 6;
          windBlade(g, to.x + Math.cos(a) * S * (0.4 + u * 0.7), to.y + S * 0.3 - u * S * 2 + Math.sin(a) * S * 0.2, S * 0.34, a + Math.PI / 2);
        }
      });
      cuts(st, land, to, S, 6);
      leaves(land, to);
      smash(land, to, SYLPH, 1.6);
      shake(ctx, 11, land);
      return land;
    }
    if (tier === 1) {
      // Sihir Bintang: bintang-bintang mengorbit Yuno, tersambung jadi rasi, lalu meluncur satu per satu.
      const fire = t0 + 760, land = fire + 330;
      shout(t0 + 40, 'STAR MAGIC!', SYLPH[2]);
      const count = 7;
      const orbit = (i: number, ms: number, r: number) => {
        const a = ms / 260 + (i / count) * TAU;
        return { x: from.x + Math.cos(a) * r * 1.35, y: from.y - S * 0.25 + Math.sin(a) * r * 0.75, size: S };
      };
      const star = (g: CanvasRenderingContext2D, x: number, y: number, r: number, spin: number) => {
        if (r <= 1) return;
        glow(g, x, y, r * 2.4, '#ffe27a', 0.55);
        g.globalCompositeOperation = 'source-over';
        starShape(g, x, y, r, 4, spin, '#fff6c0');
        starShape(g, x, y, r * 0.5, 4, spin + Math.PI / 4, '#ffffff');
      };
      st.act(t0 + 120, fire - t0 - 60, (g, p, ms) => {
        const now = p * (fire - t0 - 60), r = S * 1.15 * ease.back(clamp(now / 360));
        // Garis rasi menghubungkan bintang berselang dua.
        g.globalCompositeOperation = 'source-over';
        g.strokeStyle = 'rgba(255,246,192,0.9)';
        g.lineWidth = S * 0.028;
        g.globalAlpha = clamp((now - 250) / 250);
        g.beginPath();
        for (let i = 0; i <= count; i++) {
          const c = orbit((i * 2) % count, ms, r);
          g.lineTo(c.x, c.y);
        }
        g.stroke();
        g.globalAlpha = 1;
        for (let i = 0; i < count; i++) {
          const c = orbit(i, ms, r);
          star(g, c.x, c.y, S * 0.24, ms / 200 + i);
        }
      });
      for (let i = 0; i < count; i++) {
        // Tiap bintang melengkung dari orbitnya ke target dan meninggalkan jejak cahaya.
        const bend = (i % 2 ? 1 : -1) * S * (0.5 + (i % 3) * 0.45);
        const go = fire - 40 + i * 45;
        st.act(go, 330, (g, p, ms) => {
          const from0 = orbit(i, ms, S * 1.15);
          const at = (u: number) => ({
            x: lerp(from0.x, to.x, u) - Math.sin(ang) * bend * Math.sin(Math.PI * u),
            y: lerp(from0.y, to.y, u) + Math.cos(ang) * bend * Math.sin(Math.PI * u),
          });
          const k = ease.in(p);
          g.globalCompositeOperation = 'source-over';
          g.strokeStyle = '#ffe27a';
          g.lineCap = 'round';
          for (let n = 0; n < 8; n++) {
            const a = at(Math.max(0, k - n * 0.045)), b = at(Math.max(0, k - (n + 1) * 0.045));
            g.globalAlpha = 1 - n / 8;
            g.lineWidth = S * 0.14 * (1 - n / 8);
            g.beginPath();
            g.moveTo(a.x, a.y);
            g.lineTo(b.x, b.y);
            g.stroke();
          }
          g.globalAlpha = 1;
          const c = at(k);
          star(g, c.x, c.y, S * 0.27, p * 8);
        });
        st.act(go + 320, 300, (g, p) => shockRing(g, to.x, to.y, p, S * (0.8 + i * 0.12), '#ffe27a', 5));
      }
      // Rasi terakhir menutup di target, lalu pecahannya menyambar musuh di sebelahnya.
      for (const [i, v] of [to, ...victims].entries()) {
        const at = land + 260 + i * 140;
        if (i) fly(st, at - 140, 140, to, v, (g, x, y) => star(g, x, y, S * 0.3, x / 9));
        st.act(at, 650, (g, p) => {
          g.globalAlpha = 1 - ease.in(clamp((p - 0.4) / 0.6));
          star(g, v.x, v.y, S * (i ? 0.8 : 1.15) * ease.back(clamp(p * 3)), p * 1.5);
          g.strokeStyle = '#fff6c0';
          g.lineWidth = S * 0.03;
          g.beginPath();
          for (let n = 0; n <= 5; n++) {
            const a = (n * 2 * TAU) / 5 - Math.PI / 2;
            g.lineTo(v.x + Math.cos(a) * S * 1.1 * ease.out(p), v.y + Math.sin(a) * S * 1.1 * ease.out(p));
          }
          g.stroke();
        });
        st.act(at, 700, fading((g, ms) => droplets(g, v.x, v.y, ms, { colors: ['#ffe27a', '#ffffff'], count: 20, speed: S * 2, life: 600, size: S * 0.07 })));
        smash(at, v, ['#8a6a10', '#ffe27a', '#ffffff'], 1.5);
      }
      st.freeze(land, 100);
      shake(ctx, 11, land);
      return land;
    }
    // Spirit Storm / Zephyr: Sylph muncul, badai mengalir di sepanjang garis.
    const fire = t0 + 600, land = fire + 320;
    shout(t0 + 40, evolved ? 'ZEPHYR!' : 'SPIRIT STORM!', SYLPH[2]);
    st.act(t0 + 80, land - t0 + 300, (g, p, ms) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.8) / 0.2));
      glow(g, from.x + S * 0.9, from.y - S * 1.1, S * 1.2, SYLPH[1], 0.55);
      sylph(g, from.x + S * 0.9, from.y - S * 1.1, S * 0.8 * ease.back(clamp(p * 5)), ms);
    });
    if (evolved) {
      for (let i = 1; i <= 5; i++) {
        const u = i / 5;
        st.act(fire + i * 55, 900, (g, p, ms) => {
          g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
          twister(g, lerp(from.x, to.x, u), lerp(from.y, to.y, u) + S * 0.45, S * 0.75, S * 1.6 * ease.back(clamp(p * 3)), ms);
        });
      }
      // Badai terus melaju melewati target sepanjang diagonal.
      const step = { x: Math.sign(Math.round((to.x - from.x) / S)) * S, y: Math.sign(Math.round((to.y - from.y) / S)) * S };
      for (let i = 1; i <= 4; i++) {
        const c = { x: to.x + step.x * i, y: to.y + step.y * i, size: S };
        if (c.x < 0 || c.x > st.w || c.y < 0 || c.y > st.h) break;
        st.act(land + i * 70, 800, (g, p, ms) => {
          g.globalAlpha = 1 - ease.in(clamp((p - 0.55) / 0.45));
          twister(g, c.x, c.y + S * 0.45, S * 0.75, S * 1.6 * ease.back(clamp(p * 3)), ms);
        });
        cuts(st, land + i * 70, c, S, 2, 0.7);
      }
      cuts(st, land, to, S, 7, 1.2);
      for (let i = 0; i < 3; i++) st.act(land + i * 90, 650, (g, p) => shockRing(g, to.x, to.y, p, S * (1.6 + i * 0.5), SYLPH[i % 2 ? 2 : 1], 10 - i * 2));
      for (const v of [to, ...victims]) {
        cloverSeal(st, land, v, S * 0.8, 900);
        cuts(st, land, v, S, 4, 0.8);
        st.act(land, 1000, (g, p, ms) => {
          g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
          whirlRings(g, v, S * 0.75 * ease.back(clamp(p * 3)), ms, SYLPH[2]);
        });
        smash(land, v, SYLPH, 1.3);
      }
    } else {
      fly(st, fire, land - fire, from, to, (g, x, y, a, _k, ms) => {
        twister(g, x, y + S * 0.6, S, S * 1.3, ms);
        for (let i = -1; i <= 1; i++) windBlade(g, x - Math.sin(a) * i * S * 0.55, y + Math.cos(a) * i * S * 0.55, S * 0.5, a);
      });
      for (const v of [to, ...victims]) {
        smash(land, v, SYLPH, 1.6);
        cuts(st, land, v, S, 5);
        leaves(land, v);
      }
      breeze(st, land, to, S, 900, 1.8);
      // Badai susulan: bilah angin berhamburan menembus ke belakang.
      for (let i = 0; i < 10; i++) {
        const off = ((i % 5) - 2) * S * 0.4;
        const a1 = { x: from.x - Math.sin(ang) * off * 0.3, y: from.y + Math.cos(ang) * off * 0.3, size: S };
        const b1 = { x: to.x + Math.cos(ang) * S * 1.2 - Math.sin(ang) * off, y: to.y + Math.sin(ang) * S * 1.2 + Math.cos(ang) * off, size: S };
        fly(st, fire + i * 45, 300, a1, b1, (g, x, y, a) => windBlade(g, x, y, S * 0.3, a));
      }
      st.act(land, 700, (g, p, ms) => {
        g.globalAlpha = 1 - ease.in(p);
        twister(g, to.x, to.y + S * 0.5, S * 1.1, S * 2, ms);
      });
    }
    st.freeze(land, 100);
    flash(ctx, SYLPH[2], land, 0.3);
    shake(ctx, 11, land);
    return land;
  },
};

// ----- Mash -----
const BRAWN = ['#8a5a1a', '#ffc85a', '#fff4d8'] as const;
const MASH = { go: 340, dash: 160 };
const JUMP = { at: 320, up: 260, down: 150, lift: 2 };

/** Kue sus: roti bulat, krim, gula halus. */
function creamPuff(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  inked(g, x, y, r, 0, '#6a3a0a', () => {
    oval(g, '#d89838', 0, 0.35, 0.95, 0.45);
    for (const [cx, rr] of [[-0.55, 0.3], [0, 0.38], [0.55, 0.3]] as const) oval(g, '#fff6d0', cx, 0.08, rr, rr * 0.8);
    g.fillStyle = '#e8a840';
    g.beginPath();
    g.moveTo(-0.95, 0.02);
    g.bezierCurveTo(-1.0, -0.6, -0.5, -0.45, -0.4, -0.7);
    g.bezierCurveTo(0, -1.05, 0.4, -0.8, 0.45, -0.65);
    g.bezierCurveTo(0.9, -0.6, 1.05, -0.3, 0.95, 0.02);
    g.quadraticCurveTo(0, -0.2, -0.95, 0.02);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.arc(-0.55 + i * 0.14, -0.45 - Math.sin(i * 2.3) * 0.2, 0.045, 0, TAU);
      g.fill();
    }
  });
}

/** Barbel besi. */
function barbell(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  inked(g, x, y, r, 0, '#10141c', () => {
    shard(g, '#b8c4d0', [-1.7, -0.07, 1.7, -0.07, 1.7, 0.07, -1.7, 0.07]);
    for (const m of [-1, 1]) {
      for (const [at, h] of [[1.05, 0.62], [1.32, 0.5]] as const) shard(g, '#4a5464', [m * at, -h, m * (at + 0.22), -h, m * (at + 0.22), h, m * at, h]);
    }
  });
}

/** Tinju Mash yang meluncur dan mendarat di `at` pada `hit`. */
function mashFist(st: Stage, hit: number, at: Point, S: number, a: number, size: number) {
  st.act(hit - 130, 370, (g, p) => {
    const t = p * 370, back = S * 1.5 * (1 - ease.in(clamp(t / 130))) + S * size * 0.6;
    g.globalAlpha = 1 - ease.in(clamp((t - 230) / 140));
    const x = at.x - Math.cos(a) * back, y = at.y - Math.sin(a) * back;
    g.globalCompositeOperation = 'source-over';
    bladeLine(g, x - Math.cos(a) * S * 1.3, y - Math.sin(a) * S * 1.3, x, y, 1, 0.8, { color: BRAWN[1], width: S * size });
    fist(g, x, y, S * size, a);
  });
}

const mash: HeroFx = {
  moveAt: (tier, evolved) => (tier === 0 || (!evolved && tier === 2) ? MASH.go : undefined),
  slide: (tier, evolved) => (tier === 0 || (!evolved && tier === 2) ? MASH.dash : undefined),
  leap: (tier, evolved) => (!evolved && tier === 1 ? JUMP : undefined),
  knockback: (tier, evolved) => (evolved ? tier === 1 : tier === 2),
  evolve(ctx, _piece, at, delay) {
    // Divine Visionary: barbel diangkat di atas kepala, kue sus berputar.
    const S = at.size;
    awaken(ctx, at, delay, 'DIVINE VISIONARY', '30,18,2', BRAWN, (g, q, ms) => {
      flames(g, at.x, at.y + S * 0.45, ms, { colors: [...BRAWN], width: S * 1.5, rise: S * 2.2 * q, size: S * 0.16, count: 30, alpha: 0.85 });
      // Diangkat naik-turun dua kali.
      const rep = Math.abs(Math.sin(ms / 190)) * S * 0.35;
      barbell(g, at.x, at.y - S * 0.9 * q - rep, S * 1.05 * q);
      for (const m of [-1, 1]) fist(g, at.x + m * S * 0.7 * q, at.y - S * 0.9 * q - rep, S * 0.3 * q, -Math.PI / 2);
      for (let i = 0; i < 4; i++) {
        const a = ms / 320 + (i / 4) * TAU;
        g.globalCompositeOperation = 'source-over';
        creamPuff(g, at.x + Math.cos(a) * S * 2.2 * q, at.y + Math.sin(a) * S * 1.1 * q, S * 0.36 * q);
      }
    });
  },
  attack(ctx, tier, evolved) {
    const d = duel(ctx);
    if (!d) return ctx.start + 200;
    const { from, to, st, S, t0, ang, victims, shout, aura, smash } = d;
    const hit = t0 + MASH.go + MASH.dash - 30;
    const dust = (at: number, v: Point, size: number) => st.act(at, 750, (g, p) => smokeCloud(g, v.x, v.y + S * 0.35, p, S * size, 823, '#d8c8b0'));
    aura(t0, MASH.go + 120, BRAWN, evolved ? 1.1 : 0.7);
    if (tier === 0) {
      mashFist(st, hit, to, S, ang, evolved ? 0.55 : 0.44);
      smash(hit, to, BRAWN, evolved ? 1.8 : 1.3);
      dust(hit, to, 1);
      st.freeze(hit, 70);
      shake(ctx, evolved ? 13 : 9, hit);
      return hit;
    }
    veil(st, t0, 1600, '30,18,2', 0.4);
    if (!evolved && tier === 1) {
      const land = t0 + JUMP.at + JUMP.up + JUMP.down;
      shout(t0 + 40, 'MUSCLE LEAP!', BRAWN[2]);
      dust(t0 + JUMP.at, from, 1.3);
      for (let i = 0; i < 2; i++) st.act(land + i * 100, 600, (g, p) => shockRing(g, to.x, to.y, p, S * (1.7 + i * 0.6), BRAWN[i ? 2 : 1], 11 - i * 3));
      st.act(land, 700, fading((g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.4, size: S * 0.13, count: 20, life: 650, color: '#c8b498' })));
      dust(land, to, 1.6);
      smash(land, to, BRAWN, 1.8);
      st.freeze(land, 100);
      shake(ctx, 15, land);
      return land;
    }
    if (!evolved) {
      const first = hit - 40, last = first + 7 * 55 + 120;
      shout(t0 + 40, 'SERIOUS MODE!', BRAWN[2]);
      for (let i = 0; i < 7; i++) mashFist(st, first + i * 55, to, S, ang + ((i * 3) % 7 - 3) * 0.4, 0.26);
      mashFist(st, last, to, S, ang, 0.66);
      smash(last, to, BRAWN, 2.2);
      for (const v of victims) smash(last + 50, v, BRAWN, 1.4);
      for (let i = 0; i < 3; i++) st.act(last + i * 90, 600, (g, p) => shockRing(g, to.x, to.y, p, S * (1.8 + i * 0.6), BRAWN[i % 2 ? 2 : 1], 11 - i * 2));
      dust(last, to, 1.8);
      st.freeze(last, 140);
      shake(ctx, 17, last);
      return last;
    }
    if (tier === 1) {
      // Hand Chop: tangan terangkat, menebas, gelombang udara melaju lurus.
      const chop = t0 + 560, land = chop + 240;
      shout(t0 + 40, 'HAND CHOP!', BRAWN[2]);
      st.act(t0 + 120, chop - t0 + 200, (g, p) => {
        const now = p * (chop - t0 + 200), k = ease.in(clamp((now - (chop - t0 - 240)) / 130));
        g.globalAlpha = 1 - ease.in(clamp((now - (chop - t0 - 20)) / 220));
        const a = ang + (ang > 0 ? 1 : -1) * 1.7 * (1 - k);
        palm(g, from.x + Math.cos(a) * S * 0.9, from.y + Math.sin(a) * S * 0.9, S * 0.6 * ease.back(clamp(now / 200)), a);
      });
      fly(st, chop, land - chop, from, to, (g, x, y, a) => {
        for (const [k, off] of [[1, 0], [0.7, 0.45], [0.45, 0.8]] as const) {
          g.strokeStyle = off ? BRAWN[1] : '#ffffff';
          g.lineWidth = S * 0.2 * k;
          g.lineCap = 'round';
          g.beginPath();
          g.arc(x - Math.cos(a) * S * (off + 0.6), y - Math.sin(a) * S * (off + 0.6), S * k, a - 1.1, a + 1.1);
          g.stroke();
        }
      });
      for (const v of [to, ...victims]) smash(land, v, BRAWN, 1.6);
      dust(land, to, 1.2);
      st.freeze(land, 100);
      shake(ctx, 12, land);
      return land;
    }
    // Kue Sus: dimakan dengan tenang; perisai emas menyelimuti sekitar.
    const bite = t0 + 700;
    shout(t0 + 40, 'CREAM PUFF!', BRAWN[2]);
    st.act(t0 + 100, bite - t0 + 500, (g, p) => {
      const now = p * (bite - t0 + 500);
      g.globalAlpha = 1 - ease.in(clamp((now - (bite - t0 + 200)) / 300));
      creamPuff(g, from.x, from.y - S * (1.2 - 0.7 * ease.in(clamp((now - 350) / 250))), S * 0.6 * ease.back(clamp(now / 260)));
    });
    st.act(bite, 1000, (g, p) => {
      g.globalAlpha = 1 - ease.in(clamp((p - 0.55) / 0.45));
      glow(g, from.x, from.y, S * 1.9, BRAWN[1], 0.6);
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = '#ffe27a';
      g.lineWidth = S * 0.09;
      g.beginPath();
      g.arc(from.x, from.y, S * 1.5 * ease.back(clamp(p * 3)), 0, TAU);
      g.stroke();
    });
    st.act(bite, 900, fading((g, ms) => droplets(g, from.x, from.y, ms, { colors: [BRAWN[1], '#ffffff'], count: 30, speed: S * 1.6, life: 800, size: S * 0.07 })));
    flash(ctx, BRAWN[2], bite, 0.3);
    return bite;
  },
};

export const HERO_FX: Record<string, HeroFx> = { naruto, tanjiro, deku, saitama, sasuke, sukuna, madara, gojo, subaru, luffy, meliodas, anos, makima, erza, gilgamesh, ...rooks, ...bishops, ...knights, ...kings, ichigo, gohan, gon, yuji, asta, zenitsu, denji, kirito, todoroki, mob, kaneki, anya, natsu, armin, lee, nezuko, sakura, rem, yor, hinata, megumi, usopp, inosuke, bakugo, chopper, yuno, mash };
