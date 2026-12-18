// Efek jurus Pion beserta wujud evolusinya (Naruto, Tanjiro, dan Deku ada di heroes.ts).
// Tiap jurus dirakit dari potongan efek bersama, diberi warna dan bentuk khas karakternya.
// Semuanya abstrak dan digambar prosedural di kanvas.
import type { HeroFx } from './heroes';
import {
  bladeLine, burst, clamp, debris, ease, embers, flames, glow, lerp, lightPillar, rgba, rng,
  shockRing, smokeCloud, speedLines, spiralOrb, vortex, type Stage,
} from './canvas';
import { flash, ghost, shake, words, type FxContext, type Point } from './kit';
import { chain, darkSlash, fist, hit, polar, scene, starburst, title, veil, weapon } from './queens';
import { beamShot, charge, dome, newShields, sparks, strike, swingArc, tiger, titan, windCone } from './rooks';
import { crow, iceSpire, magicCircle } from './bishops';

const TAU = Math.PI * 2;
type G = CanvasRenderingContext2D;

/** Bahan satu jurus. `end` = saat pukulan mendarat. */
interface Cast {
  ctx: FxContext;
  st: Stage;
  from: Point;
  to: Point;
  ang: number;
  others: Point[];
  t0: number;
  end: number;
  S: number;
}
type Op = (c: Cast) => void;
interface Move {
  name: string;
  color: string;
  wind: number;
  ops: Op[];
}

const move = (name: string, color: string, wind: number, ...ops: Op[]): Move => ({ name, color, wind, ops });
const gone = (p: number) => 1 - ease.in(clamp((p - 0.72) / 0.28));
const all = (c: Cast) => [c.to, ...c.others];

function poly(g: G, pts: number[], fill: string, line?: string, width = 1.5) {
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (line) {
    g.strokeStyle = line;
    g.lineWidth = width;
    g.stroke();
  }
}

function disc(g: G, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  if (rx <= 0 || ry <= 0) return;
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, TAU);
  g.fill();
}

/** Gambar di atas papan dengan warna pekat (bukan aditif). */
const solid = (g: G, alpha: number) => {
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = clamp(alpha);
};

// ===== Potongan efek =====

/** Terjangan kilat dari penyerang ke sasaran. */
const rush = (color: string): Op => ({ ctx, st, from, to, end, S }) => {
  st.act(end - 170, 340, (g, p) => {
    const k = ease.out(clamp(p * 2.4));
    bladeLine(g, from.x, from.y, lerp(from.x, to.x, k), lerp(from.y, to.y, k), 1, 1 - ease.in(p), { color, width: S * 0.24 });
  });
  ghost(ctx, { x: lerp(from.x, to.x, 0.5), y: lerp(from.y, to.y, 0.5), size: S }, ctx.art(ctx.me), { delay: end - 170, ms: 260, tint: color });
};

/** Sabetan di sasaran; `angles` relatif terhadap arah serang. */
const slash = (color: string, angles: number[], len = 2.8, core?: 'dark'): Op => ({ st, to, ang, end, S }) => {
  angles.forEach((a, i) => {
    const dx = Math.cos(ang + a) * S * len / 2, dy = Math.sin(ang + a) * S * len / 2;
    st.act(end + i * 55, 460, (g, p) => {
      const q = ease.out(clamp(p * 4));
      if (core) darkSlash(g, to.x - dx, to.y - dy, to.x + dx, to.y + dy, q, 1 - ease.in(p), S * 0.3, color);
      else bladeLine(g, to.x - dx, to.y - dy, to.x + dx, to.y + dy, q, 1 - ease.in(p), { color, width: S * 0.22 });
    });
  });
};

/** Busur ayunan berputar mengelilingi sasaran. */
const spin = (color: string, turns = 1): Op => ({ st, to, end, S }) => {
  for (let i = 0; i < turns; i++) swingArc(st, end - 160 + i * 130, 180, to, S * (1.3 - i * 0.2), i * 2.1, i * 2.1 + TAU * 0.95, color);
};

/** Sinar dari tangan; `over` memanjang melewati sasaran. */
const beam = (width: number, layers: [string, string, string], over = 0.4): Op => ({ st, from, to, ang, t0, end, S }) => {
  const hand = polar(from, ang, S * 0.45);
  const fire = end - 120;
  charge(st, t0, Math.max(150, fire - t0), hand, S * width * 0.6, layers[0]);
  beamShot(st, fire, 650, hand, polar(to, ang, S * over), S * width, layers);
};

/** Bola tenaga berpilin yang meluncur ke sasaran. */
const ball = (color: string, r: number, core = '#ffffff'): Op => ({ st, from, to, t0, end, S }) => {
  const fire = end - 260;
  st.act(t0, Math.max(120, fire - t0), (g, p, ms) => spiralOrb(g, from.x, from.y - S * 0.3, S * r * ease.out(p), ms * 2, { color, core, arms: 5, twist: 4, spin: 4 }));
  st.act(fire, 260, (g, p, ms) => {
    const k = ease.in(p), x = lerp(from.x, to.x, k), y = lerp(from.y - S * 0.3, to.y, k);
    bladeLine(g, from.x, from.y - S * 0.3, x, y, 1, 0.7, { color, width: S * r });
    glow(g, x, y, S * r * 2.4, color, 0.8);
    spiralOrb(g, x, y, S * r * 1.15, ms * 3, { color, core, arms: 6, twist: 5, spin: 5 });
  });
};

/** Benda yang dilempar/ditembakkan; `draw` menggambar di titik asal menghadap kanan. */
const shot = (color: string, draw: (g: G, S: number, ms: number) => void, count = 1): Op => ({ st, from, ang, others, to, end, S }) => {
  const targets = [to, ...others];
  for (let i = 0; i < count; i++) {
    const t = targets[i % targets.length]!;
    st.act(end - 250 + i * 70, 250, (g, p, ms) => {
      const k = ease.in(p), x = lerp(from.x, t.x, k), y = lerp(from.y, t.y, k);
      bladeLine(g, lerp(from.x, x, 0.4), lerp(from.y, y, 0.4), x, y, 1, 0.75, { color, width: S * 0.14 });
      solid(g, 1);
      g.translate(x, y);
      g.rotate(count > 1 ? Math.atan2(t.y - from.y, t.x - from.x) : ang);
      draw(g, S, ms);
    });
  }
};

/** Kepalan raksasa menghantam dari arah serang. */
const punch = (color: string, size = 0.55, black = false): Op => ({ st, to, ang, end, S }) => {
  st.act(end - 200, 460, (g, p) => {
    const k = ease.in(clamp(p * 2.3));
    const c = polar(to, ang, -S * 1.6 * (1 - k));
    solid(g, gone(p));
    glow(g, c.x, c.y, S * size * 2.4, color, 0.8 * gone(p));
    solid(g, gone(p));
    fist(g, c.x, c.y, S * size * (0.8 + 0.3 * k), ang, black);
  });
};

/** Tendangan busur, boleh berapi. */
const kick = (color: string, count = 1): Op => ({ st, to, ang, end, S }) => {
  for (let i = 0; i < count; i++) swingArc(st, end - 130 + i * 110, 140, to, S * (1.1 + i * 0.15), ang + Math.PI - 1.5, ang + Math.PI + 1.3 * (i % 2 ? -3 : 1), color);
};

/** Rentetan pukulan kecil bertubi-tubi. */
const barrage = (color: string, count = 10): Op => ({ st, to, end, S }) => {
  const rand = rng(91);
  for (let i = 0; i < count; i++) {
    const c = { x: to.x + (rand() - 0.5) * S * 0.9, y: to.y + (rand() - 0.5) * S * 0.9, size: S };
    starburst(st, end - count * 38 + i * 38, c, S * (0.25 + rand() * 0.25), color);
  }
};

const boom = (color: string, rim: string, r = 1.4): Op => ({ st, to, end, S }) => {
  dome(st, end, to, S * r, color, rim);
  st.act(end, 900, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.2, size: S * 0.1, count: 18, life: 850, color: '#54403a' }));
};

const pillar = (color: string, width = 1.3): Op => ({ st, to, end, S }) => {
  st.act(end, 900, (g, p) => lightPillar(g, to.x, to.y + S * 0.4, p, S * width, S * 4.5, color));
};

const zap = (color: string): Op => (c) => {
  all(c).forEach((v, i) => strike(c.st, c.end + i * 80, v, color));
  c.st.act(c.end, 800, (g, p, ms) => {
    for (const v of all(c)) sparks(g, v.x, v.y, c.S * 0.7, ms, color, 1 - p, 6);
  });
};

/** Api di semua sasaran. */
const blaze = (colors: [string, string, string], size = 1): Op => (c) => {
  const { st, end, S } = c;
  all(c).forEach((v, i) => st.act(end + i * 90, 1000, (g, p, ms) => flames(g, v.x, v.y + S * 0.45, ms, { colors, width: S * size, rise: S * 1.5 * size, size: S * 0.18 * size, count: 24, seed: 11 + i, alpha: 1 - p })));
};

const frost = (height = 1.3): Op => (c) => all(c).forEach((v, i) => iceSpire(c.st, c.end + i * 90, v, c.S * height, 1100));

/** Gelombang yang merambat di lantai menuju sasaran. */
const wave = (color: string, width = 0.7): Op => ({ st, from, to, ang, end, S }) => {
  st.act(end - 300, 650, (g, p) => {
    const reach = ease.out(clamp(p * 2.2)), fade = 1 - ease.in(clamp((p - 0.45) / 0.55));
    for (let i = 1; i <= 8; i++) {
      const k = (i / 8) * reach;
      const x = lerp(from.x, to.x, k), y = lerp(from.y, to.y, k);
      glow(g, x, y, S * width * (0.5 + k), color, 0.7 * fade);
      bladeLine(g, x + Math.sin(ang) * S * width * k, y - Math.cos(ang) * S * width * k, x - Math.sin(ang) * S * width * k, y + Math.cos(ang) * S * width * k, 1, fade * 0.8, { color, width: S * 0.1 });
    }
  });
};

const gust = (color: string): Op => ({ st, to, ang, end, S }) => {
  windCone(st, end, to, ang, color, 4);
  st.act(end, 500, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.4, outer: S * 2, color, count: 30, width: 2.4, seed: 13 }));
};

const rings = (color: string, count = 3): Op => ({ st, to, end, S }) => {
  for (let i = 0; i < count; i++) st.act(end + i * 110, 600, (g, p) => shockRing(g, to.x, to.y, p, S * (1.4 + i * 0.7), i % 2 ? '#ffffff' : color, 8));
};

/** Aura menyala di tubuh penyerang. */
const aura = (colors: [string, string, string], size = 1): Op => ({ st, from, t0, end, S }) => {
  st.act(t0, end - t0 + 250, (g, p, ms) => {
    const a = ease.pulse(p, 0.15, 0.75);
    glow(g, from.x, from.y, S * 1.2 * size, colors[1], 0.55 * a);
    flames(g, from.x, from.y + S * 0.45, ms, { colors, width: S * size, rise: S * 1.5 * size, size: S * 0.16 * size, count: 22, alpha: a });
  });
};

/** Semua musuh 3×3 tersambar serentak. */
const area = (color: string, pale: string): Op => (c) => {
  c.others.forEach((v, i) => hit(c.st, c.end + 80 + i * 70, v, color, pale, 1, 0));
  c.st.act(c.end, 700, (g, p) => shockRing(g, c.to.x, c.to.y, p, c.S * 2.4, pale, 8));
};

/** Kubah pelindung pada sekutu yang baru mendapat Perisai, atau pada diri sendiri. */
const ward = (color: string): Op => ({ ctx, st, from, end, S }) => {
  const list = newShields(ctx);
  (list.length ? list : [from]).forEach((v, i) => {
    st.act(end + i * 90, 900, (g, p) => {
      const r = S * 0.65 * ease.back(clamp(p * 3));
      if (r <= 0) return;
      glow(g, v.x, v.y, r * 1.7, color, 0.6 * gone(p));
      solid(g, gone(p));
      g.strokeStyle = color;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(v.x, v.y, r, 0, TAU);
      g.stroke();
    });
  });
};

/** Tanda plus penyembuhan yang melayang naik. */
const heal = (color: string): Op => ({ st, from, end, S }) => {
  st.act(end, 1200, (g, p) => {
    const rand = rng(37);
    glow(g, from.x, from.y, S * 1.5, color, 0.6 * (1 - p));
    solid(g, 1 - ease.in(p));
    for (let i = 0; i < 14; i++) {
      const x = from.x + (rand() - 0.5) * S * 2.2, y = from.y + S * 0.5 - (rand() * 0.6 + p) * S * 1.6, r = S * (0.07 + rand() * 0.07);
      g.fillStyle = color;
      g.fillRect(x - r, y - r * 0.34, r * 2, r * 0.68);
      g.fillRect(x - r * 0.34, y - r, r * 0.68, r * 2);
    }
  });
};

/** Rantai menyambar semua sasaran lalu menyeretnya. */
const chains = (color: string): Op => (c) => {
  const { st, from, end, S } = c;
  all(c).forEach((v, i) => st.act(end - 300 + i * 60, 800, (g, p, ms) => {
    const reach = ease.out(clamp(p * 2.6));
    solid(g, gone(p));
    g.shadowColor = color;
    g.shadowBlur = 8;
    chain(g, { ...from, size: S * 1.4 }, v, reach, color, 1, Math.sin(ms / 45) * S * 0.3 * (1 - reach));
    disc(g, lerp(from.x, v.x, reach), lerp(from.y, v.y, reach), S * 0.14, S * 0.14, color);
  }));
};

/** Tentakel meliuk (Blackwhip, kagune, bayangan). */
const tendrils = (color: string, line: string, count = 3): Op => (c) => {
  const { st, from, end, S } = c;
  all(c).forEach((v, n) => {
    for (let i = 0; i < count; i++) {
      const off = i - (count - 1) / 2;
      st.act(end - 300 + i * 40 + n * 60, 850, (g, p, ms) => {
        const reach = ease.out(clamp(p * 2.4));
        const len = Math.hypot(v.x - from.x, v.y - from.y) || 1;
        const nx = -(v.y - from.y) / len, ny = (v.x - from.x) / len;
        solid(g, gone(p));
        g.lineCap = 'round';
        let px = from.x, py = from.y;
        for (let s = 1; s <= 20; s++) {
          const k = (s / 20) * reach;
          const bend = (Math.sin(Math.PI * k) * off * 0.7 + Math.sin(k * 11 - ms / 80 + i) * 0.18) * S;
          const x = lerp(from.x, v.x, k) + nx * bend, y = lerp(from.y, v.y, k) + ny * bend;
          for (const [w, col] of [[S * 0.17, line], [S * 0.09, color]] as const) {
            g.strokeStyle = col;
            g.lineWidth = w * (1.1 - (s / 20) * 0.7);
            g.beginPath();
            g.moveTo(px, py);
            g.lineTo(x, y);
            g.stroke();
          }
          px = x;
          py = y;
        }
      });
    }
  });
};

/** Sosok/makhluk besar muncul di atas sasaran lalu menghantam turun. */
const beast = (glowColor: string, draw: (g: G, r: number, ms: number, bite: number) => void, size = 1): Op => ({ st, to, t0, end, S }) => {
  const at = Math.max(t0, end - 560);
  st.act(at, 1100, (g, p, ms) => {
    const rise = ease.back(clamp(ms / 260));
    const bite = ease.in(clamp((ms - (end - at - 160)) / 160));
    const r = S * size * rise;
    if (r <= 1) return;
    const y = to.y - S * size * 1.2 * (1 - bite);
    glow(g, to.x, y, r * 1.9, glowColor, 0.55 * gone(p));
    solid(g, gone(p));
    g.translate(to.x, y);
    draw(g, r, ms, bite);
  });
};

/** Benda-benda kecil beterbangan di sekitar titik (daun, bulu, kelopak, gelembung). */
const swarm = (draw: (g: G, r: number, i: number, ms: number) => void, where: 'from' | 'to' = 'to', count = 16): Op => (c) => {
  const { st, t0, end, S } = c;
  const v = c[where];
  st.act(where === 'from' ? t0 : end - 100, 1100, (g, p, ms) => {
    const rand = rng(57);
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU + ms / 600, d = S * (0.3 + rand() * 1.5) * ease.out(clamp(p * 1.8));
      g.save();
      solid(g, ease.pulse(p, 0.1, 0.65));
      g.translate(v.x + Math.cos(a) * d, v.y + Math.sin(a) * d * 0.75 - p * S * 0.5);
      draw(g, S * (0.1 + rand() * 0.08), i, ms);
      g.restore();
    }
  });
};

/** Tulisan efek melompat di sasaran. */
const shout = (text: string, color: string): Op => ({ st, to, end, S }) => title(st, end, text, to.x, to.y - S * 1.2, S, color, 0.34);

const freezeFrame = (ms: number): Op => ({ st, end }) => st.freeze(end, ms);
const flashOn = (color: string, strength = 0.55): Op => ({ ctx, end }) => flash(ctx, color, end, strength);
/** Menyilang dari bidak lalu kembali (Sixfold, Pelarian). */
const comeback = (color: string): Op => ({ st, from, to, end, S }) => {
  st.act(end + 250, 320, (g, p) => {
    const k = ease.out(clamp(p * 2.4));
    bladeLine(g, to.x, to.y, lerp(to.x, from.x, k), lerp(to.y, from.y, k), 1, 1 - ease.in(p), { color, width: S * 0.2 });
  });
};

// ===== Bentuk khas =====

/** Kepala serigala bayangan: `kind` hitam/putih. */
function wolfHead(g: G, x: number, y: number, r: number, side: number, fill: string, bite: number) {
  g.save();
  g.translate(x, y);
  g.scale(side * r, r);
  const jaw = 0.5 * (1 - bite);
  poly(g, [-0.7, -0.2, -0.55, -1.0, -0.2, -0.55, 0.1, -0.5, 0.2, -1.05, 0.45, -0.4, 1.1, -0.05 - jaw * 0.3, 1.05, 0.1 - jaw * 0.3, 0.15, 0.15, -0.6, 0.35], fill, '#b86bff', 0.05);
  poly(g, [-0.5, 0.3, 0.1, 0.25, 0.95, 0.2 + jaw, 0.8, 0.4 + jaw, -0.1, 0.65, -0.55, 0.55], fill, '#b86bff', 0.05);
  for (const t of [0.35, 0.6, 0.85]) {
    poly(g, [t, 0.07 - jaw * 0.3, t + 0.07, 0.24 - jaw * 0.3, t + 0.13, 0.06 - jaw * 0.3], '#ffffff');
    poly(g, [t - 0.05, 0.24 + jaw, t + 0.02, 0.08 + jaw, t + 0.08, 0.23 + jaw], '#ffffff');
  }
  poly(g, [0.05, -0.3, 0.32, -0.24, 0.1, -0.16], '#ff3a4a');
  g.restore();
}
const dogs = (g: G, r: number, _ms: number, bite: number) => {
  wolfHead(g, -r * (1.15 - 0.55 * bite), 0, r * 0.75, 1, '#f4f0ff', bite);
  wolfHead(g, r * (1.15 - 0.55 * bite), 0, r * 0.75, -1, '#14081c', bite);
};

/** Burung bayangan bertopeng dengan sayap petir. */
const nue = (g: G, r: number, ms: number) => {
  const flap = Math.sin(ms / 90) * 0.25;
  for (const m of [-1, 1]) poly(g, [0, -r * 0.1, m * r * 1.6, -r * (0.9 + flap), m * r * 1.25, -r * 0.25, m * r * 1.5, r * 0.05, m * r * 0.9, r * 0.05, m * r * 1.0, r * 0.45, m * r * 0.25, r * 0.35], '#4a2a14', '#ffd86a', 2);
  disc(g, 0, r * 0.15, r * 0.34, r * 0.55, '#4a2a14');
  disc(g, 0, -r * 0.25, r * 0.3, r * 0.34, '#f4ecd8');
  for (const m of [-1, 1]) disc(g, m * r * 0.11, -r * 0.3, r * 0.06, r * 0.06, '#14081c');
  poly(g, [-r * 0.07, -r * 0.17, r * 0.07, -r * 0.17, 0, r * 0.02], '#d89a2a');
};

/** Gajah raksasa tampak depan menyemburkan air. */
const elephant = (g: G, r: number, ms: number) => {
  for (const m of [-1, 1]) disc(g, m * r * 0.85, -r * 0.15, r * 0.6, r * 0.75, '#c85a8a', m * 0.3);
  disc(g, 0, -r * 0.1, r * 0.7, r * 0.8, '#e880a8');
  g.strokeStyle = '#e880a8';
  g.lineWidth = r * 0.3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(0, r * 0.2);
  g.quadraticCurveTo(Math.sin(ms / 130) * r * 0.3, r * 0.9, r * 0.45, r * 1.05);
  g.stroke();
  for (const m of [-1, 1]) {
    disc(g, m * r * 0.28, -r * 0.25, r * 0.08, r * 0.06, '#2a0a1a');
    poly(g, [m * r * 0.3, r * 0.3, m * r * 0.55, r * 0.85, m * r * 0.18, r * 0.45], '#fff8e8');
  }
};

/** Roda delapan jeruji Mahoraga. */
const wheel = (g: G, r: number, ms: number) => {
  g.rotate(Math.floor(ms / 220) * (TAU / 8) + ease.out((ms % 220) / 220) * (TAU / 8));
  g.strokeStyle = '#e8d8a0';
  g.lineWidth = r * 0.11;
  for (const k of [1, 0.35]) {
    g.beginPath();
    g.arc(0, 0, r * k, 0, TAU);
    g.stroke();
  }
  for (let i = 0; i < 8; i++) {
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos((i * TAU) / 8) * r * 1.25, Math.sin((i * TAU) / 8) * r * 1.25);
    g.stroke();
    disc(g, Math.cos((i * TAU) / 8) * r * 1.28, Math.sin((i * TAU) / 8) * r * 1.28, r * 0.11, r * 0.11, '#e8d8a0');
  }
};

/** Anjing penjaga besar (Bond). */
const bond = (g: G, r: number) => {
  for (const m of [-1, 1]) disc(g, m * r * 0.68, -r * 0.05, r * 0.28, r * 0.58, '#d8d0c8', m * 0.35);
  disc(g, 0, 0, r * 0.68, r * 0.72, '#fdfaf4');
  disc(g, 0, r * 0.28, r * 0.36, r * 0.28, '#f0e8e0');
  disc(g, 0, r * 0.14, r * 0.14, r * 0.1, '#201820');
  for (const m of [-1, 1]) disc(g, m * r * 0.24, -r * 0.18, r * 0.09, r * 0.1, '#201820');
  poly(g, [-r * 0.45, r * 0.62, r * 0.45, r * 0.62, 0, r * 0.95], '#2a7a5a');
};

/** Cakram gergaji mesin bergigi. */
const sawBlade = (g: G, r: number, ms: number) => {
  g.rotate(-0.5);
  g.beginPath();
  g.roundRect(-r * 1.3, -r * 0.32, r * 2.6, r * 0.64, r * 0.32);
  g.fillStyle = '#c8d0dc';
  g.fill();
  g.strokeStyle = '#2a2e38';
  g.lineWidth = r * 0.08;
  g.stroke();
  for (let i = 0; i < 11; i++) {
    const x = -r * 1.2 + ((i * r * 0.24 + ms * r * 0.006) % (r * 2.4));
    poly(g, [x, -r * 0.3, x + r * 0.08, -r * 0.58, x + r * 0.18, -r * 0.3], '#eef2f8', '#2a2e38', 1);
    poly(g, [r * 0.0 - x, r * 0.3, -x - r * 0.08, r * 0.58, -x - r * 0.18, r * 0.3], '#eef2f8', '#2a2e38', 1);
  }
};
const saws = (color: string): Op => (c) => {
  beast(color, sawBlade, 0.9)(c);
  c.st.act(c.end, 600, (g, ms) => burst(g, c.to.x, c.to.y, ms, { colors: ['#ff1a2a', '#8a0010', '#ffb060'], count: 34, speed: c.S * 1.8, life: 560, seed: 45, gravity: 160 }));
};

/** Kepala naga (Kaneki, Natsu). */
const dragonHead = (fill: string, belly: string, eye: string) => (g: G, r: number, _ms: number, bite: number) => {
  const jaw = 0.55 * (1 - bite);
  g.rotate(Math.PI / 2.4);
  for (const m of [-1, -0.55]) poly(g, [-r * 0.5, -r * 0.25, -r * 1.55, r * m, -r * 0.7, -r * 0.05], belly, '#1a0008', 1.5);
  poly(g, [-r * 0.8, -r * 0.4, 0, -r * 0.65, r * 0.55, -r * 0.45, r * 1.35, -r * (0.2 + jaw * 0.3), r * 1.25, -r * jaw * 0.3, r * 0.1, 0, -r * 0.8, r * 0.3], fill, '#1a0008', 2);
  poly(g, [-r * 0.6, r * 0.2, r * 0.1, r * 0.12, r * 1.15, r * jaw, r * 0.7, r * (jaw + 0.3), -r * 0.4, r * 0.6], fill, '#1a0008', 2);
  for (const t of [0.35, 0.65, 0.95]) {
    poly(g, [r * t, -r * jaw * 0.2, r * (t + 0.1), r * (0.28 - jaw * 0.2), r * (t + 0.18), -r * jaw * 0.2], '#ffffff');
    poly(g, [r * t, r * jaw * 0.9, r * (t + 0.08), r * (jaw * 0.9 - 0.24), r * (t + 0.16), r * jaw * 0.9], '#ffffff');
  }
  poly(g, [r * 0.15, -r * 0.45, r * 0.55, -r * 0.34, r * 0.2, -r * 0.24], eye);
};

/** Babi hutan menyeruduk. */
const boar = (g: G, r: number) => {
  for (const m of [-1, 1]) poly(g, [m * r * 0.35, -r * 0.5, m * r * 0.95, -r * 1.05, m * r * 0.8, -r * 0.2], '#6a7280', '#20242c', 1.5);
  disc(g, 0, 0, r * 0.85, r * 0.8, '#8a93a4');
  disc(g, 0, r * 0.35, r * 0.45, r * 0.34, '#d8a0a8');
  for (const m of [-1, 1]) {
    disc(g, m * r * 0.17, r * 0.35, r * 0.07, r * 0.12, '#3a1a20');
    disc(g, m * r * 0.38, -r * 0.18, r * 0.13, r * 0.08, '#30c8ff', m * 0.4);
    poly(g, [m * r * 0.42, r * 0.5, m * r * 0.95, r * 0.05, m * r * 0.62, r * 0.55], '#fff6e0', '#6a5a40', 1);
  }
};

/** Topeng tengkorak bertanduk (Hollow). */
const hollowMask = (g: G, r: number) => {
  for (const m of [-1, 1]) poly(g, [m * r * 0.45, -r * 0.6, m * r * 1.25, -r * 1.25, m * r * 0.8, -r * 0.25], '#f4efe4', '#2a2018', 2);
  poly(g, [-r * 0.7, -r * 0.6, 0, -r * 0.85, r * 0.7, -r * 0.6, r * 0.62, r * 0.25, r * 0.3, r * 0.8, -r * 0.3, r * 0.8, -r * 0.62, r * 0.25], '#f4efe4', '#2a2018', 2);
  for (const m of [-1, 1]) {
    poly(g, [m * r * 0.55, -r * 0.32, m * r * 0.12, -r * 0.08, m * r * 0.45, r * 0.05], '#14060a');
    disc(g, m * r * 0.34, -r * 0.12, r * 0.07, r * 0.07, '#ffd21a');
    poly(g, [m * r * 0.62, -r * 0.5, m * r * 0.35, -r * 0.45, m * r * 0.55, r * 0.6], '#c8102a');
  }
  for (const x of [-0.24, -0.08, 0.08, 0.24]) poly(g, [(x - 0.07) * r, r * 0.42, (x + 0.07) * r, r * 0.42, x * r, r * 0.62], '#14060a');
};

/** Burung api. */
const firebird = (g: G, S: number, ms: number) => {
  const flap = Math.sin(ms / 40) * S * 0.12;
  glow(g, 0, 0, S, '#ff8a1a', 0.8);
  solid(g, 1);
  for (const m of [-1, 1]) poly(g, [S * 0.1, 0, -S * 0.25, m * (S * 0.75 + flap), -S * 0.3, m * S * 0.3, -S * 0.75, m * (S * 0.45 - flap), -S * 0.35, 0], '#ff7a1a', '#ffe066', 1.5);
  poly(g, [S * 0.5, 0, S * 0.1, -S * 0.14, -S * 0.3, 0, S * 0.1, S * 0.14], '#ffd23a');
};

const leaf = (color: string) => (g: G, r: number, i: number, ms: number) => disc(g, 0, 0, r * 1.2, r * 0.5, color, ms / 120 + i);
const petal = leaf('#ff9ac8');
const star = (color: string) => (g: G, r: number, i: number, ms: number) => {
  g.rotate(ms / 200 + i);
  poly(g, Array.from({ length: 10 }, (_, k) => {
    const rr = k % 2 ? r * 0.45 : r * 1.3;
    return [Math.cos((k * TAU) / 10) * rr, Math.sin((k * TAU) / 10) * rr];
  }).flat(), color, '#ffffff', 1);
};
const feather = (color: string) => (g: G, r: number, i: number, ms: number) => {
  g.rotate(Math.sin(ms / 200 + i));
  disc(g, 0, 0, r * 0.45, r * 1.4, color);
};
const rock = (g: G, r: number, i: number) => poly(g, [-r, 0, -r * 0.3, -r, r, -r * 0.4, r * 0.6, r * 0.8], i % 2 ? '#8a7060' : '#5a4438');
const ravens: Op = ({ st, to, end, S }) => {
  st.act(end - 200, 900, (g, p, ms) => {
    const rand = rng(31);
    for (let i = 0; i < 12; i++) {
      const a = rand() * TAU, d = S * (0.3 + rand() * 2) * ease.out(p);
      crow(g, to.x + Math.cos(a) * d, to.y + Math.sin(a) * d - p * S, S * 0.17, ms / 45 + i, 1 - ease.in(p));
    }
  });
};

/** Kolam bayangan di lantai. */
const shadowPool = (color: string): Op => ({ st, from, t0, end, S }) => {
  st.act(t0 + 100, end - t0 + 800, (g, p, ms) => {
    const r = S * 2.1 * ease.out(clamp(p * 2.5));
    solid(g, 0.85 * gone(p));
    g.translate(from.x, from.y);
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * TAU, k = 1 + Math.sin(a * 5 + ms / 160) * 0.08;
      g.lineTo(Math.cos(a) * r * k, Math.sin(a) * r * k);
    }
    g.fillStyle = '#0a0414';
    g.fill();
    g.strokeStyle = color;
    g.lineWidth = 3;
    g.stroke();
  });
};

/** Lingkaran sihir/segel berputar di kaki penyerang. */
const seal = (color: string, where: 'from' | 'to' = 'from', size = 1): Op => (c) => {
  const v = c[where];
  c.st.act(c.t0, c.end - c.t0 + 500, (g, p, ms) => {
    g.translate(v.x, v.y + c.S * 0.2);
    g.scale(1, 0.5);
    magicCircle(g, 0, 0, c.S * size * ease.back(clamp(p * 4)), ms, color, gone(p));
  });
};

/** Mata raksasa (Byakugan, telepati). */
const eyes = (iris: string): Op => ({ st, from, t0, S }) => {
  st.act(t0, 700, (g, p) => {
    const a = gone(p), open = ease.back(clamp(p * 4));
    const y = Math.max(S * 0.6, from.y - S * 1.25);
    glow(g, from.x, y, S * 1.4, iris, 0.5 * a);
    solid(g, a);
    for (const m of [-1, 1]) {
      const x = from.x + m * S * 0.45;
      disc(g, x, y, S * 0.34, S * 0.17 * open, '#ffffff');
      disc(g, x, y, S * 0.13, S * 0.13 * Math.min(1, open), iris);
      disc(g, x, y, S * 0.04, S * 0.04, '#14081c');
    }
  });
};

/** Bilah panjang diayunkan dari bidak (pedang besar). */
const bigSword = (blade: string, edge: string): Op => ({ st, from, ang, t0, end, S }) => {
  const reach = S * 2;
  const a0 = ang - 2.2;
  st.act(t0, end - t0 + 250, (g, p, ms) => {
    const swing = ease.in(clamp((ms - (end - t0 - 160)) / 160));
    const a = a0 + (ang - a0) * swing;
    solid(g, gone(p));
    g.shadowColor = edge;
    g.shadowBlur = 12;
    const tip = polar(from, a, reach * ease.back(clamp(ms / 260)));
    weapon(g, tip.x, tip.y, a, reach, blade, '#2a1a14');
  });
  swingArc(st, end - 160, 160, from, reach, a0, ang, edge);
};

/** Palu berduri berantai (bintang fajar). */
const morningStar: Op = ({ st, from, to, t0, end, S }) => {
  st.act(t0 + 80, end - t0 + 350, (g, p, ms) => {
    const throwAt = end - t0 - 80 - 200;
    const k = ease.in(clamp((ms - throwAt) / 200));
    const a = ms / 60;
    const x = lerp(from.x + Math.cos(a) * S, to.x, k), y = lerp(from.y + Math.sin(a) * S, to.y, k);
    solid(g, gone(p));
    chain(g, { ...from, size: S * 1.3 }, { x, y, size: S }, 1, '#c8d0e0');
    disc(g, x, y, S * 0.3, S * 0.3, '#5a6478');
    for (let i = 0; i < 8; i++) {
      const s = (i / 8) * TAU + a;
      poly(g, [x + Math.cos(s - 0.25) * S * 0.28, y + Math.sin(s - 0.25) * S * 0.28, x + Math.cos(s) * S * 0.5, y + Math.sin(s) * S * 0.5, x + Math.cos(s + 0.25) * S * 0.28, y + Math.sin(s + 0.25) * S * 0.28], '#e8ecf4');
    }
  });
};

const harisen = (color: string) => (g: G, r: number, _ms: number, bite: number) => {
  g.rotate(-1.6 + bite * 2);
  for (let i = -3; i <= 3; i++) poly(g, [0, 0, r * 1.5 * Math.cos(i * 0.16 - 0.09), r * 1.5 * Math.sin(i * 0.16 - 0.09), r * 1.5 * Math.cos(i * 0.16 + 0.09), r * 1.5 * Math.sin(i * 0.16 + 0.09)], i % 2 ? color : '#ffffff', '#8a2a4a', 1);
};

const dart = (color: string) => (g: G, S: number) => {
  poly(g, [S * 0.4, 0, -S * 0.15, -S * 0.11, -S * 0.3, 0, -S * 0.15, S * 0.11], color, '#20242c', 1.5);
};
const seed = (color: string) => (g: G, S: number, ms: number) => {
  g.rotate(ms / 40);
  disc(g, 0, 0, S * 0.16, S * 0.11, color);
  disc(g, S * 0.1, 0, S * 0.08, S * 0.03, '#2a6a1a');
};
const stiletto = (color: string) => (g: G, S: number) => {
  poly(g, [S * 0.55, 0, 0, -S * 0.05, 0, S * 0.05], color, '#2a0408', 1);
  g.fillStyle = '#2a1014';
  g.fillRect(-S * 0.2, -S * 0.04, S * 0.2, S * 0.08);
};

// ===== Daftar jurus: [jurus dasar ×3], [jurus evolusi ×3] =====
type Kit = [Move, Move, Move];
interface Pawn {
  base: Kit;
  evo: Kit;
  color: string;
  form: string;
}

const RED: [string, string, string] = ['#7a0010', '#ff2a3a', '#ffd0c0'];
const GOLDF: [string, string, string] = ['#d88a00', '#ffd23a', '#fff6c0'];
const BLUEF: [string, string, string] = ['#1a3ad8', '#4fb0ff', '#e0f4ff'];
const FIRE: [string, string, string] = ['#d01a00', '#ff8a1a', '#fff0b0'];
const GREENF: [string, string, string] = ['#0a7a3a', '#3dff8a', '#e0ffe8'];
const PURPF: [string, string, string] = ['#3a0a7a', '#a04aff', '#f0e0ff'];
const PINKF: [string, string, string] = ['#a0105a', '#ff5aa8', '#ffe0f0'];
const DARKF: [string, string, string] = ['#0a0006', '#5a0014', '#ff2a3a'];

const punchBasic = (name: string, color: string) => move(name, color, 420, rush(color), punch(color));

const PAWNS: Record<string, Pawn> = {
  anya: {
    color: '#ff8ac0', form: 'PRECOGNITION',
    base: [
      move('LITTLE KICK!', '#ff8ac0', 380, rush('#ff8ac0'), kick('#ff8ac0'), swarm(star('#ffd23a'))),
      move('HEH!', '#ff8ac0', 520, eyes('#4fd86a'), beast('#ff8ac0', harisen('#ff8ac0'), 0.8), shout('HEH.', '#ffd0e4')),
      move('WAKU WAKU!', '#ffd23a', 600, eyes('#4fd86a'), aura(PINKF), swarm(star('#ffd23a'), 'from', 20), swarm(star('#ff8ac0')), punch('#ff8ac0')),
    ],
    evo: [
      move('BOND POUNCE', '#e8f0ff', 620, rush('#e8f0ff'), beast('#bfe0ff', bond, 0.9), rings('#bfe0ff', 2)),
      move('PROPHECY', '#8fffc8', 700, eyes('#4fd86a'), seal('#8fffc8', 'to', 1.1), beast('#8fffc8', bond, 0.6), pillar('#8fffc8', 0.9)),
      move('STELLA STAR', '#ffd23a', 800, seal('#ffd23a'), ball('#ffd23a', 0.35), swarm(star('#ffd23a'), 'to', 24), pillar('#ffe680'), ward('#ffd23a'), flashOn('#fff0a0', 0.4)),
    ],
  },
  gon: {
    color: '#5adf4a', form: 'NEN VOW',
    base: [
      move('JAJANKEN: ROCK!', '#ffb02e', 620, aura(GOLDF), rush('#ffb02e'), punch('#ffb02e', 0.65), freezeFrame(100)),
      move('JAJANKEN: SCISSORS!', '#5adf4a', 520, aura(GREENF), beam(0.22, ['#2aa838', '#8aff6a', '#ffffff']), slash('#8aff6a', [0.6, -0.6])),
      move('JAJANKEN: PAPER!', '#ffd23a', 620, aura(GOLDF), ball('#ffd23a', 0.5), boom('#ffd23a', '#d88a00'), area('#ffb02e', '#fff6c0')),
    ],
    evo: [
      move('GIANT ROCK', '#ffb02e', 900, aura(DARKF, 1.6), rush('#ff8a1a'), punch('#ff8a1a', 1.2), boom('#ffd23a', '#d84a00', 2.3), area('#ff8a1a', '#fff0b0'), freezeFrame(260), flashOn('#fff0b0', 0.8)),
      move('GIANT ROCK', '#ffb02e', 900, aura(DARKF, 1.6), rush('#ff8a1a'), punch('#ff8a1a', 1.2), boom('#ffd23a', '#d84a00', 2.3), area('#ff8a1a', '#fff0b0'), freezeFrame(260), flashOn('#fff0b0', 0.8)),
      move('GIANT ROCK', '#ffb02e', 900, aura(DARKF, 1.6), rush('#ff8a1a'), punch('#ff8a1a', 1.2), boom('#ffd23a', '#d84a00', 2.3), area('#ff8a1a', '#fff0b0'), freezeFrame(260), flashOn('#fff0b0', 0.8)),
    ],
  },
  yuji: {
    color: '#ff3a4a', form: 'BLACK FLASH AWAKENING',
    base: [
      punchBasic('DIVERGENT FIST', '#4f9aff'),
      move('BLACK FLASH!', '#ff2a3a', 600, aura(DARKF), rush('#ff2a3a'), punch('#ff2a3a', 0.65, true), slash('#ff2a3a', [0.4, -0.9, 1.8], 3, 'dark'), zap('#ff2a3a'), freezeFrame(200), flashOn('#2a0006', 0.7)),
      move('MANJI KICK', '#4f9aff', 500, rush('#8fc0ff'), kick('#4f9aff', 2), gust('#ffffff')),
    ],
    evo: [
      move('CHAINED BLACK FLASH', '#ff2a3a', 700, aura(DARKF, 1.3), rush('#ff2a3a'), punch('#ff2a3a', 0.7, true), slash('#ff2a3a', [0.3, -1.1, 1.6, -0.3], 3.2, 'dark'), zap('#ff2a3a'), area('#ff2a3a', '#ffd0c0'), freezeFrame(220), flashOn('#2a0006', 0.75)),
      move('SHRINE', '#ff5a5a', 650, seal('#ff3a4a', 'to', 1.2), slash('#ff3a4a', [0.2, 1.4, 2.6, -0.8, -2], 2.4, 'dark'), freezeFrame(140)),
      move('SHRINE', '#ff5a5a', 650, seal('#ff3a4a', 'to', 1.2), slash('#ff3a4a', [0.2, 1.4, 2.6, -0.8, -2], 2.4, 'dark'), freezeFrame(140)),
    ],
  },
  ichigo: {
    color: '#ff7a1a', form: 'VASTO LORDE',
    base: [
      move('ZANGETSU', '#8fd4ff', 450, rush('#8fd4ff'), slash('#dff0ff', [1.2], 3.2)),
      move('GETSUGA TENSHO!', '#8fd4ff', 650, aura(BLUEF), bigSword('#dfe8f4', '#8fd4ff'), wave('#8fd4ff', 0.9), slash('#dff0ff', [1.57], 3.4), freezeFrame(120)),
      move('BANKAI: TENSA ZANGETSU', '#ff3a4a', 700, aura(DARKF, 1.3), rush('#ff3a4a'), slash('#ff3a4a', [0.8, -0.8, 1.57], 3.4, 'dark'), dashPast('#ff3a4a'), freezeFrame(160)),
    ],
    evo: [
      move('CERO', '#ff2a3a', 800, beast('#ff2a3a', hollowMask, 0.55), beam(0.85, ['#c00020', '#ff5a3a', '#ffe0d0'], 2), boom('#ff3a2a', '#8a0010'), flashOn('#ff8a80', 0.6)),
      move('SONIDO', '#c8a0ff', 450, rush('#c8a0ff'), slash('#e0d0ff', [1.3, -1.3], 3), comeback('#c8a0ff')),
      move('BLACK GETSUGA', '#ff2a3a', 1000, aura(DARKF, 1.8), beast('#ff2a3a', hollowMask, 0.9), bigSword('#14080c', '#ff2a3a'), wave('#8a0018', 1.3), slash('#ff2a3a', [1.57, 1.2], 5, 'dark'), area('#ff2a3a', '#ffd0c0'), freezeFrame(260), flashOn('#5a0008', 0.8)),
    ],
  },
  asta: {
    color: '#c01828', form: 'DEVIL UNION',
    base: [
      move('DEMON-SLAYER SWORD', '#e8e8f0', 520, bigSword('#7a8090', '#e8e8f0'), slash('#ffffff', [1.3])),
      move('ANTI-MAGIC', '#ff3a4a', 650, aura(DARKF), bigSword('#3a3440', '#ff3a4a'), slash('#ff3a4a', [0.7, -0.7], 3, 'dark'), rings('#ff3a4a'), area('#ff3a4a', '#ffd0c0')),
      move('BLACK DIVIDER', '#ff3a4a', 700, aura(DARKF, 1.3), bigSword('#14101a', '#ff3a4a'), wave('#5a0014', 1), slash('#ff3a4a', [1.57], 4.2, 'dark'), freezeFrame(150)),
    ],
    evo: [
      move('BLACK METEORITE', '#ff2a3a', 650, aura(DARKF, 1.5), ball('#3a0010', 0.45, '#ff5a5a'), boom('#ff2a3a', '#2a0008', 1.7), pillar('#ff5a5a', 1)),
      move('DEVIL UNION SLASH', '#ff2a3a', 650, aura(DARKF, 1.5), swarm(feather('#14060c'), 'from', 14), bigSword('#14101a', '#ff2a3a'), rush('#ff2a3a'), slash('#ff2a3a', [0.9, -0.9], 4, 'dark'), area('#ff2a3a', '#ffd0c0'), freezeFrame(180)),
      move('DEVIL UNION SLASH', '#ff2a3a', 650, aura(DARKF, 1.5), swarm(feather('#14060c'), 'from', 14), bigSword('#14101a', '#ff2a3a'), rush('#ff2a3a'), slash('#ff2a3a', [0.9, -0.9], 4, 'dark'), area('#ff2a3a', '#ffd0c0'), freezeFrame(180)),
    ],
  },
  denji: {
    color: '#ff8a1a', form: 'CHAINSAW MAN',
    base: [
      move('REV REV!', '#ff8a1a', 560, rush('#ffb060'), saws('#ff8a1a')),
      move('CHAIN SAW', '#ff8a1a', 650, chains('#d0d6e4'), saws('#ff8a1a'), rings('#ffb060', 2)),
      move('FERAL MODE', '#ff3a1a', 700, aura(RED), rush('#ff5a2a'), saws('#ff3a1a'), slash('#ff3a2a', [0.5, -0.5, 1.6], 3), area('#ff3a1a', '#ffe0c0')),
    ],
    evo: [
      move('HELL CHAIN', '#ff5a2a', 700, aura(FIRE, 1.3), chains('#e8c8a0'), blaze(FIRE, 0.8), saws('#ff5a2a')),
      move('RAMPAGE', '#ff2a1a', 900, aura(RED, 1.5), rush('#ff3a1a'), saws('#ff2a1a'), slash('#ff2a2a', [0.3, 1.2, -1, 2.4, -2.2], 3.4), area('#ff2a1a', '#ffd0b0'), freezeFrame(220), flashOn('#8a0008', 0.6)),
      move('RAMPAGE', '#ff2a1a', 900, aura(RED, 1.5), rush('#ff3a1a'), saws('#ff2a1a'), slash('#ff2a2a', [0.3, 1.2, -1, 2.4, -2.2], 3.4), area('#ff2a1a', '#ffd0b0'), freezeFrame(220), flashOn('#8a0008', 0.6)),
    ],
  },
  natsu: {
    color: '#ff6a1a', form: 'DRAGON FORCE',
    base: Array<Move>(3).fill(move('CRIMSON LOTUS!', '#ff6a1a', 620, aura(FIRE, 1.2), rush('#ff8a1a'), punch('#ff6a1a', 0.6), boom('#ff8a1a', '#d01a00'), blaze(FIRE), slash('#ffb02e', [0.8, -0.8, 2.4]))) as Kit,
    evo: [
      move('CRIMSON LOTUS', '#ff6a1a', 700, aura(FIRE, 1.7), rush('#ff8a1a'), punch('#ff6a1a', 0.8), boom('#ffb02e', '#d01a00', 1.8), blaze(FIRE, 1.3), area('#ff6a00', '#ffd23a')),
      move('DRAGON SLAYER', '#ff4a1a', 1000, aura(FIRE, 2), beast('#ff6a1a', dragonHead('#e83a10', '#ffb02e', '#fff27a'), 1.1), beam(0.8, ['#d01a00', '#ff8a1a', '#fff0b0'], 1), boom('#ff8a1a', '#a01000', 2.3), blaze(FIRE, 1.8), area('#ff6a00', '#ffd23a'), freezeFrame(220), flashOn('#ffd27a', 0.7)),
      move('DRAGON SLAYER', '#ff4a1a', 1000, aura(FIRE, 2), beast('#ff6a1a', dragonHead('#e83a10', '#ffb02e', '#fff27a'), 1.1), beam(0.8, ['#d01a00', '#ff8a1a', '#fff0b0'], 1), boom('#ff8a1a', '#a01000', 2.3), blaze(FIRE, 1.8), area('#ff6a00', '#ffd23a'), freezeFrame(220), flashOn('#ffd27a', 0.7)),
    ],
  },
  armin: {
    color: '#ffb05a', form: 'COLOSSAL TITAN',
    base: [
      move('ODM SLASH', '#bfe8d0', 480, rush('#bfe8d0'), slash('#e8fff4', [0.8, -0.8])),
      move('BAIT', '#ffd23a', 620, shot('#ffd23a', dart('#ff5a3a')), pillar('#ff8a5a', 0.6), rings('#ffd23a'), shout('!', '#ffd23a')),
      move('ODM SLASH', '#bfe8d0', 480, rush('#bfe8d0'), slash('#e8fff4', [0.8, -0.8])),
    ],
    evo: [
      move('SCALDING STEAM', '#ffffff', 900, colossus, steam, area('#ffd0c0', '#ffffff'), flashOn('#ffffff', 0.45)),
      move('STOMP!', '#ff8a5a', 900, colossus, boom('#c89a6a', '#5a3a20', 1.8), rings('#ffd0a0', 3), freezeFrame(200)),
      move('TRANSFORMATION BLAST', '#ffd23a', 1300, pillar('#ffe066', 1.8), colossus, boom('#ffd23a', '#d84a00', 3.4), steam, area('#ff8a1a', '#fff6c0'), freezeFrame(320), flashOn('#ffffff', 1)),
    ],
  },
  zenitsu: {
    color: '#ffe24a', form: 'FLAMING THUNDER GOD',
    base: [
      move('THUNDERCLAP AND FLASH', '#ffe24a', 600, sleepy, rush('#ffe24a'), slash('#fff6a0', [1.4], 3.4), zap('#ffe24a'), freezeFrame(130), flashOn('#fff6a0')),
      move('SIXFOLD', '#ffe24a', 750, sleepy, zigzag('#ffe24a', 6), slash('#fff6a0', [0.5, -0.5, 1.5], 3), zap('#ffe24a'), comeback('#ffe24a')),
      move('GODSPEED', '#ffffff', 850, sleepy, aura(GOLDF, 1.2), zigzag('#fff6a0', 9), slash('#ffffff', [1.2, -1.2], 3.6), zap('#ffe24a'), area('#ffd23a', '#ffffff'), freezeFrame(180), flashOn('#fff6c0', 0.7)),
    ],
    evo: Array<Move>(3).fill(move('HONOIKAZUCHI NO KAMI', '#ffb02e', 950, sleepy, aura(GOLDF, 1.8), beast('#ffd23a', dragonHead('#ffd23a', '#fff6a0', '#d01a00'), 1), rush('#ffe24a'), slash('#ffe24a', [1.57, 1.3], 5), zap('#ffd23a'), blaze(GOLDF, 1.2), freezeFrame(260), flashOn('#fff0a0', 0.85))) as Kit,
  },
  lee: {
    color: '#5adf7a', form: 'SEVENTH GATE',
    base: [
      move('LEAF WHIRLWIND', '#5adf7a', 450, rush('#8fffab'), kick('#3fdc6a', 2), swarm(leaf('#5adf4a'))),
      move('PRIMARY LOTUS', '#5adf7a', 700, rush('#8fffab'), pillar('#8fffab', 0.8), punch('#3fdc6a'), boom('#8fffab', '#1f7a3a', 1.4), swarm(leaf('#5adf4a'))),
      move('REVERSE LOTUS', '#ff8a5a', 800, aura(GREENF, 1.3), rush('#8fffab'), kick('#3fdc6a', 3), barrage('#8fffab'), boom('#8fffab', '#0a5a2a', 1.6), area('#3fdc6a', '#e0ffe8')),
    ],
    evo: [
      move('MORNING PEACOCK', '#ff8a1a', 800, aura(RED, 1.6), peacock, rush('#ff8a1a'), barrage('#ffb02e', 18), boom('#ff8a1a', '#d01a00', 1.5), area('#ff8a1a', '#fff0b0')),
      move('GATE FIST', '#3fdc6a', 600, aura(RED, 1.4), rush('#ff5a3a'), punch('#3fdc6a', 0.8), gust('#ffffff'), comeback('#8fffab')),
      move('DAYTIME TIGER', '#ffffff', 1100, aura(RED, 2), whiteTiger, boom('#cfeaff', '#7fb6ff', 2.4), area('#9fd4ff', '#ffffff'), freezeFrame(260), flashOn('#eaf6ff', 0.75)),
    ],
  },
  gohan: {
    color: '#ffd23a', form: 'GOHAN BEAST',
    base: [
      move('KI PUNCH', '#ffd23a', 420, aura(GOLDF), rush('#ffd23a'), punch('#ffd23a')),
      move('MASENKO!', '#ffe066', 700, aura(GOLDF), beam(0.45, ['#d88a00', '#ffe066', '#ffffff'])),
      move('FATHER-SON KAMEHAMEHA', '#8fd4ff', 1000, aura(BLUEF, 1.3), beast('#ff9a3a', spiritDad, 1), beam(0.95, ['#2a7aff', '#8fd4ff', '#ffffff'], 1.6), boom('#8fd4ff', '#1a3ad8', 1.7), freezeFrame(180), flashOn('#dff4ff', 0.6)),
    ],
    evo: [
      move('SPECIAL BEAM CANNON', '#c86aff', 900, aura(PURPF, 1.4), helix, beam(0.3, ['#7a1ad8', '#ffd23a', '#ffffff'], 3), freezeFrame(130)),
      move('BEAST MASENKO', '#c86aff', 900, aura(PURPF, 1.8), beam(0.9, ['#5a0ab0', '#c86aff', '#ffffff']), boom('#c86aff', '#3a0a7a', 2.2), area('#a04aff', '#f0e0ff'), flashOn('#d8a8ff', 0.65)),
      move('RAGE BURST', '#ff3a6a', 900, aura(PURPF, 2.2), zigzag('#c86aff', 4), barrage('#f0e0ff', 14), boom('#ffffff', '#7a1ad8', 2.4), rings('#c86aff', 4), area('#a04aff', '#f0e0ff'), freezeFrame(260), flashOn('#ffffff', 0.85)),
    ],
  },
  kirito: {
    color: '#4fd8ff', form: 'DUAL BLADES',
    base: [
      move('VORPAL STRIKE', '#ff4a5a', 520, rush('#ff6a7a'), slash('#ff8a9a', [0], 4), shout('CRITICAL!', '#ff8a9a')),
      move('SWITCH!', '#4fd8ff', 520, rush('#4fd8ff'), slash('#a8ecff', [0.8, -0.8]), comeback('#4fd8ff'), swarm(star('#4fd8ff'))),
      move('STARBURST STREAM', '#4fd8ff', 800, dualSwords, rush('#4fd8ff'), slash('#a8ecff', [0.3, 1.3, 2.3, -0.7, -1.7, 0.9, -2.5, 1.9], 2.6), freezeFrame(120)),
    ],
    evo: [
      move('STARBURST STREAM', '#4fd8ff', 900, aura(BLUEF, 1.3), dualSwords, rush('#4fd8ff'), slash('#a8ecff', [0.2, 1.0, 1.8, 2.6, -0.4, -1.2, -2, -2.8, 0.6, -0.9, 1.4, -1.6], 3), area('#4fd8ff', '#ffffff'), freezeFrame(200), flashOn('#c0f0ff', 0.55)),
      move('THE ECLIPSE', '#ffffff', 900, aura(BLUEF, 1.6), dualSwords, spin('#4fd8ff', 3), slash('#ffffff', [0.4, 1.9, -1.1, -2.6], 3.4), rings('#4fd8ff'), area('#4fd8ff', '#ffffff')),
      move('SYSTEM AUTHORITY', '#8aff6a', 700, seal('#8aff6a', 'to', 1.2), glitch, pillar('#8aff6a', 0.9), shout('DELETE', '#8aff6a')),
    ],
  },
  nezuko: {
    color: '#ff5a8a', form: 'AWAKENED DEMON',
    base: [
      move('DEMON KICK', '#ff5a8a', 420, rush('#ff8ab0'), kick('#ff5a8a'), swarm(petal)),
      move('BLOOD DEMON ART', '#ff3a8a', 650, aura(PINKF), shot('#ff5aa8', (g, S) => disc(g, 0, 0, S * 0.14, S * 0.09, '#c8103a')), blaze(PINKF, 1.1), slash('#ff8ab0', [1.2])),
      move('EXPLODING BLOOD', '#ff3a8a', 750, aura(PINKF, 1.3), boom('#ff5aa8', '#a0105a', 1.7), blaze(PINKF, 1.3), ward('#ffb0d0'), flashOn('#ffb0d0', 0.4)),
    ],
    evo: [
      move('CRIMSON BLOOD FLAME', '#ff2a6a', 800, aura(PINKF, 1.7), wave('#ff2a6a', 1), boom('#ff5aa8', '#8a0040', 2.1), blaze(PINKF, 1.7), area('#ff2a7a', '#ffd0e8'), flashOn('#ff8ab0', 0.55)),
      move('DEMON CLAW', '#ff5a8a', 500, aura(PINKF, 1.2), rush('#ff5a8a'), slash('#ff5a8a', [0.9, 1.15, 1.4], 2.6, 'dark')),
      move('CONQUERING THE SUN', '#ffd23a', 800, seal('#ffd23a'), aura(GOLDF, 2), pillar('#ffe680', 2), ward('#ffd23a'), swarm(petal, 'from', 24), flashOn('#fff6c0', 0.6)),
    ],
  },
  sakura: {
    color: '#ff8ac0', form: 'BYAKUGO',
    base: [
      move('SHANNARO!', '#ff8ac0', 500, rush('#ff8ac0'), punch('#ff8ac0', 0.65), rings('#ffd0e4', 2), swarm(petal)),
      move('EARTH-SPLITTING FIST', '#ff8ac0', 750, aura(PINKF), punch('#ff8ac0', 0.9), boom('#d8a080', '#6a4030', 2), swarm(rock, 'to', 22), area('#d87a5a', '#ffe8d8'), freezeFrame(180)),
      move('MEDICAL NINJUTSU', '#5affa0', 650, seal('#5affa0'), rush('#5affa0'), punch('#5affa0'), heal('#5affa0')),
    ],
    evo: [
      move('BYAKUGO PUNCH', '#c86aff', 750, seal('#c86aff'), aura(PINKF, 1.6), rush('#d8a0ff'), punch('#ff8ac0', 1), boom('#ff8ac0', '#7a1a8a', 1.9), swarm(petal, 'to', 26), area('#ff8ac0', '#ffe0f0'), freezeFrame(180)),
      move('CREATION REBIRTH', '#5affa0', 900, seal('#5affa0', 'from', 1.8), aura(GREENF, 1.4), pillar('#8affc0', 1.2), heal('#5affa0'), flashOn('#d0ffe0', 0.4)),
      move('HUNDRED HEALINGS STRIKE', '#ff8ac0', 900, seal('#c86aff'), aura(PINKF, 2), punch('#ff8ac0', 1.2), boom('#d8a080', '#6a4030', 2.6), swarm(rock, 'to', 30), rings('#ffd0e4', 4), area('#ff8ac0', '#ffe0f0'), freezeFrame(240)),
    ],
  },
  rem: {
    color: '#5ab8ff', form: 'ONI MODE',
    base: [
      move('MORNING STAR', '#5ab8ff', 620, morningStar, boom('#a8d8ff', '#2a5aa0', 1.1)),
      move('EL HUMA', '#8fd4ff', 620, seal('#8fd4ff'), shot('#bfeaff', dart('#dff4ff'), 3), frost(1.4)),
      move('ONI SWING', '#5ab8ff', 750, aura(BLUEF), morningStar, spin('#a8d8ff', 2), rings('#a8d8ff', 2), area('#5ab8ff', '#e0f4ff')),
    ],
    evo: [
      move('ONI RAMPAGE', '#5ab8ff', 800, oniHorn, aura(BLUEF, 1.6), morningStar, rush('#8fd4ff'), barrage('#bfeaff', 12), boom('#8fd4ff', '#1a3ad8', 1.5), area('#5ab8ff', '#e0f4ff')),
      move('AL HUMA', '#dff4ff', 850, oniHorn, seal('#8fd4ff', 'from', 1.5), wave('#bfeaff', 1), frost(2.2), rings('#ffffff', 3), flashOn('#dff4ff', 0.55)),
      move('FLAIL CHAIN', '#5ab8ff', 750, oniHorn, chains('#d0e4ff'), morningStar, boom('#a8d8ff', '#2a5aa0', 1.5)),
    ],
  },
  yor: {
    color: '#e8203a', form: 'THORN PRINCESS',
    base: [
      move('STILETTO STAB', '#ff3a4a', 450, rush('#ff6a7a'), slash('#ff8a9a', [0], 3), swarm(petalOf('#c8102a'))),
      move('THORN KICK', '#ff3a4a', 480, rush('#ff6a7a'), kick('#e8203a', 2), gust('#ffd0d4'), swarm(petalOf('#c8102a'))),
      move('SILENT KILL', '#ff3a4a', 550, shot('#ff3a4a', stiletto('#f0d0d4'), 1), slash('#ff3a4a', [1.57], 2.8, 'dark'), freezeFrame(160)),
    ],
    evo: [
      move('NIGHT THORN', '#e8203a', 600, aura(DARKF), shot('#ff3a4a', stiletto('#ffd8dc'), 4), slash('#ff3a4a', [0.7, -0.7], 3, 'dark'), swarm(petalOf('#c8102a'), 'to', 24)),
      move('DAGGER DANCE', '#e8203a', 700, aura(DARKF, 1.2), rush('#ff3a4a'), spin('#e8203a', 2), slash('#ff6a7a', [0.3, 1.4, -0.9, -2.1, 2.5], 2.6), area('#e8203a', '#ffd0d4'), swarm(petalOf('#c8102a'), 'to', 24)),
      move('PERFECT KILL', '#ff1a2a', 850, aura(DARKF, 1.5), eyes('#e8102a'), rush('#ff1a2a'), slash('#ff1a2a', [1.57], 6, 'dark'), swarm(petalOf('#8a0010'), 'to', 34), freezeFrame(320), flashOn('#3a0006', 0.8)),
    ],
  },
  hinata: {
    color: '#a8b8ff', form: 'TWIN LIONS',
    base: [
      move('GENTLE FIST', '#a8b8ff', 500, eyes('#c8c0f0'), rush('#c8d0ff'), barrage('#c8d8ff', 4), rings('#a8c8ff', 2)),
      move('EIGHT TRIGRAMS: 64 PALMS', '#a8d8ff', 900, eyes('#c8c0f0'), seal('#a8d8ff', 'to', 1.8), barrage('#dff0ff', 22), rings('#a8d8ff', 3), area('#8fb8ff', '#ffffff')),
      move('TWIN LION FISTS', '#8fb8ff', 700, eyes('#c8c0f0'), aura(BLUEF), rush('#a8c8ff'), twinLions, area('#8fb8ff', '#ffffff')),
    ],
    evo: [
      move('ROTATION', '#a8d8ff', 750, eyes('#c8c0f0'), rotation, area('#8fb8ff', '#ffffff')),
      move('AIR PALM', '#dff0ff', 550, eyes('#c8c0f0'), beam(0.4, ['#6a8ae8', '#c8d8ff', '#ffffff']), gust('#ffffff')),
      move('FULL TWIN LIONS', '#8fb8ff', 850, eyes('#c8c0f0'), aura(BLUEF, 1.7), rush('#a8c8ff'), twinLions, boom('#a8c8ff', '#3a4ab0', 1.8), area('#8fb8ff', '#ffffff'), freezeFrame(200), flashOn('#d0e0ff', 0.55)),
    ],
  },
  megumi: {
    color: '#8a5aff', form: 'CHIMERA SHADOW GARDEN',
    base: [
      move('DIVINE DOGS', '#c8b0ff', 750, shadowPool('#8a5aff'), beast('#8a5aff', dogs, 1), slash('#c8a0ff', [0.9, -0.9], 2.4)),
      move('NUE', '#ffd86a', 750, shadowPool('#8a5aff'), beast('#ffd86a', nue, 0.9), zap('#ffd86a')),
      move('MAX ELEPHANT', '#ff8ac0', 900, shadowPool('#8a5aff'), beast('#ff8ac0', elephant, 1.15), wave('#4fb8ff', 1.3), boom('#8fd4ff', '#1a5ad8', 1.8), area('#4fb8ff', '#e0f4ff'), freezeFrame(150)),
    ],
    evo: [
      move('CHIMERA SHADOW GARDEN', '#a070ff', 900, shadowPool('#a070ff'), seal('#8a5aff', 'from', 2), tendrils('#1a0a2e', '#8a5aff', 4), ravens),
      move('SHADOW STAB', '#a070ff', 700, shadowPool('#a070ff'), tendrils('#14082a', '#a070ff', 2), pillar('#8a5aff', 0.7), slash('#c8a0ff', [1.57], 3.6, 'dark')),
      move('MAHORAGA', '#e8d8a0', 1300, shadowPool('#a070ff'), ravens, beast('#e8d8a0', wheel, 1.3), slash('#fff0c0', [1.3, -0.5], 5), boom('#e8d8a0', '#3a2a10', 2.6), area('#c8a860', '#fff6d8'), freezeFrame(320), flashOn('#fff0c0', 0.75)),
    ],
  },
  usopp: {
    color: '#7ac843', form: 'SOGEKING',
    base: [
      move('USOPP POUND!', '#c8a070', 500, rush('#e8c090'), beast('#c8a070', hammer, 0.8), shout('10 TON!', '#ffd8a0')),
      move('GREEN STAR', '#7ac843', 550, sling, shot('#8ae04a', seed('#7ac843')), swarm(leaf('#5ab82a'), 'to', 24), tendrils('#4a9a2a', '#1a4a10', 3)),
      move('FIREBIRD STAR!', '#ff8a1a', 650, sling, shot('#ff8a1a', firebird), boom('#ff8a1a', '#d01a00', 1.2), blaze(FIRE)),
    ],
    evo: [
      move('OBSERVATION HAKI', '#ff5a5a', 750, eyes('#ffd23a'), crosshair, sling, shot('#ffd23a', dart('#ffd23a'))),
      move('POP GREEN', '#5ac82a', 650, sling, shot('#8ae04a', seed('#5ac82a')), tendrils('#3a9a1a', '#143a08', 4), swarm(leaf('#5ab82a'), 'to', 30), pillar('#8ae04a', 0.8)),
      move('SOGEKING SNIPE', '#ffd23a', 950, eyes('#ffd23a'), crosshair, sling, shot('#ffd23a', firebird, 2), boom('#ffd23a', '#d84a00', 1.3), area('#ff8a1a', '#fff0b0'), freezeFrame(160), flashOn('#fff0a0', 0.5)),
    ],
  },
  inosuke: {
    color: '#4fb8ff', form: 'FERAL PEAK',
    base: [
      move('FIRST FANG', '#4fb8ff', 500, rush('#8fd0ff'), slash('#bfe4ff', [0.8, -0.8])),
      move('CRAZY BITE', '#4fb8ff', 620, rush('#8fd0ff'), beast('#4fb8ff', boar, 0.7), slash('#bfe4ff', [0.6, 0.9, -0.6, -0.9], 2.6)),
      move('GIANT THRUST', '#4fb8ff', 700, aura(BLUEF), rush('#8fd0ff'), slash('#dff4ff', [0.06, -0.06], 4.5), gust('#bfe4ff')),
    ],
    evo: [
      move('DOUBLE FANG', '#4fb8ff', 600, aura(BLUEF, 1.2), rush('#8fd0ff'), slash('#bfe4ff', [0.7, -0.7, 1, -1], 3.2), area('#4fb8ff', '#e0f4ff')),
      move('WILD LEAP', '#8fd0ff', 650, rush('#8fd0ff'), pillar('#8fd0ff', 0.8), kick('#4fb8ff'), slash('#dff4ff', [1.57, 1.2], 3.6)),
      move('BOAR STORM', '#4fb8ff', 950, aura(BLUEF, 1.8), beast('#4fb8ff', boar, 1.2), spin('#8fd0ff', 3), slash('#dff4ff', [0.3, 1.5, -1, -2.3], 3.4), gust('#ffffff'), area('#4fb8ff', '#e0f4ff'), freezeFrame(200)),
    ],
  },
  bakugo: {
    color: '#ff9a1a', form: 'DYNAMIGHT CLUSTER',
    base: [
      move('AP SHOT', '#ffb02e', 520, charge0, beam(0.2, ['#ff6a00', '#ffd23a', '#ffffff']), pops(2)),
      move('DIE!!!', '#ff9a1a', 650, charge0, rush('#ffb02e'), pops(6), boom('#ffb02e', '#d03000', 1.6), area('#ff8a1a', '#fff0b0')),
      move('HOWITZER IMPACT', '#ff7a1a', 900, charge0, twister, boom('#ffb02e', '#c01a00', 2), pops(10), area('#ff8a1a', '#fff0b0'), freezeFrame(200), flashOn('#ffd27a', 0.65)),
    ],
    evo: [
      move('CLUSTER', '#ffb02e', 650, charge0, shot('#ff8a1a', (g, S) => disc(g, 0, 0, S * 0.13, S * 0.13, '#fff0b0'), 6), pops(8)),
      move('HOWITZER IMPACT', '#ff7a1a', 950, charge0, aura(FIRE, 1.4), twister, boom('#ffb02e', '#c01a00', 2.3), pops(12), area('#ff8a1a', '#fff0b0'), freezeFrame(220), flashOn('#ffd27a', 0.7)),
      move('STAR AND STRIPE EXPLOSION', '#ffd23a', 1300, charge0, aura(FIRE, 2), twister, swarm(star('#ffd23a'), 'to', 30), boom('#ffe066', '#d03000', 3), pops(18), area('#ff8a1a', '#fff6c0'), freezeFrame(320), flashOn('#fff6c0', 1)),
    ],
  },
  todoroki: {
    color: '#bfeaff', form: 'PHOSPHOR',
    base: [
      move('ICE WALL', '#bfeaff', 650, wave('#bfeaff', 0.8), iceTrail, frost(1.8)),
      move('LEFT-SIDE FLAME', '#ff8a1a', 620, aura(FIRE), beam(0.55, ['#d01a00', '#ff8a1a', '#fff0b0']), blaze(FIRE, 1.2)),
      move('FLASHFREEZE HEATWAVE', '#ffd0c0', 900, aura(BLUEF), iceTrail, frost(1.6), beam(0.7, ['#d01a00', '#ff8a1a', '#ffffff'], 1.5), boom('#ffffff', '#8fb8ff', 1.8), flashOn('#ffffff', 0.6)),
    ],
    evo: [
      move('GLACIER', '#dff4ff', 850, aura(BLUEF, 1.4), wave('#dff4ff', 1.2), iceTrail, frost(2.8), rings('#ffffff', 3), flashOn('#dff4ff', 0.5)),
      move('PHOSPHOR', '#bfeaff', 800, aura(BLUEF, 1.3), beam(0.6, ['#4fb8ff', '#e0f4ff', '#ffffff'], 2), frost(1.2)),
      move('GREAT GLACIAL HEATWAVE', '#ff8a5a', 1200, aura(FIRE, 1.6), aura(BLUEF, 1.2), iceTrail, frost(2), beam(1, ['#d01a00', '#ffb060', '#ffffff'], 1.5), boom('#ffd0a0', '#d03000', 2.6), blaze(FIRE, 1.6), area('#ff6a00', '#ffd23a'), freezeFrame(280), flashOn('#ffffff', 0.9)),
    ],
  },
  chopper: {
    color: '#ff8ab0', form: 'MONSTER POINT',
    base: [
      move('HEAVY POINT', '#c8905a', 500, rush('#e8b88a'), punch('#c8905a', 0.6), swarm(petal)),
      move('KOKUTEI ROSEO METEL', '#ff8ab0', 700, rush('#ffb0c8'), barrage('#ffb0c8', 8), swarm(petal, 'to', 26), frost(0.9)),
      move('RUMBLE BALL', '#ffd23a', 650, rumbleBall, rush('#ffd23a'), punch('#c8905a', 0.6), rings('#ffd23a', 2)),
    ],
    evo: [
      move('GIANT FIST', '#c8905a', 800, giant, punch('#b87a48', 1.3), boom('#d8a878', '#5a3418', 1.8), area('#c8905a', '#ffe8d0'), freezeFrame(180)),
      move('STOMP', '#c8905a', 800, giant, pillar('#e8b88a', 1.1), boom('#c89a6a', '#4a2a14', 2), swarm(rock, 'to', 24), area('#c8905a', '#ffe8d0')),
      move('RAMPAGE', '#ff5a3a', 950, giant, aura(RED, 2), barrage('#ffb060', 14), punch('#b87a48', 1.2), boom('#ff8a5a', '#8a1a00', 1.8), freezeFrame(220), flashOn('#ffb090', 0.5)),
    ],
  },
  mob: {
    color: '#c86aff', form: '???% — 100%',
    base: [
      move('PSYCHIC PUSH', '#4dffb0', 550, psychic('#4dffb0'), gust('#d0ffe8')),
      move('PSYCHIC PULL', '#4dffb0', 650, psychic('#4dffb0'), tendrils('#4dffb0', '#0a5a3a', 2), punch('#4dffb0', 0.45)),
      move('EMOTIONAL BURST', '#c86aff', 750, psychic('#c86aff'), aura(PURPF, 1.4), boom('#c86aff', '#3a0a7a', 1.8), swarm(rock, 'from', 20), area('#a04aff', '#f0e0ff')),
    ],
    evo: [
      move('PSYCHIC WAVE', '#4dffb0', 850, psychic('#4dffb0'), aura(GREENF, 1.8), rings('#4dffb0', 5), swarm(rock, 'to', 30), area('#4dffb0', '#e0fff0'), flashOn('#d0ffe8', 0.45)),
      move('CRUSH', '#c86aff', 900, psychic('#c86aff'), aura(PURPF, 1.8), implode, boom('#c86aff', '#1a0030', 1.6), area('#a04aff', '#f0e0ff'), freezeFrame(240)),
      move('???%', '#ff5ac8', 1200, psychic('#ff5ac8'), aura(PURPF, 2.4), implode, swarm(rock, 'from', 34), boom('#ff5ac8', '#4a0a9a', 3.2), rings('#4dffb0', 5), area('#c86aff', '#ffffff'), freezeFrame(320), flashOn('#ffd0ff', 0.85)),
    ],
  },
  yuno: {
    color: '#5affc0', form: 'SPIRIT DIVE',
    base: [
      move('WIND BLADE', '#5affc0', 500, shot('#8affd8', crescent('#d8fff0')), slash('#a8ffe0', [1.1]), swarm(leaf('#8affd0'))),
      move('WHIRLWIND', '#5affc0', 700, seal('#5affc0'), cyclone('#5affc0'), area('#3ad8a0', '#e0fff0')),
      move('SPIRIT STORM', '#5affc0', 800, seal('#5affc0'), aura(GREENF), beam(0.55, ['#1a9a70', '#5affc0', '#ffffff'], 1), cyclone('#8affd8')),
    ],
    evo: [
      move('SPIRIT DIVE', '#8affd8', 850, aura(GREENF, 1.6), swarm(star('#8affd8'), 'from', 22), beam(0.75, ['#1a9a70', '#8affd8', '#ffffff'], 3), flashOn('#d0ffe8', 0.5)),
      move('STAR MAGIC', '#ffe680', 850, seal('#ffe680'), aura(GREENF, 1.4), shot('#ffe680', (g, S, ms) => star('#ffe680')(g, S * 0.2, 0, ms), 6), pillar('#ffe680', 0.9), area('#ffd23a', '#fff8d0')),
      move('ZEPHYR', '#8affd8', 900, seal('#5affc0', 'from', 1.6), cyclone('#8affd8'), frost(1.3), rings('#d8fff0', 4), flashOn('#d0ffe8', 0.45)),
    ],
  },
  mash: {
    color: '#ffd23a', form: 'DIVINE VISIONARY',
    base: [
      punchBasic('PLAIN PUNCH', '#d8c090'),
      move('MUSCLE LEAP', '#ffd23a', 600, pillar('#e8d0a0', 0.6), rush('#ffd86a'), kick('#ffd23a'), boom('#d8b080', '#6a4a28', 1.2)),
      move('SERIOUS MODE', '#ffd23a', 800, aura(GOLDF), punch('#ffd23a', 0.9), boom('#ffd23a', '#a05a00', 1.9), gust('#ffffff'), area('#ffb02e', '#fff6c0'), freezeFrame(180)),
    ],
    evo: [
      move('STRAIGHT PUNCH', '#ffd23a', 850, aura(GOLDF, 1.5), punch('#ffd23a', 1.1), wave('#ffe680', 1), gust('#ffffff'), boom('#ffe680', '#b06a00', 1.6), area('#ffb02e', '#fff6c0'), freezeFrame(220)),
      move('HAND CHOP', '#ffffff', 600, aura(GOLDF), rush('#ffe680'), slash('#ffffff', [1.57], 4), gust('#fff6c0')),
      move('CREAM PUFF', '#ffd8a0', 700, beast('#ffd8a0', creamPuff, 0.8), ward('#ffd23a'), swarm(star('#ffd23a'), 'from', 16)),
    ],
  },
  kaneki: {
    color: '#e8203a', form: 'DRAGON KAKUJA',
    base: [
      move('KAGUNE', '#e8203a', 650, eyes('#e8102a'), tendrils('#e8203a', '#3a0008', 4), slash('#ff5a6a', [1.2])),
      move('TENTACLE', '#e8203a', 650, eyes('#e8102a'), tendrils('#e8203a', '#3a0008', 2), rings('#ff5a6a', 2)),
      move('KAKUJA', '#e8203a', 800, eyes('#e8102a'), aura(DARKF, 1.4), tendrils('#c8102a', '#1a0004', 6), boom('#ff2a3a', '#2a0006', 1.3), ward('#ff5a6a')),
    ],
    evo: [
      move('DRAGON TENTACLES', '#ff2a3a', 800, eyes('#ff1a2a'), aura(DARKF, 1.6), tendrils('#e8203a', '#1a0004', 6), ravens),
      move('CENTIPEDE', '#ff2a3a', 900, eyes('#ff1a2a'), aura(DARKF, 1.6), centipede, tendrils('#c8102a', '#1a0004', 3), area('#ff2a3a', '#ffd0d4')),
      move('UNCONTROLLED DRAGON', '#ff2a3a', 1300, eyes('#ff1a2a'), aura(DARKF, 2.4), beast('#ff2a3a', dragonHead('#2a0a10', '#c8102a', '#ff2a2a'), 1.5), tendrils('#8a0010', '#0a0002', 6), boom('#ff2a3a', '#14000a', 3), area('#ff2a3a', '#ffd0d4'), freezeFrame(320), flashOn('#5a0008', 0.85)),
    ],
  },
};

// ===== Potongan khusus (deklarasi fungsi, agar bisa dipakai tabel di atas) =====
function petalOf(color: string) {
  return leaf(color);
}

/** Menerjang melewati sasaran (Bankai). */
function dashPast(color: string): Op {
  return ({ st, to, ang, end, S }) => {
    const past = polar(to, ang, S * 1.6);
    st.act(end + 60, 380, (g, p) => bladeLine(g, to.x, to.y, lerp(to.x, past.x, ease.out(clamp(p * 3))), lerp(to.y, past.y, ease.out(clamp(p * 3))), 1, 1 - ease.in(p), { color, width: S * 0.22 }));
  };
}

/** Kilat zig-zag dari penyerang ke sasaran. */
function zigzag(color: string, steps: number): Op {
  return ({ st, from, to, end, S }) => {
    let prev = from;
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const next = i === steps ? to : { x: lerp(from.x, to.x, k) + (i % 2 ? 1 : -1) * S * 0.9, y: lerp(from.y, to.y, k) + (i % 2 ? -0.5 : 0.7) * S, size: S };
      const a = prev;
      st.act(end - (steps - i + 1) * 55, 360, (g, p) => bladeLine(g, a.x, a.y, next.x, next.y, ease.out(clamp(p * 5)), 1 - ease.in(p), { color, width: S * 0.13 }));
      prev = next;
    }
  };
}

/** Gelembung tidur Zenitsu pecah sebelum menyerang. */
function sleepy({ st, from, t0, S }: Cast) {
  st.act(t0, 420, (g, p) => {
    const x = from.x + S * 0.32, y = from.y - S * 0.3;
    solid(g, 1 - ease.in(clamp((p - 0.8) / 0.2)));
    disc(g, x, y, S * 0.25 * ease.out(p), S * 0.25 * ease.out(p), 'rgba(190,230,255,0.75)');
  });
  title(st, t0, 'z z z', from.x - S * 0.5, from.y - S * 0.6, S, '#cfe8ff', 0.22);
}

/** Titan kolosal muncul di belakang penyerang. */
function colossus({ st, from, to, t0, end, S }: Cast) {
  const side = to.x >= from.x ? 1 : -1;
  st.act(t0 + 80, end - t0 + 700, (g, p, ms) => {
    const rise = ease.out(clamp(ms / 450));
    titan(g, from.x, from.y + S * (1.4 - 0.9 * rise), S * 1.5, gone(p) * rise, side, ms);
  });
}

function steam({ st, from, to, end, S }: Cast) {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    st.act(end - 150 + i * 40, 1200, (g, p) => smokeCloud(g, lerp(from.x, to.x, 0.7) + Math.cos(a) * S * 1.2 * p, to.y + Math.sin(a) * S * p, p, S * 1.5, 51 + i, '#f4ece8'));
  }
}

/** Merak api Gerbang Ketujuh: kipas bulu menyala di belakang. */
function peacock({ st, from, t0, end, S }: Cast) {
  st.act(t0 + 150, end - t0 + 200, (g, p, ms) => {
    const q = ease.back(clamp(p * 2.4)), a = gone(p);
    for (let i = 0; i < 13; i++) {
      const ang = -Math.PI + (i / 12) * Math.PI;
      const x = from.x + Math.cos(ang) * S * 2 * q, y = from.y + Math.sin(ang) * S * 2 * q;
      bladeLine(g, from.x, from.y, x, y, 1, a * 0.8, { color: '#ff8a1a', width: S * 0.24 });
      glow(g, x, y, S * 0.3 + Math.sin(ms / 60 + i) * S * 0.05, '#ffd23a', a);
    }
  });
}

function whiteTiger({ st, from, to, ang, end, S }: Cast) {
  st.act(end - 420, 420, (g, p) => {
    const k = ease.in(p);
    bladeLine(g, from.x, from.y, lerp(from.x, to.x, k), lerp(from.y, to.y, k), 1, 0.8, { color: '#cfeaff', width: S * 1.1 });
    tiger(g, lerp(from.x, to.x, k), lerp(from.y, to.y, k), S * (0.6 + 0.6 * k), ang, 1);
  });
}

/** Bayangan sang ayah membantu dari belakang. */
function spiritDad(g: G, r: number) {
  g.translate(-r * 0.9, r * 0.1);
  g.globalAlpha *= 0.6;
  poly(g, [-r * 0.8, -r * 0.2, -r, -r * 0.9, -r * 0.45, -r * 0.65, -r * 0.3, -r * 1.25, 0, -r * 0.75, r * 0.35, -r * 1.15, r * 0.45, -r * 0.6, r * 0.9, -r * 0.7, r * 0.6, -r * 0.1], '#ffb060');
  disc(g, 0, -r * 0.25, r * 0.42, r * 0.5, '#ffd0a0');
  poly(g, [-r * 0.75, r * 0.9, -r * 0.45, r * 0.2, r * 0.45, r * 0.2, r * 0.75, r * 0.9], '#ff8a2a');
}

/** Spiral yang membelit sinar (Makankosappo). */
function helix({ st, from, to, ang, end, S }: Cast) {
  st.act(end - 120, 700, (g, p, ms) => {
    const reach = ease.out(clamp(p * 3));
    const tip = polar(to, ang, S * 3);
    solid(g, gone(p));
    g.strokeStyle = '#c86aff';
    g.lineWidth = S * 0.09;
    g.beginPath();
    for (let i = 0; i <= 60; i++) {
      const k = (i / 60) * reach, off = Math.sin(k * 40 - ms / 25) * S * 0.28;
      g.lineTo(lerp(from.x, tip.x, k) - Math.sin(ang) * off, lerp(from.y, tip.y, k) + Math.cos(ang) * off);
    }
    g.stroke();
  });
}

/** Dua pedang bersilang di tubuh penyerang. */
function dualSwords({ st, from, t0, end, S }: Cast) {
  st.act(t0, end - t0, (g, p) => {
    const q = ease.back(clamp(p * 3));
    for (const [a, blade] of [[-2.35, '#2a3040'], [-0.8, '#bfeaff']] as const) {
      const tip = polar(from, a, S * 1.4 * q);
      weapon(g, tip.x, tip.y, a, S * 1.4 * q, blade, '#14181f');
    }
  });
}

/** Gangguan digital: blok-blok piksel meretas sasaran. */
function glitch({ st, to, end, S }: Cast) {
  st.act(end - 250, 750, (g, p, ms) => {
    const rand = rng(Math.floor(ms / 60) + 3);
    solid(g, gone(p));
    for (let i = 0; i < 26; i++) {
      g.fillStyle = i % 3 ? '#8aff6a' : '#ffffff';
      g.fillRect(to.x + (rand() - 0.5) * S * 1.8, to.y + (rand() - 0.5) * S * 1.5, S * (0.08 + rand() * 0.4), S * 0.07);
    }
  });
}

function oniHorn({ st, from, t0, end, S }: Cast) {
  st.act(t0, end - t0 + 300, (g, p) => {
    const q = ease.back(clamp(p * 3));
    glow(g, from.x, from.y - S * 0.55, S * 0.8 * q, '#8fd4ff', 0.9 * gone(p));
    solid(g, gone(p));
    poly(g, [from.x - S * 0.13, from.y - S * 0.35, from.x, from.y - S * (0.35 + 0.6 * q), from.x + S * 0.13, from.y - S * 0.35], '#eaf8ff', '#2a6ac8', 2);
  });
}

/** Dua kepala singa chakra menerkam dari kiri dan kanan. */
function twinLions({ st, to, end, S }: Cast) {
  st.act(end - 250, 650, (g, p) => {
    const k = ease.in(clamp(p / 0.38));
    for (const m of [-1, 1]) {
      const x = to.x + m * S * (1.9 - 1.45 * k);
      glow(g, x, to.y, S * 0.9, '#7fa8ff', 0.8 * gone(p));
      solid(g, gone(p));
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + m * (i / 8) * Math.PI;
        disc(g, x + Math.cos(a) * S * 0.42, to.y + Math.sin(a) * S * 0.45, S * 0.3, S * 0.11, '#8fb8ff', a);
      }
      disc(g, x, to.y, S * 0.35, S * 0.38, '#cfe0ff');
      disc(g, x - m * S * 0.12, to.y - S * 0.08, S * 0.07, S * 0.04, '#1a2a6a');
      poly(g, [x - m * S * 0.34, to.y + S * 0.08, x - m * S * 0.05, to.y + S * 0.14, x - m * S * 0.28, to.y + S * 0.3], '#1a2a6a');
    }
  });
}

/** Putaran chakra berbentuk kubah di sekitar penyerang. */
function rotation({ st, from, t0, end, S }: Cast) {
  st.act(t0 + 200, end - t0 + 500, (g, p, ms) => {
    const r = S * 1.6 * ease.out(clamp(p * 2.2)), a = gone(p);
    glow(g, from.x, from.y, r * 1.3, '#a8d8ff', 0.6 * a);
    g.strokeStyle = rgba('#ffffff', a);
    g.lineWidth = 3;
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.ellipse(from.x, from.y, r * (1 - i * 0.06), r * (0.25 + i * 0.11), 0, ms / 50 + i, ms / 50 + i + 3.6);
      g.stroke();
    }
  });
}

function hammer(g: G, r: number, _ms: number, bite: number) {
  g.rotate(-1.5 + bite * 1.7);
  g.fillStyle = '#8a5a30';
  g.fillRect(-r * 0.1, -r * 1.3, r * 0.2, r * 1.5);
  g.fillStyle = '#b8834a';
  g.strokeStyle = '#4a2a10';
  g.lineWidth = 2;
  g.fillRect(-r * 0.75, -r * 1.75, r * 1.5, r * 0.7);
  g.strokeRect(-r * 0.75, -r * 1.75, r * 1.5, r * 0.7);
}

/** Ketapel ditarik lalu dilepas. */
function sling({ st, from, ang, t0, end, S }: Cast) {
  st.act(t0, end - t0, (g, p) => {
    const pull = p < 0.7 ? ease.out(p / 0.7) : 1 - clamp((p - 0.7) / 0.1);
    const c = polar(from, ang, S * 0.5);
    const nx = -Math.sin(ang) * S * 0.3, ny = Math.cos(ang) * S * 0.3;
    const back = polar(c, ang, -S * 0.55 * pull);
    solid(g, 1);
    g.lineCap = 'round';
    g.strokeStyle = '#8a5a30';
    g.lineWidth = S * 0.09;
    g.beginPath();
    g.moveTo(c.x + nx, c.y + ny);
    g.lineTo(c.x - Math.cos(ang) * S * 0.2, c.y - Math.sin(ang) * S * 0.2);
    g.lineTo(c.x - nx, c.y - ny);
    g.stroke();
    g.strokeStyle = '#e8d8a0';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(c.x + nx, c.y + ny);
    g.lineTo(back.x, back.y);
    g.lineTo(c.x - nx, c.y - ny);
    g.stroke();
  });
}

function crosshair({ st, to, t0, end, S }: Cast) {
  st.act(t0 + 80, end - t0 + 150, (g, p, ms) => {
    const r = S * (1.6 - 0.95 * ease.out(clamp(p * 1.6)));
    solid(g, gone(p));
    g.translate(to.x, to.y);
    g.rotate(ms / 400);
    g.strokeStyle = '#ff3a3a';
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4;
      g.moveTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
      g.lineTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35);
    }
    g.stroke();
  });
}

/** Keringat nitrogliserin meletup di telapak. */
function charge0({ st, from, ang, t0, end, S }: Cast) {
  const hand = polar(from, ang, S * 0.45);
  st.act(t0, Math.max(200, end - t0 - 150), (g, p, ms) => {
    glow(g, hand.x, hand.y, S * 0.7 * p, '#ff8a1a', 0.9);
    sparks(g, hand.x, hand.y, S * 0.8, ms, '#fff0b0', p, 8);
  });
}

/** Ledakan-ledakan kecil beruntun. */
function pops(count: number): Op {
  return ({ st, to, end, S }) => {
    const rand = rng(19);
    for (let i = 0; i < count; i++) {
      const c = { x: to.x + (rand() - 0.5) * S * 2.2, y: to.y + (rand() - 0.5) * S * 1.8, size: S };
      starburst(st, end + i * 55, c, S * (0.3 + rand() * 0.35), '#ff8a1a');
      st.act(end + i * 55, 500, (g, p) => glow(g, c.x, c.y, S * 0.8 * (1 - p * 0.4), '#ffb02e', 1 - p));
    }
  };
}

/** Howitzer: melesat berputar sambil menyemburkan ledakan. */
function twister({ st, from, to, t0, end, S }: Cast) {
  st.act(Math.max(t0, end - 520), 520, (g, p, ms) => {
    const k = ease.in(p);
    const x = lerp(from.x, to.x, k), y = lerp(from.y, to.y, k) - Math.sin(Math.PI * p) * S * 1.6;
    for (let i = 0; i < 3; i++) {
      const a = ms / 40 + (i * TAU) / 3;
      glow(g, x + Math.cos(a) * S * 0.6, y + Math.sin(a) * S * 0.6, S * 0.45, '#ff8a1a', 1);
      bladeLine(g, x, y, x + Math.cos(a) * S, y + Math.sin(a) * S, 1, 0.9, { color: '#ffd23a', width: S * 0.18 });
    }
    glow(g, x, y, S * 0.6, '#ffffff', 1);
  });
}

/** Deretan bongkah es dari penyerang ke sasaran. */
function iceTrail({ st, from, to, end, S }: Cast) {
  for (let i = 1; i <= 5; i++) {
    const k = i / 6;
    iceSpire(st, end - (6 - i) * 60, { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), size: S }, S * (0.4 + k * 0.7), 800);
  }
}

function rumbleBall({ st, from, t0, end, S }: Cast) {
  st.act(t0, end - t0 - 150, (g, p) => {
    const y = from.y - S * 1.2 + p * S * 1.1;
    glow(g, from.x, y, S * 0.6, '#ffd23a', 0.9);
    solid(g, 1);
    disc(g, from.x, y, S * 0.14, S * 0.14, '#e8b020');
  });
}

/** Chopper membesar: sosok berbulu bertanduk. */
function giant({ st, from, t0, end, S }: Cast) {
  st.act(t0, end - t0 + 500, (g, p) => {
    const q = ease.back(clamp(p * 2.6)), r = S * 1.1 * q;
    if (r <= 1) return;
    const y = from.y - S * 0.6 * q;
    glow(g, from.x, y, r * 1.8, '#c8905a', 0.6 * gone(p));
    solid(g, 0.92 * gone(p));
    for (const m of [-1, 1]) {
      g.strokeStyle = '#8a5a30';
      g.lineWidth = r * 0.14;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(from.x + m * r * 0.35, y - r * 0.6);
      g.quadraticCurveTo(from.x + m * r, y - r * 0.8, from.x + m * r * 1.05, y - r * 1.4);
      g.moveTo(from.x + m * r * 0.78, y - r * 0.9);
      g.lineTo(from.x + m * r * 1.35, y - r);
      g.stroke();
      disc(g, from.x + m * r * 0.85, y + r * 0.45, r * 0.3, r * 0.55, '#8a5a34', m * 0.4);
    }
    disc(g, from.x, y, r * 0.75, r * 0.8, '#a8703c');
    disc(g, from.x, y + r * 0.25, r * 0.4, r * 0.32, '#f0d0a8');
    disc(g, from.x, y + r * 0.1, r * 0.15, r * 0.11, '#3a6ac8');
    for (const m of [-1, 1]) disc(g, from.x + m * r * 0.3, y - r * 0.2, r * 0.11, r * 0.08, '#2a1408', m * 0.3);
  });
}

/** Cengkeraman batin: aura dan cincin miring di penyerang serta sasaran. */
function psychic(color: string): Op {
  return (c) => {
    for (const [i, v] of [c.from, ...all(c)].entries()) {
      c.st.act(c.t0 + (i ? 120 : 0), c.end - c.t0 + 200, (g, p, ms) => {
        const a = ease.pulse(p, 0.15, 0.8);
        glow(g, v.x, v.y, c.S * 1.1, color, 0.6 * a);
        g.strokeStyle = rgba('#ffffff', a);
        g.lineWidth = 2;
        for (let k = 0; k < 3; k++) {
          g.beginPath();
          g.ellipse(v.x, v.y + Math.sin(ms / 130 + k * 2) * c.S * 0.3, c.S * 0.6, c.S * 0.17, Math.sin(ms / 200 + k) * 0.4, 0, TAU);
          g.stroke();
        }
      });
    }
  };
}

/** Puing tersedot lalu diremas di sasaran. */
function implode({ st, to, end, S }: Cast) {
  st.act(end - 500, 500, (g, p, ms) => {
    const rand = rng(23);
    solid(g, 1);
    for (let i = 0; i < 30; i++) {
      const a = rand() * TAU + ms / 250, d = S * (1 + rand() * 2.5) * (1 - ease.in(p));
      disc(g, to.x + Math.cos(a) * d, to.y + Math.sin(a) * d, S * 0.09, S * 0.06, '#7a5a9a', a);
    }
    glow(g, to.x, to.y, S * (0.3 + p), '#c86aff', p);
  });
}

function crescent(color: string) {
  return (g: G, S: number) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(0, 0, S * 0.45, -1.4, 1.4);
    g.quadraticCurveTo(S * 0.15, 0, Math.cos(-1.4) * S * 0.45, Math.sin(-1.4) * S * 0.45);
    g.fill();
  };
}

function cyclone(color: string): Op {
  return ({ st, to, end, S }) => {
    st.act(end - 250, 1000, (g, p, ms) => vortex(g, to.x, to.y + S * 0.45, p, ms, S * 1.2, S * 2.6, [color, '#ffffff']));
  };
}

function creamPuff(g: G, r: number) {
  disc(g, 0, r * 0.2, r * 0.85, r * 0.55, '#e8a850');
  for (const [x, y, k] of [[-0.45, -0.1, 0.45], [0, -0.3, 0.55], [0.45, -0.1, 0.45]] as const) disc(g, x * r, y * r, k * r, k * r, '#ffd890');
  disc(g, -r * 0.1, -r * 0.45, r * 0.18, r * 0.1, '#fff4d8', -0.4);
}

/** Kelabang kagune merayap meliuk menuju sasaran. */
function centipede({ st, from, to, ang, end, S }: Cast) {
  st.act(end - 450, 900, (g, p, ms) => {
    const reach = ease.in(clamp(p / 0.5));
    solid(g, gone(p));
    for (let i = 0; i <= 24; i++) {
      const k = (i / 24) * reach, off = Math.sin(k * 14 - ms / 70) * S * 0.6 * Math.sin(Math.PI * k);
      const x = lerp(from.x, to.x, k) - Math.sin(ang) * off, y = lerp(from.y, to.y, k) + Math.cos(ang) * off;
      for (const m of [-1, 1]) poly(g, [x, y, x - Math.sin(ang) * m * S * 0.42, y + Math.cos(ang) * m * S * 0.42, x + Math.cos(ang) * S * 0.12, y + Math.sin(ang) * S * 0.12], '#5a0010');
      disc(g, x, y, S * 0.16, S * 0.16, i % 2 ? '#c8102a' : '#8a0018');
    }
  });
}

// ===== Perakitan =====
function perform(ctx: FxContext, m: Move, tier: number) {
  const s = scene(ctx);
  if (!s) return ctx.start + 200;
  const { st, from, to, t0, S } = s;
  const end = t0 + m.wind;
  const c: Cast = { ...s, ctx, end };
  veil(st, t0, m.wind + 800, '#080412', 0.34 + tier * 0.14);
  for (const op of m.ops) op(c);
  title(st, t0 + 40, m.name, tier === 2 ? st.w / 2 : from.x, tier === 2 ? S * 1.1 : from.y + S * 0.9, S, m.color, tier === 2 ? 0.44 : 0.3);
  hit(st, end, to, m.color, '#ffffff', 1 + tier * 0.3, tier ? 0 : 80);
  shake(ctx, 7 + tier * 4, end);
  return end;
}

/** Perubahan wujud: pilar cahaya, pusaran aura, dan nama wujud baru. */
function transform(color: string, form: string): NonNullable<HeroFx['evolve']> {
  return (ctx, _piece, at, delay) => {
    const st = ctx.stage(), S = at.size;
    veil(st, delay, 1500, '#08040c', 0.5);
    st.act(delay, 1300, (g, p, ms) => {
      lightPillar(g, at.x, at.y + S * 0.4, p, S * 0.8, S * 6, color);
      vortex(g, at.x, at.y + S * 0.45, p, ms, S * 1.3, S * 2.8, [color, '#ffffff']);
      flames(g, at.x, at.y + S * 0.45, ms, { colors: [color, color, '#ffffff'], width: S * 1.2, rise: S * 2, size: S * 0.12, count: 16, alpha: ease.pulse(p, 0.2, 0.7) * 0.8 });
    });
    st.act(delay + 100, 1200, (g, ms) => embers(g, at.x, at.y + S * 0.5, ms, { colors: [color, '#ffffff'], count: 30, width: S * 1.8, rise: S * 3, size: S * 0.07, life: 900 }));
    for (let i = 0; i < 3; i++) st.act(delay + 450 + i * 120, 600, (g, p) => shockRing(g, at.x, at.y, p, S * (1.6 + i * 0.6), i % 2 ? '#ffffff' : color, 7));
    title(st, delay + 500, form, st.w / 2, clamp(at.y - S * 1.3, S * 0.8, st.h - S), S, color, 0.42);
    words(ctx, at, 'EVOLVE!', { color, delay: delay + 300 });
    flash(ctx, color, delay + 450, 0.45);
    shake(ctx, 9, delay + 450);
  };
}

export const pawns: Record<string, HeroFx> = Object.fromEntries(Object.entries(PAWNS).map(([id, pawn]) => [id, {
  attack: (ctx, tier, evolved) => perform(ctx, (evolved ? pawn.evo : pawn.base)[tier]!, tier),
  evolve: transform(pawn.color, pawn.form),
} satisfies HeroFx]));
