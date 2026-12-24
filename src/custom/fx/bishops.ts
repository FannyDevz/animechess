// Efek jurus Gajah: Frieren, Rukia, Megumin, Itachi, Kakashi, Mustang, Tatsumaki, Kurapika, Robin.
// Gojo ada di heroes.ts. Semuanya abstrak dan digambar prosedural di kanvas.
import type { HeroFx } from './heroes';
import {
  beamLine, bladeLine, burst, clamp, debris, ease, embers, flames, glow, lerp, rgba,
  rng, shockRing, SLOW, smokeCloud, speedLines, spiralOrb, type Stage,
} from './canvas';
import { flash, ghost, put, shake, type FxContext, type Point } from './kit';
import { chain, hit, polar, scene, title, veil } from './queens';
import { beamShot, charge, dome, sparks, windCone } from './rooks';

const TAU = Math.PI * 2;
type G = CanvasRenderingContext2D;

/** Petak hasil dorongan/tarikan: [titik lama, titik baru]. */
const moved = (ctx: FxContext) =>
  ctx.shoved.map(([p, q]) => [ctx.spot(p.square), ctx.spot(q)]).filter((v): v is [Point, Point] => !!v[0] && !!v[1]);

/** Poligon terisi dari daftar koordinat. */
function poly(g: G, pts: number[], fill: string, line?: string, width = 1.5) {
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (line) {
    g.strokeStyle = line;
    g.lineWidth = width;
    g.stroke();
  }
}

// ----- Frieren -----
/** Lingkaran sihir berputar; `tilt` < 1 membuatnya tampak miring (di lantai atau menghadap lintasan). */
export function magicCircle(g: G, x: number, y: number, r: number, ms: number, color: string, alpha: number, tilt = 1, rot = 0) {
  if (r <= 1 || alpha <= 0.02) return;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(tilt, 1);
  glow(g, 0, 0, r * 1.3, color, 0.35 * alpha);
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = rgba(color, alpha);
  g.lineWidth = Math.max(1.5, r * 0.05);
  for (const k of [1, 0.82, 0.38]) {
    g.beginPath();
    g.arc(0, 0, r * k, 0, TAU);
    g.stroke();
  }
  g.lineWidth = Math.max(1, r * 0.03);
  for (const spin of [ms / 500, ms / 500 + Math.PI / 6]) {
    g.beginPath();
    for (let i = 0; i <= 6; i++) g.lineTo(Math.cos(spin + (i * TAU) / 3) * r * 0.8, Math.sin(spin + (i * TAU) / 3) * r * 0.8);
    g.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU - ms / 700;
    g.beginPath();
    g.moveTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86);
    g.lineTo(Math.cos(a + 0.09) * r * 0.97, Math.sin(a + 0.09) * r * 0.97);
    g.stroke();
  }
  g.restore();
}

/** Sinar Zoltraak: putih kebiruan dengan inti gelap. */
function zoltraak(st: Stage, at: number, from: Point, to: Point, width: number) {
  beamShot(st, at, 650, from, to, width, ['#4f7dff', '#cfe0ff', '#ffffff']);
  st.act(at, 650, (g, p) => {
    const reach = ease.out(clamp(p * 3));
    const fade = 1 - ease.in(clamp((p - 0.55) / 0.45));
    bladeLine(g, from.x, from.y, lerp(from.x, to.x, reach), lerp(from.y, to.y, reach), 1, fade * 0.8, { color: '#1a1440', core: '#1a1440', width: width * 0.3 });
  });
}

const frieren: HeroFx = {
  // Zoltraak: Frieren baru pindah sesudah sinarnya habis (dilepas 480 ms, berlangsung 650 ms, ditambah freeze).
  moveAt: (tier) => (tier === 0 ? 1250 : undefined),
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    const front = polar(from, ang, S * 0.6);
    if (tier === 0) {
      veil(st, t0, 1400, '#060a2a', 0.45);
      st.act(t0, 1100, (g, p, ms) => magicCircle(g, front.x, front.y, S * 0.6 * ease.back(clamp(p * 3)), ms, '#9fb8ff', 1 - ease.in(clamp((p - 0.7) / 0.3)), 0.45, ang));
      const release = t0 + 480;
      zoltraak(st, release, front, to, S * 0.4); // berhenti tepat di sasaran
      const end = release + 140;
      title(st, t0 + 100, 'ZOLTRAAK', from.x, from.y - S, S, '#cfe0ff', 0.34);
      hit(st, end, to, '#7f9fff', '#ffffff', 1.1, 90);
      shake(ctx, 7, end);
      return end;
    }
    if (tier === 1) {
      // Sihir Pertahanan: panel segi enam menyusun diri mengurung Frieren; ia tetap di tempat.
      veil(st, t0, 1600, '#060a2a', 0.4);
      st.act(t0, 1500, (g, p) => {
        const fade = 1 - ease.in(clamp((p - 0.75) / 0.25));
        [[0, 0], [1, 0], [-1, 0], [0.5, 0.87], [-0.5, 0.87], [0.5, -0.87], [-0.5, -0.87]].forEach(([dx, dy], k) => {
          const q = ease.back(clamp((p - k * 0.04) / 0.2));
          if (q <= 0) return;
          const x = from.x + dx * S * 0.42, y = from.y + dy * S * 0.42, r = S * 0.23 * q;
          g.globalAlpha = fade;
          poly(g, Array.from({ length: 6 }, (_, n) => [x + Math.cos((n * TAU) / 6 + TAU / 12) * r, y + Math.sin((n * TAU) / 6 + TAU / 12) * r]).flat(), 'rgba(160,190,255,0.35)', '#e8f0ff', 1.5);
        });
      });
      const end = t0 + 500;
      title(st, t0 + 150, 'DEFENSIVE MAGIC', from.x, from.y - S, S, '#cfe0ff', 0.3);
      st.act(end, 700, (g, p) => shockRing(g, from.x, from.y, p, S * 1.4, '#9fb8ff', 5));
      return end;
    }
    // Sihir Pemecah Bumi: lingkaran raksasa di bawah sasaran, deretan lingkaran di langit menghujani sinar.
    veil(st, t0, 2600, '#04061e', 0.68);
    const targets = [to, ...others];
    st.act(t0, 2200, (g, p, ms) => {
      g.translate(to.x, to.y + S * 0.3);
      g.scale(1, 0.45);
      magicCircle(g, 0, 0, S * 2 * ease.back(clamp(p * 3)), ms, '#7fa0ff', 1 - ease.in(clamp((p - 0.75) / 0.25)));
    });
    const sky = Array.from({ length: 5 }, (_, i) => ({ x: clamp(to.x + (i - 2) * S * 1.1, S * 0.6, st.w - S * 0.6), y: Math.max(S * 0.8, to.y - S * 3 + Math.abs(i - 2) * S * 0.4), size: S }));
    for (const [i, c] of sky.entries()) {
      st.act(t0 + 300 + i * 110, 1600 - i * 80, (g, p, ms) => magicCircle(g, c.x, c.y, S * 0.55 * ease.back(clamp(p * 4)), ms + i * 90, '#cfe0ff', 1 - ease.in(clamp((p - 0.75) / 0.25))));
    }
    const release = t0 + 1250;
    for (const [i, c] of sky.entries()) zoltraak(st, release + i * 45, c, { ...targets[i % targets.length], x: targets[i % targets.length].x + (i - 2) * S * 0.12 }, S * 0.42);
    const end = release + 230;
    title(st, t0 + 300, 'JUDRADJIM', from.x, from.y - S, S, '#cfe0ff', 0.4);
    st.freeze(end, 180);
    for (const [i, v] of targets.entries()) hit(st, end + i * 80, v, '#7f9fff', '#ffffff', i ? 1.1 : 2, 0);
    st.act(end, 1100, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.4, size: S * 0.11, count: 24, life: 1000, color: '#6b584a' }));
    flash(ctx, '#e8f0ff', end, 0.7);
    shake(ctx, 17, end);
    return end;
  },
};

// ----- Rukia -----
const ICE = '#bfeaff';

/** Bunga es: enam lengan bercabang. */
function snowflake(g: G, x: number, y: number, r: number, rot: number, alpha: number) {
  if (r <= 1 || alpha <= 0.02) return;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = rgba('#ffffff', alpha);
  g.lineWidth = Math.max(1, r * 0.09);
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    g.rotate(TAU / 6);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(r, 0);
    for (const k of [0.45, 0.7]) {
      for (const m of [-1, 1]) {
        g.moveTo(r * k, 0);
        g.lineTo(r * (k + 0.2), m * r * 0.22);
      }
    }
    g.stroke();
  }
  g.restore();
}

/** Bongkah es menjulang dari lantai. */
export function iceSpire(st: Stage, at: number, c: Point, height: number, dur = 1100) {
  const S = c.size;
  st.act(at, dur, (g, p) => {
    const h = height * ease.back(clamp(p * 3.2));
    if (h <= 1) return;
    const base = c.y + S * 0.45;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
    glow(g, c.x, c.y, S, '#8fd4ff', 0.5);
    poly(g, [c.x - S * 0.42, base, c.x - S * 0.3, base - h * 0.6, c.x, base - h, c.x + S * 0.34, base - h * 0.65, c.x + S * 0.42, base], 'rgba(176,228,255,0.78)', '#ffffff', 1.5);
    poly(g, [c.x - S * 0.06, base, c.x, base - h, c.x + S * 0.34, base - h * 0.65, c.x + S * 0.42, base], 'rgba(110,185,240,0.55)');
  });
}

const frost = (st: Stage, at: number, c: Point, r: number) =>
  st.act(at, 900, (g, p, ms) => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + i, d = r * ease.out(p) * (0.4 + (i % 3) * 0.3);
      snowflake(g, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d + p * c.size * 0.3, c.size * (0.1 + (i % 3) * 0.05), ms / 300 + i, 1 - p);
    }
  });

const rukia: HeroFx = {
  // Jurus 1 dan 3: Rukia melesat bersamaan dengan tebasannya. Tsukishiro tidak bergerak.
  moveAt: (tier) => (tier === 0 ? 220 : tier === 2 ? 530 : undefined),
  slide: (tier) => (tier === 0 ? 240 : tier === 2 ? 290 : undefined),
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, others, t0, S } = s;
    if (tier === 0) {
      // Sode no Shirayuki: satu tebasan es pada sasaran.
      const end = t0 + 420;
      veil(st, t0, 1100, '#03142c', 0.35);
      title(st, t0 + 60, 'SODE NO SHIRAYUKI', from.x, from.y - S, S, ICE, 0.3);
      st.act(t0 + 250, 520, (g, p) => {
        const k = ease.out(clamp(p * 3));
        bladeLine(g, to.x - S * 0.8, to.y - S * 0.8, to.x - S * 0.8 + S * 1.6 * k, to.y - S * 0.8 + S * 1.6 * k, 1, 1 - ease.in(p), { color: '#8fd4ff', width: S * 0.13 });
      });
      hit(st, end, to, '#8fd4ff', '#ffffff', 1, 80);
      frost(st, end, to, S * 1.2);
      shake(ctx, 7, end);
      return end;
    }
    if (tier === 1) {
      // Tsukishiro (segel es): lingkaran bulan di bawah musuh, es merapat lalu mengurungnya dalam kristal.
      const end = t0 + 900;
      veil(st, t0, 2200, '#03142c', 0.55);
      title(st, t0 + 100, 'TSUKISHIRO', from.x, from.y - S, S, ICE, 0.34);
      st.act(t0 + 100, 1800, (g, p) => {
        const r = S * 0.95 * ease.out(clamp(p * 3));
        g.translate(to.x, to.y + S * 0.3);
        g.scale(1, 0.42);
        g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
        glow(g, 0, 0, r * 1.3, '#dff4ff', 0.8);
        g.strokeStyle = '#ffffff';
        g.lineWidth = 5;
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
      });
      for (let i = 0; i < 6; i++) {
        const t = (i / 6) * TAU;
        iceSpire(st, t0 + 350 + i * 70, { x: to.x + Math.cos(t) * S * 0.55, y: to.y + Math.sin(t) * S * 0.25, size: S }, S * 0.8, 1300 - i * 70);
      }
      st.act(end, 1100, (g, p) => {
        // Peti kristal tembus pandang yang menutup dari bawah ke atas.
        const up = ease.out(clamp(p * 4)), w = S * 0.55, base = to.y + S * 0.45, h = S * 1.35 * up;
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
        g.beginPath();
        for (const [x, y] of [[-1, 0], [-1.1, 0.7], [-0.45, 1], [0.45, 1], [1.1, 0.7], [1, 0]]) g.lineTo(to.x + x * w, base - y * h);
        g.closePath();
        g.fillStyle = rgba('#9fd8ff', 0.45);
        g.fill();
        g.strokeStyle = '#ffffff';
        g.lineWidth = 3;
        g.stroke();
        g.beginPath();
        g.moveTo(to.x - w * 0.55, base);
        g.lineTo(to.x - w * 0.45, base - h);
        g.moveTo(to.x + w * 0.55, base);
        g.lineTo(to.x + w * 0.45, base - h);
        g.lineWidth = 1.5;
        g.stroke();
        glow(g, to.x - w * 0.3, base - h * 0.75, S * 0.25, '#ffffff', 0.9 * (1 - p));
      });
      frost(st, end, to, S * 1.5);
      st.freeze(end, 180);
      flash(ctx, '#dff4ff', end, 0.45);
      shake(ctx, 7, end);
      return end;
    }
    // Hakka no Togame: tebasan es membelah sasaran, lalu es menjalar ke sekelilingnya dan membekukan.
    const end = t0 + 800;
    veil(st, t0, 2800, '#06203e', 0.6);
    title(st, t0 + 100, 'BANKAI — HAKKA NO TOGAME', st.w / 2, S * 1.1, S, '#ffffff', 0.42);
    st.act(t0 + 550, 650, (g, p) => {
      const k = ease.out(clamp(p * 3));
      bladeLine(g, to.x - S * 1.3, to.y - S * 1.3, to.x - S * 1.3 + S * 2.6 * k, to.y - S * 1.3 + S * 2.6 * k, 1, 1 - ease.in(p), { color: '#8fd4ff', width: S * 0.2 });
    });
    hit(st, end, to, '#8fd4ff', '#ffffff', 1.4, 160);
    iceSpire(st, end + 180, to, S * 1.6, 1500);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const delay = (Math.abs(dx) + Math.abs(dy)) * 150;
      const c = { x: to.x + dx * S, y: to.y + dy * S, size: S };
      iceSpire(st, end + 150 + delay, c, S, 1500 - delay);
      frost(st, end + 150 + delay, c, S * 1.1);
    }
    st.act(end + 200, 900, (g, p) => shockRing(g, to.x, to.y, p, S * 2.4, '#dff4ff', 8));
    for (const [i, v] of others.entries()) frost(st, end + 500 + i * 90, v, S * 2);
    flash(ctx, '#ffffff', end + 180, 0.7);
    shake(ctx, 14, end);
    shake(ctx, 8, end + 300);
    return end;
  },
};

// ----- Megumin -----
function explosion(ctx: FxContext) {
  const s = scene(ctx);
  if (!s) return ctx.start + 200;
  const { st, from, to, others, t0, S } = s;
  veil(st, t0, 3600, '#1c0400', 0.72);
  // Mantra: lingkaran sihir bertumpuk di atas sasaran.
  for (let i = 0; i < 4; i++) {
    const y = Math.max(S * 0.6, to.y - S * (3.2 - i * 0.8));
    st.act(t0 + 150 + i * 220, 1900 - i * 220, (g, p, ms) => {
      g.translate(to.x, y);
      g.scale(1, 0.38);
      magicCircle(g, 0, 0, S * (2.2 - i * 0.3) * ease.back(clamp(p * 4)), ms * (i % 2 ? -1 : 1), i % 2 ? '#ffb02e' : '#ff4a2a', 1);
    });
  }
  charge(st, t0 + 200, 1500, { x: from.x, y: from.y - S * 0.6, size: S }, S * 0.3, '#ff5a2a', '#fff0c0');
  ['Darkness blacker than black…', 'I beseech thee…', 'EXPLOSION!!!'].forEach((w, i) =>
    title(st, t0 + 150 + i * 700, w, st.w / 2, st.h - S * (i === 2 ? 2 : 0.8), S, i === 2 ? '#fff0b0' : '#ff9a6a', i === 2 ? 0.9 : 0.34));
  const end = t0 + 1950;
  st.act(end - 350, 350, (g, p) => bladeLine(g, to.x, 0, to.x, to.y, ease.in(p), 1, { color: '#ffd27a', width: S * 0.5 }));
  st.freeze(end, 320);
  dome(st, end, to, S * 3, '#ff8a1a', '#c01a00');
  st.act(end, 1600, (g, p, ms) => {
    // Jamur ledakan.
    const rise = ease.out(clamp(p * 1.6)), fade = 1 - ease.in(clamp((p - 0.65) / 0.35));
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 9; i++) {
      const y = to.y - (S * 3.4 * rise * i) / 9;
      glow(g, to.x + Math.sin(ms / 130 + i) * S * 0.12, y, S * 0.9, '#ff6a1a', 0.85 * fade);
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + ms / 900;
      glow(g, to.x + Math.cos(a) * S * 1.4 * rise, to.y - S * 3.4 * rise + Math.sin(a) * S * 0.45, S * 1.05, i % 2 ? '#ffb02e' : '#ff4a1a', 0.9 * fade);
    }
    flames(g, to.x, to.y + S * 0.6, ms, { colors: ['#c01a00', '#ff8a1a', '#fff0b0'], width: S * 3, rise: S * 2, size: S * 0.3, count: 40, alpha: fade });
  });
  for (let i = 0; i < 4; i++) st.act(end + i * 140, 900, (g, p) => shockRing(g, to.x, to.y, p, S * (3 + i), i % 2 ? '#fff0b0' : '#ff5a2a', 10));
  for (const [i, v] of others.entries()) hit(st, end + 80 + i * 70, v, '#ff6a1a', '#fff0b0', 1.2, 0);
  st.act(end, 1400, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 3.2, size: S * 0.14, count: 36, life: 1300, color: '#5a3a2a' }));
  st.act(end + 700, 1100, (g, p) => smokeCloud(g, to.x, to.y - S, p, S * 2, 29, '#6a5a58'));
  title(st, end + 800, '*tumbang*', from.x, from.y - S * 0.8, S, '#d8c8ff', 0.28);
  flash(ctx, '#fff0c0', end, 1);
  shake(ctx, 24, end);
  shake(ctx, 14, end + 450);
  shake(ctx, 8, end + 900);
  return end;
}
/** Tongkat Megumin: batang kayu gelap, cakar di ujung, dan bola merah; dipegang di (x, y), mengarah `a`. */
function crimsonStaff(g: G, x: number, y: number, a: number, len: number, S: number) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  const orb = len + S * 0.16;
  for (const [color, width] of [['#1c0d06', 0.13], ['#7a4a2a', 0.075]] as const) {
    g.strokeStyle = color;
    g.lineWidth = S * width;
    g.beginPath();
    g.moveTo(-len * 0.35, 0);
    g.lineTo(len, 0);
    for (const dy of [-1, 1]) {
      g.moveTo(len, 0);
      g.quadraticCurveTo(len + S * 0.1, dy * S * 0.3, orb + S * 0.14, dy * S * 0.13);
    }
    g.stroke();
  }
  glow(g, orb, 0, S * 0.45, '#ff3a2a', 0.9);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#e8221a';
  g.strokeStyle = '#4a0500';
  g.lineWidth = S * 0.035;
  g.beginPath();
  g.arc(orb, 0, S * 0.14, 0, TAU);
  g.fill();
  g.stroke();
  g.restore();
}

const megumin: HeroFx = {
  // Pukulan Tongkat: avatar maju bersamaan dengan ayunannya.
  moveAt: (tier) => (tier === 0 ? 260 : undefined),
  slide: (tier) => (tier === 0 ? 240 : undefined),
  attack(ctx, tier) {
    if (tier === 2) return explosion(ctx);
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, t0, S } = s;
    if (tier === 1) {
      // Kabur: kepulan asap, garis angin, dan teriakan.
      st.act(t0, 800, (g, p) => smokeCloud(g, from.x, from.y + S * 0.3, p, S * 1.1, 21, '#e8e0f0'));
      st.act(t0 + 80, 600, (g, p) => speedLines(g, from.x, from.y, p, { inner: S * 0.5, outer: S * 1.6, color: '#ffffff', count: 22, width: 3, seed: 5 }));
      title(st, t0 + 60, 'KABUR!', from.x, from.y - S, S, '#ffd0c0', 0.4);
      return t0 + 300;
    }
    const side = to.x >= from.x ? 1 : -1;
    const end = t0 + 500;
    const goal = { x: to.x - Math.cos(ang) * S * 0.8, y: to.y - Math.sin(ang) * S * 0.8 };
    st.act(t0, 800, (g, p) => {
      const t = p * 800;
      const go = ease.out(clamp((t - 260) / 240)), strike = ease.in(clamp((t - 340) / 160));
      const lift = ease.out(clamp(t / 260));
      g.globalAlpha = clamp(t / 80) * (1 - ease.in(clamp((p - 0.75) / 0.25)));
      crimsonStaff(g, lerp(from.x, goal.x, go), lerp(from.y, goal.y, go), ang - side * 2.1 * lift * (1 - strike), S * 0.65, S);
    });
    st.freeze(end, 100);
    hit(st, end, to, '#ff4a2a', '#fff0d0', 1.1, 0);
    st.act(end, 450, (g, p) => shockRing(g, to.x, to.y, p, S * 1.1, '#ffd0a0', 5));
    title(st, end, 'BONK!', to.x, to.y - S, S, '#ffe0c0', 0.34);
    shake(ctx, 9, end);
    return end;
  },
};

// ----- Itachi -----
const RAVEN = '#14060c';

/** Gagak kecil mengepak. */
export function crow(g: G, x: number, y: number, r: number, flap: number, alpha: number) {
  g.save();
  g.translate(x, y);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  const lift = Math.sin(flap) * r * 0.7;
  poly(g, [0, -r * 0.2, -r * 0.5, -r * 0.35 - lift * 0.5, -r * 1.4, -lift, -r * 0.6, r * 0.1, 0, r * 0.35, r * 0.6, r * 0.1, r * 1.4, -lift, r * 0.5, -r * 0.35 - lift * 0.5], RAVEN, '#6a1020', 1);
  g.restore();
}

const crows = (st: Stage, at: number, c: Point, dur = 900, count = 12) =>
  st.act(at, dur, (g, p, ms) => {
    const rand = rng(31);
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU, d = c.size * (0.3 + rand() * 2.4) * ease.out(p);
      crow(g, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d - p * c.size, c.size * (0.14 + rand() * 0.1), ms / 45 + i, 1 - ease.in(p));
    }
  });

/** Mata merah dengan tiga tomoe berputar. */
function sharingan(g: G, x: number, y: number, r: number, spin: number, alpha: number) {
  if (r <= 1 || alpha <= 0.02) return;
  glow(g, x, y, r * 1.9, '#ff1a1a', 0.55 * alpha);
  g.save();
  g.translate(x, y);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  g.fillStyle = '#c8101c';
  g.strokeStyle = '#12000a';
  g.lineWidth = r * 0.12;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  g.stroke();
  g.lineWidth = r * 0.04;
  g.beginPath();
  g.arc(0, 0, r * 0.55, 0, TAU);
  g.stroke();
  g.fillStyle = '#12000a';
  g.beginPath();
  g.arc(0, 0, r * 0.18, 0, TAU);
  g.fill();
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * TAU) / 3;
    const tx = Math.cos(a) * r * 0.55, ty = Math.sin(a) * r * 0.55;
    g.beginPath();
    g.arc(tx, ty, r * 0.16, 0, TAU);
    g.fill();
    g.beginPath();
    g.moveTo(tx + Math.cos(a) * r * 0.15, ty + Math.sin(a) * r * 0.15);
    g.quadraticCurveTo(Math.cos(a + 0.5) * r * 0.85, Math.sin(a + 0.5) * r * 0.85, Math.cos(a + 0.85) * r * 0.6, Math.sin(a + 0.85) * r * 0.6);
    g.lineTo(tx - Math.cos(a) * r * 0.1, ty - Math.sin(a) * r * 0.1);
    g.fill();
  }
  g.restore();
}

/** Api hitam Amaterasu bertepi ungu kemerahan. */
function blackFlames(st: Stage, at: number, c: Point, dur = 1300) {
  const S = c.size;
  st.act(at, dur, (g, p, ms) => {
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
    const grow = ease.out(clamp(p * 4));
    for (let i = 0; i < 6; i++) {
      const x = c.x + (i - 2.5) * S * 0.24, base = c.y + S * 0.45;
      const h = S * (1.1 + 0.6 * Math.sin((i / 5) * Math.PI) + 0.22 * Math.sin(ms / 70 + i * 2)) * grow;
      const sway = Math.sin(ms / 110 + i) * S * 0.14;
      g.beginPath();
      g.moveTo(x - S * 0.23, base);
      g.quadraticCurveTo(x - S * 0.3, base - h * 0.5, x + sway, base - h);
      g.quadraticCurveTo(x + S * 0.27, base - h * 0.45, x + S * 0.23, base);
      g.closePath();
      g.fillStyle = '#08000a';
      g.fill();
      g.strokeStyle = '#d0246e';
      g.lineWidth = 2;
      g.stroke();
    }
  });
}

const itachi: HeroFx = {
  // Katon: Itachi baru pindah sesudah kobaran apinya padam.
  moveAt: (tier) => (tier === 0 ? 1850 : undefined),
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    const mouth = polar(from, ang, S * 0.45);
    const eye = { x: from.x, y: Math.max(S, from.y - S * 1.3), size: S };
    if (tier === 0) {
      // Katon: bola api besar ditiupkan dari mulut.
      veil(st, t0, 1600, '#200400', 0.4);
      const release = t0 + 420, end = release + 420;
      st.act(t0, 420, (g, p, ms) => spiralOrb(g, mouth.x, mouth.y, S * 0.2 * p, ms * 2, { color: '#ff7a1a', core: '#fff0b0', arms: 3, twist: 3, spin: 4 }));
      st.act(release, 420, (g, p, ms) => {
        const k = ease.in(clamp(p * 1.05));
        const x = lerp(mouth.x, to.x, k), y = lerp(mouth.y, to.y, k), r = S * (0.3 + 0.6 * k);
        beamLine(g, mouth.x, mouth.y, x, y, 1, ms, { layers: ['#e83a00', '#ff8a1a', '#ffd23a'], width: r * 0.7, wobble: S * 0.14, fade: 0.8 });
        flames(g, x, y + r * 0.5, ms, { colors: ['#e83a00', '#ff8a1a', '#fff0b0'], width: r * 1.8, rise: r * 1.6, size: r * 0.35, count: 26 });
        glow(g, x, y, r * 1.8, '#ff7a1a', 0.9);
        spiralOrb(g, x, y, r, ms * 2, { color: '#ff6a00', core: '#fff0b0', arms: 5, twist: 4, spin: 3 });
      });
      title(st, t0 + 80, 'KATON!', from.x, from.y - S, S, '#ffb347', 0.38);
      st.freeze(end, 110);
      dome(st, end, to, S * 1.4, '#ff8a1a', '#c01a00');
      st.act(end, 900, (g, p, ms) => flames(g, to.x, to.y + S * 0.45, ms, { colors: ['#e83a00', '#ff8a1a', '#fff0b0'], width: S * 1.2, rise: S * 1.6, size: S * 0.18, alpha: 1 - p }));
      for (const v of others) hit(st, end + 90, v, '#ff6a00', '#ffd23a', 0.8, 0);
      shake(ctx, 11, end);
      return end;
    }
    if (tier === 1) {
      // Tsukuyomi: langit merah, bulan merah, mata berputar, sasaran terpaku pada salib.
      veil(st, t0, 2800, '#4a0008', 0.78);
      const moon = { x: st.w * 0.78, y: S * 1.4 };
      st.act(t0, 2400, (g, p) => {
        const a = ease.pulse(p, 0.15, 0.85);
        glow(g, moon.x, moon.y, S * 2.2, '#ff3a4a', 0.7 * a);
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = rgba('#e02030', a);
        g.beginPath();
        g.arc(moon.x, moon.y, S * 0.85, 0, TAU);
        g.fill();
      });
      st.act(t0 + 100, 1100, (g, p, ms) => sharingan(g, eye.x, eye.y, S * 0.6 * ease.back(clamp(p * 3)), ms / 140, 1 - ease.in(clamp((p - 0.75) / 0.25))));
      title(st, t0 + 200, 'TSUKUYOMI', from.x, from.y + S * 0.9, S, '#ff8a9a', 0.34);
      const end = t0 + 1000;
      st.act(end, 1300, (g, p) => {
        const a = ease.pulse(p, 0.1, 0.8);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = a;
        g.fillStyle = RAVEN;
        g.fillRect(to.x - S * 0.1, to.y - S * 1.3, S * 0.2, S * 2);
        g.fillRect(to.x - S * 0.75, to.y - S * 0.75, S * 1.5, S * 0.2);
        g.strokeStyle = '#ff3a4a';
        g.lineWidth = 2;
        g.strokeRect(to.x - S * 0.1, to.y - S * 1.3, S * 0.2, S * 2);
        g.strokeRect(to.x - S * 0.75, to.y - S * 0.75, S * 1.5, S * 0.2);
      });
      crows(st, end + 100, to, 1100, 14);
      st.freeze(end, 200);
      flash(ctx, '#ff2a3a', end, 0.55);
      return end;
    }
    // Amaterasu: mata menyala, air mata darah, api hitam meletus.
    veil(st, t0, 2600, '#2a0414', 0.5);
    st.act(t0, 1500, (g, p, ms) => {
      const a = 1 - ease.in(clamp((p - 0.75) / 0.25));
      sharingan(g, eye.x, eye.y, S * 0.7 * ease.back(clamp(p * 4)), ms / 90, a);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = rgba('#b00014', a);
      const drip = S * 1.1 * clamp((p - 0.25) / 0.45);
      g.fillRect(eye.x - S * 0.05, eye.y + S * 0.6, S * 0.1, drip);
      g.beginPath();
      g.arc(eye.x, eye.y + S * 0.6 + drip, S * 0.11, 0, TAU);
      g.fill();
    });
    title(st, t0 + 300, 'AMATERASU', from.x, from.y + S * 0.9, S, '#ff6aa0', 0.4);
    const end = t0 + 950;
    st.freeze(end, 180);
    for (const [i, v] of [to, ...others].entries()) {
      blackFlames(st, end + i * 130, v, 1600 - i * 130);
      st.act(end + i * 130, 700, (g, ms) => burst(g, v.x, v.y, ms, { colors: ['#d0246e', '#7b2cff'], count: 24, speed: S * 1.4, life: 650, seed: 41 + i }));
    }
    crows(st, end, from, 900, 10);
    shake(ctx, 12, end);
    return end;
  },
};

// ----- Kakashi -----
/** Pusaran ruang Kamui: lengan spiral gelap yang memilin ke pusat. */
function kamui(g: G, x: number, y: number, r: number, ms: number, alpha: number) {
  if (r <= 1 || alpha <= 0.02) return;
  g.save();
  g.translate(x, y);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, r);
  grad.addColorStop(0, '#000000');
  grad.addColorStop(0.5, 'rgba(36,10,60,0.85)');
  grad.addColorStop(1, 'rgba(90,40,150,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  g.lineCap = 'round';
  for (let arm = 0; arm < 6; arm++) {
    g.strokeStyle = arm % 2 ? '#b48aff' : '#ffffff';
    g.lineWidth = Math.max(1, r * 0.05);
    g.beginPath();
    for (let i = 0; i <= 20; i++) {
      const u = i / 20, a = (arm * TAU) / 6 + u * 3.6 + ms / 110;
      g.lineTo(Math.cos(a) * r * (1 - u), Math.sin(a) * r * (1 - u));
    }
    g.stroke();
  }
  g.restore();
}

/** Petir pendek biru di sekitar tangan. */
const chidori = (g: G, x: number, y: number, S: number, ms: number, alpha: number) => {
  glow(g, x, y, S * 1.1, '#6fc8ff', 0.85 * alpha);
  glow(g, x, y, S * 0.4, '#ffffff', alpha);
  sparks(g, x, y, S * 1.1, ms, '#dff4ff', alpha, 10);
  sparks(g, x, y, S * 0.7, ms + 40, '#6fc8ff', alpha, 8);
};

const kakashi: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, t0, S } = s;
    if (tier === 2) {
      // Peniru: Sharingan menyala di atas Kakashi dan Gajah sasaran; bayangan jurusnya mengalir ke Kakashi.
      veil(st, t0, 1600, '#14040a', 0.55);
      for (const c of [from, to]) st.act(t0, 1300, (g, p, ms) => sharingan(g, c.x, Math.max(S, c.y - S * 1.1), S * 0.55 * ease.back(clamp(p * 3)), ms / 80, 1 - ease.in(clamp((p - 0.75) / 0.25))));
      for (let i = 0; i < 4; i++) st.act(t0 + 350 + i * 110, 500, (g, p) => glow(g, lerp(to.x, from.x, ease.io(p)), lerp(to.y, from.y, ease.io(p)) - Math.sin(p * Math.PI) * S * 0.8, S * 0.45, '#ff3a4a', 1 - p * 0.4));
      title(st, t0 + 80, 'COPY!', from.x, from.y + S * 0.9, S, '#ff8a9a', 0.36);
      const end = t0 + 900;
      st.act(end, 600, (g, p) => shockRing(g, from.x, from.y, p, S * 1.4, '#ff5a6a', 5));
      return end;
    }
    if (tier === 0) {
      // Raikiri: petir dihimpun di tangan lalu diterjang.
      veil(st, t0, 1500, '#020c22', 0.55);
      const charged = t0, dash = charged + 520, end = dash + 220;
      const hand = polar(from, ang, S * 0.45);
      st.act(charged, 520, (g, p, ms) => chidori(g, hand.x, hand.y, S * (0.4 + 0.45 * p), ms, clamp(p * 3)));
      st.act(dash, 420, (g, p, ms) => {
        const k = ease.in(clamp(p * 1.9)), fade = 1 - ease.in(clamp((p - 0.55) / 0.45));
        const x = lerp(hand.x, to.x, k), y = lerp(hand.y, to.y, k);
        beamLine(g, from.x, from.y, x, y, 1, ms, { layers: ['#2a7aff', '#8fd4ff', '#ffffff'], width: S * 0.3, wobble: S * 0.3, fade });
        chidori(g, x, y, S * 0.85, ms, fade);
      });
      ghost(ctx, { x: lerp(from.x, to.x, 0.5), y: lerp(from.y, to.y, 0.5), size: S }, ctx.art(ctx.me), { delay: dash + 60, ms: 260, tint: '#8fd4ff' });
      title(st, t0 + 120, 'RAIKIRI!', from.x, from.y - S, S, '#bfe6ff', 0.36);
      st.freeze(end, 150);
      st.act(end, 700, (g, p, ms) => chidori(g, to.x, to.y, S * 1.5, ms, 1 - p));
      hit(st, end, to, '#4fb0ff', '#ffffff', 1.4, 0);
      flash(ctx, '#dff4ff', end, 0.55);
      shake(ctx, 13, end);
      return end;
    }
    // Kamui: ruang di sekitar sasaran dipilin sampai lenyap.
    veil(st, t0, 2000, '#0c0418', 0.55);
    st.act(t0, 900, (g, p, ms) => sharingan(g, from.x, Math.max(S, from.y - S * 1.2), S * 0.55 * ease.back(clamp(p * 3)), ms / 70, 1 - ease.in(clamp((p - 0.7) / 0.3))));
    title(st, t0 + 100, 'KAMUI!', from.x, from.y + S * 0.9, S, '#c9a8ff', 0.36);
    const end = t0 + 950;
    st.act(t0 + 350, 1200, (g, p, ms) => {
      const open = ease.out(clamp(p / 0.45)), close = ease.in(clamp((p - 0.6) / 0.4));
      kamui(g, to.x, to.y, S * 1.35 * open * (1 - close), ms, 1);
    });
    st.freeze(end, 150);
    st.act(end + 180, 500, (g, p) => {
      glow(g, to.x, to.y, S * (1 - p), '#ffffff', 1 - p);
      shockRing(g, to.x, to.y, 1 - p, S * 1.8, '#c9a8ff', 5);
    });
    shake(ctx, 6, end);
    return end;
  },
};

// ----- Roy Mustang -----
/** Jentikan jari: kilatan kecil lalu percikan menjalar ke sasaran. */
function snap(st: Stage, at: number, from: Point, to: Point) {
  const S = from.size;
  st.act(at, 260, (g, p) => {
    const r = S * 0.7 * ease.pulse(p, 0.3, 0.5);
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 8;
      bladeLine(g, from.x - Math.cos(a) * r, from.y - Math.sin(a) * r, from.x + Math.cos(a) * r, from.y + Math.sin(a) * r, 1, 1, { color: '#ffd27a', width: S * 0.08 });
    }
  });
  st.act(at + 140, 260, (g, p, ms) => {
    // Percikan merambat berkelok di udara.
    for (let i = 0; i < 7; i++) {
      const k = clamp(p - i * 0.045);
      const wig = Math.sin(k * 22 + ms / 40) * S * 0.14 * (1 - k);
      glow(g, lerp(from.x, to.x, k) + wig, lerp(from.y, to.y, k) - wig, S * (0.22 - i * 0.022), i ? '#ff8a1a' : '#fff0b0', 1 - i * 0.12);
    }
  });
}

function fireBlast(st: Stage, at: number, c: Point, size: number) {
  const S = c.size * size;
  dome(st, at, c, S * 1.1, '#ff8a1a', '#d01a00');
  st.act(at, 1000, (g, p, ms) => flames(g, c.x, c.y + S * 0.45, ms, { colors: ['#d01a00', '#ff8a1a', '#fff0b0'], width: S * 1.1, rise: S * 1.7, size: S * 0.19, count: 30, alpha: 1 - p }));
  st.act(at, 800, (g, ms) => burst(g, c.x, c.y, ms, { colors: ['#ff8a1a', '#fff0b0'], count: 22, speed: S * 1.5, life: 700, seed: 43 }));
}

const mustang: HeroFx = {
  // Mustang melangkah sesudah apinya padam.
  moveAt: (tier) => (tier === 0 ? 1500 : tier === 1 ? 1900 : undefined),
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    const hand = polar(from, ang, S * 0.45);
    if (tier === 0) {
      // Jentikan Api: satu jentikan, api meledak di sasaran.
      veil(st, t0, 1500, '#1c0600', 0.4);
      snap(st, t0, hand, to);
      const end = t0 + 450;
      title(st, t0, 'SNAP!', from.x, from.y - S, S, '#ffd27a', 0.34);
      st.freeze(end, 110);
      fireBlast(st, end, to, 1);
      shake(ctx, 10, end);
      return end;
    }
    if (tier === 1) {
      // Dinding Api: deretan api menyala di sepanjang garis.
      veil(st, t0, 2000, '#1c0600', 0.45);
      snap(st, t0, hand, to);
      const end = t0 + 450;
      title(st, t0, 'WALL OF FIRE', from.x, from.y - S, S, '#ffb347', 0.34);
      for (let i = -1; i <= 1; i++) {
        const c = polar(to, ang, S * 1.414 * i);
        st.act(end + (i + 1) * 90, 1500, (g, p, ms) => {
          const a = 1 - ease.in(clamp((p - 0.7) / 0.3));
          for (const off of [-0.3, 0, 0.3]) flames(g, c.x + off * S, c.y + S * 0.45, ms, { colors: ['#d01a00', '#ff8a1a', '#fff0b0'], width: S * 0.5, rise: S * 2 * ease.out(clamp(p * 4)), size: S * 0.2, count: 16, seed: 47 + i + off * 10, alpha: a });
        });
      }
      st.freeze(end, 110);
      fireBlast(st, end, to, 0.9);
      shake(ctx, 11, end);
      return end;
    }
    // Api Penyucian: udara penuh percikan, dua jentikan, lalu seluruh 3×3 meledak menjadi api.
    veil(st, t0, 2800, '#140300', 0.7);
    st.act(t0, 1300, (g, p, ms) => embers(g, to.x, to.y + S, ms, { colors: ['#ff8a1a', '#fff0b0'], count: 60, width: S * 3.4, rise: S * 2.6, size: S * 0.08 * p, life: 900 }));
    title(st, t0 + 150, 'PURGING FLAME', from.x, from.y - S, S, '#ffb347', 0.42);
    snap(st, t0 + 500, hand, to);
    snap(st, t0 + 850, polar(from, ang + 1.2, S * 0.45), to);
    const end = t0 + 1300;
    st.freeze(end, 240);
    fireBlast(st, end, to, 1.9);
    for (const [i, [dx, dy]] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].entries()) fireBlast(st, end + 90 + i * 35, { x: to.x + dx * S, y: to.y + dy * S, size: S }, 0.75);
    for (const [i, v] of others.entries()) hit(st, end + 100 + i * 70, v, '#ff6a00', '#ffd23a', 1.1, 0);
    st.act(end, 700, (g, p) => shockRing(g, to.x, to.y, p, S * 3.4, '#fff0b0', 10));
    flash(ctx, '#ffd27a', end, 0.85);
    shake(ctx, 19, end);
    shake(ctx, 9, end + 450);
    return end;
  },
};

// ----- Tatsumaki -----
const PSI = '#4dffb0';
const PSI_LIGHT = '#d0ffe8';

/** Aura melayang: lidah tenaga hijau naik dari kaki, dengan cincin angkat di lantai. */
function psiAura(st: Stage, at: number, dur: number, c: Point, size = 1) {
  const S = c.size * size;
  st.act(at, dur, (g, p, ms) => {
    const a = ease.pulse(p, 0.15, 0.8);
    glow(g, c.x, c.y, S * 1.2, PSI, 0.6 * a);
    flames(g, c.x, c.y + S * 0.45, ms, { colors: ['#0a7a4a', PSI, PSI_LIGHT], width: S * 0.55, rise: S * 1.5, size: S * 0.13, count: 18, seed: 41, alpha: 0.8 * a });
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const q = (ms / 600 + i / 3) % 1;
      g.strokeStyle = rgba(PSI_LIGHT, a * (1 - q));
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(c.x, c.y + S * 0.45 - q * S, S * (0.7 - q * 0.3), S * 0.16, 0, 0, TAU);
      g.stroke();
    }
  });
}

/** Puing batu yang terangkat dan mengorbit `c`. */
function rubble(st: Stage, at: number, dur: number, c: Point, count: number, reach: number, seed: number) {
  const S = c.size;
  st.act(at, dur, (g, p, ms) => {
    const rand = rng(seed);
    const lift = ease.out(clamp(p * 1.6)), a = 1 - ease.in(clamp((p - 0.8) / 0.2));
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = a;
    for (let i = 0; i < count; i++) {
      const t = rand() * TAU + ms / (240 + rand() * 220), d = S * (0.45 + rand() * reach), r = S * (0.05 + rand() * 0.13);
      const x = c.x + Math.cos(t) * d, y = c.y + S * 0.45 + Math.sin(t) * d * 0.4 - lift * S * (0.3 + rand() * 1.7);
      poly(g, [x - r, y, x - r * 0.7, y - r * 0.6, x - r * 0.1, y - r * 0.9, x + r * 0.6, y - r * 0.55, x + r, y + r * 0.1, x + r * 0.4, y + r * 0.6, x - r * 0.4, y + r * 0.5], '#8a7a68');
    }
  });
}

/** Sulur telekinesis bergelombang dari `a` ke `b`, ujungnya melingkari sasaran. */
function tether(st: Stage, at: number, dur: number, a: Point, b: Point, phase = 0) {
  const S = a.size;
  st.act(at, dur, (g, p, ms) => {
    const reach = ease.out(clamp(p * 2.4)), al = 1 - ease.in(clamp((p - 0.7) / 0.3));
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const [w, color] of [[S * 0.2, PSI], [S * 0.07, PSI_LIGHT]] as const) {
      g.strokeStyle = rgba(color, al * (w > S * 0.1 ? 0.45 : 0.95));
      g.lineWidth = w;
      g.beginPath();
      for (let i = 0; i <= 24; i++) {
        const u = (i / 24) * reach, wave = Math.sin(u * 10 - ms / 70 + phase) * S * 0.2 * Math.sin(u * Math.PI);
        g.lineTo(a.x + dx * u - (dy / len) * wave, a.y + dy * u + (dx / len) * wave);
      }
      g.stroke();
    }
    if (reach > 0.95) {
      g.strokeStyle = rgba(PSI_LIGHT, al);
      g.lineWidth = 3;
      for (let i = 0; i < 2; i++) {
        g.beginPath();
        g.ellipse(b.x, b.y, S * 0.56, S * 0.2, ms / 160 + i * 1.6, 0, TAU);
        g.stroke();
      }
    }
  });
}

/** Jejak seretan/lemparan: pendar hijau yang meluncur dan awan debu di tempat mendarat. */
function fling(st: Stage, at: number, a: Point, b: Point) {
  const S = a.size;
  st.act(at, 620, (g, p) => {
    const k = ease.out(clamp(p * 1.7));
    for (let i = 0; i < 6; i++) {
      const u = Math.max(0, k - i * 0.09);
      glow(g, lerp(a.x, b.x, u), lerp(a.y, b.y, u), S * (0.8 - i * 0.1), PSI, (1 - p) * (1 - i * 0.14));
    }
  });
  st.act(at + 300, 520, (g, p) => smokeCloud(g, b.x, b.y + S * 0.25, p, S * 0.75, 37, '#cfe8dc'));
}

/** Benturan tenaga psikis: pendar dan gelombang bundar. */
function psiPop(st: Stage, at: number, c: Point, size = 1) {
  const S = c.size * size;
  st.act(at, 420, (g, p) => glow(g, c.x, c.y, S * (0.6 + ease.out(p) * 0.5), PSI, 0.85 * (1 - p)));
  st.act(at, 600, (g, p) => shockRing(g, c.x, c.y, p, S * 1.3, PSI_LIGHT, 5));
}

/** Pusaran telekinesis: cincin bertumpuk yang melebar ke atas. */
function vortex(st: Stage, at: number, dur: number, c: Point, width: number) {
  const S = c.size;
  st.act(at, dur, (g, p, ms) => {
    const grow = ease.out(clamp(p * 2)), a = 1 - ease.in(clamp((p - 0.82) / 0.18));
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 11; i++) {
      const u = i / 10, rx = S * (0.35 + u * width) * grow, y = c.y + S * 0.45 - u * S * 3 * grow;
      const turn = ms / 110 + i * 1.3;
      g.lineWidth = 2 + u * 3;
      g.strokeStyle = rgba(i % 2 ? PSI_LIGHT : PSI, a * (0.85 - u * 0.4));
      g.beginPath();
      g.ellipse(c.x + Math.sin(turn * 0.7) * S * 0.12 * u, y, rx, rx * 0.24, 0, turn, turn + Math.PI * 1.45);
      g.stroke();
    }
  });
}

const tatsumaki: HeroFx = {
  // Ia melayang pelan ke petak korban sesudah seluruh efek lemparannya selesai.
  moveAt: (tier) => (tier === 0 ? 1950 : undefined),
  slide: (tier) => (tier === 0 ? 420 : tier === 1 ? 460 : tier === 2 ? 540 : undefined),
  takes: (tier) => tier === 0,
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    const paths = moved(ctx);
    if (tier === 0) {
      // Lempar: korban dicengkeram, diangkat sambil berputar, lalu dibanting ke petaknya.
      const end = t0 + 1050;
      veil(st, t0, 1700, '#02170e', 0.5);
      psiAura(st, t0, 1350, from, 1.1);
      tether(st, t0 + 80, 950, from, { x: to.x, y: to.y - S * 0.9, size: S });
      rubble(st, t0 + 200, 1150, to, 12, 0.7, 53);
      title(st, t0 + 100, 'THROW!', from.x, from.y - S, S, '#a8ffd8', 0.36);
      st.act(t0 + 150, 900, (g, p, ms) => {
        // Cengkeraman menyempit mengelilingi korban yang sedang terangkat.
        const y = to.y - S * 0.9 * ease.out(clamp(p * 1.8)) * (1 - ease.in(clamp((p - 0.83) / 0.17)));
        glow(g, to.x, y, S, PSI, 0.6);
        g.globalCompositeOperation = 'lighter';
        g.lineWidth = 2.5;
        for (let i = 0; i < 3; i++) {
          g.strokeStyle = rgba(PSI_LIGHT, 0.9);
          g.beginPath();
          g.ellipse(to.x, y, S * (0.95 - p * 0.35), S * 0.22, ms / 120 + i * 1.05, 0, TAU);
          g.stroke();
        }
      });
      const victim = ctx.victims.find((v) => v.square === ctx.target);
      if (victim) {
        const el = put(ctx, 'ghost', to, 1, ctx.art(victim));
        ctx.layer.prepend(el); // di bawah kanvas, supaya cengkeramannya menutupi
        el.animate(
          [
            { transform: 'translateY(0) scale(1) rotate(0)', opacity: 1, offset: 0 },
            { transform: 'translateY(0) scale(1) rotate(0)', opacity: 1, offset: 0.15 },
            { transform: `translateY(${-S * 0.9}px) scale(1.2) rotate(200deg)`, opacity: 1, offset: 0.55 },
            { transform: `translateY(${-S * 0.95}px) scale(1.15) rotate(330deg)`, opacity: 1, offset: 0.72 },
            { transform: 'translateY(0) scale(1.3, .6) rotate(360deg)', opacity: 1, offset: 0.84 },
            { transform: 'translateY(0) scale(.2) rotate(380deg)', opacity: 0, offset: 1 },
          ],
          { duration: 1250 * SLOW, delay: t0 * SLOW, easing: 'linear', fill: 'both' },
        );
      }
      st.freeze(end, 130);
      st.act(end, 600, (g, p) => shockRing(g, to.x, to.y, p, S * 1.9, PSI_LIGHT, 9));
      st.act(end, 700, (g, p) => smokeCloud(g, to.x, to.y + S * 0.3, p, S * 1.1, 37, '#cfe8dc'));
      st.act(end, 800, (g, p, ms) => debris(g, to.x, to.y, ms, { color: '#8a7a68', size: S * 0.12, count: 16, speed: S * 2.2, life: 700 }));
      hit(st, end, to, PSI, '#e8fff4', 1.2, 90);
      shake(ctx, 14, end);
      return end;
    }
    if (tier === 1) {
      // Tarik Paksa: dua sulur menyambar musuh, mengangkat, lalu menyeretnya mendekat.
      const end = t0 + 800;
      veil(st, t0, 1800, '#02170e', 0.5);
      psiAura(st, t0, 1600, from, 1.3);
      title(st, t0 + 80, 'COME HERE!', from.x, from.y - S, S, '#a8ffd8', 0.34);
      for (const [i, [a, b]] of paths.entries()) {
        tether(st, t0 + 150 + i * 100, 850, from, a, i * 2);
        fling(st, end, a, b);
        psiPop(st, end + 420, b, 0.8);
      }
      if (!paths.length) windCone(st, end, to, ang, PSI_LIGHT, 3);
      st.act(end, 600, (g, p) => shockRing(g, from.x, from.y, 1 - ease.out(p), S * 3, PSI, 6)); // cincin mengisap ke dalam
      shake(ctx, 9, end + 420);
      return end;
    }
    // Badai Telekinesis: puing terangkat, pusaran membesar, lalu semuanya terhempas.
    const end = t0 + 1700;
    veil(st, t0, 2900, '#02170e', 0.65);
    psiAura(st, t0, 2300, from, 1.7);
    rubble(st, t0 + 150, 2100, from, 34, 2.1, 53);
    vortex(st, t0 + 500, 1700, from, 1.7);
    title(st, t0 + 200, 'PSYCHIC STORM!', st.w / 2, S * 1.1, S, PSI_LIGHT, 0.48);
    charge(st, t0 + 700, 1000, from, S * 0.36, PSI);
    st.freeze(end, 200);
    st.act(end, 900, (g, p) => glow(g, from.x, from.y, S * (1 + ease.out(p) * 2.6), PSI, 0.8 * (1 - p)));
    for (let i = 0; i < 4; i++) st.act(end + i * 110, 700, (g, p) => shockRing(g, from.x, from.y, p, S * (2 + i * 0.8), i % 2 ? PSI_LIGHT : PSI, 9));
    st.act(end, 1000, (g, p, ms) => debris(g, from.x, from.y, ms, { color: '#8a7a68', size: S * 0.14, count: 34, speed: S * 4, life: 900 }));
    for (const [a, b] of paths) fling(st, end, a, b);
    for (const [i, v] of others.entries()) psiPop(st, end + 100 + i * 60, v, 1.1);
    flash(ctx, PSI_LIGHT, end, 0.65);
    shake(ctx, 18, end);
    shake(ctx, 8, end + 420);
    return end;
  },
};

// ----- Kurapika -----
const STEEL = '#d8deee';

/** Rantai melesat dari `a` ke `b`, dengan ujung khusus. */
function chainShot(st: Stage, at: number, dur: number, a: Point, b: Point, tip: (g: G, x: number, y: number, ang: number) => void) {
  st.act(at, dur, (g, p, ms) => {
    const reach = ease.out(clamp(p * 2.6));
    const a0 = 1 - ease.in(clamp((p - 0.75) / 0.25));
    g.globalAlpha = a0;
    g.globalCompositeOperation = 'source-over';
    const wave = Math.sin(ms / 45) * a.size * 0.25 * (1 - reach);
    g.shadowColor = '#ffffff';
    g.shadowBlur = 5;
    const big = { ...a, size: a.size * 1.5 };
    g.save();
    g.translate(0, 2);
    chain(g, big, b, reach, '#2a3050', 1, wave);
    g.restore();
    chain(g, big, b, reach, STEEL, 1, wave);
    const x = lerp(a.x, b.x, reach), y = lerp(a.y, b.y, reach);
    tip(g, x, y, Math.atan2(b.y - a.y, b.x - a.x));
  });
}

/** Bola pendulum (dowsing) berujung runcing. */
const pendulum = (S: number) => (g: G, x: number, y: number, a: number) => {
  g.translate(x, y);
  g.rotate(a);
  poly(g, [S * 0.34, 0, 0, -S * 0.2, -S * 0.16, 0, 0, S * 0.2], STEEL, '#4a5470', 2);
};

/** Belati kecil berkait di ujung rantai penghakiman. */
const dagger = (S: number) => (g: G, x: number, y: number, a: number) => {
  g.translate(x, y);
  g.rotate(a);
  poly(g, [S * 0.45, 0, 0, -S * 0.13, -S * 0.12, -S * 0.26, -S * 0.1, S * 0.13, 0, S * 0.1], '#ff4a5a', '#5a0010', 2);
};

const kurapika: HeroFx = {
  // Jurus 1: Kurapika melesat bersamaan dengan sabetan pedangnya.
  moveAt: (tier) => (tier === 0 ? 230 : undefined),
  slide: (tier) => (tier === 0 ? 240 : undefined),
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, t0, S } = s;
    const hand = polar(from, s.ang, S * 0.35);
    if (tier === 0) {
      // Pedang kayu ganda: Kurapika melesat, dua bokken menyabet menyilang di sasaran.
      const end = t0 + 450;
      veil(st, t0, 1100, '#14060a', 0.35);
      title(st, t0 + 40, 'TWIN BOKKEN!', from.x, from.y - S, S, '#ffd9a0', 0.3);
      for (const [i, side] of [-1, 1].entries()) {
        const at = t0 + 260 + i * 110;
        st.act(at, 480, (g, p) => {
          // Pedang berputar dari atas ke bawah di sekitar gagangnya, meninggalkan busur tipis.
          const k = ease.out(clamp(p * 2.6)), a = 1 - ease.in(clamp((p - 0.55) / 0.45));
          const hx = to.x + side * S * 0.55, hy = to.y + S * 0.25;
          const from0 = -Math.PI / 2 + side * 0.5, turn = -side * 1.9;
          const t = from0 + turn * k, len = S * 1.15;
          g.globalCompositeOperation = 'lighter';
          g.strokeStyle = rgba('#ffe9c4', 0.8 * a * (1 - p));
          g.lineWidth = S * 0.08;
          g.beginPath();
          g.arc(hx, hy, len * 0.85, from0, t, turn < 0);
          g.stroke();
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = a;
          g.translate(hx, hy);
          g.rotate(t);
          poly(g, [S * 0.22, -S * 0.06, len * 0.9, -S * 0.055, len, 0, len * 0.9, S * 0.055, S * 0.22, S * 0.06], '#b5793c', '#4a2a10', 2);
          poly(g, [-S * 0.12, -S * 0.065, S * 0.22, -S * 0.065, S * 0.22, S * 0.065, -S * 0.12, S * 0.065], '#3a2412', '#14060a', 1.5);
        });
      }
      st.act(end, 500, (g, p) => shockRing(g, to.x, to.y, p, S * 1.2, '#ffe9c4', 5));
      st.act(end, 600, (g, ms) => burst(g, to.x, to.y, ms, { colors: ['#ffffff', '#d9a86a'], count: 16, speed: S * 1.3, life: 420, seed: 67 }));
      st.freeze(end, 90);
      shake(ctx, 9, end);
      return end;
    }
    // Mata merah menyala lebih dulu.
    veil(st, t0, 2200, '#1c0208', 0.55);
    st.act(t0, 600, (g, p) => {
      const a = ease.pulse(p, 0.3, 0.7);
      for (const m of [-1, 1]) {
        glow(g, from.x + m * S * 0.18, from.y - S * 0.12, S * 0.4, '#ff1a2a', a);
        glow(g, from.x + m * S * 0.18, from.y - S * 0.12, S * 0.1, '#ffffff', a);
      }
    });
    if (tier === 1) {
      // Penjara Rantai: dari empat arah, lalu membelit.
      for (let i = 0; i < 4; i++) {
        const origin = polar(to, (i * TAU) / 4 + TAU / 8, S * 2.2);
        chainShot(st, t0 + 300 + i * 80, 1300 - i * 80, origin, to, () => {});
      }
      chainShot(st, t0 + 300, 1300, hand, to, pendulum(S));
      const end = t0 + 800;
      // Selama rantai membentuk kurungan, potret Kurapika sendiri menghilang.
      ctx.board.querySelector<HTMLElement>(`[data-square="${ctx.me.square}"] .portrait`)?.animate(
        [{ opacity: 1, offset: 0 }, { opacity: 0, offset: 0.12 }, { opacity: 0, offset: 0.88 }, { opacity: 1, offset: 1 }],
        { duration: 1700 * SLOW, delay: (t0 + 200) * SLOW },
      );
      title(st, t0 + 150, 'CHAIN JAIL', from.x, from.y + S * 0.9, S, '#ff8a9a', 0.34);
      st.act(end, 900, (g, p) => {
        g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
        for (const [dx, dy] of [[1, 0.45], [1, -0.45], [1, 0]]) {
          const q = ease.out(clamp(p * 4));
          chain(g, { x: to.x - dx * S * 0.55, y: to.y - dy * S * 0.55, size: S }, { x: to.x + dx * S * 0.55, y: to.y + dy * S * 0.55, size: S }, q, STEEL, 1, S * 0.12);
        }
      });
      st.freeze(end, 180);
      st.act(end, 500, (g, ms) => burst(g, to.x, to.y, ms, { colors: ['#ffffff', '#aeb8d8'], count: 18, speed: S * 1.2, life: 450, seed: 61 }));
      shake(ctx, 9, end);
      return end;
    }
    // Rantai Penghakiman: belati menembus dada, hati terbelit sumpah.
    chainShot(st, t0 + 450, 1400, hand, to, dagger(S));
    const end = t0 + 830;
    title(st, t0 + 150, 'JUDGMENT CHAIN', from.x, from.y + S * 0.9, S, '#ff8a9a', 0.34);
    st.freeze(end, 220);
    st.act(end, 1300, (g, p) => {
      const q = ease.back(clamp(p * 3)), a = 1 - ease.in(clamp((p - 0.7) / 0.3));
      const y = to.y - S * 1.05, r = S * 0.45 * q;
      if (r <= 0) return;
      glow(g, to.x, y, r * 2, '#ff1a2a', 0.7 * a);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = a;
      g.fillStyle = '#c8101c';
      g.beginPath();
      g.moveTo(to.x, y + r);
      g.bezierCurveTo(to.x - r * 1.6, y - r * 0.2, to.x - r * 0.7, y - r * 1.2, to.x, y - r * 0.35);
      g.bezierCurveTo(to.x + r * 0.7, y - r * 1.2, to.x + r * 1.6, y - r * 0.2, to.x, y + r);
      g.fill();
      chain(g, { x: to.x - r * 1.4, y: y - r * 0.2, size: S }, { x: to.x + r * 1.4, y: y + r * 0.3, size: S }, clamp(p * 4), STEEL);
      chain(g, { x: to.x - r * 1.4, y: y + r * 0.4, size: S }, { x: to.x + r * 1.4, y: y - r * 0.5, size: S }, clamp(p * 3), STEEL);
    });
    flash(ctx, '#ff2a3a', end, 0.35);
    shake(ctx, 8, end);
    return end;
  },
};

// ----- Nico Robin -----
/** Lengan yang mekar dari (x, y) menuju arah `a`, dengan telapak dan jari; `bloom` 0..1 = panjangnya. */
function arm(g: G, x: number, y: number, a: number, len: number, width: number, bloom: number, curl = 0) {
  if (bloom <= 0.02) return;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const L = len * bloom;
  const stroke = (pts: [number, number][], w: number) => {
    for (const [extra, color] of [[w * 0.3, '#7a3a22'], [0, '#f4c49c']] as const) {
      g.lineWidth = w + extra;
      g.strokeStyle = color;
      g.beginPath();
      pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
      g.stroke();
    }
  };
  stroke([[0, 0], [L * 0.55, -len * 0.08 * (1 - curl)], [L, 0]], width);
  const hand = width * 1.25 * Math.min(1, bloom * 1.4);
  for (const [i, spread] of [-0.75, -0.25, 0.25, 0.75].entries()) {
    const bend = spread * (1 - curl) + curl * (i - 1.5) * 0.12;
    stroke([[L, 0], [L + Math.cos(bend) * hand * (1.3 - curl * 0.5), Math.sin(bend) * hand * 1.3], [L + Math.cos(bend + curl * 1.6) * hand * (1.9 - curl), Math.sin(bend + curl * 1.6) * hand * 1.6]], width * 0.36);
  }
  g.restore();
}

/** Kelopak sakura yang berguguran saat tubuh mekar. */
const petals = (st: Stage, at: number, c: Point, dur = 900) =>
  st.act(at, dur, (g, p, ms) => {
    const rand = rng(67);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 16; i++) {
      const a = rand() * TAU, d = c.size * (0.3 + rand() * 1.3) * ease.out(p);
      g.globalAlpha = 1 - ease.in(p);
      g.fillStyle = i % 3 ? '#ff9ac8' : '#ffd0e4';
      g.beginPath();
      g.ellipse(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d + p * c.size * 0.7, c.size * 0.1, c.size * 0.05, ms / 120 + i, 0, TAU);
      g.fill();
    }
  });

/** Kedua lengan disilangkan di dada (tanda khas Robin), dengan kilau merah muda dan kelopak. */
function crossArms(st: Stage, at: number, c: Point, dur = 650) {
  const S = c.size;
  petals(st, at, c, dur + 150);
  st.act(at, dur, (g, p) => {
    g.globalAlpha = 1;
    glow(g, c.x, c.y, S * 1.1, '#ff9ac8', ease.pulse(p, 0.25, 0.6) * 0.85);
    g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
    const bloom = ease.back(clamp(p * 3));
    arm(g, c.x - S * 0.42, c.y + S * 0.38, -0.95, S * 0.85, S * 0.12, bloom, 0.15);
    arm(g, c.x + S * 0.42, c.y + S * 0.38, Math.PI + 0.95, S * 0.85, S * 0.12, bloom, 0.15);
  });
}

/** Lengan tumbuh dari tubuh sasaran sendiri, melengkung mengunci, lalu memuntir. */
function bloomOn(st: Stage, at: number, c: Point, dur: number, count: number) {
  const S = c.size;
  petals(st, at, c, dur);
  st.act(at, dur, (g, p) => {
    g.globalAlpha = 1 - ease.in(clamp((p - 0.8) / 0.2));
    const bloom = ease.back(clamp(p * 3.2)), curl = ease.io(clamp((p - 0.3) / 0.3));
    const twist = p * 0.5 + ease.in(clamp((p - 0.7) / 0.2)) * 0.6;
    for (let i = 0; i < count; i++) arm(g, c.x, c.y, (i / count) * TAU + twist, S * 0.75, S * 0.14, bloom, curl);
  });
}

/** Telapak raksasa dilihat dari atas; `r` = jari-jari telapak. */
function giantPalm(g: G, x: number, y: number, r: number, alpha: number) {
  g.save();
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  g.lineCap = 'round';
  for (const [w, color] of [[1.12, '#7a3a22'], [1, '#f4c49c']] as const) {
    g.strokeStyle = color;
    g.fillStyle = color;
    for (const [dx, dy, ex, ey, width] of [[-0.6, -0.5, -0.95, -1.55, 0.42], [-0.2, -0.7, -0.3, -1.95, 0.46], [0.22, -0.7, 0.34, -1.92, 0.46], [0.62, -0.45, 1, -1.5, 0.4], [-0.75, 0.25, -1.6, -0.15, 0.48]]) {
      g.lineWidth = r * width * w;
      g.beginPath();
      g.moveTo(x + dx * r, y + dy * r);
      g.lineTo(x + ex * r, y + ey * r);
      g.stroke();
    }
    g.beginPath();
    g.ellipse(x, y, r * 0.92 * w, r * w, 0, 0, TAU);
    g.fill();
  }
  g.restore();
}

const robin: HeroFx = {
  // Clutch: melangkah sesudah patahan; Gigantesco Mano: sesudah telapaknya menghantam. Mil Fleur tidak bergerak.
  moveAt: (tier) => (tier === 0 ? 1450 : tier === 2 ? 2300 : undefined),
  takes: (tier) => tier === 0,
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, others, t0, S } = s;
    crossArms(st, t0, from, 600);
    if (tier === 0) {
      // Clutch: enam lengan mekar dari tubuh korban, lalu menekuknya ke belakang sampai patah.
      const end = t0 + 900;
      veil(st, t0, 1700, '#200816', 0.45);
      title(st, t0 + 80, 'SEIS FLEUR…', from.x, from.y - S, S, '#ffb0d4', 0.3);
      bloomOn(st, t0 + 250, to, 900, 6);
      title(st, end - 60, 'CLUTCH!', to.x, to.y - S, S, '#ffffff', 0.46);
      const victim = ctx.victims.find((v) => v.square === ctx.target);
      if (victim) {
        const el = put(ctx, 'ghost', to, 1, ctx.art(victim));
        ctx.layer.prepend(el); // di bawah kanvas, supaya lengannya menutupi
        el.animate(
          [
            { transform: 'skewX(0) scale(1) rotate(0)', opacity: 1, offset: 0 },
            { transform: 'skewX(0) scale(1) rotate(0)', opacity: 1, offset: 0.4 },
            { transform: 'skewX(-24deg) scale(1.05, .85) rotate(-22deg)', opacity: 1, offset: 0.72 },
            { transform: 'skewX(30deg) scale(.95, .7) rotate(38deg)', opacity: 1, offset: 0.8 },
            { transform: 'skewX(30deg) scale(.3) rotate(60deg)', opacity: 0, offset: 1 },
          ],
          { duration: 1150 * SLOW, delay: t0 * SLOW, fill: 'both' },
        );
      }
      st.freeze(end, 160);
      st.act(end, 520, (g, p) => shockRing(g, to.x, to.y, p, S * 1.5, '#ffd0e4', 6));
      petals(st, end, to, 900);
      flash(ctx, '#ffd0e4', end, 0.35);
      shake(ctx, 11, end);
      return end;
    }
    if (tier === 1) {
      // Mil Fleur: hujan kelopak, lalu menara lengan tumbuh di tiap sasaran dan mencengkeramnya.
      const end = t0 + 1250;
      veil(st, t0, 2500, '#200816', 0.55);
      title(st, t0 + 100, 'MIL FLEUR!', st.w / 2, S * 1.1, S, '#ffb0d4', 0.5);
      for (const dx of [-2.4, 0, 2.4]) petals(st, t0 + 150 + Math.abs(dx) * 60, { x: st.w / 2 + dx * S, y: st.h / 2, size: S * 2.6 }, 1700);
      const frozen = ctx.after.pieces.filter((x) => x.frozen && !ctx.before.pieces.find((o) => o.id === x.id)?.frozen).map((x) => ctx.spot(x.square)).filter((v): v is Point => !!v);
      for (const [i, v] of (frozen.length ? frozen : [to]).entries()) {
        st.act(t0 + 550 + i * 180, 1500 - i * 180, (g, p, ms) => {
          g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
          // Lima tingkat lengan bertumpuk, makin atas makin kecil, melingkupi sasaran.
          for (let k = 0; k < 5; k++) {
            const bloom = ease.back(clamp((ms - k * 110) / 300));
            const y = v.y + S * (0.45 - k * 0.24), sway = Math.sin(ms / 170 + k) * 0.12;
            for (const m of [-1, 1]) arm(g, v.x + m * S * (0.62 - k * 0.07), y, m < 0 ? -0.5 + sway : Math.PI + 0.5 - sway, S * (0.55 - k * 0.04), S * 0.1, bloom, 0.55);
          }
        });
        st.act(end + i * 90, 600, (g, p) => shockRing(g, v.x, v.y, p, S * 1.2, '#ffd0e4', 5));
      }
      st.freeze(end, 150);
      shake(ctx, 8, end);
      return end;
    }
    // Gigantesco Mano: lengan-lengan berjalin jadi satu telapak raksasa yang turun dan menghantam dari atas.
    const end = t0 + 1500;
    veil(st, t0, 2700, '#1a0612', 0.62);
    title(st, t0 + 200, 'GIGANTESCO MANO!', st.w / 2, S * 1.1, S, '#ffb0d4', 0.46);
    petals(st, t0 + 200, { x: to.x, y: to.y - S, size: S * 1.6 }, 1300);
    st.act(t0 + 350, end - t0 - 350, (g, p) => {
      // Bayangan menyempit sementara telapaknya mendekat.
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = rgba('#000000', 0.45 * p);
      g.beginPath();
      g.ellipse(to.x, to.y, S * (2 - p * 0.7), S * (2 - p * 0.7), 0, 0, TAU);
      g.fill();
    });
    st.act(t0 + 500, end - t0 - 500, (g, p) => {
      const fall = ease.in(clamp((p - 0.55) / 0.45));
      giantPalm(g, to.x, to.y + S * 0.3 - S * 1.1 * (1 - fall), S * lerp(1.7, 1.15, fall), ease.out(clamp(p * 3)) * (0.75 + 0.25 * fall));
    });
    st.act(end, 800, (g, p) => giantPalm(g, to.x, to.y + S * 0.3, S * 1.15, 1 - ease.in(clamp((p - 0.45) / 0.55))));
    st.freeze(end, 240);
    st.act(end, 700, (g, p) => shockRing(g, to.x, to.y, p, S * 3.4, '#ffe0ee', 11));
    st.act(end, 900, (g, p) => smokeCloud(g, to.x, to.y + S * 0.6, p, S * 2.2, 73, '#f4dce6'));
    petals(st, end, to, 1100);
    for (const [i, v] of others.entries()) hit(st, end + 70 + i * 60, v, '#ff7ab4', '#ffe0ee', 1.1, 0);
    for (const [, b] of moved(ctx)) st.act(end + 100, 600, (g, p) => smokeCloud(g, b.x, b.y, p, S * 0.8, 73, '#f4dce6'));
    flash(ctx, '#ffd0e4', end, 0.6);
    shake(ctx, 19, end);
    shake(ctx, 8, end + 420);
    return end;
  },
};

export const bishops = { frieren, rukia, megumin, itachi, kakashi, mustang, tatsumaki, kurapika, robin };
