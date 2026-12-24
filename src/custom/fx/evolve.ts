// Animasi evolusi per karakter Pion: pembuka bersama (lingkaran, pilar, ledakan butiran, nama wujud)
// ditambah satu tanda khas yang digambar sendiri. Naruto, Tanjiro, dan Deku punya animasinya di heroes.ts.
import { bang, clamp, debris, ease, flames, glow, lightPillar, rgba, rng, sealCircle, shockRing, smokeCloud, speedLines, vortex } from './canvas';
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
const bolt = (g: G, x: number, y0: number, y1: number, color: string, seed: number, width: number) => {
  const rand = rng(seed);
  let px = x, py = y0;
  for (let i = 1; i <= 7; i++) {
    const nx = i === 7 ? x : x + (rand() - 0.5) * width * 8, ny = y0 + ((y1 - y0) * i) / 7;
    stroke(g, px, py, nx, ny, color, width);
    px = nx;
    py = ny;
  }
};
const star = (g: G, x: number, y: number, r: number, fill: string) =>
  shape(g, Array.from({ length: 10 }, (_, i) => { const d = i % 2 ? r * 0.45 : r, a = (i / 10) * TAU - Math.PI / 2; return [x + Math.cos(a) * d, y + Math.sin(a) * d]; }).flat(), fill);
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
  anya: {
    colors: ['#ff9ac8', '#ffe066'], shape: 'star',
    // Bintang Stella emas berputar mengelilingi, satu yang besar di atas kepala.
    sign: (g, x, y, S, q, ms) => {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + ms / 400; star(g, x + Math.cos(a) * S * 1.3 * q, y + Math.sin(a) * S * 0.9 * q, S * 0.17 * q, '#ffe066'); }
      star(g, x, y - S * 1.2 * q, S * 0.55 * q, '#ffd23a');
    },
  },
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
  asta: {
    colors: ['#14101a', '#e0203a'], shape: 'feather',
    // Sayap iblis hitam di satu sisi, tanduk di sisi lain.
    sign: (g, x, y, S, q, ms) => {
      const f = 1 + Math.sin(ms / 140) * 0.08;
      shape(g, [x - S * 0.3, y, x - S * 1.3 * q, y - S * 1.7 * q * f, x - S * 2.4 * q, y - S * 1.3 * q * f, x - S * 1.9 * q, y - S * 0.8 * q, x - S * 2.3 * q, y - S * 0.2 * q, x - S * 1.6 * q, y - S * 0.25 * q, x - S * 1.7 * q, y + S * 0.45 * q], '#0e0a14', '#e0203a', 3);
      shape(g, [x + S * 0.15, y - S * 0.45, x + S * 0.9 * q, y - S * 1.55 * q, x + S * 0.55, y - S * 0.35], '#0e0a14', '#e0203a', 3);
      eye(g, x + S * 0.2, y - S * 0.1, S * 0.14 * q, S * 0.06 * q);
    },
  },
  denji: {
    colors: ['#ff6a1a', '#c01020'], shape: 'drop',
    // Bilah gergaji mencuat dari kepala dan kedua lengan, rantainya berputar.
    sign: (g, x, y, S, q, ms) => {
      for (const [a, len] of [[-Math.PI / 2, 1.9], [-0.25, 1.5], [Math.PI + 0.25, 1.5]] as const) {
        g.save();
        g.translate(x, y - S * 0.2);
        g.rotate(a);
        const L = S * len * q;
        shape(g, [S * 0.2, -S * 0.2, L, -S * 0.2, L + S * 0.2, 0, L, S * 0.2, S * 0.2, S * 0.2], '#c8d0dc');
        for (let i = 0; i < 7; i++) {
          const k = ((i + ms / 60) % 7) / 7, tx = S * 0.2 + k * (L - S * 0.2);
          for (const m of [-1, 1]) shape(g, [tx, m * S * 0.2, tx + S * 0.09, m * S * 0.34, tx + S * 0.16, m * S * 0.2], '#4a4a52', '#14110f', 1.5);
        }
        g.restore();
      }
    },
  },
  natsu: {
    colors: ['#ff6a1a', '#ffe066'], shape: 'ember',
    // Sepasang sayap naga dari api.
    sign: (g, x, y, S, q, ms) => {
      const f = 1 + Math.sin(ms / 120) * 0.1;
      for (const m of [-1, 1]) shape(g, [x, y, x + m * S * 1 * q, y - S * 1.9 * q * f, x + m * S * 2.5 * q, y - S * 1.5 * q * f, x + m * S * 1.8 * q, y - S * 0.9 * q, x + m * S * 2.1 * q, y - S * 0.3 * q, x + m * S * 1.2 * q, y - S * 0.35, x + m * S * 1.1 * q, y + S * 0.3], '#ff5a12', '#ffe066', 3);
      flames(g, x, y + S * 0.4, ms, { colors: ['#ff3a0a', '#ff8a1a', '#ffe066'], width: S * 1.6, rise: S * 2.2 * q, size: S * 0.2, count: 30 });
    },
  },
  armin: {
    colors: ['#ffd23a', '#c84a3a'], shape: 'smoke',
    // Sambaran petik kuning, lalu kepala Titan Kolosal muncul dari uap.
    sign: (g, x, y, S, q, ms) => {
      if (ms < 350) bolt(g, x, y - S * 5, y, '#ffe066', 3 + Math.floor(ms / 70), S * 0.14);
      const hy = y - S * 2 * q, r = S * 1.05 * q;
      if (r <= 1) return;
      shape(g, [x - r, hy - r * 0.4, x - r * 0.6, hy - r, x + r * 0.6, hy - r, x + r, hy - r * 0.4, x + r * 0.75, hy + r * 0.6, x + r * 0.35, hy + r, x - r * 0.35, hy + r, x - r * 0.75, hy + r * 0.6], '#c8564a', '#4a1410', 3);
      for (let i = -3; i <= 3; i++) stroke(g, x + i * r * 0.2, hy + r * 0.35, x + i * r * 0.2, hy + r * 0.65, '#f4ead0', r * 0.11);
      for (const m of [-1, 1]) glow(g, x + m * r * 0.38, hy - r * 0.2, r * 0.3, '#ffe066', 1);
      g.globalCompositeOperation = 'source-over';
      for (const m of [-1, 0, 1]) smokeCloud(g, x + m * S * 0.9, y - S * 0.6, clamp(ms / 1500), S * 1.1, 21 + m, '#f0e4dc');
    },
  },
  zenitsu: {
    colors: ['#ffd820', '#ffffff'], shape: 'bolt',
    // Petir menyambar berkali-kali dari langit.
    sign: (g, x, y, S, q, ms) => {
      const beat = Math.floor(ms / 110);
      if (ms % 110 < 70) for (const m of [-1, 0, 1]) bolt(g, x + m * S * 0.85, y - S * 4.5, y + S * 0.3, '#ffe04a', beat * 7 + m + 2, S * (m ? 0.07 : 0.13));
      glow(g, x, y, S * 1.3 * q, '#ffd820', 0.7);
    },
  },
  lee: {
    colors: ['#3ae060', '#ff4a2a'], shape: 'leaf',
    // Delapan gerbang menyala satu per satu dari bawah ke atas.
    sign: (g, x, y, S, q, ms) => {
      for (let i = 0; i < 8; i++) {
        if (ms < i * 90) break;
        const gy = y + S * 0.6 - i * S * 0.34;
        glow(g, x, gy, S * 0.25, i === 7 ? '#ff3a2a' : '#7dff8a', 1);
        g.globalCompositeOperation = 'source-over';
        g.strokeStyle = rgba(i === 7 ? '#ff4a2a' : '#3ae060', 0.9);
        g.lineWidth = 3;
        g.beginPath();
        g.ellipse(x, gy, S * (0.9 - i * 0.05) * q, S * 0.16, 0, 0, TAU);
        g.stroke();
      }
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
  kirito: {
    colors: ['#8ae8ff', '#1a2a3a'], shape: 'tile',
    // Elucidator dan Dark Repulser jatuh bersilang.
    sign: (g, x, y, S, q) => {
      for (const [m, blade] of [[-1, '#22222c'], [1, '#8ae8ff']] as const) {
        g.save();
        g.translate(x, y - S * 0.7 - S * 2 * (1 - clamp(q)));
        g.rotate(m * 0.65);
        shape(g, [-S * 0.11, -S * 1.2, S * 0.11, -S * 1.2, S * 0.11, S * 0.9, 0, S * 1.2, -S * 0.11, S * 0.9], blade, '#ffffff', 2);
        stroke(g, -S * 0.34, -S * 1.2, S * 0.34, -S * 1.2, '#d8a800', S * 0.08);
        stroke(g, 0, -S * 1.25, 0, -S * 1.7, '#3a2a20', S * 0.1);
        g.restore();
      }
    },
  },
  nezuko: {
    colors: ['#ff5a9a', '#ffd0e0'], shape: 'petal',
    // Api darah merah muda dan sulur yang merambat di tubuh.
    sign: (g, x, y, S, q, ms) => {
      flames(g, x, y + S * 0.4, ms, { colors: ['#c0105a', '#ff5a9a', '#ffd0e0'], width: S * 1.8, rise: S * 2.4 * q, size: S * 0.22, count: 36 });
      g.globalCompositeOperation = 'source-over';
      for (const m of [-1, 1]) {
        stroke(g, x + m * S * 0.8, y + S * 0.6, x + m * S * 0.3 * q, y - S * 0.6 * q, '#3a8a4a', S * 0.09, [x + m * S * 1.4 * q, y - S * 0.2]);
        shape(g, [x + m * S * 0.12, y - S * 0.45, x + m * S * 0.55 * q, y - S * 1.35 * q, x + m * S * 0.38, y - S * 0.35], '#fff0f4', '#c0105a', 2.5);
      }
    },
  },
  sakura: {
    colors: ['#c060e0', '#ffc0d8'], shape: 'petal',
    // Segel belah ketupat di dahi, garisnya menjalar.
    sign: (g, x, y, S, q) => {
      for (const m of [-1, 1]) {
        stroke(g, x, y - S * 0.5, x + m * S * 1.3 * q, y + S * 0.3 * q, '#9a3ac0', S * 0.06, [x + m * S * 0.9, y - S * 0.7]);
        stroke(g, x, y - S * 0.5, x + m * S * 0.6 * q, y + S * 0.7 * q, '#9a3ac0', S * 0.05, [x + m * S * 0.2, y]);
      }
      const r = S * 0.42 * q, cy = y - S * 1.15;
      shape(g, [x, cy - r, x + r * 0.7, cy, x, cy + r, x - r * 0.7, cy], '#c060e0', '#ffffff', 3);
      glow(g, x, cy, r * 2, '#c060e0', 0.6);
    },
  },
  rem: {
    colors: ['#8ab8ff', '#ffffff'], shape: 'shard',
    // Tanduk oni bercahaya dan bola berduri berputar di rantai.
    sign: (g, x, y, S, q, ms) => {
      shape(g, [x - S * 0.16, y - S * 0.45, x, y - S * 1.5 * q, x + S * 0.16, y - S * 0.45], '#ffffff', '#4a7ae0', 3);
      glow(g, x, y - S * 1.3 * q, S * 0.6, '#8ab8ff', 0.8);
      g.globalCompositeOperation = 'source-over';
      const a = ms / 110, bx = x + Math.cos(a) * S * 1.6 * q, by = y + Math.sin(a) * S * 0.6 * q;
      for (let i = 1; i <= 8; i++) { g.strokeStyle = '#8a92a8'; g.lineWidth = 2.5; g.beginPath(); g.arc(x + ((bx - x) * i) / 9, y + ((by - y) * i) / 9, S * 0.07, 0, TAU); g.stroke(); }
      shape(g, Array.from({ length: 16 }, (_, i) => { const d = S * (i % 2 ? 0.24 : 0.42), t = (i / 16) * TAU; return [bx + Math.cos(t) * d, by + Math.sin(t) * d]; }).flat(), '#3a4258');
    },
  },
  yor: {
    colors: ['#c0102a', '#ffd23a'], shape: 'petal',
    // Dua stiletto emas bersilang dan lingkaran duri.
    sign: (g, x, y, S, q, ms) => {
      for (const m of [-1, 1]) {
        g.save();
        g.translate(x, y - S * 0.2);
        g.rotate(-Math.PI / 2 + m * (0.75 - 0.2 * Math.sin(ms / 200)));
        shape(g, [S * 0.2, -S * 0.07, S * 2.1 * q, 0, S * 0.2, S * 0.07], '#ffd23a', '#5a3a00', 2);
        stroke(g, -S * 0.3, 0, S * 0.2, 0, '#14110f', S * 0.09);
        g.restore();
      }
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + ms / 600, r = S * 1.05 * q, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        shape(g, [px, py, px + Math.cos(a) * S * 0.28, py + Math.sin(a) * S * 0.28, px + Math.cos(a + 0.3) * S * 0.08, py + Math.sin(a + 0.3) * S * 0.08], '#c0102a', '#14110f', 1.5);
      }
    },
  },
  hinata: {
    colors: ['#8ac8ff', '#ffffff'], shape: 'bubble',
    // Dua kepala singa chakra di kedua tangan.
    sign: (g, x, y, S, q, ms) => {
      for (const m of [-1, 1]) {
        const lx = x + m * S * 1.25 * q, r = S * 0.55 * q;
        if (r <= 1) continue;
        glow(g, lx, y, r * 2, '#4a9aff', 0.8);
        g.globalCompositeOperation = 'source-over';
        shape(g, Array.from({ length: 20 }, (_, i) => { const d = r * (i % 2 ? 1 : 1.4 + Math.sin(ms / 70 + i) * 0.12), t = (i / 20) * TAU; return [lx + Math.cos(t) * d, y + Math.sin(t) * d]; }).flat(), 'rgba(138,200,255,0.8)', '#ffffff', 2);
        for (const e of [-1, 1]) shape(g, [lx + e * r * 0.5, y - r * 0.25, lx + e * r * 0.1, y - r * 0.05, lx + e * r * 0.45, y + r * 0.05], '#ffffff', '#2a5ab0', 1.5);
        shape(g, [lx - r * 0.45, y + r * 0.25, lx, y + r * 0.75, lx + r * 0.45, y + r * 0.25], '#14306a', '#ffffff', 1.5);
      }
    },
  },
  megumi: {
    colors: ['#2a1a4a', '#8a5ac0'], shape: 'smoke',
    // Kolam bayangan melebar, dua anjing bayangan bangkit darinya.
    sign: (g, x, y, S, q) => {
      g.fillStyle = 'rgba(16,6,30,0.92)';
      g.strokeStyle = '#8a5ac0';
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(x, y + S * 0.45, Math.max(0, S * 2 * q), Math.max(0, S * 0.55 * q), 0, 0, TAU);
      g.fill();
      g.stroke();
      for (const m of [-1, 1]) {
        const dx = x + m * S * 1.15, dy = y + S * 0.5 - S * 1.2 * q;
        shape(g, [dx - S * 0.45, y + S * 0.5, dx - S * 0.42, dy, dx - S * 0.36, dy - S * 0.6, dx - S * 0.1, dy - S * 0.15, dx + S * 0.1, dy - S * 0.15, dx + S * 0.36, dy - S * 0.6, dx + S * 0.42, dy, dx + S * 0.45, y + S * 0.5], '#0e0618', m < 0 ? '#e8e0ff' : '#8a5ac0', 2.5);
        for (const e of [-1, 1]) glow(g, dx + e * S * 0.16, dy + S * 0.1, S * 0.13, m < 0 ? '#ffffff' : '#ff4a6a', 1);
        g.globalCompositeOperation = 'source-over';
      }
    },
  },
  usopp: {
    colors: ['#ffd23a', '#70b040'], shape: 'leaf',
    // Topeng Sogeking emas dan jubah hijau berkibar.
    sign: (g, x, y, S, q, ms) => {
      const flap = Math.sin(ms / 100) * S * 0.2;
      shape(g, [x - S * 0.4, y - S * 0.1, x - S * 1.7 * q, y + S * 0.9 + flap, x - S * 0.6, y + S * 0.7, x, y + S * 1.1 - flap, x + S * 0.6, y + S * 0.7, x + S * 1.7 * q, y + S * 0.9 - flap, x + S * 0.4, y - S * 0.1], '#3a7a2a');
      const r = S * 0.62 * q, my = y - S * 1.25;
      shape(g, [x, my - r * 1.5, x + r * 0.4, my - r * 0.6, x + r * 1.3, my - r * 0.4, x + r * 0.6, my + r * 0.7, x, my + r, x - r * 0.6, my + r * 0.7, x - r * 1.3, my - r * 0.4, x - r * 0.4, my - r * 0.6], '#ffd23a', '#7a4a00', 3);
      for (const m of [-1, 1]) shape(g, [x + m * r * 0.75, my - r * 0.2, x + m * r * 0.15, my + r * 0.05, x + m * r * 0.6, my + r * 0.25], '#14110f');
    },
  },
  inosuke: {
    colors: ['#8aa0b0', '#ffffff'], shape: 'slash',
    // Kepala babi hutan dan dua pedang bergerigi.
    sign: (g, x, y, S, q) => {
      for (const m of [-1, 1]) {
        g.save();
        g.translate(x, y);
        g.rotate(m * 0.8);
        const L = S * 2.2 * q, pts = [-S * 0.1, 0, -S * 0.1, -L, S * 0.06, -L - S * 0.2];
        for (let i = 5; i >= 0; i--) pts.push(S * 0.22, -(L * (i + 0.6)) / 6, S * 0.08, -(L * (i + 0.2)) / 6);
        shape(g, pts, '#c8d4e0');
        g.restore();
      }
      const r = S * 0.7 * q, hy = y - S * 0.9;
      if (r <= 1) return;
      shape(g, [x - r, hy - r * 0.9, x - r * 0.4, hy - r * 0.55, x + r * 0.4, hy - r * 0.55, x + r, hy - r * 0.9, x + r * 0.85, hy + r * 0.4, x + r * 0.35, hy + r, x - r * 0.35, hy + r, x - r * 0.85, hy + r * 0.4], '#6a7480');
      shape(g, [x - r * 0.4, hy + r * 0.3, x + r * 0.4, hy + r * 0.3, x + r * 0.3, hy + r * 0.8, x - r * 0.3, hy + r * 0.8], '#e8a0a0');
      for (const m of [-1, 1]) {
        shape(g, [x + m * r * 0.35, hy + r * 0.85, x + m * r * 0.8, hy + r * 0.05, x + m * r * 0.62, hy + r * 0.8], '#f8f0d8');
        eye(g, x + m * r * 0.4, hy - r * 0.12, r * 0.18, r * 0.12);
      }
    },
  },
  bakugo: {
    colors: ['#ff8a1a', '#fff0a0'], shape: 'ember',
    // Ledakan beruntun di sekelilingnya.
    sign: (g, x, y, S, _q, ms) => {
      for (let i = 0; i < 7; i++) {
        const k = clamp((ms - i * 130) / 380);
        if (k <= 0 || k >= 1) continue;
        const a = i * 2.4, bx = x + Math.cos(a) * S * 1.1, by = y - S * 0.3 + Math.sin(a) * S * 0.8, r = S * 0.95 * ease.out(k);
        for (const [f, fill] of [[1, '#ff5a0a'], [0.62, '#ffc41a'], [0.3, '#fff8d0']] as const) {
          shape(g, Array.from({ length: 18 }, (_, n) => { const d = r * f * (n % 2 ? 0.55 : 1), t = (n / 18) * TAU + i; return [bx + Math.cos(t) * d, by + Math.sin(t) * d]; }).flat(), rgba(fill, 1 - ease.in(k)), rgba('#7a1a00', 1 - k), 2);
        }
      }
    },
  },
  todoroki: {
    colors: ['#a0e8ff', '#ff6a3a'], shape: 'shard',
    // Es tumbuh di kiri, api menyala di kanan.
    sign: (g, x, y, S, q, ms) => {
      for (let i = 0; i < 4; i++) {
        const bx = x - S * (0.3 + i * 0.42), h = S * (2.1 - i * 0.35) * q;
        shape(g, [bx - S * 0.22, y + S * 0.55, bx - S * 0.25, y + S * 0.55 - h, bx + S * 0.2, y + S * 0.55], 'rgba(170,232,255,0.92)', '#2a6a9a', 2.5);
      }
      flames(g, x + S * 0.95, y + S * 0.55, ms, { colors: ['#d01a00', '#ff6a1a', '#ffe066'], width: S * 1.3, rise: S * 2.5 * q, size: S * 0.22, count: 30 });
    },
  },
  chopper: {
    colors: ['#ffb0c8', '#8a5a3a'], shape: 'petal',
    // Tanduk rusa tumbuh raksasa; topinya tetap merah muda.
    sign: (g, x, y, S, q) => {
      for (const m of [-1, 1]) {
        const ax = x + m * S * 0.25, ay = y - S * 0.4, tx = x + m * S * 2.1 * q, ty = y - S * 2.4 * q;
        stroke(g, ax, ay, tx, ty, '#a8744a', S * 0.2, [x + m * S * 1.6 * q, y - S * 0.7]);
        for (const [k, len] of [[0.45, 0.8], [0.7, 0.6]] as const) {
          const bx = ax + (tx - ax) * k + m * S * 0.25 * q, by = ay + (ty - ay) * k + S * 0.2 * q;
          stroke(g, bx, by, bx - m * S * 0.15, by - S * len * q, '#a8744a', S * 0.13);
        }
      }
      shape(g, [x - S * 0.5, y - S * 0.45, x - S * 0.38, y - S * 1.15, x + S * 0.38, y - S * 1.15, x + S * 0.5, y - S * 0.45], '#ff8ab0');
      stroke(g, x - S * 0.15, y - S * 0.95, x + S * 0.15, y - S * 0.65, '#ffffff', S * 0.08);
      stroke(g, x + S * 0.15, y - S * 0.95, x - S * 0.15, y - S * 0.65, '#ffffff', S * 0.08);
    },
  },
  mob: {
    colors: ['#b080ff', '#e8fffc'], shape: 'glint',
    // Cincin psikis dan puing yang melayang.
    sign: (g, x, y, S, q, ms) => {
      for (let i = 0; i < 4; i++) {
        g.strokeStyle = rgba(i % 2 ? '#e8fffc' : '#b080ff', 0.9);
        g.lineWidth = 3;
        g.beginPath();
        g.ellipse(x, y, Math.max(0, S * (0.9 + i * 0.4) * q), Math.max(0, S * 0.45 * q), i * 0.8 + ms / 350, 0, TAU);
        g.stroke();
      }
      const rand = rng(41);
      for (let i = 0; i < 12; i++) {
        const bx = x + (rand() - 0.5) * S * 4, by = y + S * 0.6 - clamp(ms / 1200) * S * (1 + rand() * 2.2), r = S * (0.1 + rand() * 0.14);
        shape(g, [bx - r, by, bx - r * 0.2, by - r, bx + r, by - r * 0.3, bx + r * 0.5, by + r * 0.8], '#6a6078', '#e8fffc', 1.5);
      }
    },
  },
  yuno: {
    colors: ['#70e0a0', '#ffffff'], shape: 'feather',
    // Sayap angin berlapis di punggung.
    sign: (g, x, y, S, q, ms) => {
      const f = Math.sin(ms / 160) * S * 0.12;
      for (const m of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const tx = x + m * S * (2.5 - i * 0.3) * q, ty = y - S * (1.6 - i * 0.55) * q + f;
          shape(g, [x, y, x + m * S * 1.1 * q, ty - S * 0.3, tx, ty, x + m * S * 1.1 * q, ty + S * 0.15], 'rgba(170,255,210,0.88)', '#1a8a5a', 2);
        }
      }
      shape(g, [x, y - S * 1.55 * q, x + S * 0.16, y - S * 1.25, x, y - S * 0.95, x - S * 0.16, y - S * 1.25], '#ffffff', '#1a8a5a', 2);
      vortex(g, x, y + S * 0.4, clamp(ms / 1500), ms, S * 1.2 * q, S * 1.8, ['#70e0a0', '#ffffff']);
    },
  },
  mash: {
    colors: ['#d8b080', '#fff0d0'], shape: 'shard',
    // Tinju otot menghantam, tanah retak, dan sebuah kue sus.
    sign: (g, x, y, S, q, ms) => {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        stroke(g, x, y + S * 0.55, x + Math.cos(a) * S * 2 * q, y + S * 0.55 + Math.sin(a) * S * 0.7 * q, '#5a4030', S * 0.05);
      }
      const fy = y - S * 3 + S * 1.8 * clamp(q), r = S * 0.62;
      shape(g, [x - r, fy - r, x + r, fy - r, x + r * 1.15, fy + r * 0.3, x + r * 0.7, fy + r, x - r * 0.7, fy + r, x - r * 1.15, fy + r * 0.3], '#e8b080', '#5a2a10', 3);
      for (let i = -1; i <= 1; i++) stroke(g, x + i * r * 0.5, fy + r * 0.25, x + i * r * 0.5, fy + r * 0.9, '#5a2a10', 2);
      const px = x + S * 1.4, py = y - S * 0.5 + Math.sin(ms / 130) * S * 0.1;
      shape(g, Array.from({ length: 12 }, (_, i) => { const d = S * 0.34 * q * (i % 2 ? 0.9 : 1.1), t = (i / 12) * TAU; return [px + Math.cos(t) * d, py + Math.sin(t) * d * 0.75]; }).flat(), '#f4c060', '#7a4a10', 2);
    },
  },
  kaneki: {
    colors: ['#d01830', '#ff6a7a'], shape: 'butterfly',
    // Empat tentakel merah mencuat dari punggung dan satu mata ghoul.
    sign: (g, x, y, S, q, ms) => {
      for (let i = 0; i < 4; i++) {
        const m = i < 2 ? -1 : 1, high = i % 2 === 0, w = Math.sin(ms / 130 + i * 1.7) * S * 0.3;
        const tx = x + m * S * (high ? 1.7 : 2.3) * q, ty = y - S * (high ? 2.1 : 0.7) * q + w;
        const c: [number, number] = [x + m * S * 2 * q, y + S * (high ? -0.4 : 0.7) - w];
        stroke(g, x, y + S * 0.2, tx, ty, '#a80e24', S * 0.24, c);
        stroke(g, x, y + S * 0.2, tx, ty, '#ff5a6a', S * 0.07, c);
        shape(g, [tx + m * S * 0.35 * q, ty - S * 0.3 * q, tx - S * 0.12, ty, tx + S * 0.12, ty + S * 0.1], '#d01830');
      }
      eye(g, x - S * 0.25, y - S * 0.1, S * 0.18 * q, S * 0.1 * q);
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
  st.act(peak, 1000, (g, _p, ms) => debris(g, at.x, at.y, ms, { speed: S * 2.2, size: S * 0.08, count: 18, life: 850, color: '#4a4048' }));
  shed(st, peak, at, { shape: e.shape, colors: e.colors, ground: main }, 22, 67);
  st.act(peak + 200, 1400, (g, p) => bang(g, name, st.w / 2, Math.min(at.y + S * 1.35, st.h - S * 0.5), p, { size: Math.min(S * 0.42, (st.w * 1.1) / name.length), color }));
  flash(ctx, light, peak, 0.45);
  shake(ctx, 10, peak);
}
