// Animasi evolusi per karakter Pion: pembuka bersama (lingkaran, pilar, ledakan butiran, nama wujud)
// ditambah satu tanda khas yang digambar sendiri. Sebagian Pion (daftar di evolve.test.ts) punya animasinya di heroes.ts.
import { bang, clamp, debris, ease, lightPillar, rgba, sealCircle, shockRing, speedLines, vortex, fading, } from './canvas';
import { shed, type Shape } from './detail';
import { flash, shake, type FxContext, type Point } from './kit';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** `q` = kemunculan (0→1, sedikit melampaui), `ms` = umur tanda. */
type Sign = (g: G, x: number, y: number, S: number, q: number, ms: number) => void;
interface Evolution {
  colors: [string, string];
  shape: Shape;
  sign: Sign;
}

const shape = (g: G, pts: number[], fill: string, edge = '#14110f', width = 2.5) => {
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = edge;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.stroke();
};
/** Garis bertepi (lengkung bila `c` diisi). */
const stroke = (g: G, ax: number, ay: number, bx: number, by: number, color: string, width: number, c?: [number, number]) => {
  g.lineCap = 'round';
  for (const [w, col] of [[width + 4, '#14110f'], [width, color]] as const) {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(ax, ay);
    if (c) g.quadraticCurveTo(c[0], c[1], bx, by);
    else g.lineTo(bx, by);
    g.stroke();
  }
};
const eye = (g: G, x: number, y: number, w: number, h: number) => {
  if (h <= 0.5 || w <= 0.5) return;
  g.fillStyle = '#ff2a3a';
  g.strokeStyle = '#14110f';
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(x, y, w, h, 0, 0, TAU);
  g.fill();
  g.stroke();
  g.fillStyle = '#14110f';
  g.fillRect(x - w * 0.12, y - h, w * 0.24, h * 2);
};

export const EVOLUTIONS: Record<string, Evolution> = {
  gon: {
    colors: ['#6aff5a', '#0e3a18'], shape: 'leaf',
    // Rambut hitam raksasa melambung ke langit.
    sign: (g, x, y, S, q, ms) => {
      for (let i = -4; i <= 4; i++) {
        const h = S * (3.2 - Math.abs(i) * 0.4) * q, sway = Math.sin(ms / 110 + i) * S * 0.14;
        shape(g, [x + i * S * 0.14, y, x + i * S * 0.3 - S * 0.16, y - h * 0.5, x + i * S * 0.38 + sway, y - h, x + i * S * 0.3 + S * 0.16, y - h * 0.45, x + i * S * 0.14 + S * 0.2, y], '#10180f', '#6aff5a', 2);
      }
    },
  },
  yuji: {
    colors: ['#ff2a4a', '#2a1a3a'], shape: 'slash',
    // Empat mata terbuka dan garis kutukan di wajah.
    sign: (g, x, y, S, q) => {
      for (const m of [-1, 1]) {
        eye(g, x + m * S * 0.55, y - S * 1.35, S * 0.34 * q, S * 0.15 * q);
        eye(g, x + m * S * 0.42, y - S * 0.95, S * 0.24 * q, S * 0.09 * q);
        stroke(g, x + m * S * 1.1 * q, y - S * 0.2, x + m * S * 0.35, y + S * 0.15, '#2a0a12', S * 0.08);
        stroke(g, x + m * S * 1.05 * q, y + S * 0.2, x + m * S * 0.4, y + S * 0.4, '#2a0a12', S * 0.08);
      }
    },
  },
  ichigo: {
    colors: ['#14060a', '#ff3a2a'], shape: 'slash',
    // Tensa Zangetsu: bilah hitam turun menancap, dibelit reiatsu merah.
    sign: (g, x, y, S, q, ms) => {
      const tip = y - S * 2.6 + S * 2.8 * q;
      shape(g, [x - S * 0.13, tip - S * 2, x + S * 0.13, tip - S * 2, x + S * 0.2, tip - S * 0.3, x, tip, x - S * 0.1, tip - S * 0.3], '#0a0a0e', '#ff3a2a', 3);
      stroke(g, x, tip - S * 2, x, tip - S * 2.55, '#2a1416', S * 0.12);
      stroke(g, x - S * 0.4, tip - S * 2, x + S * 0.4, tip - S * 2, '#ff3a2a', S * 0.09);
      vortex(g, x, y + S * 0.3, clamp(ms / 1500), ms, S * 1.4 * q, S * 2.6, ['#14060a', '#ff3a2a']);
    },
  },
  gohan: {
    colors: ['#e8e0ff', '#a040ff'], shape: 'bolt',
    // Aura runcing putih-ungu dan mata merah.
    sign: (g, x, y, S, q, ms) => {
      for (const [k, fill] of [[1, '#8a2ae0'], [0.66, '#e8e0ff']] as const) {
        const pts: number[] = [];
        for (let i = 0; i <= 16; i++) {
          const a = Math.PI + (i / 16) * Math.PI, d = S * (i % 2 ? 2.5 + Math.sin(ms / 55 + i) * 0.3 : 1.1) * k * q;
          pts.push(x + Math.cos(a) * d * 0.7, y + S * 0.4 + Math.sin(a) * d);
        }
        shape(g, pts, rgba(fill, 0.75), fill, 2);
      }
      for (const m of [-1, 1]) eye(g, x + m * S * 0.25, y - S * 0.12, S * 0.14 * q, S * 0.05 * q);
    },
  },
};

export function evolve(ctx: FxContext, hero: string, name: string, color: string, at: Point, delay: number) {
  const e = EVOLUTIONS[hero];
  if (!e) return;
  const st = ctx.stage();
  const S = at.size;
  const [main, light] = e.colors;
  const peak = delay + 420;
  // Ancang-ancang: langit meredup, lingkaran dan pilar cahaya.
  st.act(delay, 2100, (g, p) => {
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = `rgba(8,4,14,${0.5 * ease.pulse(p, 0.12, 0.75)})`;
    g.fillRect(0, 0, st.w, st.h);
  });
  st.act(delay, 1900, (g, p, ms) => sealCircle(g, at.x, at.y + S * 0.35, S * 1.1 * ease.out(clamp(p * 3)), ms, main, ease.pulse(p, 0.1, 0.75)));
  st.act(delay + 150, 1100, (g, p) => lightPillar(g, at.x, at.y + S * 0.35, p, S * 0.8, S * 3.2, light));
  st.act(peak, 450, (g, p) => speedLines(g, at.x, at.y, p, { inner: S * 0.4, outer: S * 2.6, color: light, count: 36, width: 2.4, seed: 17 }));
  // Puncak: tanda khas muncul, bertahan, lalu memudar.
  st.act(peak, 1500, (g, p, ms) => {
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1 - ease.in(clamp((p - 0.75) / 0.25));
    e.sign(g, at.x, at.y, S, ease.back(clamp(p * 3.2)), ms);
  });
  st.freeze(peak, 110);
  for (let i = 0; i < 2; i++) st.act(peak + i * 150, 800, (g, p) => shockRing(g, at.x, at.y, p, S * (2.2 + i * 0.8), i ? light : main, 7 - i * 2));
  st.act(peak, 1000, fading((g, ms) => debris(g, at.x, at.y, ms, { speed: S * 2.2, size: S * 0.08, count: 18, life: 850, color: '#4a4048' })));
  shed(st, peak, at, { shape: e.shape, colors: e.colors, ground: main }, 22, 67);
  st.act(peak + 200, 1400, (g, p) => bang(g, name, st.w / 2, Math.min(at.y + S * 1.35, st.h - S * 0.5), p, { size: Math.min(S * 0.42, (st.w * 1.1) / name.length), color }));
  flash(ctx, light, peak, 0.45);
  shake(ctx, 10, peak);
}
