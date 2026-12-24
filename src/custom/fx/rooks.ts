// Efek jurus Benteng: Goku, Eren, Vegeta, All Might, Whitebeard, Kenpachi, Escanor, Reiner, Guy.
// Saitama ada di heroes.ts. Semuanya abstrak dan digambar prosedural di kanvas.
import type { HeroFx } from './heroes';
import {
  beamLine, bladeLine, burst, clamp, debris, ease, embers, flames, glow, lerp, lightPillar, rgba,
  rng, shockRing, smokeCloud, spiralOrb, vortex, waveRibbon, type Stage,
} from './canvas';
import { flash, shake, type FxContext, type Point } from './kit';
import { fist, hit, polar, scene, starburst, title, veil } from './queens';

const TAU = Math.PI * 2;
type G = CanvasRenderingContext2D;

// ----- Bahan bersama -----

/** Kobaran setinggi kira-kira satu setengah petak dari kaki sosok. */
const fire = (g: G, x: number, y: number, S: number, ms: number, colors: string[], alpha: number) =>
  flames(g, x, y, ms, { colors, width: S * 0.9, rise: S * 1.5, size: S * 0.15, count: 28, alpha: clamp(alpha) });

/** Bola energi yang membesar (dan bergetar) sebelum dilepas. */
export function charge(st: Stage, at: number, dur: number, p0: Point, r: number, color: string, core = '#ffffff') {
  st.act(at, dur, (g, p, ms) => {
    const k = ease.out(p);
    glow(g, p0.x, p0.y, r * 3 * k, color, 0.6);
    spiralOrb(g, p0.x + Math.sin(ms / 17) * r * 0.06, p0.y, r * k, ms * 2, { color, core, arms: 4, twist: 4, spin: 3 });
    for (let i = 0; i < 14; i++) {
      const t = (i / 14) * TAU + i, q = (ms / 320 + i * 0.137) % 1;
      const d = r * (4 - 3 * q);
      bladeLine(g, p0.x + Math.cos(t) * (d + r), p0.y + Math.sin(t) * (d + r), p0.x + Math.cos(t) * d, p0.y + Math.sin(t) * d, 1, q, { color, width: r * 0.22 });
    }
  });
}

/** Sinar tebal dari `a` menembus ke `b` dengan bola di kepalanya. */
export function beamShot(st: Stage, at: number, dur: number, a: Point, b: Point, width: number, layers: [string, string, string]) {
  st.act(at, dur, (g, p, ms) => {
    const reach = ease.out(clamp(p * 3));
    if (reach <= 0) return;
    const fade = 1 - ease.in(clamp((p - 0.55) / 0.45));
    const x = lerp(a.x, b.x, reach), y = lerp(a.y, b.y, reach);
    beamLine(g, a.x, a.y, x, y, 1, ms, { layers, width: width * fade + 1, wobble: width * 0.08, fade });
    glow(g, a.x, a.y, width * 1.4 * fade, layers[1], fade);
    spiralOrb(g, x, y, width * 0.75 * fade, ms * 3, { color: layers[1], core: '#ffffff', arms: 3, twist: 3, spin: 4 });
  });
}

/** Bola raksasa yang meledak menjadi kubah cahaya. */
export function dome(st: Stage, at: number, to: Point, r: number, color: string, rim: string) {
  st.act(at, 900, (g, p) => {
    const radius = Math.max(0, r * ease.back(clamp(p * 2.2)));
    const fade = 1 - ease.in(clamp((p - 0.45) / 0.55));
    glow(g, to.x, to.y, radius * 1.7, color, 0.8 * fade);
    const grad = g.createRadialGradient(to.x, to.y, 0, to.x, to.y, radius || 1);
    grad.addColorStop(0, rgba('#ffffff', fade));
    grad.addColorStop(0.55, rgba(color, 0.85 * fade));
    grad.addColorStop(0.9, rgba(rim, 0.8 * fade));
    grad.addColorStop(1, rgba(rim, 0));
    g.fillStyle = grad;
    g.beginPath();
    g.arc(to.x, to.y, radius, 0, TAU);
    g.fill();
  });
}

/** Petir bergerigi dari langit ke satu titik. */
export function strike(st: Stage, at: number, to: Point, color: string) {
  const S = to.size;
  st.act(at, 420, (g, p, ms) => {
    const rand = rng(41 + Math.floor(ms / 50) * 17);
    const fade = 1 - ease.in(p);
    g.globalCompositeOperation = 'lighter';
    g.lineJoin = 'miter';
    for (const [w, c] of [[S * 0.34, rgba(color, 0.5 * fade)], [S * 0.12, rgba('#ffffff', fade)]] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(to.x, 0);
      for (let i = 1; i < 7; i++) g.lineTo(to.x + (rand() - 0.5) * S * 0.9, (to.y * i) / 7);
      g.lineTo(to.x, to.y);
      g.stroke();
    }
    glow(g, to.x, to.y, S * 1.8 * fade, color, fade);
  });
}

/** Debu yang mengepul di sepanjang lintasan lari. */
function dustTrail(st: Stage, at: number, from: Point, to: Point, count = 5) {
  for (let i = 0; i < count; i++) {
    const k = (i + 0.5) / count;
    st.act(at + i * 45, 560, (g, p) => smokeCloud(g, lerp(from.x, to.x, k), lerp(from.y, to.y, k) + from.size * 0.3, p, from.size * 0.55, i + 7, '#d8c8ae'));
  }
}

/** Sekutu yang baru mendapat Perisai dari jurus ini. */
export const newShields = (ctx: FxContext) =>
  ctx.after.pieces.filter((x) => x.color === ctx.me.color && x.shielded && !ctx.before.pieces.find((o) => o.id === x.id)?.shielded).map((x) => ctx.spot(x.square)).filter((v): v is Point => !!v);

/** Kepalan yang melesat lurus dengan ekor tekanan udara. */
function punch(st: Stage, at: number, dur: number, from: Point, to: Point, r: number, color: string) {
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  st.act(at, dur, (g, p) => {
    const k = ease.in(clamp(p * 1.6));
    const x = lerp(from.x, to.x, k), y = lerp(from.y, to.y, k);
    const fade = 1 - ease.in(clamp((p - 0.65) / 0.35));
    bladeLine(g, lerp(from.x, x, 0.3), lerp(from.y, y, 0.3), x, y, 1, fade * 0.9, { color, width: r * 1.5 });
    g.globalAlpha = fade;
    fist(g, x, y, r, a);
  });
}

/** Cincin angin lonjong yang tegak lurus arah pukulan. */
export function windCone(st: Stage, at: number, from: Point, ang: number, color: string, count = 4) {
  const S = from.size;
  for (let i = 0; i < count; i++) {
    st.act(at + i * 60, 420, (g, p) => {
      const c = polar(from, ang, S * (0.5 + i * 0.9 + p * 0.8));
      g.translate(c.x, c.y);
      g.rotate(ang);
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = rgba(color, 1 - p);
      g.lineWidth = 6 * (1 - p) + 1;
      g.beginPath();
      g.ellipse(0, 0, S * 0.25, S * (0.4 + i * 0.3) * ease.out(p), 0, 0, TAU);
      g.stroke();
    });
  }
}

/** Jejak tebasan berbentuk bulan sabit, mengikuti ujung bilah dari sudut `a0` ke `a1` mengelilingi `c`. */
export function swingArc(st: Stage, at: number, swing: number, c: Point, radius: number, a0: number, a1: number, color: string) {
  const ccw = a1 < a0;
  st.act(at, swing + 420, (g, p, ms) => {
    const head = lerp(a0, a1, ease.in(clamp(ms / swing)));
    const fade = 1 - ease.in(clamp((ms - swing) / 420));
    if (Math.abs(head - a0) < 0.02) return;
    g.globalCompositeOperation = 'source-over';
    for (const [inner, fill, alpha] of [[0.58, color, 0.5], [0.8, color, 0.85], [0.93, '#ffffff', 0.95]] as const) {
      g.fillStyle = rgba(fill, alpha * fade);
      g.beginPath();
      g.arc(c.x, c.y, radius * 1.04, a0, head, ccw);
      g.arc(c.x, c.y, radius * inner, head, a0, !ccw);
      g.closePath();
      g.fill();
    }
  });
}

/** Anggota tubuh bergaris tepi: polyline tebal dengan ujung bulat. */
function limb(g: G, pts: number[], width: number, color: string, line = '#2a0e08') {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [w, c] of [[width + 0.07, line], [width, color]] as const) {
    g.lineWidth = w;
    g.strokeStyle = c;
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.stroke();
  }
}

/**
 * Titan Berzirah dari samping (rancangan sendiri), pose menyeruduk: badan condong, bahu depan maju, kaki berlari.
 * (x, y) = titik pijak, `side` = arah lari, `stride` = fase langkah.
 */
function runner(g: G, x: number, y: number, S: number, side: number, stride: number, alpha: number) {
  if (alpha <= 0.02 || S <= 1) return;
  g.save();
  g.translate(x, y - Math.abs(Math.cos(stride)) * S * 0.1);
  g.scale(side * S, S);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  const SKIN = '#b9624a', DARK = '#8e4232';
  const plate = (pts: number[], fill: string = ARMOR) => {
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = ARMOR_EDGE;
    g.lineWidth = 0.035;
    g.stroke();
  };
  const leg = (phase: number, skin: string) => {
    const sw = Math.sin(phase), lift = Math.max(0, Math.cos(phase));
    const knee = [-0.15 + sw * 0.55, -0.6 - lift * 0.18], foot = [-0.3 + sw * 0.85, -lift * 0.42];
    limb(g, [-0.15, -1.1, knee[0], knee[1], foot[0], foot[1]], 0.3, skin);
    limb(g, [knee[0], knee[1], lerp(knee[0], foot[0], 0.7), lerp(knee[1], foot[1], 0.7)], 0.2, ARMOR, ARMOR_EDGE);
    limb(g, [foot[0], foot[1], foot[0] + 0.2, foot[1]], 0.14, ARMOR, ARMOR_EDGE);
  };
  g.shadowColor = '#ffd27a';
  g.shadowBlur = S * 0.25;
  leg(stride + Math.PI, DARK);
  g.shadowBlur = 0;
  // Lengan belakang berayun.
  const swing = Math.sin(stride) * 0.3;
  limb(g, [0.15, -1.7, -0.4 - swing, -1.4, -0.55 - swing, -1.0], 0.24, DARK);
  // Badan condong ke depan.
  plate([-0.45, -1.2, -0.3, -1.75, 0.15, -2.05, 0.65, -1.9, 0.6, -1.45, 0.2, -1.05, -0.2, -0.95], SKIN);
  plate([0.12, -1.9, 0.62, -1.82, 0.55, -1.48, 0.18, -1.38]); // dada
  plate([-0.28, -1.3, 0.1, -1.36, 0.08, -1.1, -0.22, -1.04]); // perut
  plate([-0.4, -1.45, -0.28, -1.78, 0.05, -1.95, -0.05, -1.62]); // punggung
  leg(stride, SKIN);
  // Kepala menunduk di balik bahu.
  plate([0.52, -2.2, 0.82, -2.34, 1.08, -2.14, 1.1, -1.9, 0.9, -1.78, 0.6, -1.9], SKIN);
  plate([0.5, -2.22, 0.82, -2.38, 1.1, -2.16, 0.92, -2.12, 0.86, -1.96, 0.7, -2.08]); // helm
  g.fillStyle = '#fff3a0';
  g.fillRect(0.9, -2.07, 0.12, 0.05);
  // Lengan depan melipat, pelindung bahu besar memimpin serudukan.
  limb(g, [0.35, -1.6, 0.62, -1.18, 1.02, -1.32], 0.27, SKIN);
  limb(g, [0.7, -1.2, 0.98, -1.3], 0.2, ARMOR, ARMOR_EDGE);
  g.shadowColor = '#fff0c8';
  g.shadowBlur = S * 0.25;
  plate([0.05, -1.98, 0.55, -2.02, 0.95, -1.72, 0.9, -1.4, 0.55, -1.38, 0.18, -1.6]);
  g.shadowBlur = 0;
  g.strokeStyle = ARMOR_EDGE;
  for (const k of [0, 0.2]) {
    g.beginPath();
    g.moveTo(0.3 + k, -1.9);
    g.quadraticCurveTo(0.6 + k, -1.75, 0.66 + k, -1.45);
    g.stroke();
  }
  g.restore();
}

// ----- Goku -----
const goku: HeroFx = {
  moveAt: (tier) => (tier === 0 ? 1450 : undefined), // Ki Blast: ledakannya habis dulu, baru melangkah
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    const hand = polar(from, ang, S * 0.45);
    if (tier === 0) {
      // Bola ki dikumpulkan di tangan, lalu dilempar sebagai proyektil yang meledak di sasaran.
      charge(st, t0, 350, hand, S * 0.22, '#57c8ff');
      const release = t0 + 350, end = release + 400;
      st.act(release, end - release, (g, p, ms) => {
        const k = ease.in(p) * 0.6 + p * 0.4;
        const x = lerp(hand.x, to.x, k), y = lerp(hand.y, to.y, k);
        const back = Math.max(0, k - 0.3);
        beamLine(g, lerp(hand.x, to.x, back), lerp(hand.y, to.y, back), x, y, 1, ms, { layers: ['#1d6dff', '#57c8ff', '#ffffff'], width: S * 0.2, wobble: S * 0.03 });
        glow(g, x, y, S * 0.75, '#57c8ff', 0.85);
        spiralOrb(g, x, y, S * 0.3, ms * 3, { color: '#57c8ff', core: '#ffffff', arms: 4, twist: 4, spin: 4 });
      });
      windCone(st, release, hand, ang, '#8fdcff', 2);
      hit(st, end, to, '#57c8ff', '#dff4ff', 1.1, 60);
      title(st, t0, 'KI BLAST!', from.x, from.y - S * 0.9, S, '#8fdcff', 0.28);
      shake(ctx, 8, end);
      return end;
    }
    if (tier === 1) {
      veil(st, t0, 2200, '#020a20', 0.55);
      const back = polar(from, ang, -S * 0.45);
      charge(st, t0, 1100, back, S * 0.45, '#3aa8ff');
      ['KA…', 'ME…', 'HA…', 'ME…'].forEach((w, i) => title(st, t0 + i * 240, w, from.x + (i - 1.5) * S * 0.7, from.y - S * 1.1, S, '#bfe9ff', 0.3));
      const release = t0 + 1100;
      beamShot(st, release, 900, hand, polar(to, ang, S * 4), S * 1.1, ['#0a54e8', '#57c8ff', '#ffffff']);
      const end = release + 120;
      title(st, release, 'HAAA!!', from.x, from.y - S * 1.3, S, '#ffffff', 0.48);
      hit(st, end, to, '#3aa8ff', '#dff4ff', 1.8, 130);
      for (const v of others) hit(st, end + 60, v, '#3aa8ff', '#dff4ff', 1, 0);
      flash(ctx, '#cfefff', release, 0.55);
      shake(ctx, 13, end);
      return end;
    }
    // Genki Dama: tenaga dari seluruh papan terkumpul di atas, lalu jatuh.
    veil(st, t0, 3200, '#020a20', 0.68);
    const sky = { x: clamp(to.x, S * 1.6, st.w - S * 1.6), y: Math.max(S * 1.6, to.y - S * 3), size: S };
    st.act(t0, 1500, (g, p, ms) => {
      const rand = rng(61);
      for (let i = 0; i < 46; i++) {
        const sx = rand() * st.w, sy = rand() * st.h, q = (ms / 700 + rand()) % 1;
        glow(g, lerp(sx, sky.x, ease.in(q)), lerp(sy, sky.y, ease.in(q)), S * 0.16 * (1 - q * 0.5), '#9fe4ff', ease.pulse(p, 0.1, 0.85));
      }
    });
    st.act(t0 + 200, 1800, (g, p, ms) => {
      const grow = ease.out(clamp(p * 1.4));
      const fall = ease.in(clamp((p - 0.72) / 0.28));
      const x = lerp(sky.x, to.x, fall), y = lerp(sky.y, to.y, fall);
      glow(g, x, y, S * 3 * grow, '#57c8ff', 0.6);
      spiralOrb(g, x, y, S * 1.5 * grow, ms, { color: '#57c8ff', core: '#ffffff', arms: 6, twist: 5, spin: 2 });
    });
    title(st, t0 + 200, 'GENKI DAMA!', from.x, from.y - S * 1.1, S, '#bfe9ff', 0.4);
    const end = t0 + 2000;
    st.freeze(end, 180);
    dome(st, end, to, S * 2.3, '#57c8ff', '#1d4dff');
    hit(st, end, to, '#57c8ff', '#dff4ff', 2, 0);
    for (const [i, v] of others.entries()) hit(st, end + 80 + i * 70, v, '#57c8ff', '#dff4ff', 1, 0);
    st.act(end, 1100, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.4, size: S * 0.1, count: 24, life: 1000, color: '#6b584a' }));
    flash(ctx, '#e8f8ff', end, 0.85);
    shake(ctx, 18, end);
    shake(ctx, 8, end + 420);
    return end;
  },
};

// ----- Eren -----
/** Titan setinggi tiga petak (rancangan sendiri), pinggang di (0,0); `side` = arah hadap; `hanging` = lengan yang menggantung di sisi. */
export function titan(g: G, x: number, y: number, S: number, alpha: number, side: number, ms: number, hanging = true) {
  if (alpha <= 0.02 || S <= 1) return;
  g.save();
  g.translate(x, y);
  g.scale(side * S, S);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  g.lineJoin = 'round';
  const breath = Math.sin(ms / 140) * 0.02;
  const shape = (pts: number[], fill: string, line = '#3a140c') => {
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = line;
    g.lineWidth = 0.03;
    g.stroke();
  };
  g.shadowColor = '#ffd27a';
  g.shadowBlur = S * 0.3;
  // Rambut belakang.
  shape([0, -2.35, 0.34, -2.18, 0.45, -1.75, 0.62, -1.55, 0.32, -1.6, -0.32, -1.6, -0.66, -1.48, -0.46, -1.8, -0.36, -2.2], '#241410');
  // Dada dan perut.
  shape([-0.78, -1.45 + breath, -0.25, -1.66, 0.25, -1.66, 0.78, -1.45 + breath, 0.52, -0.75, 0.34, 0.05, -0.34, 0.05, -0.52, -0.75], '#c9795a');
  g.shadowBlur = 0;
  // Lengan belakang.
  if (hanging) shape([-0.72, -1.45, -1.02, -1.0, -0.98, -0.3, -0.72, -0.28, -0.74, -0.92, -0.5, -1.2], '#a85a42');
  // Serat otot.
  shape([-0.68, -1.4, -0.03, -1.5, -0.03, -1.08, -0.45, -1.02], '#dd9272');
  shape([0.68, -1.4, 0.03, -1.5, 0.03, -1.08, 0.45, -1.02], '#dd9272');
  for (let i = 0; i < 3; i++) for (const m of [-1, 1]) shape([m * 0.02, -0.92 + i * 0.3, m * 0.3, -0.96 + i * 0.3, m * 0.25, -0.72 + i * 0.3, m * 0.02, -0.68 + i * 0.3], '#d68a6a');
  // Kepala, rahang bergigi, dan mata hijau.
  shape([-0.25, -2.15, 0.25, -2.15, 0.27, -1.85, 0.16, -1.58, -0.16, -1.58, -0.27, -1.85], '#d68a6a');
  shape([-0.2, -1.79, 0.2, -1.79, 0.13, -1.64, -0.13, -1.64], '#f3ead8');
  g.strokeStyle = '#3a140c';
  g.lineWidth = 0.018;
  for (let i = -3; i <= 3; i++) {
    g.beginPath();
    g.moveTo(i * 0.048, -1.79);
    g.lineTo(i * 0.036, -1.64);
    g.stroke();
  }
  shape([-0.3, -2.22, 0.3, -2.22, 0.34, -1.82, 0.19, -2.02, 0.1, -1.9, 0.02, -2.08, -0.1, -1.92, -0.2, -2.04, -0.34, -1.84], '#2c1913');
  g.shadowColor = '#4dff9a';
  g.shadowBlur = S * 0.2;
  g.fillStyle = '#9dffc4';
  for (const m of [-1, 1]) g.fillRect(m * 0.12 - 0.055, -1.915, 0.11, 0.045);
  g.restore();
}

/** Lengan titan menjulur dari bahu ke kepalan. */
function titanArm(g: G, a: Point, x: number, y: number, S: number) {
  g.globalCompositeOperation = 'source-over';
  g.lineCap = 'round';
  for (const [w, color] of [[0.56, '#3a140c'], [0.48, '#c9795a'], [0.12, '#e8a585']] as const) {
    g.lineWidth = S * w;
    g.strokeStyle = color;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.quadraticCurveTo((a.x + x) / 2, (a.y + y) / 2 - S * 0.5, x, y);
    g.stroke();
  }
}

/** Lapisan kristal merambat dari kaki ke kepala menutupi sosok, lalu kilau menyapu permukaannya. */
function crystalShell(st: Stage, at: number, to: Point, dur = 1200) {
  const S = to.size;
  const pts: [number, number][] = [[0, -0.66], [0.42, -0.4], [0.5, 0.2], [0.3, 0.52], [-0.3, 0.52], [-0.5, 0.2], [-0.42, -0.4]];
  st.act(at, dur, (g, p) => {
    const rise = ease.io(clamp(p / 0.38));
    const fade = 1 - ease.in(clamp((p - 0.75) / 0.25));
    const outline = () => {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(to.x + x * S, to.y + y * S) : g.moveTo(to.x + x * S, to.y + y * S)));
      g.closePath();
    };
    glow(g, to.x, to.y, S * 1.1, '#7fd8ff', 0.45 * fade * rise);
    g.globalCompositeOperation = 'source-over';
    g.save();
    g.beginPath();
    g.rect(to.x - S, to.y + S * (0.52 - 1.2 * rise), S * 2, S * 1.3);
    g.clip();
    const grad = g.createLinearGradient(to.x - S * 0.5, to.y - S * 0.6, to.x + S * 0.5, to.y + S * 0.5);
    grad.addColorStop(0, rgba('#eafcff', 0.62 * fade));
    grad.addColorStop(0.5, rgba('#8fd6f5', 0.3 * fade));
    grad.addColorStop(1, rgba('#4aa8d8', 0.58 * fade));
    outline();
    g.fillStyle = grad;
    g.fill();
    // Garis segi (faset) permata.
    g.strokeStyle = rgba('#ffffff', 0.65 * fade);
    g.lineWidth = 1;
    g.beginPath();
    for (const [x, y] of pts) {
      g.moveTo(to.x, to.y - S * 0.12);
      g.lineTo(to.x + x * S, to.y + y * S);
    }
    g.stroke();
    // Kilau menyapu miring.
    const sweep = clamp((p - 0.35) / 0.3);
    if (sweep > 0 && sweep < 1) {
      outline();
      g.clip();
      const x = to.x - S * 1.1 + sweep * S * 2.2;
      g.fillStyle = rgba('#ffffff', 0.85 * fade);
      g.beginPath();
      g.moveTo(x, to.y - S);
      g.lineTo(x + S * 0.2, to.y - S);
      g.lineTo(x - S * 0.25, to.y + S);
      g.lineTo(x - S * 0.45, to.y + S);
      g.fill();
    }
    g.restore();
    g.globalAlpha = fade * clamp(rise * 1.5);
    outline();
    g.strokeStyle = '#d9f6ff';
    g.lineWidth = 2;
    if (rise > 0.95) g.stroke();
  });
  st.act(at + dur * 0.45, 500, (g, p) => {
    // Bintang kilau di sudut atas.
    const x = to.x + S * 0.3, y = to.y - S * 0.42, r = S * 0.34 * ease.pulse(p, 0.3, 0.6);
    bladeLine(g, x - r, y, x + r, y, 1, 1, { color: '#ffffff', width: S * 0.07 });
    bladeLine(g, x, y - r, x, y + r, 1, 1, { color: '#ffffff', width: S * 0.07 });
  });
}

/** Kepulan uap panas. */
const vapor = (st: Stage, at: number, dur: number, x: number, y: number, S: number) =>
  st.act(at, dur, (g, p, ms) => {
    const a = ease.pulse(p, 0.2, 0.6);
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 16; i++) {
      const q = (ms / 800 + i / 16) % 1;
      g.fillStyle = rgba('#f4e8e0', (1 - q) * 0.45 * a);
      g.beginPath();
      g.arc(x + Math.sin(i * 7.3 + q * 4) * S * (0.4 + q), y - q * S * 2.2, S * (0.12 + q * 0.3), 0, TAU);
      g.fill();
    }
  });

/** Batu raksasa bersudut tak rata, berpusat di (x, y). */
function boulder(g: G, x: number, y: number, r: number, spin: number) {
  if (r <= 1) return;
  g.save();
  g.translate(x, y);
  g.rotate(spin);
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  const shade = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.2);
  shade.addColorStop(0, '#c2ac97');
  shade.addColorStop(0.6, '#85705f');
  shade.addColorStop(1, '#463a32');
  g.fillStyle = shade;
  g.strokeStyle = '#2a211c';
  g.lineWidth = Math.max(2, r * 0.07);
  g.beginPath();
  [1, 0.82, 1.05, 0.9, 1.1, 0.85, 0.98, 0.8, 1.02].forEach((k, i, all) => {
    const t = (i / all.length) * TAU;
    g.lineTo(Math.cos(t) * r * k, Math.sin(t) * r * k * 0.85);
  });
  g.closePath();
  g.fill();
  g.stroke();
  // Retakan permukaan.
  g.lineWidth = Math.max(1, r * 0.035);
  g.beginPath();
  g.moveTo(-r * 0.6, -r * 0.1);
  g.lineTo(-r * 0.15, r * 0.05);
  g.lineTo(-r * 0.05, r * 0.45);
  g.moveTo(r * 0.15, -r * 0.55);
  g.lineTo(r * 0.3, -r * 0.1);
  g.lineTo(r * 0.68, r * 0.08);
  g.stroke();
  g.restore();
}

/** Kaki titan menginjak: turun dari atas, telapak mendarat di (x, y) pada `ms` = 300, lalu terangkat lagi. */
function titanLeg(g: G, x: number, y: number, S: number, side: number, ms: number) {
  const fall = ease.in(clamp(ms / 300)), lift = ease.in(clamp((ms - 450) / 170));
  const drop = (1 - fall) * S * 3 + lift * S * 1.4;
  const alpha = clamp(ms / 100) * (1 - lift);
  g.save();
  g.globalCompositeOperation = 'source-over';
  // Bayangan telapak membesar menjelang mendarat.
  g.fillStyle = `rgba(20,6,0,${0.5 * fall * (1 - lift)})`;
  g.beginPath();
  g.ellipse(x, y, S * 0.65 * (0.4 + 0.6 * fall), S * 0.2, 0, 0, TAU);
  g.fill();
  g.globalAlpha = alpha;
  g.translate(x, y - drop);
  g.scale(side * S, S);
  g.lineJoin = 'round';
  g.lineWidth = 0.045;
  g.strokeStyle = '#3a140c';
  const skin = g.createLinearGradient(-0.45, 0, 0.45, 0);
  skin.addColorStop(0, '#8e4330');
  skin.addColorStop(0.55, '#c9795a');
  skin.addColorStop(1, '#a85a42');
  g.fillStyle = skin;
  // Tungkai: paha, lutut, betis, pergelangan, lalu telapak dengan jari.
  g.beginPath();
  g.moveTo(-0.42, -2.7);
  g.lineTo(0.34, -2.7);
  g.quadraticCurveTo(0.42, -1.9, 0.24, -1.55);
  g.quadraticCurveTo(0.3, -1.3, 0.2, -1.1);
  g.quadraticCurveTo(0.14, -0.7, 0.18, -0.38);
  g.quadraticCurveTo(0.45, -0.28, 0.68, -0.2);
  g.quadraticCurveTo(0.82, -0.1, 0.72, 0);
  g.lineTo(-0.3, 0);
  g.quadraticCurveTo(-0.42, -0.14, -0.22, -0.38);
  g.quadraticCurveTo(-0.3, -0.75, -0.44, -1.05);
  g.quadraticCurveTo(-0.42, -1.3, -0.26, -1.55);
  g.quadraticCurveTo(-0.52, -2, -0.42, -2.7);
  g.closePath();
  g.fill();
  g.stroke();
  // Serat otot, tempurung lutut, dan sela jari.
  g.beginPath();
  for (const [x0, y0, x1, y1] of [[-0.2, -2.5, -0.06, -1.75], [0.14, -2.5, 0.06, -1.75], [-0.24, -1.05, -0.06, -0.5], [0.06, -1.05, 0.02, -0.5]]) {
    g.moveTo(x0, y0);
    g.quadraticCurveTo((x0 + x1) / 2 - 0.08, (y0 + y1) / 2, x1, y1);
  }
  g.moveTo(0.16, -1.42);
  g.arc(-0.02, -1.42, 0.18, 0, TAU);
  for (const tx of [0.38, 0.5, 0.62]) {
    g.moveTo(tx, -0.02);
    g.lineTo(tx - 0.03, -0.14);
  }
  g.stroke();
  g.restore();
}

const eren: HeroFx = {
  // Titan Punch: avatar menerjang bersama titannya. Hardening: baru melangkah sesudah batunya mendarat.
  moveAt: (tier) => (tier === 0 ? 450 : tier === 1 ? 1550 : undefined),
  slide: (tier) => (tier === 0 ? 310 : undefined),
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    const side = to.x >= from.x ? 1 : -1;
    const waist = { x: from.x, y: from.y + S * 0.5 };
    const ux = Math.cos(ang), uy = Math.sin(ang);
    if (tier === 0) {
      // Titan Punch: petir, Eren jadi titan, lalu titan dan avatarnya menerjang sambil meninju.
      veil(st, t0, 1500, '#1a0f00', 0.45);
      strike(st, t0, from, '#ffd23a');
      flash(ctx, '#fff0b0', t0 + 40, 0.55);
      const end = t0 + 760;
      st.act(t0 + 80, 1200, (g, p, ms) => {
        // 450..760 ms: menerjang bersamaan dengan avatar (lihat moveAt/slide).
        const go = ease.out(clamp((ms + 80 - 450) / 310));
        const wx = lerp(waist.x, to.x - ux * S * 0.9, go), wy = lerp(waist.y, to.y + S * 0.5 - uy * S * 0.9, go);
        const sh = { x: wx + side * S * 0.65, y: wy - S * 1.35, size: S };
        const back = polar(sh, ang + Math.PI, S * 0.9);
        const pull = ease.out(clamp((ms - 150) / 270)), jab = ease.in(clamp((ms + 80 - 590) / 170));
        const hx = lerp(lerp(sh.x, back.x, pull), to.x, jab), hy = lerp(lerp(sh.y, back.y, pull), to.y, jab);
        const fade = 1 - ease.in(clamp((p - 0.75) / 0.25));
        titan(g, wx, wy, S * ease.back(clamp(p * 4)), fade, side, ms);
        g.globalAlpha = fade * clamp((ms - 120) / 180); // lengan menyusul sesudah badannya tumbuh
        titanArm(g, sh, hx, hy, S);
        fist(g, hx, hy, S * 0.52, Math.atan2(to.y - sh.y, to.x - sh.x));
      });
      vapor(st, t0 + 120, 1100, waist.x, waist.y, S);
      starburst(st, end, to, S * 1.6, '#ffb347');
      hit(st, end, to, '#ff8a3a', '#ffe0b0', 1.4, 130);
      st.act(end, 1000, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 1.9, size: S * 0.1, count: 16, life: 900, color: '#7a5a40' }));
      title(st, t0 + 300, 'HAAAH!', from.x, from.y - S * 2.3, S, '#ffe0a0', 0.4);
      shake(ctx, 6, t0 + 60);
      shake(ctx, 13, end);
      return end;
    }
    if (tier === 1) {
      // Boulder Smash: Eren jadi titan, mengepruk sasaran dengan batu raksasa; musuh di sekitarnya terpental, sekutunya dilapisi kristal.
      veil(st, t0, 2100, '#1a0f00', 0.5);
      strike(st, t0, from, '#ffd23a');
      flash(ctx, '#fff0b0', t0 + 40, 0.55);
      const end = t0 + 1200;
      const high = { x: from.x, y: Math.max(S * 0.8, from.y - S * 2.9) };
      st.act(t0 + 80, 1750, (g, p, ms) => {
        const t = ms + 80;
        const lift = ease.out(clamp((t - 350) / 450)), slam = ease.in(clamp((t - 980) / 220));
        // Titan melangkah maju saat menghantam.
        const wx = lerp(waist.x, to.x - ux * S * 1.6, slam), wy = lerp(waist.y, to.y + S * 0.5 - uy * S * 1.6, slam);
        const rx = lerp(lerp(from.x + side * S * 1.4, high.x, lift), to.x, slam);
        const ry = lerp(lerp(waist.y, high.y, lift), to.y - S * 0.2, slam);
        // Titan lenyap segera sesudah hantaman, sebelum avatar melangkah (jeda freeze 170 ms ikut dihitung).
        const fade = 1 - clamp((t - 1220) / 160);
        titan(g, wx, wy, S * 1.1 * ease.back(clamp(p * 4)), fade, side, ms, false); // kedua lengannya digambar terpisah, mengangkat batu
        g.globalAlpha = fade * clamp((t - 250) / 200) * (1 - clamp((t - 1200) / 100)); // lengan hilang lebih dulu
        for (const m of [-1, 1]) titanArm(g, { x: wx + m * S * 0.7, y: wy - S * 1.45, size: S }, rx + m * S * 0.6, ry + S * 0.25, S);
        // Batunya pecah saat mengenai sasaran.
        g.globalAlpha = 1;
        if (t < 1200) boulder(g, rx, ry, S * 1.05 * ease.back(clamp((t - 300) / 250)), slam * 1.4);
      });
      vapor(st, t0 + 120, 1300, waist.x, waist.y, S);
      st.freeze(end, 170);
      starburst(st, end, to, S * 2, '#ffb347');
      hit(st, end, to, '#c89a5a', '#fff0d8', 1.8, 0);
      st.act(end, 1300, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.8, size: S * 0.2, count: 26, life: 1200, color: '#8b7565', seed: 7 }));
      st.act(end, 900, (g, p) => smokeCloud(g, to.x, to.y + S * 0.2, p, S * 1.5, 17, '#d8c0a8'));
      for (const [i, ally] of newShields(ctx).filter((v) => v.x !== from.x || v.y !== from.y).entries()) crystalShell(st, end + 100 + i * 90, ally, 1100);
      title(st, t0 + 450, 'BOULDER SMASH!', from.x, from.y + S * 0.95, S, '#ffe0a0', 0.34);
      // Gelombang hantaman menyebar, menerpa musuh di sekitar sasaran.
      for (let i = 0; i < 3; i++) st.act(end + i * 110, 700, (g, p) => shockRing(g, to.x, to.y, p, S * (1.6 + i * 0.5), i % 2 ? '#fff0d8' : '#c89a5a', 8 - i * 2));
      for (const [pushed] of ctx.shoved) {
        const ps = ctx.spot(pushed.square);
        if (ps) st.act(end, 600, (g, p) => smokeCloud(g, ps.x, ps.y + S * 0.3, p, S * 0.6, 23, '#d8c0a8'));
      }
      shake(ctx, 6, t0 + 60);
      shake(ctx, 17, end);
      return end;
    }
    // Rumbling: langit memerah, barisan titan colossal melintas, petak demi petak diinjak.
    veil(st, t0, 3600, '#3a0800', 0.66);
    strike(st, t0, from, '#ff8a2a');
    flash(ctx, '#ffb060', t0 + 40, 0.6);
    title(st, t0 + 250, 'THE RUMBLING', st.w / 2, S * 1.1, S, '#ffb080', 0.65);
    const march = t0 + 450;
    for (let i = 0; i < 7; i++) {
      const lag = Math.abs(i - 3) * 90;
      st.act(march + lag, 2500 - lag, (g, p, ms) => {
        const x = (i + 0.5) * (st.w / 7) + Math.sin(ms / 400 + i) * S * 0.1;
        const step = Math.abs(Math.sin(ms / 190 + i * 1.4));
        const y = st.h + S * (2.2 - 2.4 * ease.out(clamp(p * 2.2))) + step * S * 0.18;
        titan(g, x, y, S * (i % 2 ? 1.15 : 0.9), 0.82 * ease.pulse(p, 0.12, 0.8), i < 4 ? 1 : -1, ms);
      });
      vapor(st, march + lag, 2000, (i + 0.5) * (st.w / 7), st.h, S * 0.8);
    }
    // Kaki raksasa menginjak petak demi petak sepanjang jalur 4 petak, kiri-kanan bergantian.
    const stomps = [to, ...others];
    for (let i = 1; i <= 4; i++) {
      const at = march + 500 + i * 190;
      const c = polar(from, ang, S * i);
      if (c.x < 0 || c.x > st.w || c.y < 0 || c.y > st.h) break;
      st.act(at - 300, 620, (g, p, ms) => titanLeg(g, c.x, c.y + S * 0.3, S, i % 2 ? 1 : -1, ms));
      starburst(st, at, c, S * 1.1, '#ff8a2a');
      st.act(at, 500, (g, p) => shockRing(g, c.x, c.y + S * 0.3, p, S * 1.1, '#ffd0a0', 6));
      st.act(at, 800, (g, ms) => debris(g, c.x, c.y + S * 0.3, ms, { speed: S * 1.8, size: S * 0.11, count: 14, life: 750, color: '#7a5a40', seed: i * 5 }));
      st.act(at, 600, (g, p) => smokeCloud(g, c.x, c.y + S * 0.3, p, S * 0.8, i + 3, '#d8c0a8'));
      shake(ctx, 14, at);
    }
    const end = march + 500 + 4 * 190;
    for (const [i, v] of stomps.entries()) hit(st, march + 500 + clamp(Math.round(Math.hypot(v.x - from.x, v.y - from.y) / S), 1, 4) * 190, v, '#ff6a2a', '#ffd0a0', i ? 1 : 1.8, i ? 0 : 140);
    flash(ctx, '#ffb060', end, 0.55);
    shake(ctx, 19, end);
    return end;
  },
};

// ----- Vegeta -----
/** Aura runcing khas ledakan tenaga: beberapa lapis lidah tajam yang berkedip di sekeliling sosok. */
function aura(g: G, x: number, y: number, S: number, ms: number, outer: string, inner: string, alpha: number) {
  if (alpha <= 0.02) return;
  glow(g, x, y, S * 1.6, outer, 0.55 * alpha);
  g.globalCompositeOperation = 'lighter';
  for (const [scale, color, a] of [[1, outer, 0.6], [0.65, inner, 0.75]] as const) {
    const rand = rng(59 + Math.floor(ms / 70) * 13);
    g.fillStyle = rgba(color, a * alpha);
    g.beginPath();
    g.moveTo(x - S * 0.55 * scale, y + S * 0.45);
    const spikes = 7;
    for (let i = 0; i <= spikes; i++) {
      const u = i / spikes;
      const h = S * (0.5 + Math.sin(u * Math.PI) * 1.35 + rand() * 0.45) * scale;
      g.lineTo(x + (u - 0.5) * S * 1.5 * scale, y + S * 0.45 - h);
      if (i < spikes) g.lineTo(x + (u + 0.5 / spikes - 0.5) * S * 1.05 * scale, y + S * 0.45 - h * 0.55);
    }
    g.lineTo(x + S * 0.55 * scale, y + S * 0.45);
    g.closePath();
    g.fill();
  }
}

/** Kilat kecil yang meloncat-loncat di sekitar satu titik. */
export function sparks(g: G, x: number, y: number, r: number, ms: number, color: string, alpha: number, count = 6) {
  if (alpha <= 0.02) return;
  const rand = rng(67 + Math.floor(ms / 55) * 29);
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = rgba(color, alpha);
  g.lineWidth = 2;
  g.lineJoin = 'miter';
  for (let i = 0; i < count; i++) {
    let a = rand() * TAU, d = r * (0.3 + rand() * 0.4);
    g.beginPath();
    g.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    for (let k = 0; k < 4; k++) {
      a += (rand() - 0.5) * 0.9;
      d += r * 0.2;
      g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    g.stroke();
  }
}

/** Kerikil terangkat dari lantai karena tekanan tenaga. */
function floatingRocks(g: G, x: number, y: number, S: number, ms: number, alpha: number) {
  const rand = rng(71);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = rgba('#8a7560', alpha);
  for (let i = 0; i < 16; i++) {
    const q = (ms / 1100 + rand()) % 1;
    const px = x + (rand() - 0.5) * S * 3.4, py = y + S * 0.5 - q * S * 2.2, r = S * (0.04 + rand() * 0.07);
    g.globalAlpha = 1 - q;
    g.beginPath();
    for (let k = 0; k < 5; k++) g.lineTo(px + Math.cos(k * 1.26 + i) * r, py + Math.sin(k * 1.26 + i) * r);
    g.fill();
  }
}

const vegeta: HeroFx = {
  moveAt: (slot) => (slot === 1 ? 2100 : undefined), // Big Bang Attack: ledakannya selesai dulu, baru melangkah
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    const hand = polar(from, ang, S * 0.45);
    const nx = -Math.sin(ang), ny = Math.cos(ang);
    if (tier === 0) {
      // Galick Gun: tenaga ungu ditangkup di pinggang, lalu sinar berpilin.
      veil(st, t0, 1600, '#12001f', 0.45);
      const hip = polar(from, ang, -S * 0.45);
      const release = t0 + 650;
      st.act(t0, 1200, (g, p, ms) => aura(g, from.x, from.y, S * 0.8, ms, '#8a2be2', '#e2b8ff', ease.pulse(p, 0.15, 0.8)));
      charge(st, t0, 650, hip, S * 0.34, '#b04bff', '#ffe6ff');
      st.act(t0, 700, (g, p, ms) => sparks(g, hip.x, hip.y, S * 0.9, ms, '#d9a8ff', p));
      beamShot(st, release, 800, hand, polar(to, ang, S * 1.2), S * 0.7, ['#5a10b0', '#b04bff', '#ffe6ff']);
      st.act(release, 800, (g, p, ms) => {
        const reach = ease.out(clamp(p * 3));
        const far = polar(to, ang, S * 1.2);
        if (reach <= 0) return;
        for (const m of [-1, 1]) waveRibbon(g, hand.x, hand.y, far.x, far.y, reach, 0, ms + m * 90, { color: '#d46bff', core: '#ffffff', width: S * 0.16 * (1 - p), amp: m * S * 0.55, waves: 3 });
      });
      const end = release + 150;
      title(st, t0 + 80, 'GALICK…', from.x, from.y - S * 1.4, S, '#d9a8ff', 0.36);
      title(st, release, 'GUN!', from.x, from.y - S * 1.4, S, '#ffffff', 0.46);
      hit(st, end, to, '#b04bff', '#f0d8ff', 1.5, 120);
      flash(ctx, '#e2c0ff', release, 0.45);
      shake(ctx, 12, end);
      return end;
    }
    if (tier === 1) {
      // Big Bang Attack: satu tangan terulur, bola biru-putih membesar di depan telapak, meluncur, lalu meledak.
      veil(st, t0, 2200, '#00101f', 0.55);
      const palm = polar(from, ang, S * 0.85);
      const launch = t0 + 800;
      st.act(t0, 1300, (g, p, ms) => aura(g, from.x, from.y, S * 0.8, ms, '#2f7dff', '#d0ecff', ease.pulse(p, 0.15, 0.75)));
      st.act(t0, 800, (g, p, ms) => {
        const r = S * 0.55 * ease.back(clamp(p * 1.6));
        if (r <= 0) return;
        glow(g, palm.x, palm.y, r * 2.6, '#57b8ff', 0.8);
        glow(g, palm.x, palm.y, r, '#ffffff', 1);
        sparks(g, palm.x, palm.y, r * 1.6, ms, '#cfeaff', p, 5);
        // Cincin miring mengelilingi bola.
        g.strokeStyle = rgba('#e8f6ff', 0.9);
        g.lineWidth = 2.5;
        for (const tilt of [0.5, -0.5]) {
          g.beginPath();
          g.ellipse(palm.x, palm.y, r * 1.5, r * 0.45, tilt + ms / 260, 0, TAU);
          g.stroke();
        }
      });
      title(st, t0 + 150, 'BIG BANG ATTACK!', from.x, from.y - S * 1.4, S, '#bfe4ff', 0.38);
      st.act(launch, 340, (g, p, ms) => {
        const k = ease.in(p);
        const x = lerp(palm.x, to.x, k), y = lerp(palm.y, to.y, k);
        bladeLine(g, palm.x, palm.y, x, y, 1, 0.8, { color: '#57b8ff', width: S * 0.5 });
        glow(g, x, y, S * 1.5, '#57b8ff', 0.85);
        spiralOrb(g, x, y, S * 0.55, ms * 3, { color: '#57b8ff', core: '#ffffff', arms: 4, twist: 3, spin: 4 });
      });
      const end = launch + 340;
      st.freeze(end, 170);
      dome(st, end, to, S * 2, '#57b8ff', '#1038c0');
      for (let i = 0; i < 3; i++) st.act(end + i * 100, 650, (g, p) => shockRing(g, to.x, to.y, p, S * (2 + i * 0.7), '#dff2ff', 8));
      for (const [i, v] of others.entries()) hit(st, end + 110 + i * 80, v, '#57b8ff', '#dff2ff', 1.1, 0);
      st.act(end, 1100, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.3, size: S * 0.1, count: 22, life: 1000, color: '#6b584a' }));
      flash(ctx, '#dff2ff', end, 0.75);
      shake(ctx, 16, end);
      return end;
    }
    // Final Flash: aura emas, kerikil terangkat, dua tenaga di tangan terbentang disatukan, lalu sinar memenuhi papan.
    veil(st, t0, 3400, '#120c00', 0.75);
    const release = t0 + 1700;
    st.act(t0, 2500, (g, p, ms) => {
      const a = ease.pulse(p, 0.08, 0.82);
      floatingRocks(g, from.x, from.y, S, ms, a);
      aura(g, from.x, from.y, S * 1.25, ms, '#ffb300', '#fff3a0', a);
      sparks(g, from.x, from.y, S * 1.7, ms, '#bfe9ff', a * 0.9, 7);
    });
    st.act(t0 + 250, release - t0 - 250, (g, p, ms) => {
      const open = S * 1.7 * ease.out(clamp(p * 2.5)) * (1 - ease.in(clamp((p - 0.72) / 0.28)));
      const merge = ease.in(clamp((p - 0.72) / 0.28));
      for (const m of [-1, 1]) {
        const x = from.x + nx * m * open + Math.cos(ang) * S * 0.45 * merge, y = from.y + ny * m * open + Math.sin(ang) * S * 0.45 * merge;
        glow(g, x, y, S * 0.9, '#ffd21a', 0.9);
        spiralOrb(g, x, y, S * (0.26 + 0.14 * p), ms * 3 * m, { color: '#ffd21a', core: '#ffffff', arms: 4, twist: 4, spin: 4 });
        beamLine(g, from.x, from.y, x, y, 1, ms, { layers: ['#ff9a00', '#ffd21a', '#ffffff'], width: S * 0.1, wobble: S * 0.08, fade: 0.8 });
      }
      spiralOrb(g, hand.x, hand.y, S * 0.7 * merge, ms * 4, { color: '#ffd21a', core: '#ffffff', arms: 6, twist: 5, spin: 4 });
    });
    for (let i = 0; i < 6; i++) shake(ctx, 3 + i, t0 + 300 + i * 220);
    title(st, t0 + 500, 'FINAL…', from.x, from.y - S * 2, S, '#ffe98a', 0.44);
    title(st, release, 'FLASH!!!', st.w / 2, S * 1.2, S, '#ffffff', 0.72);
    beamShot(st, release, 1400, hand, polar(to, ang, S * 9), S * 2.2, ['#ff8a00', '#ffd21a', '#ffffff']);
    st.act(release, 1200, (g, p, ms) => {
      const reach = ease.out(clamp(p * 3));
      if (reach <= 0) return;
      const far = polar(to, ang, S * 9);
      for (const m of [-1, 1]) waveRibbon(g, hand.x, hand.y, far.x, far.y, reach, 0, ms + m * 70, { color: '#ffe14a', core: '#ffffff', width: S * 0.22 * (1 - p), amp: m * S * 1.25, waves: 2.5 });
      sparks(g, hand.x, hand.y, S * 2.4, ms, '#fff6c0', 1 - p, 9);
    });
    const end = release + 130;
    st.freeze(end, 220);
    hit(st, end, to, '#ffd21a', '#fff6c0', 2.4, 0);
    for (const [i, v] of others.entries()) hit(st, end + 60 + i * 60, v, '#ffd21a', '#fff6c0', 1.2, 0);
    st.act(end, 1200, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.8, size: S * 0.11, count: 28, life: 1100, color: '#6b584a' }));
    flash(ctx, '#fff6c0', release, 0.95);
    shake(ctx, 22, release);
    shake(ctx, 13, end + 400);
    shake(ctx, 7, end + 800);
    return end;
  },
};

// ----- All Might -----
const HERO_GOLD = '#ffd23a';
const SUIT = '#1f4fd0';

/** Lengan berotot berbaju biru dengan pita merah-putih, kepalan di (x, y) menghadap `a`. */
function heroArm(g: G, x: number, y: number, a: number, r: number) {
  if (r <= 1) return;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.strokeStyle = '#0a1440';
  g.lineWidth = Math.max(1.5, r * 0.09);
  const shape = (pts: number[], fill: string) => {
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i] * r, pts[i + 1] * r);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.stroke();
  };
  shape([-0.8, -0.55, -1.7, -0.95, -2.7, -0.7, -3.1, 0, -2.7, 0.7, -1.7, 0.95, -0.8, 0.55], SUIT);
  shape([-1.25, -0.74, -1.02, -0.65, -1.02, 0.65, -1.25, 0.74], '#ffffff');
  shape([-1.55, -0.88, -1.3, -0.76, -1.3, 0.76, -1.55, 0.88], '#e8251f');
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.beginPath();
  g.moveTo(-2.6 * r, -0.4 * r);
  g.quadraticCurveTo(-2.1 * r, -0.75 * r, -1.65 * r, -0.55 * r);
  g.stroke();
  g.restore();
  fist(g, x, y, r, a);
}

/** Sinar latar ala panel komik yang berputar pelan. */
function sunburst(st: Stage, at: number, dur: number, to: Point, color: string, strength = 0.4) {
  st.act(at, dur, (g, p, ms) => {
    const a = ease.pulse(p, 0.12, 0.75) * strength;
    const R = Math.max(st.w, st.h) * 1.4;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = rgba(color, a);
    for (let i = 0; i < 18; i++) {
      const t = (i / 18) * TAU + ms / 2600;
      g.beginPath();
      g.moveTo(to.x, to.y);
      g.arc(to.x, to.y, R, t, t + TAU / 40);
      g.closePath();
      g.fill();
    }
  });
}

/** Gelombang tekanan angin berbentuk busur-busur yang melaju. */
function pressureWave(st: Stage, at: number, from: Point, to: Point, size: number) {
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  st.act(at, 430, (g, p) => {
    const k = ease.in(clamp(p * 1.35));
    const fade = 1 - ease.in(clamp((p - 0.75) / 0.25));
    g.translate(lerp(from.x, to.x, k), lerp(from.y, to.y, k));
    g.rotate(a);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const r = size * (1 - i * 0.14);
      g.strokeStyle = rgba(i ? '#bfe0ff' : '#ffffff', (1 - i * 0.22) * fade);
      g.lineWidth = size * (0.3 - i * 0.055);
      g.beginPath();
      g.arc(-r - i * size * 0.45, 0, r, -0.95, 0.95);
      g.stroke();
    }
    for (const off of [-0.7, -0.25, 0.3, 0.75]) bladeLine(g, -size * 3.4, off * size, -size * 0.5, off * size * 0.8, 1, fade * 0.7, { color: '#ffffff', width: size * 0.08 });
  });
}

const allmight: HeroFx = {
  // Texas dan Detroit Smash: avatar menerjang bersamaan dengan tinjunya.
  moveAt: (tier) => (tier === 0 ? 420 : tier === 1 ? 560 : undefined),
  slide: (tier) => (tier === 0 ? 260 : tier === 1 ? 270 : undefined),
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    const aura = (at: number, dur: number, size: number) =>
      st.act(at, dur, (g, p, ms) => {
        const a = ease.pulse(p, 0.15, 0.75);
        glow(g, from.x, from.y, S * 1.5 * size, HERO_GOLD, 0.6 * a);
        fire(g, from.x, from.y + S * 0.45, S * size, ms, ['#ff9a00', HERO_GOLD, '#fff6c0'], 0.55 * a);
      });
    if (tier === 0) {
      // Texas Smash: lengan ditarik, lalu meninju sambil menerjang; tekanan anginnya menghantam sasaran.
      veil(st, t0, 1500, '#08163a', 0.4);
      aura(t0, 900, 0.75);
      const throwAt = t0 + 420;
      const dist = Math.hypot(to.x - from.x, to.y - from.y);
      st.act(t0 + 80, 800, (g, p, ms) => {
        const pull = ease.out(clamp(ms / 340));
        const lunge = ease.out(clamp((ms - 340) / 260));
        const at = polar(from, ang, lerp(-S * 0.6 * pull, dist + S * 0.45, lunge));
        g.globalAlpha = 1 - ease.in(clamp((p - 0.7) / 0.3));
        heroArm(g, at.x, at.y, ang, S * 0.34 * ease.back(clamp(p * 5)));
      });
      pressureWave(st, throwAt, polar(from, ang, S * 0.9), polar(to, ang, S * 0.9), S * 0.85);
      const end = throwAt + 260;
      starburst(st, end, to, S * 1.3, HERO_GOLD);
      hit(st, end, to, HERO_GOLD, '#ffffff', 1.2, 100);
      windCone(st, end, to, ang, '#ffffff', 3);
      title(st, t0 + 120, 'TEXAS…', from.x, from.y - S, S, HERO_GOLD, 0.34);
      title(st, throwAt, 'SMASH!!', from.x, from.y - S, S, '#ffffff', 0.44);
      shake(ctx, 11, end);
      return end;
    }
    if (tier === 1) {
      // Detroit Smash: tenaga dikumpulkan di kepalan, lalu menerjang bersama avatar; badai angin menyapu ke belakang sasaran.
      veil(st, t0, 1900, '#08163a', 0.45);
      aura(t0, 900, 1.1);
      const dist = Math.hypot(to.x - from.x, to.y - from.y);
      const end = t0 + 830;
      // Angin berpusar tersedot ke kepalan selagi lengan ditarik.
      const hand = polar(from, ang, -S * 0.75);
      for (let i = 0; i < 3; i++) st.act(t0 + i * 150, 330, (g, p) => shockRing(g, hand.x, hand.y, 1 - p, S * (1.5 - i * 0.25), '#8fc6ff', 4));
      st.act(t0 + 60, 1100, (g, p, ms) => {
        const pull = ease.out(clamp(ms / 420));
        // 560..830 ms sejak jurus dimulai: sama dengan moveAt/slide avatar.
        const lunge = ease.out(clamp((ms + 60 - 560) / 270));
        const tremble = lunge ? 0 : Math.sin(ms / 14) * S * 0.04 * pull;
        const c = polar(from, ang, lerp(-S * 0.75 * pull, dist + S * 0.45, lunge));
        g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
        if (lunge > 0) bladeLine(g, from.x, from.y, c.x, c.y, 1, 0.75 * (1 - p), { color: '#4da3ff', width: S * 0.8 });
        glow(g, c.x, c.y, S * (0.7 + 0.8 * pull), '#4da3ff', 0.85);
        heroArm(g, c.x + tremble, c.y + tremble, ang, S * 0.6 * ease.back(clamp(ms / 300)));
      });
      st.act(t0 + 560, 200, (g, p) => smokeCloud(g, from.x, from.y + S * 0.3, p, S * 0.9, 13, '#ffffff'));
      st.freeze(end, 180);
      starburst(st, end, to, S * 2.1, '#4da3ff');
      hit(st, end, to, '#4da3ff', '#ffffff', 1.8, 0);
      // Badai angin lurus ke belakang sasaran: kerucut, gelombang, dan puing terseret.
      windCone(st, end, to, ang, '#ffffff', 4);
      pressureWave(st, end, to, polar(to, ang, S * 4), S * 1.35);
      pressureWave(st, end + 110, to, polar(to, ang, S * 4), S * 0.85);
      airBlast(st, end, to, ang, S * 4.5, 0.55);
      for (let i = 0; i < 3; i++) st.act(end + i * 90, 600, (g, p) => shockRing(g, to.x, to.y, p, S * (1.6 + i * 0.8), i % 2 ? '#4da3ff' : '#ffffff', 8));
      for (const [, q] of ctx.shoved) {
        const v = ctx.spot(q);
        if (v) st.act(end + 150, 600, (g, p) => smokeCloud(g, v.x, v.y, p, S * 0.75, 15, '#ffffff'));
      }
      title(st, t0 + 150, 'DETROIT…', from.x, from.y - S * 1.2, S, '#8fc6ff', 0.34);
      title(st, end + 40, 'SMASH!!', to.x, to.y - S * 1.3, S, '#ffffff', 0.55);
      flash(ctx, '#dff0ff', end, 0.6);
      shake(ctx, 18, end);
      return end;
    }
    // United States of Smash: sisa tenaga terakhir, adu pukulan beruntun, lalu satu hantaman pamungkas berpusar.
    veil(st, t0, 3800, '#0a0f2a', 0.68);
    sunburst(st, t0 + 200, 3200, to, HERO_GOLD, 0.28);
    aura(t0, 2300, 1.5);
    title(st, t0 + 120, 'GOODBYE, ONE FOR ALL…', st.w / 2, S * 1.1, S, HERO_GOLD, 0.34);
    const rand = rng(67);
    for (let i = 0; i < 9; i++) {
      const goal = { x: to.x + (rand() - 0.5) * S * 1.3, y: to.y + (rand() - 0.5) * S * 1.3 };
      const lean = ang + (i % 2 ? 0.45 : -0.45);
      const start = { x: goal.x - Math.cos(lean) * S * 1.8, y: goal.y - Math.sin(lean) * S * 1.8 };
      const at = t0 + 650 + i * 105;
      st.act(at, 260, (g, p) => {
        const k = ease.out(clamp(p * 2.2));
        g.globalAlpha = 1 - ease.in(p);
        heroArm(g, lerp(start.x, goal.x, k), lerp(start.y, goal.y, k), lean, S * 0.32);
      });
      st.act(at + 100, 240, (g, p) => shockRing(g, goal.x, goal.y, p, S * 0.8, i % 2 ? '#ffffff' : HERO_GOLD, 4));
      shake(ctx, 5, at + 100);
    }
    const end = t0 + 2200;
    const wind = polar(from, ang, -S * 0.9);
    st.act(t0 + 1550, end - t0 - 1550 + 320, (g, p, ms) => {
      const jab = ease.in(clamp((ms - (end - t0 - 1550 - 170)) / 170));
      const x = lerp(wind.x, to.x, jab), y = lerp(wind.y, to.y, jab) + Math.sin(ms / 16) * S * 0.04 * (1 - jab);
      g.globalAlpha = 1 - ease.in(clamp((p - 0.85) / 0.15));
      glow(g, x, y, S * 2.4, HERO_GOLD, 0.8);
      heroArm(g, x, y, ang, S * (0.55 + 0.55 * jab) * ease.back(clamp(ms / 350)));
    });
    title(st, t0 + 1600, 'UNITED STATES OF…', from.x, from.y - S * 1.5, S, HERO_GOLD, 0.4);
    st.freeze(end, 260);
    starburst(st, end, to, S * 3.2, HERO_GOLD);
    hit(st, end, to, '#ff5a4d', '#ffffff', 2.4, 0);
    st.act(end, 1500, (g, p, ms) => vortex(g, to.x, to.y + S * 0.5, p, ms, S * 2, S * 5.5, [HERO_GOLD, '#ffffff', '#4da3ff'], 5));
    st.act(end, 900, (g, p) => lightPillar(g, to.x, to.y + S * 0.4, p, S * 1.8, S * 6, HERO_GOLD));
    for (let i = 0; i < 4; i++) st.act(end + i * 130, 800, (g, p) => shockRing(g, to.x, to.y, p, S * (2 + i * 0.9), i % 2 ? HERO_GOLD : '#ffffff', 9));
    for (const [i, v] of others.entries()) hit(st, end + 110 + i * 90, v, HERO_GOLD, '#ffffff', 1.2, 0);
    st.act(end, 1300, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 3, size: S * 0.11, count: 30, life: 1200, color: '#6b584a' }));
    title(st, end + 120, 'SMASH!!!', st.w / 2, st.h / 2 - S * 1.6, S, '#ffffff', 0.95);
    st.act(end + 700, 900, (g, p) => smokeCloud(g, from.x, from.y, p, S * 1.1, 17, '#e8e8f0')); // tenaga habis
    flash(ctx, '#fff6c0', end, 0.95);
    shake(ctx, 22, end);
    shake(ctx, 13, end + 450);
    shake(ctx, 7, end + 850);
    return end;
  },
};

// ----- Whitebeard -----
/** Gelembung getaran: bola udara yang berdenyut dengan tepi putih. */
function quakeBubble(g: G, x: number, y: number, r: number, ms: number, alpha: number) {
  if (r <= 0 || alpha <= 0.02) return;
  glow(g, x, y, r * 1.5, '#cfe8ff', 0.45 * alpha);
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, rgba('#ffffff', 0.15 * alpha));
  grad.addColorStop(0.75, rgba('#bfe0ff', 0.35 * alpha));
  grad.addColorStop(1, rgba('#ffffff', 0.9 * alpha));
  g.fillStyle = grad;
  g.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * TAU;
    const d = r * (1 + 0.07 * Math.sin(a * 7 + ms / 25));
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.fill();
}

const whitebeard: HeroFx = {
  // Jurus 1: avatar maju bersamaan dengan gelembung gempanya.
  moveAt: (tier) => (tier === 0 ? 0 : undefined),
  slide: (tier) => (tier === 0 ? 540 : undefined),
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    const pushed = ctx.shoved.map(([, q]) => ctx.spot(q)).filter((v): v is Point => !!v);
    if (tier === 0) {
      const lead = polar(from, ang, S * 0.55), goal = polar(to, ang, S * 0.3);
      st.act(t0, 540, (g, p, ms) => quakeBubble(g, lerp(lead.x, goal.x, ease.out(p)), lerp(lead.y, goal.y, ease.out(p)), S * 0.5 * ease.out(clamp(p * 3)), ms, 1));
      const end = t0 + 540;
      st.freeze(end, 120);
      dome(st, end, to, S * 1.5, '#cfe8ff', '#7fb6ff');
      for (let i = 0; i < 3; i++) st.act(end + i * 90, 600, (g, p, ms) => quakeBubble(g, to.x, to.y, S * (1.2 + i * 0.6) * ease.out(p), ms, (1 - p) * 0.7));
      for (const v of pushed) hit(st, end + 100, v, '#cfe8ff', '#ffffff', 0.6, 0);
      title(st, end, 'QUAKE!', to.x, to.y - S, S, '#e8f4ff', 0.4);
      shake(ctx, 15, end);
      return end;
    }
    if (tier === 1) {
      charge(st, t0, 500, polar(from, ang, S * 0.4), S * 0.35, '#cfe8ff');
      const release = t0 + 520;
      for (let i = 0; i < 4; i++) {
        st.act(release + i * 70, 380, (g, p, ms) => {
          const k = ease.out(p);
          quakeBubble(g, lerp(from.x, to.x, k), lerp(from.y, to.y, k), S * (0.6 - i * 0.09), ms, 1 - p * 0.3);
        });
      }
      const end = release + 330;
      st.freeze(end, 110);
      dome(st, end, to, S * 1.3, '#cfe8ff', '#7fb6ff');
      hit(st, end, to, '#cfe8ff', '#ffffff', 1.2, 0);
      for (const v of pushed) hit(st, end + 100, v, '#cfe8ff', '#ffffff', 0.6, 0);
      title(st, end, 'AIR CRACK!', to.x, to.y - S, S, '#e8f4ff', 0.34);
      shake(ctx, 12, end);
      return end;
    }
    // Great Quake: seluruh papan bergetar, gelombang raksasa menyapu empat arah.
    veil(st, t0, 2600, '#04142a', 0.6);
    st.act(t0, 900, (g, p, ms) => quakeBubble(g, from.x, from.y, S * 0.9 * ease.out(p), ms, 1));
    title(st, t0 + 100, 'GREAT QUAKE!', from.x, from.y - S * 1.3, S, '#e8f4ff', 0.46);
    for (let i = 0; i < 4; i++) shake(ctx, 5 + i * 3, t0 + 150 + i * 200);
    const end = t0 + 950;
    st.freeze(end, 180);
    dome(st, end, from, S * 2.2, '#cfe8ff', '#3f8cff');
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const edge = polar(from, a, S * 4.5);
      st.act(end, 1100, (g, p, ms) => {
        const fade = 1 - ease.in(clamp((p - 0.6) / 0.4));
        waveRibbon(g, from.x, from.y, edge.x, edge.y, ease.out(clamp(p * 1.8)), 0, ms, { color: '#4d9cff', core: '#e8f6ff', width: S * 1.1 * fade + 1, amp: S * 0.28, waves: 2.5 });
      });
    }
    for (let i = 0; i < 3; i++) st.act(end + i * 150, 800, (g, p) => shockRing(g, from.x, from.y, p, S * (3 + i), '#dff0ff', 9));
    for (const [i, v] of pushed.entries()) hit(st, end + 260 + i * 50, v, '#cfe8ff', '#ffffff', 0.8, 0);
    for (const v of others) hit(st, end + 200, v, '#cfe8ff', '#ffffff', 1, 0);
    flash(ctx, '#e8f4ff', end, 0.6);
    shake(ctx, 22, end);
    shake(ctx, 12, end + 350);
    shake(ctx, 7, end + 700);
    return end;
  },
};

// ----- Kenpachi -----
const REIATSU = '#ffd83a';

/** Gagang berbalut perban putih dengan sehelai kain menjuntai di pangkalnya; dari `x0` sampai `x1` (satuan L). */
function bandagedGrip(g: G, L: number, x0: number, x1: number, h: number) {
  g.fillStyle = '#e9e2d0';
  g.strokeStyle = '#3a2f22';
  g.lineWidth = Math.max(1, L * 0.008);
  g.fillRect(L * x0, (-L * h) / 2, L * (x1 - x0), L * h);
  g.strokeRect(L * x0, (-L * h) / 2, L * (x1 - x0), L * h);
  g.beginPath();
  for (let u = x0 + 0.04; u < x1; u += 0.045) {
    g.moveTo(L * u, (-L * h) / 2);
    g.lineTo(L * (u - 0.035), (L * h) / 2);
  }
  g.stroke();
  g.beginPath();
  g.moveTo(L * x0, 0);
  g.quadraticCurveTo(L * (x0 - 0.1), L * 0.01, L * (x0 - 0.08), L * 0.12);
  g.lineTo(L * (x0 - 0.12), L * 0.11);
  g.quadraticCurveTo(L * (x0 - 0.13), -L * 0.02, L * x0, -L * 0.025);
  g.closePath();
  g.fill();
  g.stroke();
}

/** Bilah baja: isi `outline`, garis tepi gelap, pijar kuning. */
function blade(g: G, L: number, outline: [number, number][]) {
  const steel = g.createLinearGradient(0, -L * 0.12, 0, L * 0.3);
  steel.addColorStop(0, '#6d778c');
  steel.addColorStop(0.45, '#c9d1de');
  steel.addColorStop(1, '#f6f8ff');
  g.save();
  g.shadowColor = REIATSU;
  g.shadowBlur = L * 0.12;
  g.fillStyle = steel;
  g.beginPath();
  for (const [u, v] of outline) g.lineTo(L * u, L * v);
  g.closePath();
  g.fill();
  g.restore();
  g.strokeStyle = '#1e2330';
  g.lineWidth = Math.max(1.5, L * 0.012);
  g.lineJoin = 'round';
  g.stroke();
}

/** Zanpakuto tersegel: katana panjang dengan mata bergerigi penuh sompal. `flip` = sisi mata mengikuti arah ayunan. */
function katana(g: G, x: number, y: number, a: number, L: number, flip = 1) {
  if (L <= 1) return;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(1, flip);
  g.globalCompositeOperation = 'source-over';
  bandagedGrip(g, L, -0.26, 0, 0.055);
  // Punggung bilah mulus agak melengkung, lalu ujung, lalu mata yang sompal tak beraturan.
  const outline: [number, number][] = [[0, -0.035], [0.35, -0.052], [0.7, -0.062], [0.95, -0.055], [1.06, -0.02]];
  const chips = [0.0, 0.03, -0.008, 0.02, -0.018, 0.012, 0.028, -0.012, 0.008, -0.022, 0.024, -0.004, 0.016, -0.015, 0.01];
  chips.forEach((c, i) => outline.push([0.96 - (i / (chips.length - 1)) * 0.96, 0.045 + c]));
  blade(g, L, outline);
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = Math.max(1, L * 0.008);
  g.beginPath();
  g.moveTo(L * 0.04, -L * 0.012);
  g.quadraticCurveTo(L * 0.5, -L * 0.03, L * 0.97, -L * 0.028);
  g.stroke();
  // Tsuba lonjong.
  g.fillStyle = '#b8892c';
  g.beginPath();
  g.ellipse(0, 0, L * 0.022, L * 0.075, 0, 0, TAU);
  g.fill();
  g.stroke();
  g.restore();
}

/** Nozarashi: bilah sabit raksasa berbadan gelap dengan ujung runcing panjang, tepi terang, dan jumbai di pangkalnya. */
function cleaver(g: G, x: number, y: number, a: number, L: number, flip = 1) {
  if (L <= 1) return;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(1, flip);
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  bandagedGrip(g, L, -0.3, 0.4, 0.05);
  // Sisi mata (+y): lengkung besar dari ujung runcing kembali ke pangkal.
  const edge = () => {
    g.quadraticCurveTo(L * 1.18, L * 0.26, L * 0.74, L * 0.29);
    g.quadraticCurveTo(L * 0.46, L * 0.28, L * 0.33, L * 0.07);
  };
  const body = g.createLinearGradient(0, -L * 0.15, 0, L * 0.3);
  body.addColorStop(0, '#262833');
  body.addColorStop(0.6, '#4a4f60');
  body.addColorStop(1, '#8d95a8');
  g.save();
  g.shadowColor = REIATSU;
  g.shadowBlur = L * 0.14;
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(L * 0.33, -L * 0.09);
  g.quadraticCurveTo(L * 0.85, -L * 0.17, L * 1.36, -L * 0.2);
  edge();
  g.closePath();
  g.fill();
  g.restore();
  g.strokeStyle = '#14151d';
  g.lineWidth = Math.max(1.5, L * 0.012);
  g.stroke();
  // Pita tajam yang berkilat di sepanjang mata.
  g.strokeStyle = '#f4f6ff';
  g.lineWidth = Math.max(1.5, L * 0.028);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(L * 1.33, -L * 0.18);
  edge();
  g.stroke();
  // Jumbai merah gelap menjuntai dari punggung pangkal bilah.
  g.fillStyle = '#4a1712';
  g.strokeStyle = '#1c0806';
  g.lineWidth = Math.max(1, L * 0.008);
  g.beginPath();
  g.moveTo(L * 0.4, -L * 0.1);
  g.quadraticCurveTo(L * 0.45, -L * 0.25, L * 0.28, -L * 0.29);
  g.lineTo(L * 0.13, -L * 0.27);
  g.lineTo(L * 0.2, -L * 0.25);
  g.lineTo(L * 0.14, -L * 0.21);
  g.quadraticCurveTo(L * 0.34, -L * 0.2, L * 0.36, -L * 0.1);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

/** Tebasan liar: bilah bertepi compang-camping dengan inti hitam. */
function ragged(st: Stage, at: number, c: Point, a: number, len: number, width: number, seed: number, dur = 480) {
  st.act(at, dur, (g, p) => {
    const reach = ease.out(clamp(p * 3.2));
    if (reach <= 0) return;
    const rand = rng(seed);
    g.translate(c.x, c.y);
    g.rotate(a);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1 - ease.in(clamp((p - 0.45) / 0.55));
    g.shadowColor = REIATSU;
    g.shadowBlur = width * 0.6;
    for (const [w, color] of [[width, REIATSU], [width * 0.6, '#fffbe0'], [width * 0.28, '#120a00']] as const) {
      const pts: [number, number][] = [];
      const n = 12;
      for (const m of [-1, 1]) {
        for (let i = 0; i <= n; i++) {
          const u = m < 0 ? i / n : 1 - i / n;
          const th = Math.sin(Math.PI * u) * w * 0.5 * (i % 2 ? 1 : 0.45 + rand() * 0.3);
          pts.push([-len / 2 + len * u * reach, m * th]);
        }
      }
      g.fillStyle = color;
      g.beginPath();
      for (const [x, y] of pts) g.lineTo(x, y);
      g.fill();
    }
  });
}

/** Aura tekanan roh: lidah runcing kuning di sekeliling Kenpachi. */
const pressure = (st: Stage, at: number, dur: number, from: Point, scale: number) =>
  st.act(at, dur, (g, p, ms) => aura(g, from.x, from.y, from.size * scale, ms, '#c99a00', '#fff3a0', ease.pulse(p, 0.15, 0.8)));

const kenpachi: HeroFx = {
  // Kendo Penuh: Kenpachi baru maju sesudah tebasannya selesai.
  moveAt: (tier) => (tier === 1 ? 1600 : undefined),
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    if (tier === 0) {
      // Wild Slash: tiga sabetan liar tak beraturan.
      veil(st, t0, 1200, '#120c00', 0.4);
      pressure(st, t0, 800, from, 0.7);
      st.act(t0 + 150, 280, (g, p) => bladeLine(g, from.x, from.y, to.x, to.y, ease.out(p), 1 - p, { color: REIATSU, width: S * 0.5 }));
      const end = t0 + 420;
      ragged(st, end - 40, to, 0.7, S * 3, S * 0.7, 11);
      ragged(st, end + 90, to, -0.9, S * 2.7, S * 0.55, 23);
      ragged(st, end + 210, to, 0.1, S * 3.4, S * 0.6, 37);
      for (let i = 0; i < 3; i++) shake(ctx, 7, end + i * 120);
      st.freeze(end, 90);
      st.act(end, 700, (g, ms) => burst(g, to.x, to.y, ms, { colors: [REIATSU, '#ffffff'], count: 30, speed: S * 1.7, life: 650, size: 2.4, seed: 71 }));
      title(st, t0 + 100, 'HA HA HA!', from.x, from.y - S, S, REIATSU, 0.34);
      return end;
    }
    if (tier === 1) {
      // Kendo Penuh: kuda-kuda, lalu satu belahan; semua tebasan searah dengan ayunan golok.
      veil(st, t0, 1900, '#100a00', 0.6);
      pressure(st, t0, 1300, from, 1);
      const dir = to.x >= from.x ? 1 : -1;
      const high = ang - dir * 1.9;
      const reach = Math.hypot(to.x - from.x, to.y - from.y) + S * 0.5;
      const chopAt = t0 + 820, swing = 140;
      const end = chopAt + swing;
      st.act(t0 + 150, end - t0 + 150, (g, p, ms) => {
        const chop = ease.in(clamp((ms - (chopAt - t0 - 150)) / swing));
        g.globalAlpha = 1 - ease.in(clamp((p - 0.88) / 0.12));
        katana(g, from.x, from.y, high + (ang - high) * chop, reach * ease.back(clamp(ms / 300)), dir);
      });
      swingArc(st, chopAt, swing, from, reach, high, ang, REIATSU);
      title(st, t0 + 200, 'KENDO…', from.x, from.y + S, S, '#fff3a0', 0.38);
      // Arah gerak bilah saat mengenai sasaran: tegak lurus garis serang.
      const cut = ang + (dir * Math.PI) / 2;
      st.freeze(end, 180);
      ragged(st, end, to, cut, S * 4, S * 0.8, 53, 700);
      hit(st, end, to, REIATSU, '#fff8c8', 1.6, 0);
      for (const [i, v] of others.entries()) {
        ragged(st, end + 70 + i * 60, v, cut, S * 2.6, S * 0.55, 61 + i);
        hit(st, end + 90 + i * 60, v, REIATSU, '#fff8c8', 0.9, 0);
      }
      flash(ctx, '#fff8c8', end, 0.5);
      shake(ctx, 15, end);
      return end;
    }
    // Nozarashi: penutup mata lepas, tekanan meledak, golok raksasa dihantamkan membelah jalur.
    veil(st, t0, 3200, '#0d0800', 0.75);
    st.act(t0, 500, (g, p) => {
      // Kilatan mata yang terbuka: pijar saja, tanpa garis silang.
      const r = S * 1.4 * ease.pulse(p, 0.35, 0.55);
      glow(g, from.x + S * 0.12, from.y - S * 0.12, r * 0.6, REIATSU, 1);
    });
    for (let i = 0; i < 3; i++) st.act(t0 + 420 + i * 130, 500, (g, p) => shockRing(g, from.x, from.y, p, S * (2 + i), REIATSU, 7));
    pressure(st, t0 + 400, 1900, from, 1.7);
    st.act(t0 + 400, 1900, (g, p, ms) => floatingRocks(g, from.x, from.y, S, ms, ease.pulse(p, 0.1, 0.8)));
    for (let i = 0; i < 4; i++) shake(ctx, 5 + i * 2, t0 + 450 + i * 250);
    title(st, t0 + 550, 'NOME, NOZARASHI!', st.w / 2, S * 1.1, S, REIATSU, 0.5);
    const end = t0 + 1900;
    const high = -Math.PI / 2 - (to.x >= from.x ? 0.3 : -0.3);
    let turn = ang - high;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const reach = Math.hypot(to.x - from.x, to.y - from.y) + S * 1.2;
    swingArc(st, end - 150, 150, from, reach, high, high + turn, REIATSU);
    // Satu belahan saja, searah jalur (tebasan melintang di atasnya membuatnya tampak seperti tanda +).
    for (const [i, v] of others.entries()) ragged(st, end + 90 + i * 70, v, ang, S * 1.6, S * 0.45, 93 + i);
    st.act(t0 + 900, 1350, (g, p, ms) => {
      const chop = ease.in(clamp((ms - (end - t0 - 900 - 150)) / 150));
      g.globalAlpha = 1 - ease.in(clamp((p - 0.82) / 0.18));
      cleaver(g, from.x, from.y, high + turn * chop, reach * ease.back(clamp(ms / 450)), Math.sign(turn) || 1);
    });
    st.freeze(end, 240);
    const far = polar(to, ang, S * 3);
    ragged(st, end, { x: (from.x + far.x) / 2, y: (from.y + far.y) / 2, size: S }, ang, Math.hypot(far.x - from.x, far.y - from.y), S * 2, 79, 900);
    st.act(end + 60, 500, (g, p) => bladeLine(g, from.x, from.y, far.x, far.y, ease.out(clamp(p * 4)), 1 - ease.in(p), { color: '#ffffff', width: S * 0.3 }));
    hit(st, end, to, REIATSU, '#fff8c8', 2.2, 0);
    for (const [i, v] of others.entries()) hit(st, end + 60 + i * 70, v, REIATSU, '#fff8c8', 1.2, 0);
    for (let i = 1; i <= 3; i++) {
      const c = { x: lerp(from.x, far.x, i / 3), y: lerp(from.y, far.y, i / 3) };
      st.act(end + i * 60, 1100, (g, ms) => debris(g, c.x, c.y, ms, { speed: S * 2, size: S * 0.11, count: 14, life: 1000, color: '#6b584a', seed: i * 7 }));
    }
    flash(ctx, '#fff8c8', end, 0.85);
    shake(ctx, 22, end);
    shake(ctx, 11, end + 420);
    return end;
  },
};

// ----- Escanor -----
/** Matahari kecil: inti putih-kuning, korona lidah api berputar. */
function sun(g: G, x: number, y: number, r: number, ms: number, alpha = 1) {
  if (r <= 1 || alpha <= 0.02) return;
  glow(g, x, y, r * 2.6, '#ff8a1a', 0.7 * alpha);
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = rgba('#ff7a00', 0.75 * alpha);
  g.beginPath();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU + ms / 600;
    const d = r * (i % 2 ? 1.02 : 1.28 + 0.18 * Math.sin(ms / 70 + i * 2.3));
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.fill();
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, rgba('#fffbe0', alpha));
  grad.addColorStop(0.6, rgba('#ffd23a', alpha));
  grad.addColorStop(1, rgba('#ff5a00', alpha));
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}

const escanor: HeroFx = {
  // Jurus 1: avatar menerjang bersamaan dengan tinjunya (mulai 320 ms, tiba 220 ms kemudian).
  moveAt: (tier) => (tier === 0 ? 320 : undefined),
  slide: (tier) => (tier === 0 ? 220 : undefined),
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    if (tier === 0) {
      // Pukulan Matahari: tinju ditarik sedikit, lalu menerjang ke sasaran di depan avatar.
      veil(st, t0, 1100, '#1f0e00', 0.4);
      const end = t0 + 540;
      const dist = Math.hypot(to.x - from.x, to.y - from.y);
      st.act(t0, 800, (g, p) => {
        const t = p * 800;
        const d = t < 320 ? lerp(S * 0.7, S * 0.35, ease.out(t / 320)) : lerp(S * 0.35, dist + S * 0.3, ease.out(clamp((t - 320) / 220)));
        const c = polar(from, ang, d);
        g.globalAlpha = 1 - ease.in(clamp((p - 0.8) / 0.2));
        glow(g, c.x, c.y, S * 0.9, '#ffb020', 0.8);
        fist(g, c.x, c.y, S * 0.5, ang);
      });
      st.freeze(end, 130);
      starburst(st, end, to, S * 1.6, '#ffb020');
      hit(st, end, to, '#ffb020', '#fff0b8', 1.5, 0);
      shake(ctx, 13, end);
      return end;
    }
    if (tier === 1) {
      veil(st, t0, 1800, '#220800', 0.45);
      const above = { x: from.x, y: Math.max(S, from.y - S * 1.1), size: S };
      st.act(t0, 750, (g, p, ms) => sun(g, above.x, above.y, S * 0.6 * ease.out(p), ms));
      st.act(t0 + 750, 400, (g, p, ms) => {
        const k = ease.in(p);
        sun(g, lerp(above.x, to.x, k), lerp(above.y, to.y, k), S * 0.6, ms);
        embers(g, lerp(above.x, to.x, k), lerp(above.y, to.y, k), ms, { colors: ['#ff8a1a', '#ffd23a'], count: 18, width: S, rise: S * 0.8, size: S * 0.1 });
      });
      title(st, t0 + 150, 'CRUEL SUN', above.x, above.y - S * 0.9, S, '#ffb020', 0.36);
      const end = t0 + 1140;
      st.freeze(end, 120);
      dome(st, end, to, S * 1.5, '#ff9a1a', '#e82a00');
      st.act(end, 1100, (g, p, ms) => fire(g, to.x, to.y + S * 0.45, S * 1.1, ms, ['#e82a00', '#ff9a1a', '#fff0b8'], 1 - p));
      for (const v of others) hit(st, end + 150, v, '#ff5a00', '#ffd23a', 0.9, 0);
      flash(ctx, '#ffd0a0', end, 0.5);
      shake(ctx, 12, end);
      return end;
    }
    // The One: tengah hari. Mahkota matahari menyala di belakang Escanor, hening, satu tebasan, lalu jalurnya terbakar.
    veil(st, t0, 3200, '#1c0b00', 0.75);
    const chop = t0 + 1350;
    const end = chop + 380;
    st.act(t0, 2300, (g, p, ms) => {
      const k = ease.out(clamp(ms / 800));
      corona(g, from.x, from.y, S * (0.55 + 0.25 * k), S * 2.4 * k, ms, ease.pulse(p, 0.1, 0.82));
    });
    st.act(t0 + 200, 1500, (g, p, ms) => embers(g, from.x, from.y + S * 0.4, ms, { colors: ['#ffc030', '#fff0b8'], count: 30, width: S * 1.6, rise: S * 2.2, size: S * 0.09 * (1 - p * 0.5) }));
    title(st, t0 + 350, 'THE ONE', from.x, from.y - S * 1.7, S, '#fff0b8', 0.6);
    // Tinju raksasa melesat menembus seluruh jalur.
    const far = polar(to, ang, S * 1.6);
    st.act(chop - 350, end - chop + 800, (g, _p, ms) => {
      const pull = ease.out(clamp(ms / 350)), go = ease.in(clamp((ms - 350) / (end - chop)));
      const c = { x: lerp(from.x - Math.cos(ang) * S * 0.6 * pull, far.x, go), y: lerp(from.y - Math.sin(ang) * S * 0.6 * pull, far.y, go) };
      g.globalAlpha = 1 - ease.in(clamp((ms - (end - chop + 500)) / 300));
      if (go > 0) bladeLine(g, from.x, from.y, c.x, c.y, 1, 0.8, { color: '#ffc030', width: S * 0.9 });
      glow(g, c.x, c.y, S * 1.7, '#ffb020', 0.85);
      fist(g, c.x, c.y, S * (0.6 + 0.3 * pull), ang);
    });
    // Gelombang hantaman menyebar ke sekitar sasaran.
    for (let i = 0; i < 3; i++) st.act(end + i * 130, 800, (g, p) => shockRing(g, to.x, to.y, p, S * (1.8 + i * 0.7), i % 2 ? '#fff0b8' : '#ffb020', 9 - i * 2));
    st.freeze(chop + 90, 220);
    // Jalurnya menyala berurutan: ledakan matahari dari dekat ke jauh.
    const length = Math.hypot(far.x - from.x, far.y - from.y);
    const count = Math.max(2, Math.round((length - S) / S));
    for (let i = 0; i < count; i++) {
      const d = S + ((length - S) * i) / Math.max(1, count - 1);
      const c = polar(from, ang, d);
      dome(st, end + i * 70, c, S * 0.95, '#ffc030', '#e85a00');
      st.act(end + i * 70, 900, (g, p, ms) => flames(g, c.x, c.y + S * 0.3, ms, { colors: ['#e85a00', '#ffc030', '#fff0b8'], width: S * 0.7, rise: S * 1.3, size: S * 0.13, alpha: 1 - p }));
    }
    hit(st, end + 60, to, '#ffb020', '#fff0b8', 1.9, 130);
    for (const [i, v] of others.entries()) hit(st, end + 100 + i * 70, v, '#ffb020', '#fff0b8', 1.1, 0);
    flash(ctx, '#fffbe0', end, 0.85);
    shake(ctx, 19, end);
    shake(ctx, 9, end + 400);
    return end;
  },
};

/** Mahkota matahari: cincin sinar dengan tengah kosong supaya bidaknya tetap terlihat. */
function corona(g: G, x: number, y: number, inner: number, outer: number, ms: number, alpha: number) {
  if (alpha <= 0.02 || outer <= inner) return;
  g.globalCompositeOperation = 'lighter';
  const grad = g.createRadialGradient(x, y, inner * 0.8, x, y, outer);
  grad.addColorStop(0, rgba('#fff6c0', 0));
  grad.addColorStop(0.12, rgba('#fff6c0', 0.9 * alpha));
  grad.addColorStop(0.45, rgba('#ffa516', 0.45 * alpha));
  grad.addColorStop(1, rgba('#ff5a00', 0));
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, outer, 0, TAU);
  g.arc(x, y, inner * 0.8, 0, TAU, true);
  g.fill();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU + ms / 2600;
    const tip = lerp(inner, outer, (i % 2 ? 0.55 : 0.9) + 0.1 * Math.sin(ms / 120 + i));
    g.fillStyle = rgba('#ffd23a', 0.75 * alpha);
    g.beginPath();
    g.moveTo(x + Math.cos(a - 0.07) * inner, y + Math.sin(a - 0.07) * inner);
    g.lineTo(x + Math.cos(a) * tip, y + Math.sin(a) * tip);
    g.lineTo(x + Math.cos(a + 0.07) * inner, y + Math.sin(a + 0.07) * inner);
    g.fill();
  }
}

// ----- Reiner -----
const ARMOR = '#e6d2ae';
const ARMOR_EDGE = '#8a6a3a';

/** Lapisan zirah menutup dari kaki ke kepala, sekeping demi sekeping, lalu berkilat. */
function armorUp(st: Stage, at: number, to: Point) {
  const S = to.size;
  const bands = [[0.3, 0.46], [0.06, 0.52], [-0.18, 0.56], [-0.42, 0.44], [-0.64, 0.26]];
  st.act(at, 1100, (g, p) => {
    const fade = 1 - ease.in(clamp((p - 0.72) / 0.28));
    g.globalCompositeOperation = 'source-over';
    g.lineJoin = 'round';
    bands.forEach(([y, half], i) => {
      const q = ease.back(clamp((p - i * 0.07) / 0.18));
      if (q <= 0) return;
      // Keping kiri dan kanan mengatup ke tengah.
      for (const m of [-1, 1]) {
        const off = m * S * 0.9 * (1 - clamp(q));
        g.globalAlpha = 0.9 * fade * clamp(q);
        g.fillStyle = ARMOR;
        g.strokeStyle = ARMOR_EDGE;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(to.x + off, to.y + y * S);
        g.lineTo(to.x + off + m * half * S, to.y + y * S - S * 0.04);
        g.lineTo(to.x + off + m * half * S * 0.86, to.y + y * S + S * 0.2);
        g.lineTo(to.x + off, to.y + y * S + S * 0.24);
        g.closePath();
        g.fill();
        g.stroke();
      }
    });
  });
  st.act(at + 480, 450, (g, p) => {
    glow(g, to.x, to.y, S * (0.8 + p), '#fff0c8', 0.8 * (1 - p));
    shockRing(g, to.x, to.y, p, S * 1.2, ARMOR, 4);
  });
}

const reiner: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    const side = to.x >= from.x ? 1 : -1;
    if (tier === 0) {
      // Tackle: Titan Berzirah muncul dan menyeruduk dengan bahu.
      veil(st, t0, 1400, '#1c1204', 0.4);
      strike(st, t0, from, '#ffd23a');
      const end = t0 + 800;
      const base = { x: from.x, y: from.y + S * 0.5, size: S };
      const goal = { x: to.x - side * S * 0.75, y: to.y + S * 0.6, size: S };
      st.act(t0 + 100, 1150, (g, p, ms) => {
        const grow = ease.back(clamp(ms / 260));
        const go = ease.in(clamp((ms - 380) / 320));
        runner(g, lerp(base.x, goal.x, go), lerp(base.y, goal.y, go), S * 0.95 * grow, side, go > 0 ? go * 9 : 0.6, 1 - ease.in(clamp((p - 0.78) / 0.22)));
      });
      dustTrail(st, t0 + 500, base, goal, 6);
      st.freeze(end, 140);
      starburst(st, end, to, S * 1.5, ARMOR);
      hit(st, end, to, '#c89a5a', '#fff0d8', 1.4, 0);
      windCone(st, end, to, ang, '#fff0d8', 3);
      title(st, end, 'TACKLE!', to.x, to.y - S * 1.3, S, ARMOR, 0.36);
      shake(ctx, 13, end);
      return end;
    }
    if (tier === 1) {
      // Armor: zirah mengatup di tubuh Reiner sendiri.
      const end = t0 + 650;
      veil(st, t0, 1600, '#1c1204', 0.4);
      st.act(t0, 500, (g, p) => glow(g, from.x, from.y, S * 1.2, '#ffd27a', ease.pulse(p, 0.4, 0.6)));
      armorUp(st, t0 + 300, from);
      shake(ctx, 6, t0 + 780);
      title(st, t0 + 200, 'ARMOR!', from.x, from.y - S, S, ARMOR, 0.38);
      return end;
    }
    // Shoulder Charge: petir, Titan Berzirah bangkit lalu menyeruduk sepanjang jalur.
    veil(st, t0, 2900, '#1a0f00', 0.62);
    strike(st, t0, from, '#ffd23a');
    flash(ctx, '#fff0b0', t0 + 40, 0.65);
    const start = { x: from.x, y: from.y + S * 0.5, size: S };
    const goal = { x: to.x + Math.cos(ang) * S * 1.3, y: to.y + Math.sin(ang) * S * 1.3 + S * 0.5, size: S };
    const run = t0 + 1050;
    const end = t0 + 1450;
    st.act(t0 + 150, 1900, (g, p, ms) => {
      const grow = ease.back(clamp(ms / 320));
      const go = ease.in(clamp((ms - (run - t0 - 150)) / 520));
      // Sebelum berlari: kuda-kuda merunduk, lalu langkah cepat.
      runner(g, lerp(start.x, goal.x, go), lerp(start.y, goal.y, go), S * 1.2 * grow, side, go > 0 ? go * 14 : 0.7 + Math.sin(ms / 160) * 0.12, 1 - ease.in(clamp((p - 0.82) / 0.18)));
    });
    vapor(st, t0 + 120, 1100, start.x, start.y, S);
    title(st, t0 + 450, 'SHOULDER CHARGE!', st.w / 2, S * 1.1, S, ARMOR, 0.5);
    for (let i = 0; i < 4; i++) shake(ctx, 9, run + i * 100);
    dustTrail(st, run + 60, start, goal, 9);
    st.freeze(end, 190);
    starburst(st, end, to, S * 2.4, '#c89a5a');
    hit(st, end, to, '#c89a5a', '#fff0d8', 2, 0);
    for (const [i, v] of others.entries()) hit(st, end + 60 + i * 80, v, '#c89a5a', '#fff0d8', 1.2, 0);
    st.act(end, 1200, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.6, size: S * 0.13, count: 28, life: 1100, color: '#7a5a40' }));
    shake(ctx, 20, end);
    shake(ctx, 10, end + 400);
    return end;
  },
};

// ----- Might Guy -----
const GATE_RED = '#ff2a1a';

/** Harimau dari tekanan udara (rancangan sendiri): wajah bertaring yang menghadap ke arah laju. */
export function tiger(g: G, x: number, y: number, r: number, a: number, alpha: number) {
  if (r <= 1 || alpha <= 0.02) return;
  glow(g, x, y, r * 1.8, '#bfe6ff', 0.75 * alpha);
  g.save();
  g.translate(x, y);
  // Wajah tetap tegak, condong sedikit mengikuti arah laju.
  g.rotate(Math.sin(a) * 0.35 * (Math.cos(a) >= 0 ? 1 : -1));
  g.scale(r, r);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  g.lineJoin = 'round';
  const shape = (pts: number[], fill: string) => {
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  const STRIPE = '#2b3350';
  shape([-0.95, -0.95, -0.45, -0.72, 0.45, -0.72, 0.95, -0.95, 0.9, -0.35, 1.2, 0.05, 0.9, 0.2, 1.1, 0.55, 0.6, 0.6, 0.35, 1.0, -0.35, 1.0, -0.6, 0.6, -1.1, 0.55, -0.9, 0.2, -1.2, 0.05, -0.9, -0.35], '#f7faff');
  shape([-0.5, 0.15, 0.5, 0.15, 0.36, 0.95, -0.36, 0.95], '#3a0a12'); // mulut menganga
  for (const m of [-1, 1]) {
    shape([m * 0.42, 0.15, m * 0.28, 0.15, m * 0.32, 0.55], '#ffffff'); // taring atas
    shape([m * 0.34, 0.95, m * 0.2, 0.95, m * 0.26, 0.62], '#ffffff'); // taring bawah
    shape([m * 0.62, -0.28, m * 0.16, -0.12, m * 0.55, -0.08], '#4fd8ff'); // mata
    shape([m * 0.72, -0.62, m * 0.28, -0.4, m * 0.66, -0.46], STRIPE); // loreng
    shape([m * 1.05, 0.08, m * 0.62, 0.14, m * 0.98, 0.28], STRIPE);
    shape([m * 0.98, -0.28, m * 0.68, -0.14, m * 0.96, -0.08], STRIPE);
    shape([m * 0.9, 0.45, m * 0.6, 0.42, m * 0.85, 0.56], STRIPE);
    shape([m * 0.95, -0.8, m * 0.66, -0.66, m * 0.82, -0.5], '#c9d6ee'); // telinga
  }
  for (const k of [-0.66, -0.52, -0.38]) shape([-0.16, k, 0.16, k, 0, k + 0.09], STRIPE);
  shape([-0.16, -0.05, 0.16, -0.05, 0, 0.14], '#c25a70'); // hidung
  g.restore();
}

/** Siluet tendangan terbang (baju hijau, pemanas kaki jingga); ujung kaki di (x, y), menghadap `a`. */
function kicker(g: G, x: number, y: number, S: number, a: number) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(S, Math.cos(a) < 0 ? -S : S);
  g.globalCompositeOperation = 'source-over';
  const GREEN = '#1f9a4c', LINE = '#052a14';
  g.shadowColor = '#7dffa0';
  g.shadowBlur = S * 0.35;
  limb(g, [-1.0, -0.05, -1.3, 0.45, -1.75, 0.3], 0.24, '#167a3b', LINE); // kaki belakang menekuk
  limb(g, [-1.55, 0.35, -1.78, 0.3], 0.22, '#e8791c', LINE);
  limb(g, [-1.2, -0.3, -1.65, -0.55, -1.95, -0.3], 0.15, '#167a3b', LINE); // lengan belakang
  limb(g, [-1.35, -0.3, -0.95, -0.05], 0.42, GREEN, LINE); // badan
  limb(g, [-0.95, -0.05, -0.1, 0], 0.27, GREEN, LINE); // kaki tendang
  limb(g, [-0.55, -0.02, -0.14, 0], 0.27, '#ff9a2a', LINE);
  limb(g, [-0.06, -0.1, 0.02, 0.12], 0.14, '#1f3a8a', LINE); // sandal
  limb(g, [-1.25, -0.3, -0.85, -0.55, -0.6, -0.35], 0.15, GREEN, LINE); // lengan depan
  g.shadowBlur = 0;
  g.fillStyle = '#f1c39a';
  g.strokeStyle = LINE;
  g.lineWidth = 0.04;
  g.beginPath();
  g.arc(-1.5, -0.52, 0.24, 0, TAU);
  g.fill();
  g.stroke();
  g.fillStyle = '#10090a';
  g.beginPath();
  g.arc(-1.5, -0.55, 0.28, Math.PI * 0.92, Math.PI * 2.08);
  g.closePath();
  g.fill();
  g.restore();
}

/** Naga merah Night Guy: badan bersisik meliuk dari `a` menuju kepala di ujungnya. */
function dragon(g: G, a: Point, b: Point, reach: number, ms: number, alpha: number) {
  if (reach <= 0.02 || alpha <= 0.02) return;
  const S = a.size;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
  // Lintasan meliuk; ekor memanjang di belakang titik awal supaya badannya panjang.
  const at = (u: number) => {
    const off = Math.sin(u * 8 - ms / 90) * S * 0.95 * Math.min(1, Math.abs(reach - u) * 3 + 0.15);
    return { x: a.x + ux * len * u - uy * off, y: a.y + uy * len * u + ux * off };
  };
  const tail = reach - 1.15;
  const n = 48;
  const spine = Array.from({ length: n + 1 }, (_, i) => {
    const u = lerp(tail, reach, i / n);
    const c = at(u), d = at(u + 0.01);
    const l = Math.hypot(d.x - c.x, d.y - c.y) || 1;
    const k = i / n;
    return { x: c.x, y: c.y, nx: -(d.y - c.y) / l, ny: (d.x - c.x) / l, tx: (d.x - c.x) / l, ty: (d.y - c.y) / l, w: S * (0.04 + 0.36 * Math.min(1, k * 1.5)) };
  });
  g.save();
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  g.lineJoin = 'round';
  const poly = (pts: number[], fill: string, line = '#3a0000', w = S * 0.045) => {
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = line;
    g.lineWidth = w;
    g.stroke();
  };
  // Sirip punggung dan cakar di belakang badan.
  for (let i = 6; i < n - 4; i += 3) {
    const s = spine[i];
    poly([s.x + s.nx * s.w * 0.7, s.y + s.ny * s.w * 0.7, s.x + s.nx * s.w * 2 - s.tx * s.w, s.y + s.ny * s.w * 2 - s.ty * s.w, s.x + s.nx * s.w * 0.7 + s.tx * s.w, s.y + s.ny * s.w * 0.7 + s.ty * s.w], '#ffb02e');
  }
  for (const i of [20, 38]) {
    const s = spine[i];
    const kx = s.x - s.nx * s.w * 2, ky = s.y - s.ny * s.w * 2;
    g.lineCap = 'round';
    for (const [w, c] of [[S * 0.2, '#3a0000'], [S * 0.13, '#d8160c']] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(s.x, s.y);
      g.lineTo(kx, ky);
      g.stroke();
    }
    for (const f of [-0.6, 0, 0.6]) poly([kx - s.tx * S * 0.07, ky - s.ty * S * 0.07, kx - s.nx * S * 0.3 + s.tx * f * S * 0.3, ky - s.ny * S * 0.3 + s.ty * f * S * 0.3, kx + s.tx * S * 0.07, ky + s.ty * S * 0.07], '#ffe2a0', '#3a0000', S * 0.02);
  }
  // Badan mulus dengan perut terang.
  const side = (k: number) => spine.map((s) => [s.x + s.nx * s.w * k, s.y + s.ny * s.w * k]);
  g.shadowColor = GATE_RED;
  g.shadowBlur = S * 0.45;
  poly([...side(1), ...side(-1).reverse()].flat(), '#d8160c');
  g.shadowBlur = 0;
  poly([...side(-0.25), ...side(-0.85).reverse()].flat(), '#ff9a4a', '#ff9a4a', 1);
  g.strokeStyle = '#7a0600';
  g.lineWidth = S * 0.035;
  for (let i = 4; i < n - 2; i += 2) {
    const s = spine[i];
    g.beginPath();
    g.moveTo(s.x + s.nx * s.w * 0.85, s.y + s.ny * s.w * 0.85);
    g.quadraticCurveTo(s.x + s.tx * s.w * 0.9, s.y + s.ty * s.w * 0.9, s.x - s.nx * s.w * 0.2, s.y - s.ny * s.w * 0.2);
    g.stroke();
  }
  // Kepala.
  const h = spine[n];
  const dir = Math.atan2(h.ty, h.tx);
  g.translate(h.x, h.y);
  g.rotate(dir);
  g.scale(S * 1.15, Math.cos(dir) < 0 ? -S * 1.15 : S * 1.15);
  const flick = Math.sin(ms / 60) * 0.08;
  for (const [m, k] of [[-1, 1], [-1, 0.6], [1, 0.8]]) poly([-0.25, m * 0.25, -1.25 * k - 0.2, m * (0.75 + flick) * k + m * 0.15, -0.55, m * 0.1], '#ff7a1a', '#7a1c00', 0.03); // surai api
  poly([-0.3, -0.32, -1.15, -0.95, -0.85, -0.55, -1.3, -0.55, -0.45, -0.22], '#ffe2a0', '#5a3000', 0.035); // tanduk
  poly([-0.35, 0.12, 0.15, 0.2, 0.95, 0.62, 0.55, 0.66, -0.15, 0.55, -0.45, 0.35], '#b00e06', '#3a0000', 0.04); // rahang bawah
  poly([0.05, 0.14, 0.95, 0.04, 0.9, 0.52], '#4a0000', '#4a0000', 0.01); // rongga mulut
  poly([-0.45, -0.3, -0.05, -0.46, 0.35, -0.3, 0.75, -0.36, 1.12, -0.18, 1.2, 0, 0.95, 0.06, 0.3, 0.08, -0.45, 0.24], '#e41d10', '#3a0000', 0.045); // rahang atas
  for (const x of [0.4, 0.62, 0.84]) poly([x, 0.06, x + 0.12, 0.05, x + 0.05, x > 0.8 ? 0.32 : 0.24], '#ffffff', '#c9b0a0', 0.012);
  for (const x of [0.5, 0.72]) poly([x, 0.47 + (x - 0.5) * 0.3, x + 0.1, 0.52 + (x - 0.5) * 0.3, x + 0.07, 0.3], '#ffffff', '#c9b0a0', 0.012);
  poly([0.05, -0.26, 0.38, -0.2, 0.1, -0.1], '#fff27a', '#3a0000', 0.025); // mata
  g.strokeStyle = '#ffd86a';
  g.lineWidth = 0.05;
  g.lineCap = 'round';
  for (const m of [-1, 1]) {
    g.beginPath();
    g.moveTo(1.02, -0.1 + (m > 0 ? 0.12 : 0));
    g.bezierCurveTo(1.2, m * 0.75, 0.3, m * (0.95 + flick), -0.7, m * (0.7 - flick));
    g.stroke();
  }
  g.restore();
}

const guy: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    if (tier === 0) {
      // Dynamic Entry: siluet hijau melompat tinggi lalu menukik dengan satu kaki lurus.
      veil(st, t0, 1200, '#002a10', 0.35);
      const top = { x: lerp(from.x, to.x, 0.2), y: Math.max(S * 1.3, Math.min(from.y, to.y) - S * 1.4), size: S };
      const end = t0 + 650;
      const dive = Math.atan2(to.y - top.y, to.x - top.x);
      st.act(t0, 250, (g, p) => smokeCloud(g, from.x, from.y + S * 0.35, p, S * 0.8, 21, '#ffffff'));
      st.act(t0, 900, (g, p, ms) => {
        const up = ease.out(clamp(ms / 300)), down = ease.in(clamp((ms - 430) / 220));
        const x = lerp(lerp(from.x, top.x, up), to.x, down), y = lerp(lerp(from.y, top.y, up), to.y, down);
        g.globalAlpha = 1 - ease.in(clamp((p - 0.82) / 0.18));
        if (down > 0 && down < 1) for (const off of [-0.45, 0, 0.45]) bladeLine(g, x - Math.cos(dive) * S * 3 - Math.sin(dive) * off * S, y - Math.sin(dive) * S * 3 + Math.cos(dive) * off * S, x - Math.sin(dive) * off * S * 0.6, y + Math.cos(dive) * off * S * 0.6, 1, 0.85, { color: '#7dffa0', width: S * 0.2 });
        kicker(g, x, y, S * 0.9, ms < 430 ? (to.x >= from.x ? -0.5 : Math.PI + 0.5) : dive); // melambung dulu, lalu menukik
      });
      st.freeze(end, 150);
      starburst(st, end, to, S * 1.6, '#3fdc6a');
      hit(st, end, to, '#3fdc6a', '#e0ffe8', 1.3, 0);
      title(st, t0 + 120, 'DYNAMIC ENTRY!', top.x, top.y - S * 0.9, S, '#8fffab', 0.4);
      shake(ctx, 13, end);
      return end;
    }
    if (tier === 1) {
      // Hirudora: satu tinju, udara termampatkan menjadi harimau yang menerkam.
      veil(st, t0, 2100, '#220c00', 0.55);
      const palm = polar(from, ang, S * 0.6);
      st.act(t0, 1100, (g, p, ms) => aura(g, from.x, from.y, S * 0.8, ms, '#2fbf55', '#d8ffe0', ease.pulse(p, 0.15, 0.75)));
      charge(st, t0, 650, palm, S * 0.34, '#bfe6ff');
      const release = t0 + 650;
      punch(st, release - 120, 280, from, polar(from, ang, S * 0.9), S * 0.34, '#e8f6ff');
      const end = release + 430;
      st.act(release, 520, (g, p) => {
        const k = ease.in(clamp(p * 1.2));
        const x = lerp(palm.x, to.x, k), y = lerp(palm.y, to.y, k);
        bladeLine(g, palm.x, palm.y, x, y, 1, 0.8 * (1 - p), { color: '#cfeaff', width: S * 1.1 });
        tiger(g, x, y, S * (0.55 + 0.75 * k), ang, 1 - ease.in(clamp((p - 0.82) / 0.18)));
      });
      windCone(st, release, from, ang, '#ffffff', 4);
      st.freeze(end, 170);
      dome(st, end, to, S * 1.7, '#cfeaff', '#7fb6ff');
      hit(st, end, to, '#9fd4ff', '#ffffff', 1.7, 0);
      for (const v of others) hit(st, end + 60, v, '#9fd4ff', '#ffffff', 1, 0);
      title(st, t0 + 100, 'HIRUDORA!', from.x, from.y - S * 1.2, S, '#ffffff', 0.44);
      flash(ctx, '#eaf6ff', end, 0.55);
      shake(ctx, 16, end);
      return end;
    }
    // Night Guy: gerbang-gerbang terbuka, naga merah melesat meliuk, ruang pecah cahaya.
    veil(st, t0, 3600, '#160000', 0.8);
    for (let i = 0; i < 8; i++) {
      const at = t0 + i * 110;
      st.act(at, 420, (g, p) => shockRing(g, from.x, from.y, p, S * (0.8 + i * 0.16), i < 7 ? '#8affa0' : GATE_RED, 4));
      shake(ctx, 3 + i, at);
    }
    const release = t0 + 1550;
    st.act(t0 + 300, release - t0 - 200, (g, p, ms) => {
      const a = ease.pulse(p, 0.25, 0.9);
      aura(g, from.x, from.y, S * 1.5, ms, '#b00000', '#ff8a6a', a);
      floatingRocks(g, from.x, from.y, S, ms, a);
    });
    title(st, t0 + 500, 'EIGHTH GATE', st.w / 2, S * 1.1, S, '#ff8a7a', 0.38);
    title(st, release - 300, 'NIGHT GUY!!', st.w / 2, S * 1.9, S, '#ffffff', 0.7);
    const end = release + 520;
    st.act(release, 900, (g, p, ms) => {
      const reach = ease.in(clamp(p / 0.58));
      dragon(g, from, to, reach, ms, 1 - ease.in(clamp((p - 0.62) / 0.3)));
    });
    st.freeze(end, 300);
    st.act(end, 260, (g, p) => {
      // Sekejap ruang terbalik: latar memutih dengan garis hitam.
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = rgba('#ffffff', 0.9 * (1 - p));
      g.fillRect(0, 0, st.w, st.h);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + 0.2;
        bladeLine(g, to.x + Math.cos(a) * S * 0.6, to.y + Math.sin(a) * S * 0.6, to.x + Math.cos(a) * S * 7, to.y + Math.sin(a) * S * 7, 1, 1 - p, { color: '#000000', core: '#000000', width: S * 0.3 });
      }
    });
    dome(st, end + 80, to, S * 2.4, GATE_RED, '#5a0000');
    hit(st, end + 60, to, GATE_RED, '#ffd0c8', 2.3, 0);
    for (const [i, v] of others.entries()) hit(st, end + 100 + i * 70, v, GATE_RED, '#ffd0c8', 1.2, 0);
    st.act(end + 80, 1300, (g, ms) => burst(g, to.x, to.y, ms, { colors: [GATE_RED, '#ffffff'], count: 46, speed: S * 3.2, life: 1200, size: 3, seed: 83 }));
    st.act(end + 250, 1100, (g, p, ms) => embers(g, from.x, from.y + S * 0.3, ms, { colors: ['#9a9a9a', '#ff5a3a'], count: 26, width: S, rise: S * 2, size: S * 0.1 * (1 - p * 0.5) })); // tubuh terbakar habis
    flash(ctx, '#ffd0c8', end + 100, 0.7);
    shake(ctx, 24, end);
    shake(ctx, 12, end + 450);
    return end;
  },
};

// ----- Saitama -----
const GLOVE = '#e8251f';

/** Sarung tinju merah dengan manset putih, menghadap arah `a`. */
function glove(g: G, x: number, y: number, r: number, a: number) {
  if (r <= 0) return;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(r, Math.cos(a) < 0 ? -r : r);
  g.globalCompositeOperation = 'source-over';
  g.lineJoin = 'round';
  g.strokeStyle = '#4a0704';
  g.lineWidth = 0.09;
  const paint = (fill: string) => {
    g.fillStyle = fill;
    g.fill();
    g.stroke();
  };
  g.beginPath(); // manset
  g.moveTo(-1.5, -0.55);
  g.lineTo(-0.75, -0.62);
  g.lineTo(-0.75, 0.62);
  g.lineTo(-1.5, 0.55);
  g.closePath();
  paint('#f4f4f8');
  g.beginPath(); // kepalan
  g.moveTo(-0.8, -0.68);
  g.bezierCurveTo(-0.2, -1.05, 0.75, -0.95, 0.92, -0.5);
  g.bezierCurveTo(1.1, -0.1, 1.1, 0.35, 0.85, 0.62);
  g.bezierCurveTo(0.35, 0.95, -0.45, 0.85, -0.8, 0.68);
  g.closePath();
  paint(GLOVE);
  for (const fy of [-0.34, 0.06, 0.46]) {
    g.beginPath();
    g.moveTo(0.42, fy);
    g.quadraticCurveTo(0.8, fy - 0.03, 1.0, fy);
    g.stroke();
  }
  g.beginPath(); // ibu jari
  g.ellipse(0.05, 0.52, 0.45, 0.24, -0.25, 0, TAU);
  paint('#c7150f');
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 0.11;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-0.45, -0.66);
  g.quadraticCurveTo(0.1, -0.82, 0.55, -0.62);
  g.stroke();
  g.restore();
}

/** Semburan udara berbentuk kerucut dari titik hantaman menembus ke depan. */
function airBlast(st: Stage, at: number, from: Point, ang: number, length: number, spread: number, dur = 800) {
  const S = from.size;
  st.act(at, dur, (g, p) => {
    const reach = length * ease.out(clamp(p * 2.6));
    if (reach < 1) return;
    const fade = 1 - ease.in(clamp((p - 0.35) / 0.65));
    g.translate(from.x, from.y);
    g.rotate(ang);
    g.globalCompositeOperation = 'lighter';
    for (const [k, alpha] of [[1, 0.32], [0.62, 0.5], [0.28, 0.85]] as const) {
      const grad = g.createLinearGradient(0, 0, reach, 0);
      grad.addColorStop(0, rgba('#ffffff', alpha * fade));
      grad.addColorStop(1, rgba('#bfe0ff', 0));
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(reach, -reach * spread * k);
      g.quadraticCurveTo(reach * 1.18, 0, reach, reach * spread * k);
      g.closePath();
      g.fill();
    }
    const rand = rng(97);
    for (let i = 0; i < 26; i++) {
      const off = (rand() - 0.5) * 2 * spread, start = rand() * 0.6;
      const x0 = reach * start, x1 = reach * Math.min(1.1, start + 0.45);
      bladeLine(g, x0, x0 * off, x1, x1 * off, 1, fade * 0.8, { color: '#ffffff', width: S * 0.09 });
    }
  });
}

export const saitamaAttack = (ctx: FxContext, tier: number) => {
  const s = scene(ctx);
  if (!s) return ctx.start + 200;
  const { st, from, to, ang, others, t0, S } = s;
  const near = polar(to, ang, -S * 0.55);
  const beside = polar(from, ang, S * 0.35);

  if (tier === 0) {
    // Normal Punch: diam sejenak dengan muka datar, satu pukulan, dan udara di belakang sasaran tersapu.
    veil(st, t0, 700, '#000000', 0.45);
    title(st, t0 - 100, '. . .', from.x, from.y - S * 0.8, S, '#ffffff', 0.3);
    const end = t0 + 560;
    st.act(end - 130, 430, (g, p) => {
      const k = ease.in(clamp(p * 3.4));
      g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
      glove(g, lerp(beside.x, near.x, k), lerp(beside.y, near.y, k), S * 0.42, ang);
    });
    st.freeze(end, 140);
    airBlast(st, end, to, ang, S * 4.5, 0.55);
    starburst(st, end, to, S * 1.4, '#ffd23a');
    hit(st, end, to, '#ffd23a', '#ffffff', 1.3, 0);
    title(st, end + 40, 'PUNCH.', to.x, to.y - S, S, '#ffffff', 0.4);
    flash(ctx, '#ffffff', end, 0.7);
    shake(ctx, 12, end);
    return end;
  }

  if (tier === 1) {
    // Consecutive Normal Punches: hujan sarung tinju dari satu kipas, lalu satu pukulan penutup.
    veil(st, t0, 1700, '#000000', 0.4);
    const rand = rng(101);
    for (let i = 0; i < 26; i++) {
      const off = (rand() - 0.5) * S * 1.7;
      const deep = (rand() - 0.5) * S * 0.6;
      const start = { x: beside.x - Math.sin(ang) * off * 0.35, y: beside.y + Math.cos(ang) * off * 0.35 };
      const goal = { x: to.x - Math.sin(ang) * off + Math.cos(ang) * deep, y: to.y + Math.cos(ang) * off + Math.sin(ang) * deep };
      const at = t0 + 100 + i * 32;
      st.act(at, 230, (g, p) => {
        const k = ease.out(clamp(p * 1.8));
        const x = lerp(start.x, goal.x, k), y = lerp(start.y, goal.y, k);
        const fade = 1 - ease.in(p);
        bladeLine(g, lerp(start.x, x, 0.45), lerp(start.y, y, 0.45), x, y, 1, fade * 0.85, { color: '#ff8a80', width: S * 0.3 });
        g.globalAlpha = fade;
        glove(g, x, y, S * 0.26, Math.atan2(goal.y - start.y, goal.x - start.x));
      });
      if (i % 2) starburst(st, at + 110, { ...goal, size: S }, S * 0.45, i % 4 === 1 ? '#ffd23a' : '#ff8a80');
    }
    for (let i = 0; i < 4; i++) shake(ctx, 5, t0 + 220 + i * 200);
    const end = t0 + 1100;
    st.act(end - 140, 420, (g, p) => {
      const k = ease.in(clamp(p * 3));
      g.globalAlpha = 1 - ease.in(clamp((p - 0.65) / 0.35));
      glove(g, lerp(beside.x, near.x, k), lerp(beside.y, near.y, k), S * 0.6, ang);
    });
    st.freeze(end, 150);
    airBlast(st, end, to, ang, S * 4, 0.6);
    hit(st, end, to, '#ff5a4d', '#ffffff', 1.7, 0);
    for (const [i, v] of others.entries()) hit(st, end + 60 + i * 70, v, '#ff5a4d', '#ffffff', 0.9, 0);
    for (const [, q] of ctx.shoved) {
      const v = ctx.spot(q);
      if (v) st.act(end + 80, 600, (g, p) => smokeCloud(g, v.x, v.y, p, S * 0.8, 9, '#ffffff'));
    }
    title(st, t0 + 150, 'CONSECUTIVE PUNCHES!', from.x, from.y - S * 1.3, S, '#ffd23a', 0.34);
    flash(ctx, '#ffffff', end, 0.5);
    shake(ctx, 14, end);
    return end;
  }

  // Serious Punch: dunia menggelap dan hening, lalu satu pukulan yang membelah langit papan.
  veil(st, t0, 3100, '#000000', 0.82);
  st.act(t0, 1500, (g, p, ms) => {
    const a = ease.pulse(p, 0.15, 0.92);
    glow(g, beside.x, beside.y, S * (1.4 - 0.8 * ease.in(p)), GLOVE, a);
    // Tenaga merah tersedot ke kepalan.
    for (let i = 0; i < 18; i++) {
      const t = (i / 18) * TAU + i, q = (ms / 420 + i * 0.173) % 1;
      const d = S * 3 * (1 - q);
      bladeLine(g, beside.x + Math.cos(t) * (d + S * 0.7), beside.y + Math.sin(t) * (d + S * 0.7), beside.x + Math.cos(t) * d, beside.y + Math.sin(t) * d, 1, q * a, { color: GLOVE, width: S * 0.08 });
    }
    const pull = polar(beside, ang, -S * 0.6 * ease.io(p));
    g.globalAlpha = a;
    glove(g, pull.x + Math.sin(ms / 14) * S * 0.04 * p, pull.y, S * (0.45 + 0.2 * p), ang);
  });
  title(st, t0 + 250, 'SERIOUS SERIES…', from.x, from.y - S * 1.4, S, '#ff5a4d', 0.4);
  title(st, t0 + 950, 'SERIOUS PUNCH', st.w / 2, S * 1.2, S, '#ffffff', 0.62);
  const end = t0 + 1600;
  st.act(end - 110, 500, (g, p) => {
    const k = ease.in(clamp(p * 4.5));
    g.globalAlpha = 1 - ease.in(clamp((p - 0.55) / 0.45));
    glove(g, lerp(beside.x, near.x, k), lerp(beside.y, near.y, k), S * (0.65 + 0.55 * k), ang);
  });
  st.freeze(end, 260);
  airBlast(st, end, to, ang, S * 10, 0.75, 1400);
  airBlast(st, end + 60, to, ang + Math.PI, S * 2.2, 0.9, 700);
  // Gumpalan awan tersibak ke kedua sisi lintasan.
  for (let i = 0; i < 5; i++) {
    for (const m of [-1, 1]) {
      const base = polar(to, ang, S * (i * 0.9 - 0.5));
      st.act(end + i * 60, 1100, (g, p) => {
        const push = S * (0.6 + i * 0.45) + S * 1.4 * ease.out(p);
        smokeCloud(g, base.x - Math.sin(ang) * m * push, base.y + Math.cos(ang) * m * push, p, S * 0.85, i * 3 + m + 5, '#ffffff');
      });
    }
  }
  starburst(st, end, to, S * 2.8, '#ff5a4d');
  hit(st, end, to, '#ff5a4d', '#ffffff', 2.3, 0);
  for (const [i, v] of others.entries()) hit(st, end + 60 + i * 60, v, '#ff5a4d', '#ffffff', 1.2, 0);
  st.act(end, 1200, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.8, size: S * 0.11, count: 28, life: 1100, color: '#6b584a' }));
  flash(ctx, '#ffffff', end, 1);
  shake(ctx, 22, end);
  shake(ctx, 11, end + 450);
  return end;
};

export const rooks = { goku, eren, vegeta, allmight, whitebeard, kenpachi, escanor, reiner, guy };
