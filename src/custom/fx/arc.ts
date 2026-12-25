// Tebasan melingkar, dipakai semua pengguna pedang.
import { clamp, ease, flames, glow, rgba, type Stage } from './canvas';
import type { Point } from './kit';

const TAU = Math.PI * 2;

/** Tebasan melingkar (`colors` = tepi, badan, mata bilah): sabit tebal di ujung bilah, meruncing ke ekornya. `head` = sudut ujung, `sweep` = panjang busur. */
export function arcBlade(g: CanvasRenderingContext2D, x: number, y: number, r: number, head: number, sweep: number, dir: number, colors: readonly [string, string, string]) {
  if (sweep <= 0.05) return;
  const [edge, body, shine] = colors;
  const steps = 36;
  for (const [color, width, out] of [[edge, 0.5, 1.06], [body, 0.34, 1.02], [shine, 0.13, 1]] as const) {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a = head - dir * sweep * (1 - i / steps);
      g.lineTo(x + Math.cos(a) * r * out, y + Math.sin(a) * r * out);
    }
    for (let i = steps; i >= 0; i--) {
      const a = head - dir * sweep * (1 - i / steps);
      const rr = r * (out - width * (i / steps) ** 1.6);
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
  }
  // Buih atau bara terlempar di sepanjang busur.
  g.fillStyle = shine;
  for (let i = 1; i <= 7; i++) {
    const a = head - dir * sweep * (i / 8);
    const rr = r * (1.14 + (i % 3) * 0.08);
    g.beginPath();
    g.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr, r * 0.055 * (1 - i / 10), 0, TAU);
    g.fill();
  }
}

/** Satu tebasan penuh: menyapu satu lingkaran lalu memudar. */
export function circleSlash(st: Stage, at: number, to: Point, r: number, angle: number, dir: number, colors: readonly [string, string, string]) {
  st.act(at, 460, (g, p) => {
    g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
    const k = ease.out(clamp(p * 1.7));
    arcBlade(g, to.x, to.y, r, angle + dir * k * TAU, k * TAU * 0.92, dir, colors);
  });
}

/** Pengganti tebasan lurus: `len` = panjang tebasan lama (px), `dark` = bilah berinti hitam. */
export function arcCut(st: Stage, at: number, c: Point, angle: number, len: number, color: string, dir = 1, dark = false) {
  circleSlash(st, at, c, len * 0.42, angle, dir, [color, dark ? '#14060c' : rgba(color, 0.6), '#ffffff']);
}

export type Leg = { pants: string; shoe: string; sole: string; fire?: [string, string, string] };

/**
 * Kaki yang menendang (celana + sepatu): berputar di pinggul dan menghantam `c` pada `at + 190`,
 * datang dengan sudut akhir `angle`; `dir` arah ayunan, `len` panjang kaki (px).
 */
export function kickLeg(st: Stage, at: number, c: Point, angle: number, dir: number, len: number, leg: Leg) {
  const hip = { x: c.x - Math.cos(angle) * len * 1.2, y: c.y - Math.sin(angle) * len * 1.2 };
  st.act(at, 470, (g, p, ms) => {
    const t = p * 470;
    const k = ease.out(clamp(t / 190));
    const a = angle - dir * 2.5 * (1 - k) + dir * 0.35 * ease.out(clamp((t - 190) / 220));
    const gone = 1 - ease.in(clamp((t - 330) / 140));
    if (leg.fire) {
      const x = hip.x + Math.cos(a) * len * 1.2, y = hip.y + Math.sin(a) * len * 1.2;
      glow(g, x, y, len * 0.55, leg.fire[1], gone);
      flames(g, x, y + len * 0.18, ms, { colors: leg.fire, width: len * 0.55, rise: len * 0.9, size: len * 0.14, count: 14, seed: 21, alpha: gone });
    }
    g.globalCompositeOperation = 'source-over';
    // Dua bayangan susulan di belakang kaki, lalu kakinya sendiri.
    for (const [lag, alpha] of [[0.7, 0.18], [0.35, 0.35], [0, 1]] as const) {
      g.save();
      g.translate(hip.x, hip.y);
      g.rotate(a - dir * lag * (1 - k * 0.6));
      g.scale(len, len * dir);
      g.globalAlpha = alpha * gone;
      g.lineJoin = 'round';
      g.strokeStyle = '#05060c';
      g.lineWidth = 0.035;
      const part = (color: string, pts: number[]) => {
        g.fillStyle = color;
        g.beginPath();
        for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
        g.closePath();
        g.fill();
        g.stroke();
      };
      part(leg.pants, [0, -0.2, 0.5, -0.17, 0.95, -0.1, 0.95, 0.12, 0.5, 0.15, 0, 0.2]);
      part(leg.shoe, [0.93, -0.13, 1.14, -0.14, 1.2, -0.34, 1.34, -0.3, 1.34, 0.08, 1.24, 0.15, 0.93, 0.14]);
      part(leg.sole, [1.34, -0.31, 1.41, -0.28, 1.41, 0.08, 1.31, 0.18, 1.24, 0.15, 1.34, 0.08]);
      g.restore();
    }
  });
}
