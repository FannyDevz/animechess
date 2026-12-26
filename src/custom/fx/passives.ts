// Efek khas saat pasif seorang karakter bekerja (mengelak, bangkit, kebal, membalas, ...).
// Dipicu dari `procs` di state, jadi hanya pasif yang benar-benar terpicu yang tampil; pasif yang selalu aktif tidak punya momen.
import { beamLine, bladeLine, burst, clamp, cloak, droplets, ease, embers, fading, flames, glow, lerp, rgba, rng, sealCircle, shockRing, slash, smokeCloud, SLOW, vortex, waveRibbon, type Stage } from './canvas';
import { themeOf } from './defeat';
import { shed, type Shape } from './detail';
import { flash, ghost, shake, type FxContext, type Point } from './kit';
import { polar } from './queens';
import type { Piece } from '../engine';

type G = CanvasRenderingContext2D;
interface Scene { ctx: FxContext; st: Stage; at: Point; S: number; t0: number; piece?: Piece }
type Fx = (s: Scene) => void;

const TAU = Math.PI * 2;

// ----- Bahan: tiap bahan mengembalikan Fx, lalu digabung per karakter dengan `mix` -----

const mix = (...all: Fx[]): Fx => (s) => all.forEach((fx) => fx(s));
/** Menunda sebuah bahan selama `ms`. */
const later = (ms: number, fx: Fx): Fx => (s) => fx({ ...s, t0: s.t0 + ms });

const ring = (color: string, size = 1.4, width = 6): Fx => ({ st, at, S, t0 }) => st.act(t0, 620, (g, p) => shockRing(g, at.x, at.y, p, S * size, color, width));
/** Cincin yang mengecil: sesuatu diserap atau ditarik masuk. */
const absorb = (color: string, size = 2.2): Fx => ({ st, at, S, t0 }) => {
  for (let i = 0; i < 3; i++) st.act(t0 + i * 150, 620, (g, p) => shockRing(g, at.x, at.y, 1 - p, S * size, color, 5));
};
const motes = (shape: Shape, main: string, light: string, count = 16, falls = false): Fx => ({ st, at, t0 }) =>
  shed(st, t0, at, { shape, colors: [main, light], ground: main, falls }, count, 211);
const fire = (colors: string[], ms = 1300, size = 1): Fx => ({ st, at, S, t0 }) => st.act(t0, ms, (g, p, t) => {
  g.globalAlpha = ease.pulse(p, 0.2, 0.65);
  flames(g, at.x, at.y + S * 0.42, t, { colors, count: 30, width: S * size, rise: S * 1.35 * size, size: S * 0.15 });
});
const mantle = (colors: string[], ms = 1300, size = 0.62): Fx => ({ st, at, S, t0 }) => st.act(t0, ms, (g, p, t) => cloak(g, at.x, at.y, S * size, t, colors, ease.pulse(p, 0.2, 0.65)));
/** Pilar cahaya bertepi lembut, supaya potret di dalamnya tetap terlihat. */
const pillar = (color: string, width = 1): Fx => ({ st, at, S, t0 }) => st.act(t0, 1100, (g, p) => {
  const a = ease.pulse(p, 0.2, 0.6);
  g.globalCompositeOperation = 'lighter';
  const rise = ease.out(clamp(p * 3));
  g.translate(at.x, at.y + S * (0.4 - 1.1 * rise));
  g.scale(1, 1.8 * rise + 0.01);
  glow(g, 0, 0, S * 0.85 * width, color, 0.75 * a);
  glow(g, 0, 0, S * 0.4 * width, '#ffffff', 0.4 * a);
});
const seal = (color: string, size = 1): Fx => ({ st, at, S, t0 }) => st.act(t0, 1300, (g, p, t) => sealCircle(g, at.x, at.y + S * 0.3, S * size * ease.out(clamp(p * 3)), t, color, 1 - ease.in(p)));
const sparks = (colors: string[], count = 26, speed = 1.4): Fx => ({ st, at, S, t0 }) => st.act(t0, 750, fading((g, t) => burst(g, at.x, at.y, t, { colors, count, speed: S * speed, life: 700, seed: 83 })));
const cinders = (colors: string[]): Fx => ({ st, at, S, t0 }) => st.act(t0, 1300, (g, _p, t) => embers(g, at.x, at.y + S * 0.4, t, { colors, count: 26, width: S * 1.2, rise: S * 1.8, size: S * 0.05 }));
const fog = (tint: string, size = 0.9): Fx => ({ st, at, S, t0 }) => st.act(t0, 900, (g, p) => smokeCloud(g, at.x, at.y, p, S * size, 9, tint));
const spiral = (...colors: string[]): Fx => ({ st, at, S, t0 }) => st.act(t0, 1200, (g, p, t) => vortex(g, at.x, at.y + S * 0.4, p, t, S * 0.75, S * 1.6, colors));
const splash = (...colors: string[]): Fx => ({ st, at, S, t0 }) => st.act(t0, 900, (g, _p, t) => droplets(g, at.x, at.y, t, { colors, count: 22, speed: S * 3, size: S * 0.045, gravity: S * 7 }));
const cuts = (color: string, angles: number[], size = 1.9): Fx => ({ st, at, S, t0 }) =>
  angles.forEach((angle, i) => st.act(t0 + i * 90, 420, (g, p) => slash(g, at.x, at.y, p, { length: S * size, angle, color, width: S * 0.13, curve: 0.14 })));
const tint = (color: string, strength = 0.28): Fx => ({ ctx, t0 }) => flash(ctx, color, t0 * SLOW, strength);
const quake = (strength: number): Fx => ({ ctx, t0 }) => shake(ctx, strength, t0 * SLOW);

/** Bayangan potret yang melesat ke samping: mengelak dengan kecepatan. */
const dodge = (color: string, n = 2): Fx => ({ ctx, at, S, t0, piece }) => {
  if (!piece) return;
  for (let i = 0; i < n * 2; i++) ghost(ctx, at, ctx.art(piece), { delay: (t0 + i * 70) * SLOW, tint: color, ms: 520, dx: (i % 2 ? -1 : 1) * S * (0.55 + Math.floor(i / 2) * 0.35) });
};

/** Pita (ekor, ekagune, rantai) yang menjulur dari bidak ke segala arah. */
const ribbons = (color: string, core: string, angles: number[], length = 1.5, width = 0.2): Fx => ({ st, at, S, t0 }) =>
  angles.forEach((a, i) => st.act(t0 + i * 60, 1050, (g, p, t) => {
    const end = polar(at, a, S * length);
    waveRibbon(g, at.x, at.y, end.x, end.y, ease.out(clamp(p * 2.4)), ease.in(clamp((p - 0.6) / 0.4)), t, { color, core, width: S * width, amp: S * 0.13, waves: 1.6 });
  }));
const fan = (n: number, from: number, to: number) => Array.from({ length: n }, (_, i) => lerp(from, to, n === 1 ? 0.5 : i / (n - 1)));
const around = (n: number, turn = 0) => Array.from({ length: n }, (_, i) => (i / n) * TAU + turn);

/** Petir bercabang yang berganti bentuk beberapa kali di sekeliling bidak. */
const bolts = (color: string, n = 6, reach = 1.1): Fx => ({ st, at, S, t0 }) => st.act(t0, 800, (g, p, t) => {
  const rand = rng(300 + Math.floor(t / 70));
  g.globalCompositeOperation = 'lighter';
  glow(g, at.x, at.y, S * 0.9, color, 0.5 * (1 - p));
  for (const [width, c] of [[S * 0.07, color], [S * 0.025, '#ffffff']] as const) {
    const zig = width === S * 0.07 ? rand : rng(300 + Math.floor(t / 70)); // inti mengikuti jalur yang sama
    g.strokeStyle = rgba(c, 1 - ease.in(p));
    g.lineWidth = width;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + zig() * 0.8;
      g.beginPath();
      for (let k = 0; k <= 5; k++) {
        const d = S * (0.3 + (reach * k) / 5), off = (zig() - 0.5) * 0.5;
        g.lineTo(at.x + Math.cos(a + off) * d, at.y + Math.sin(a + off) * d);
      }
      g.stroke();
    }
  }
});

/** Barisan benda (pedang, tombak) yang berputar mengelilingi bidak lalu mengunci. */
const blades = (color: string, core: string, n: number): Fx => ({ st, at, S, t0 }) => st.act(t0, 1300, (g, p) => {
  const a = ease.pulse(p, 0.2, 0.75), out = ease.back(clamp(p * 2.2));
  for (const turn of around(n, p * 1.6)) {
    const near = polar(at, turn, S * 0.55 * out), far = polar(at, turn, S * 1.35 * out);
    bladeLine(g, near.x, near.y, far.x, far.y, 1, a, { color, core, width: S * 0.15 });
  }
});

/** Mata raksasa di atas bidak: Sharingan (tomoe), Rinnegan (cincin), atau mata merah polos. */
const eye = (kind: 'tomoe' | 'rings' | 'plain', iris: string, pupil = '#12040a'): Fx => ({ st, at, S, t0 }) => st.act(t0, 1500, (g, p, t) => {
  const a = ease.pulse(p, 0.15, 0.75), open = ease.out(clamp(p * 4)) * (1 - ease.in(clamp((p - 0.85) / 0.15)));
  const x = at.x, y = Math.max(S * 0.6, at.y - S * 0.95), w = S * 0.95, h = S * 0.52 * open, r = S * 0.4;
  glow(g, x, y, S * 1.3, iris, 0.6 * a);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = a;
  g.translate(x, y);
  g.beginPath();
  g.moveTo(-w, 0);
  g.quadraticCurveTo(0, -h * 2, w, 0);
  g.quadraticCurveTo(0, h * 2, -w, 0);
  g.closePath();
  g.fillStyle = '#fdf6f6';
  g.fill();
  g.strokeStyle = pupil;
  g.lineWidth = S * 0.05;
  g.stroke();
  g.clip();
  const disc = (radius: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(0, 0, radius, 0, TAU); g.fill(); };
  disc(kind === 'rings' ? w : r, iris);
  if (kind === 'rings') {
    g.lineWidth = S * 0.028;
    for (let i = 1; i <= 5; i++) { g.beginPath(); g.arc(0, 0, S * 0.15 * i, 0, TAU); g.stroke(); }
  }
  if (kind === 'tomoe') {
    g.lineWidth = S * 0.02;
    g.beginPath();
    g.arc(0, 0, r * 0.62, 0, TAU);
    g.stroke();
    g.rotate(t / 170);
    for (let i = 0; i < 3; i++) {
      g.rotate(TAU / 3);
      g.fillStyle = pupil;
      g.beginPath();
      g.arc(r * 0.62, 0, r * 0.17, 0, TAU);
      g.fill();
      g.lineWidth = r * 0.12;
      g.beginPath();
      g.arc(r * 0.45, 0, r * 0.32, -1.5, 0.1);
      g.stroke();
    }
  }
  disc(r * 0.24, pupil);
});

/** Susanoo tahap rangka: tulang rusuk, tengkorak, lengan, dan perisai cermin yang memagari bidak. */
const susanoo = (color: string, pale: string): Fx => ({ st, at, S, t0 }) => st.act(t0, 2100, (g, p, t) => {
  const rise = ease.back(clamp(p * 3)), a = ease.pulse(p, 0.12, 0.78);
  const base = at.y + S * 0.55;
  glow(g, at.x, at.y - S * 0.4, S * 1.9, color, 0.55 * a);
  g.save();
  g.globalAlpha = a;
  flames(g, at.x, base, t, { colors: [pale, color, '#7a0a10'], count: 40, width: S * 2, rise: S * 2.3, size: S * 0.15, alpha: 0.65 });
  g.restore();
  g.save();
  g.translate(at.x, base);
  g.scale(1, rise);
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const bone = (width: number, draw: (g: G) => void) => {
    for (const [k, c] of [[1.9, color], [1, pale]] as const) {
      g.strokeStyle = rgba(c, a * (k > 1 ? 0.55 : 0.95));
      g.lineWidth = S * width * k;
      g.beginPath();
      draw(g);
      g.stroke();
    }
  };
  bone(0.07, (c) => { c.moveTo(0, 0); c.lineTo(0, -S * 1.55); }); // tulang punggung
  for (let i = 0; i < 4; i++) {
    const y = -S * (0.35 + i * 0.32), w = S * (0.72 + Math.sin((i / 3) * Math.PI) * 0.2);
    for (const m of [-1, 1]) bone(0.055, (c) => { c.moveTo(0, y - S * 0.12); c.bezierCurveTo(m * w * 1.1, y - S * 0.22, m * w * 1.15, y + S * 0.24, m * S * 0.2, y + S * 0.26); });
  }
  for (const m of [-1, 1]) bone(0.08, (c) => { c.moveTo(0, -S * 1.5); c.lineTo(m * S * 0.72, -S * 1.48); c.lineTo(m * S * 1.08, -S * 0.95); c.lineTo(m * S * 0.98, -S * 0.42); }); // bahu dan lengan
  // Tengkorak bertanduk
  g.fillStyle = rgba(pale, 0.9 * a);
  g.beginPath();
  g.arc(0, -S * 1.88, S * 0.29, 0, TAU);
  g.rect(-S * 0.17, -S * 1.72, S * 0.34, S * 0.24);
  g.fill();
  for (const m of [-1, 1]) {
    g.beginPath();
    g.moveTo(m * S * 0.12, -S * 2.1);
    g.lineTo(m * S * 0.42, -S * 2.48);
    g.lineTo(m * S * 0.28, -S * 1.98);
    g.fill();
    g.fillStyle = rgba('#3a0408', a);
    g.beginPath();
    g.ellipse(m * S * 0.12, -S * 1.9, S * 0.08, S * 0.06, m * 0.4, 0, TAU);
    g.fill();
    glow(g, m * S * 0.12, -S * 1.9, S * 0.13, '#ffe08a', a);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = rgba(pale, 0.9 * a);
  }
  // Cermin Yata di tangan kiri
  g.translate(-S * 1.02, -S * 0.42);
  g.fillStyle = rgba(color, 0.6 * a);
  g.strokeStyle = rgba(pale, a);
  g.lineWidth = S * 0.045;
  for (const r of [0.46, 0.3, 0.12]) {
    g.beginPath();
    g.arc(0, 0, S * r, 0, TAU);
    g.fill();
    g.stroke();
  }
  g.restore();
});

/** Infinity: serangan melambat di lapisan-lapisan ruang yang makin rapat, dengan tanda tak hingga. */
const infinity = (color: string, pale: string): Fx => ({ st, at, S, t0 }) => st.act(t0, 1500, (g, p, t) => {
  const a = ease.pulse(p, 0.15, 0.7);
  g.globalCompositeOperation = 'lighter';
  glow(g, at.x, at.y, S * 1.3, color, 0.5 * a);
  for (let i = 0; i < 7; i++) {
    g.strokeStyle = rgba(i % 2 ? pale : color, a * (1 - i * 0.1));
    g.lineWidth = Math.max(1, S * 0.03);
    g.beginPath();
    g.arc(at.x, at.y, S * (0.55 + 0.9 * 0.72 ** (i + 2 * ease.out(p))), 0, TAU);
    g.stroke();
  }
  const cy = at.y - S * 0.95;
  for (const [w, c] of [[0.13, color], [0.045, '#ffffff']] as const) {
    g.strokeStyle = rgba(c, a);
    g.lineWidth = S * w;
    g.beginPath();
    const shown = Math.floor(60 * ease.out(clamp(p * 2.5)));
    for (let i = 0; i <= shown; i++) {
      const u = (i / 60) * TAU + t / 900, d = 1 + Math.sin(u) ** 2;
      g.lineTo(at.x + (S * 0.62 * Math.cos(u)) / d, cy + (S * 0.62 * Math.sin(u) * Math.cos(u)) / d);
    }
    g.stroke();
  }
});

/** Garis zigzag yang memancar dari kepala: firasat bahaya. */
const premonition = (color: string): Fx => ({ st, at, S, t0 }) => st.act(t0, 850, (g, p) => {
  g.strokeStyle = rgba(color, ease.pulse(p, 0.1, 0.6));
  g.lineWidth = S * 0.05;
  g.lineJoin = 'round';
  for (const a of fan(7, -Math.PI * 0.95, -Math.PI * 0.05)) {
    g.beginPath();
    for (let k = 0; k <= 4; k++) {
      const q = polar(at, a, S * (0.55 + 0.14 * k) * (0.85 + 0.25 * ease.out(p)));
      const side = (k % 2 ? 1 : -1) * S * 0.05;
      g.lineTo(q.x - Math.sin(a) * side, q.y + Math.cos(a) * side);
    }
    g.stroke();
  }
});

/** Sayap (kegelapan, malaikat) yang mengembang di kedua sisi. */
const wings = (color: string, pale: string): Fx => ({ st, at, S, t0 }) => st.act(t0, 1400, (g, p, t) => {
  const open = ease.back(clamp(p * 2.4)), a = ease.pulse(p, 0.15, 0.7);
  glow(g, at.x, at.y, S * 1.2, color, 0.6 * a);
  g.globalCompositeOperation = 'source-over';
  for (const m of [-1, 1]) for (let i = 0; i < 5; i++) {
    const ang = -0.95 + i * 0.36 + Math.sin(t / 200) * 0.05, len = S * (1.5 - i * 0.2) * open;
    g.save();
    g.translate(at.x + m * S * 0.25, at.y);
    g.scale(m, 1);
    g.rotate(ang);
    g.fillStyle = rgba(color, 0.85 * a);
    g.strokeStyle = rgba(pale, 0.8 * a);
    g.lineWidth = S * 0.025;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.5, -S * 0.2, len, 0);
    g.quadraticCurveTo(len * 0.5, S * 0.12, 0, 0);
    g.fill();
    g.stroke();
    g.restore();
  }
});

/** Retakan di udara yang memancar dari bidak. */
const cracks = (color: string, n = 7): Fx => ({ st, at, S, t0 }) => st.act(t0, 1000, (g, p) => {
  const rand = rng(47), grow = ease.out(clamp(p * 3));
  g.strokeStyle = rgba(color, 1 - ease.in(p));
  g.shadowColor = color;
  g.shadowBlur = S * 0.12;
  g.lineWidth = S * 0.045;
  for (const a of around(n, 0.2)) {
    g.beginPath();
    for (let k = 0; k <= 6; k++) {
      const q = polar(at, a + (rand() - 0.5) * 0.45, S * (0.35 + (k / 6) * 1.5 * grow));
      g.lineTo(q.x, q.y);
    }
    g.stroke();
  }
});

/** Bunga es: enam lengan kristal bercabang. */
const frost: Fx = ({ st, at, S, t0 }) => st.act(t0, 1400, (g, p) => {
  const grow = ease.out(clamp(p * 2.2)), a = ease.pulse(p, 0.1, 0.7);
  glow(g, at.x, at.y, S * 1.4, '#9fdcff', 0.6 * a);
  g.strokeStyle = rgba('#eaf8ff', a);
  g.lineWidth = S * 0.045;
  g.lineCap = 'round';
  for (const turn of around(6, Math.PI / 6)) {
    g.save();
    g.translate(at.x, at.y);
    g.rotate(turn);
    g.beginPath();
    g.moveTo(S * 0.2, 0);
    g.lineTo(S * 1.2 * grow, 0);
    for (const d of [0.55, 0.85]) for (const m of [-1, 1]) {
      g.moveTo(S * d * grow, 0);
      g.lineTo(S * (d + 0.22) * grow, m * S * 0.2 * grow);
    }
    g.stroke();
    g.restore();
  }
});

/** Gerbang emas: riak keemasan di udara dengan ujung senjata yang menyembul. */
const vault: Fx = ({ st, at, S, t0 }) => fan(5, -Math.PI, 0).forEach((a, i) => {
  const c = polar(at, a, S * 1.15), aim = polar(c, Math.atan2(at.y - c.y, at.x - c.x) + Math.PI, S * 0.6);
  st.act(t0 + i * 70, 1200, (g, p) => {
    const alpha = ease.pulse(p, 0.2, 0.7);
    bladeLine(g, c.x, c.y, lerp(c.x, aim.x, ease.out(p)), lerp(c.y, aim.y, ease.out(p)), 1, alpha, { color: '#ffd23a', width: S * 0.16 });
    for (const r of [0.34, 0.22, 0.1]) {
      g.strokeStyle = rgba(r > 0.2 ? '#ffd23a' : '#fff8d0', alpha);
      g.lineWidth = S * 0.03;
      g.beginPath();
      g.ellipse(c.x, c.y, S * r, S * r * 0.55, 0, 0, TAU);
      g.stroke();
    }
  });
});

/** Garis menuju bidak lain yang ikut terlibat (tumbal, sekutu yang dibela, penyerang yang dibalas). */
const linkTo = (pick: (s: Scene) => Piece | undefined, color: string, core = '#ffffff'): Fx => (s) => {
  const other = pick(s);
  const to = other && s.ctx.spot(other.square);
  if (!to) return;
  s.st.act(s.t0, 800, (g, p, t) => beamLine(g, s.at.x, s.at.y, to.x, to.y, ease.out(clamp(p * 2.5)), t, { layers: [color, color, core], width: s.S * 0.12 * (1 - ease.in(p)) + 1, wobble: s.S * 0.06, fade: 1 - ease.in(p) }));
  s.st.act(s.t0 + 250, 550, (g, p) => shockRing(g, to.x, to.y, p, s.S * 0.9, color, 5));
};
/** Sekutu yang hilang di aksi ini: tumbal pasif, atau teman yang dibalaskan. */
const lostAlly = ({ ctx, piece }: Scene) => ctx.before.pieces.find((p) => p.color === piece?.color && p.id !== piece?.id && !ctx.after.pieces.some((a) => a.id === p.id));
const attacker = ({ ctx }: Scene) => ctx.me;

const DARK = '#1a1020';
const X = [-0.8, 0.8];

/** Efek pasif khas tiap karakter. Subaru tidak di sini: Return by Death punya adegannya sendiri (`survived`). */
export const PASSIVE_FX: Record<string, Fx> = {
  // Pion (pasif milik wujud evolusinya)
  naruto: mix(mantle(['#ff8a1a', '#ffd23a'], 1500, 0.72), ribbons('#ff7a10', '#ffe066', fan(9, -Math.PI, 0), 1.5, 0.2), ring('#ffb347')),
  tanjiro: mix(tint('#0a2a4a', 0.4), dodge('#3ac0ff', 1), spiral('#3ac0ff', '#ffffff'), cuts('#8fe0ff', [0.4])),
  deku: mix(premonition('#40ffa0'), later(180, mix(bolts('#40e890', 7), dodge('#40e890')))),
  anya: mix(premonition('#ff9ac8'), motes('star', '#ff9ac8', '#ffe066', 12), later(200, dodge('#ff9ac8', 1))),
  gon: mix(pillar('#d8a020'), fire([DARK, '#6a5a10', '#ffd23a'], 1500, 1.1), later(500, fog('#c8c0a0'))),
  yuji: mix(ring('#ff4a6a', 1.7, 9), cracks('#ff3a5a', 6), fog('#3a2030'), quake(4)),
  asta: mix(motes('feather', DARK, '#c02030', 18, true), cuts('#c02030', [-0.9], 2.6), absorb('#5a1020', 1.6)),
  denji: mix(blades('#ff8a2a', '#ffffff', 10), splash('#c01020', '#ff4a3a'), later(300, pillar('#ff6a1a')), quake(5)),
  natsu: mix(fire(['#ffe066', '#ff8a1a', '#e02a10'], 1600, 1.4), linkTo(attacker, '#ff6a1a', '#ffe066'), ring('#ff8a1a', 1.7)),
  zenitsu: mix(bolts('#ffd820', 8, 1.3), dodge('#ffd820', 3), ring('#fff3a0')),
  lee: mix(fog('#d8f0d0'), cinders(['#4ac050', '#d0ffb0']), later(200, motes('leaf', '#4ac050', '#d0ffb0', 14, true))),
  gohan: mix(mantle(['#ffffff', '#ffe066'], 1500, 0.7), bolts('#fff3b0', 5), pillar('#ffe9a0')),
  kirito: mix(pillar('#8ae8ff', 0.9), motes('tile', '#8ae8ff', '#ffffff', 22), later(250, cuts('#8ae8ff', X))),
  nezuko: mix(fire(['#ffe0ec', '#ff6aa8', '#c01860'], 1400, 1.1), motes('petal', '#ff8ab0', '#ffe0ec', 14, true)),
  sakura: mix(seal('#ff8ac0', 0.95), ribbons('#a060ff', '#ffd0f0', around(4, Math.PI / 4), 1.1, 0.12), pillar('#8affc0', 0.8), motes('petal', '#ffa0c0', '#ffffff', 12, true)),
  rem: mix(later(150, mantle(['#ff7ad0', '#8ab8ff'], 1300)), motes('shard', '#8ab8ff', '#ffffff', 16), premonition('#ffb0e8')),
  yor: mix(dodge('#b0102a', 1), cuts('#ff5a78', [-0.4, 0.5]), motes('petal', '#b0102a', '#ff8a9a', 16, true)),
  bakugo: mix(sparks(['#ff8a1a', '#fff0a0'], 40, 1.8), fog('#ffd0a0'), later(160, ring('#ff8a1a', 1.8, 9)), quake(5)),
  todoroki: mix(({ st, at, S, t0 }) => st.act(t0, 1400, (g, p, t) => {
    g.globalAlpha = ease.pulse(p, 0.2, 0.7);
    flames(g, at.x + S * 0.35, at.y + S * 0.4, t, { colors: ['#ffe066', '#ff6a1a', '#d02010'], count: 22, width: S * 0.6, rise: S * 1.3, size: S * 0.14 });
    flames(g, at.x - S * 0.35, at.y + S * 0.4, t, { colors: ['#ffffff', '#a0e8ff', '#3a9ae0'], count: 22, width: S * 0.6, rise: S * 1.3, size: S * 0.14 });
  }), motes('shard', '#a0e8ff', '#ffffff', 10)),
  mob: mix(({ st, at, S, t0 }) => ['#ff5a8a', '#ffd23a', '#50e0a0', '#5aa0ff', '#b080ff'].forEach((c, i) => st.act(t0 + i * 90, 900, (g, p) => shockRing(g, at.x, at.y, p, S * (1 + i * 0.25), c, 6))), spiral('#b080ff', '#50e0ff', '#ff8ad0'), quake(4)),
  mash: mix(ring('#ffe0a0', 1.3, 10), later(150, ring('#ffffff', 1.8, 6)), motes('shard', '#d8b080', '#fff0d0', 12, true), quake(6)),
  kaneki: mix(ribbons('#d01830', '#ff8090', fan(4, -Math.PI * 0.95, -Math.PI * 0.05), 1.8, 0.34), eye('plain', '#d01830'), motes('butterfly', '#d01830', '#f0f0f0', 8)),
  // Reiatsu hitam yang meledak setelah kawannya gugur.
  ichigo: mix(mantle([DARK, '#c01020', '#ff5a4a'], 1500, 0.72), cuts('#ff3a3a', [-0.8], 2.6), ring('#c01020')),
  hinata: mix(eye('plain', '#d8ccff', '#a898e0'), bolts('#a8c8ff', 5, 0.9), ring('#c8b8ff')),
  inosuke: mix(cuts('#8ad0ff', [-0.6, -0.3, 0.4, 0.7], 2.1), fog('#c8d8e8'), motes('shard', '#6a9ac0', '#ffffff', 12, true)),
  chopper: mix(motes('petal', '#ff9ac8', '#ffffff', 22, true), ring('#ff9ac8'), later(200, spiral('#ffb0d8', '#ffffff'))),

  // Kuda
  levi: mix(cuts('#bfe8d0', [-0.6, 0.6, 0], 2.2), dodge('#bfe8d0', 1), spiral('#d8f4e4', '#ffffff')),
  killua: mix(bolts('#70c0ff', 8, 1.2), dodge('#70c0ff', 3)),
  zoro: mix(cuts('#30e070', [-0.7, 0, 0.7], 2.4), motes('leaf', '#4ade80', '#eafff0', 10, true)),
  mikasa: mix(ribbons('#c01830', '#ff8090', [-2.6, -0.5], 1.3, 0.24), linkTo(attacker, '#e8e0d8', '#ff5a6a'), later(200, cuts('#ff5a6a', X))),
  yoruichi: mix(fog('#c8b0f0'), later(120, mix(eye('plain', '#ffd23a'), dodge('#b070ff', 1))), bolts('#b070ff', 5, 0.9)),
  toji: mix(ribbons('#5a6278', '#d0d8e8', around(5, 0.3), 1.5, 0.14), cuts('#d0d8e8', [0.5], 2.4), absorb('#8a94aa', 1.4)),
  hisoka: mix(motes('card', '#ffffff', '#ff3a8a', 20), ({ ctx, st, S, t0, piece }) => {
    // Tukar tempat: karet permen karet menghubungkan kedua petak.
    const was = piece && ctx.before.pieces.find((p) => p.id === piece.id);
    const a = was && ctx.spot(was.square), b = piece && ctx.spot(piece.square);
    if (a && b && was.square !== piece.square) st.act(t0, 1000, (g, p, t) => waveRibbon(g, a.x, a.y, b.x, b.y, ease.out(clamp(p * 2)), ease.in(clamp((p - 0.5) * 2)), t, { color: '#ff6ab4', core: '#ffd0e8', width: S * 0.24, amp: S * 0.12, waves: 2 }));
  }, ring('#ff6ab4')),
  shinobu: mix(motes('butterfly', '#c58bff', '#a0ffe0', 20), linkTo(attacker, '#a050ff', '#d0a0ff'), fog('#c0a0f0')),

  // Gajah
  gojo: mix(infinity('#8a5aff', '#a0e8ff'), later(500, ring('#a0e8ff', 1.8))),
  rukia: mix(frost, motes('shard', '#d0f0ff', '#ffffff', 14, true), tint('#d0f0ff')),
  itachi: mix(tint('#3a0408', 0.45), susanoo('#ff4a1a', '#ffd0a0'), motes('feather', DARK, '#d02030', 16, true), later(250, ring('#ff7a3a', 2.1, 8)), quake(5)),
  kakashi: mix(eye('tomoe', '#d8142a'), later(200, mix(dodge('#9ad8ff', 2), bolts('#9ad8ff', 5, 0.9)))),
  mustang: mix(fire(['#fff0b0', '#ff8a1a', '#d01a00'], 1100), absorb('#ff8a1a', 1.7), seal('#ff5a10', 0.9)),
  kurapika: mix(eye('plain', '#ff1a30'), ribbons('#e0b020', '#fff4c0', around(5, -0.3), 1.4, 0.1)),
  robin: mix(motes('petal', '#ff9ac4', '#ffe0ee', 24, true), spiral('#c060c0', '#ffc0e8'), ring('#ff9ac4')),

  // Benteng
  goku: mix(mantle(['#e8f4ff', '#a0c8ff'], 1400, 0.7), dodge('#e8f4ff', 3), cinders(['#ffffff', '#a0c8ff'])),
  eren: mix(bolts('#ffd23a', 6, 1.4), fog('#fff0d8', 1.1), pillar('#ffb02a', 0.9), quake(5)),
  vegeta: mix(mantle(['#7a3dff', '#c58bff'], 1400, 0.7), bolts('#8fb8ff', 5), pillar('#a070ff')),
  whitebeard: mix(cracks('#e8f6ff', 9), later(120, ring('#7fb6ff', 2.2, 10)), quake(8)),
  kenpachi: mix(pillar('#ffd820', 1.3), mantle(['#ffd820', '#fff4a0'], 1400, 0.75), cuts('#ffe066', [0.7], 2.6), quake(5)),
  escanor: mix(({ st, at, S, t0 }) => st.act(t0, 1500, (g, p) => {
    // Matahari kecil terbit di atas bidak.
    const y = Math.max(S * 0.6, at.y - S * lerp(0.4, 1.15, ease.out(p))), a = ease.pulse(p, 0.2, 0.7);
    glow(g, at.x, y, S * 1.6, '#ff8a00', a);
    glow(g, at.x, y, S * 0.75, '#fff0b8', a);
  }), cinders(['#ffb020', '#fff0b8']), ring('#ffb020', 1.8, 8)),
  // Tidak bergeser sedikit pun: hanya tanah di sekelilingnya yang retak.
  saitama: mix(cracks('#ffe066', 8), ring('#ffffff', 1.5, 9), fog('#f0e8d0'), quake(6)),

  // Ratu
  sasuke: mix(eye('tomoe', '#d8142a'), later(200, mix(bolts('#8a6aff', 7), dodge('#8a6aff', 2)))),
  sukuna: mix(cuts('#ff3a4a', [-0.9, -0.3, 0.3, 0.9], 2.3), seal('#a0001a', 1.1), cinders(['#ff3a4a', '#ffd0d4'])),
  madara: mix(eye('rings', '#b8a0e8'), absorb('#b8a0e8', 2.6), later(450, ring('#4a8cff', 1.6))),
  meliodas: mix(wings('#2a0a48', '#a040ff'), fire(['#c080ff', '#5a10a0', DARK], 1300), later(150, ring('#a040ff'))),
  anos: mix(seal('#c060ff', 1.3), later(150, mix(pillar('#c060ff', 1.1), motes('rune', '#c060ff', '#ffd0ff', 18))), cracks('#ffd0ff', 6)),
  makima: mix(eye('rings', '#ffb03a', '#a03a10'), linkTo(lostAlly, '#c01030', '#ffc0cc'), ribbons('#8a1028', '#ffc0cc', fan(5, -Math.PI, 0), 1.3, 0.1)),
  erza: mix(blades('#ff9ac0', '#ffffff', 8), seal('#ffd0e0', 1), pillar('#ffd0e0', 0.8)),
  gilgamesh: mix(vault, motes('glint', '#ffd23a', '#fff8d0', 14), ring('#ffd23a')),

  // Raja
  lelouch: mix(({ st, at, S, t0 }) => st.act(t0, 1500, (g, p) => {
    // Lambang Geass: burung bersayap lengkung.
    const a = ease.pulse(p, 0.15, 0.7), k = S * (0.5 + 0.35 * ease.out(p)), y = Math.max(S * 0.6, at.y - S * 0.9);
    glow(g, at.x, y, S * 1.2, '#ff2a5a', 0.7 * a);
    for (const [w, c] of [[0.17, '#ff2a5a'], [0.06, '#ffe0e8']] as const) {
      g.strokeStyle = rgba(c, a);
      g.lineWidth = S * w;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(at.x - k, y - k * 0.55);
      g.quadraticCurveTo(at.x - k * 0.75, y + k * 0.35, at.x, y + k * 0.5);
      g.quadraticCurveTo(at.x + k * 0.75, y + k * 0.35, at.x + k, y - k * 0.55);
      g.moveTo(at.x, y + k * 0.5);
      g.lineTo(at.x, y - k * 0.2);
      g.stroke();
    }
  }), motes('feather', '#3a1030', '#ff4a6a', 12, true)),
  edward: mix(seal('#7ff0ff', 1.3), bolts('#7ff0ff', 6), linkTo(lostAlly, '#7ff0ff'), pillar('#ffd86b', 0.8)),
  yumeko: mix(motes('card', '#ffffff', '#ff3a5a', 22, true), eye('plain', '#ff1a30'), ring('#ff3a5a')),
  aizen: mix(cracks('#d8d0ff', 10), later(200, motes('shard', '#b0a0ff', '#ffffff', 22, true)), dodge('#b0a0ff', 1), linkTo(lostAlly, '#8a70ff')),
  dio: mix(fire(['#ffd23a', '#8a30c0', DARK], 1300), motes('tick', '#ffd23a', '#fff4c0', 14), wings(DARK, '#b050ff')),
  rimuru: mix(absorb('#6ad8ff', 1.8), motes('rune', '#6ad8ff', '#e0f8ff', 12), splash('#6ad8ff', '#e0f8ff'), seal('#1a90d0', 1.1)),
};

/** Memutar efek pasif `hero` di petak `square`; yang tidak punya adegan sendiri (kebal karena aura sekutu) memakai warna temanya. */
export function passiveFx(ctx: FxContext, hero: string, square: string, t0: number) {
  const at = ctx.spot(square);
  if (!at) return;
  const piece = [...ctx.after.pieces, ...ctx.before.pieces].find((p) => p.hero === hero && p.square === square) ?? ctx.before.pieces.find((p) => p.hero === hero);
  const theme = themeOf(hero);
  const fx = PASSIVE_FX[hero] ?? (theme ? mix(ring(theme.ground), motes(theme.shape, ...theme.colors, 12, theme.falls)) : ring('#ffffff'));
  fx({ ctx, st: ctx.stage(), at, S: at.size, t0, piece });
}
