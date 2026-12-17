// Mesin efek berbasis kanvas untuk animasi per karakter.
// Semua efek digambar prosedural (tanpa gambar): cahaya, pusaran berlapis, partikel, sinar, asap.
// Partikel dihitung tanpa status dari waktu dan benih acak, jadi tiap efek hanyalah fungsi dari waktu.

/** Untuk meninjau animasi: tambahkan ?fxslow=8 di alamat halaman supaya efek berjalan 8× lebih lambat. */
export const SLOW = Math.max(1, Number(new URLSearchParams(location.search).get('fxslow')) || 1);

const TAU = Math.PI * 2;

export type Draw = (g: CanvasRenderingContext2D, p: number, ms: number) => void;
interface Act { from: number; dur: number; draw: Draw; tail?: boolean }

export class Stage {
  readonly canvas = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  private readonly acts: Act[] = [];
  private readonly freezes: { at: number; ms: number }[] = [];
  private ms = 0;
  private last = 0;
  private frozen = 0;
  private pace = 1;
  private running = false;
  private end = 0;

  /** `lead`: jeda awal (ms) yang berjalan normal, mis. menunggu cut-in; perlambatan baru berlaku sesudahnya. */
  constructor(private readonly layer: HTMLElement, readonly w: number, readonly h: number, private readonly lead = 0) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.className = 'fx-canvas';
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px;pointer-events:none`;
    this.g = this.canvas.getContext('2d')!;
    this.g.scale(dpr, dpr);
    layer.append(this.canvas);
  }

  /** Menjadwalkan efek: mulai pada `from` ms, berlangsung `dur` ms. draw menerima kemajuan 0–1. */
  act(from: number, dur: number, draw: Draw) {
    this.acts.push({ from, dur, draw });
    this.end = Math.max(this.end, from + dur);
    if (!this.running) {
      this.running = true;
      requestAnimationFrame(this.frame);
    }
  }

  /** Sisa efek setelah pukulan mendarat (`at`) memudar 2× lebih pelan, supaya tidak hilang mendadak. */
  linger(at: number) {
    for (const a of this.acts) {
      if (a.from + a.dur <= at) continue;
      a.tail = true;
      this.end = Math.max(this.end, a.from + a.dur * 1.4);
    }
  }

  /** Henti sejenak (hit-stop) selama `ms` milidetik nyata saat waktu efek mencapai `at`. */
  freeze(at: number, ms: number) {
    this.freezes.push({ at, ms });
  }

  /** Menaikkan kanvas ke lapisan paling atas, di atas elemen yang ditambahkan sesudahnya. */
  raise() {
    this.layer.append(this.canvas);
  }

  private frame = (now: number) => {
    if (!this.canvas.isConnected) return void (this.running = false);
    const dt = this.last ? Math.min(40, now - this.last) : 16;
    this.last = now;
    const due = this.freezes.findIndex((f) => f.at <= this.ms);
    if (due >= 0) this.frozen = this.freezes.splice(due, 1)[0].ms;
    // Hit-stop berupa gerak lambat singkat, bukan berhenti total, supaya tetap mulus.
    this.pace += ((this.frozen > 0 ? 0.3 : 1) - this.pace) * Math.min(1, dt / 45);
    this.frozen -= dt;
    this.ms += this.ms < this.lead ? dt : (dt * this.pace) / SLOW;

    const g = this.g;
    g.clearRect(0, 0, this.w, this.h);
    for (const a of this.acts) {
      const u = (this.ms - a.from) / a.dur;
      if (u < 0 || u > (a.tail ? 1.4 : 1)) continue;
      g.save();
      const q = (u - 0.6) / 0.8;
      a.draw(g, a.tail && q > 0 ? 0.6 + 0.4 * q * (2 - q) : u, this.ms - a.from);
      g.restore();
    }
    if (this.ms > this.end + 50) {
      this.running = false;
      this.canvas.remove();
      return;
    }
    requestAnimationFrame(this.frame);
  };
}

// ----- Bantuan -----

export const ease = {
  out: (p: number) => 1 - (1 - p) ** 3,
  in: (p: number) => p * p * p,
  io: (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
  back: (p: number) => 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2,
  soft: (p: number) => p * p * (3 - 2 * p),
  /** Naik, tahan, turun; ujung-ujungnya dilunakkan supaya tidak menyentak. */
  pulse: (p: number, a = 0.2, b = 0.7) => {
    const v = p < a ? p / a : p > b ? Math.max(0, 1 - (p - b) / (1 - b)) : 1;
    return v * v * (3 - 2 * v);
  },
};
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/** Acak deterministik (mulberry32): tiap benih selalu menghasilkan urutan yang sama. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rgba(hex: string, a = 1): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a)})`;
}

const add = (g: CanvasRenderingContext2D) => (g.globalCompositeOperation = 'lighter');

const sprites = new Map<string, HTMLCanvasElement>();
/** Gambar cahaya sekali per warna, lalu dipakai ulang: jauh lebih ringan daripada gradien baru tiap partikel. */
function sprite(color: string): HTMLCanvasElement {
  let s = sprites.get(color);
  if (!s) {
    s = document.createElement('canvas');
    s.width = s.height = 128;
    const g = s.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, a] of [[0, 1], [0.2, 0.68], [0.45, 0.35], [0.7, 0.11], [1, 0]]) grad.addColorStop(at, rgba(color, a));
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    sprites.set(color, s);
  }
  return s;
}

/** Cahaya lembut berbentuk bulat. */
export function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha = 1) {
  if (r <= 0 || alpha <= 0) return;
  const before = g.globalAlpha;
  g.globalAlpha = before * clamp(alpha);
  g.drawImage(sprite(color), x - r, y - r, r * 2, r * 2);
  g.globalAlpha = before;
}

// ----- Bentuk -----

export interface OrbOptions {
  color: string;
  core?: string;
  arms?: number;
  twist?: number;
  /** Putaran per detik. */
  spin?: number;
  alpha?: number;
}

/** Bola energi berpusar: halo, lengan spiral berlapis, inti putih, cincin luar, dan serpihan yang mengorbit. */
export function spiralOrb(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number, o: OrbOptions) {
  if (r <= 0) return;
  const { color, core = '#ffffff', arms = 5, twist = 4.2, spin = 1.6, alpha = 1 } = o;
  add(g);
  glow(g, x, y, r * 2.4, color, 0.55 * alpha);
  glow(g, x, y, r * 1.5, color, 0.8 * alpha);
  const base = (ms / 1000) * spin * TAU;
  g.lineCap = 'round';
  for (let layer = 0; layer < 2; layer++) {
    for (let k = 0; k < arms; k++) {
      g.beginPath();
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = base * (layer ? -0.6 : 1) + (k * TAU) / arms + t * twist * (layer ? 0.7 : 1);
        const rr = r * (0.08 + t * (layer ? 0.78 : 1));
        const px = x + Math.cos(a) * rr;
        const py = y + Math.sin(a) * rr;
        i ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.strokeStyle = rgba(layer ? core : color, (layer ? 0.55 : 0.85) * alpha);
      g.lineWidth = r * (layer ? 0.05 : 0.13);
      g.stroke();
    }
  }
  g.strokeStyle = rgba(color, 0.9 * alpha);
  g.lineWidth = Math.max(1.5, r * 0.06);
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.stroke();
  glow(g, x, y, r * 0.62, core, 0.95 * alpha);
  // Serpihan chakra yang mengorbit.
  for (let i = 0; i < 9; i++) {
    const a = -base * 0.7 + (i * TAU) / 9;
    const rr = r * (1.12 + 0.12 * Math.sin(ms / 130 + i));
    glow(g, x + Math.cos(a) * rr, y + Math.sin(a) * rr, r * 0.16, core, 0.8 * alpha);
  }
}

export interface ShurikenOptions { fill?: string; edge: string; alpha?: number; spin?: number }

/** Shuriken angin empat bilah, dengan cincin angin berputar di sekelilingnya. */
export function windShuriken(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number, o: ShurikenOptions) {
  if (r <= 0) return;
  const { fill = '#ffffff', edge, alpha = 1, spin = 2.4 } = o;
  const rot = (ms / 1000) * spin * TAU;
  add(g);
  glow(g, x, y, r * 2.2, edge, 0.55 * alpha);
  // Cincin angin
  g.lineWidth = Math.max(1.5, r * 0.05);
  for (let j = 0; j < 4; j++) {
    g.strokeStyle = rgba(j % 2 ? fill : edge, 0.55 * alpha);
    g.beginPath();
    g.ellipse(x, y, r * (1.35 + j * 0.1), r * (0.42 + j * 0.05), rot * (j % 2 ? -0.8 : 0.8) + (j * Math.PI) / 4, 0, TAU * 0.78);
    g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  for (let k = 0; k < 4; k++) {
    g.save();
    g.rotate((k * TAU) / 4);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(r * 0.62, -r * 0.1, r * 0.1, -r);
    g.quadraticCurveTo(-r * 0.3, -r * 0.5, 0, 0);
    const grad = g.createLinearGradient(0, 0, 0, -r);
    grad.addColorStop(0, rgba(fill, alpha));
    grad.addColorStop(0.6, rgba(edge, 0.9 * alpha));
    grad.addColorStop(1, rgba(fill, alpha));
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = rgba(fill, alpha);
    g.lineWidth = Math.max(1, r * 0.03);
    g.stroke();
    g.restore();
  }
  g.restore();
  add(g);
  glow(g, x, y, r * 0.42, fill, alpha);
  g.strokeStyle = rgba(fill, 0.95 * alpha);
  g.lineWidth = Math.max(1.5, r * 0.05);
  g.beginPath();
  g.arc(x, y, r * 0.2, 0, TAU);
  g.stroke();
}

/** Lidah api (chakra, ki): partikel berbentuk tetesan yang naik dan memudar. */
export function flames(
  g: CanvasRenderingContext2D, x: number, y: number, ms: number,
  o: { colors: string[]; count?: number; width: number; rise: number; size: number; life?: number; seed?: number; alpha?: number },
) {
  add(g);
  const rand = rng(o.seed ?? 7);
  const life = o.life ?? 700;
  const count = o.count ?? 24;
  for (let i = 0; i < count; i++) {
    const offset = rand() * life;
    const fx = (rand() - 0.5) * o.width;
    const sz = o.size * (0.6 + rand() * 0.8);
    const sway = rand() * TAU;
    const cycle = (ms + offset) % life;
    const p = cycle / life;
    const px = x + fx * (1 - p * 0.5) + Math.sin(sway + p * 5) * o.size * 0.4;
    const py = y - o.rise * ease.out(p);
    const a = (1 - p) * (o.alpha ?? 1);
    const color = o.colors[Math.floor(p * o.colors.length * 0.999)] ?? o.colors[0];
    const rr = sz * (1 - p * 0.7);
    g.fillStyle = rgba(color, a * 0.85);
    g.beginPath();
    g.ellipse(px, py, rr * 0.7, rr * 1.35, 0, 0, TAU);
    g.fill();
    glow(g, px, py, rr * 1.8, color, a * 0.5);
  }
}

/** Percikan: garis cahaya yang melesat keluar dengan ekor, melambat, dan memudar. */
export function burst(
  g: CanvasRenderingContext2D, x: number, y: number, ms: number,
  o: { colors: string[]; count?: number; speed: number; life?: number; gravity?: number; size?: number; seed?: number; arc?: [number, number] },
) {
  add(g);
  const rand = rng(o.seed ?? 3);
  const life = o.life ?? 700;
  const count = o.count ?? 24;
  g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const [a0, a1] = o.arc ?? [0, TAU];
    const angle = lerp(a0, a1, rand());
    const v = o.speed * (0.35 + rand() * 0.65);
    const L = life * (0.6 + rand() * 0.4);
    if (ms > L) continue;
    const at = (t: number) => {
      const e = 1 - (1 - clamp(t / L)) ** 2.4;
      return [x + Math.cos(angle) * v * e, y + Math.sin(angle) * v * e + (o.gravity ?? 0) * (t / 1000) ** 2 * 60];
    };
    const [px, py] = at(ms);
    const [qx, qy] = at(Math.max(0, ms - 70));
    const a = 1 - ms / L;
    const color = o.colors[i % o.colors.length];
    g.strokeStyle = rgba(color, a);
    g.lineWidth = (o.size ?? 2.4) * (0.5 + a);
    g.beginPath();
    g.moveTo(qx, qy);
    g.lineTo(px, py);
    g.stroke();
    glow(g, px, py, (o.size ?? 2.4) * 3, color, a * 0.6);
  }
}

/** Serpihan gelap berputar yang terlempar dan jatuh (tanah, batu). */
export function debris(
  g: CanvasRenderingContext2D, x: number, y: number, ms: number,
  o: { count?: number; speed: number; life?: number; size: number; color?: string; seed?: number },
) {
  const rand = rng(o.seed ?? 11);
  const life = o.life ?? 900;
  for (let i = 0; i < (o.count ?? 12); i++) {
    const angle = -Math.PI * (0.1 + rand() * 0.8) + (rand() - 0.5) * 1.2;
    const v = o.speed * (0.4 + rand() * 0.6);
    const s = o.size * (0.5 + rand());
    const spin = (rand() - 0.5) * 14;
    const t = ms / 1000;
    if (ms > life) continue;
    const px = x + Math.cos(angle) * v * t * 1.4;
    const py = y + Math.sin(angle) * v * t * 1.4 + 520 * t * t;
    g.save();
    g.translate(px, py);
    g.rotate(spin * t);
    g.globalAlpha = Math.min(1, ms / 80) * (1 - ms / life);
    g.fillStyle = o.color ?? '#2a2340';
    g.beginPath();
    g.moveTo(-s, -s * 0.6);
    g.lineTo(s * 0.9, -s * 0.8);
    g.lineTo(s, s * 0.6);
    g.lineTo(-s * 0.7, s);
    g.closePath();
    g.fill();
    g.restore();
  }
}

/** Garis kecepatan memancar dari pusat, gaya manga. */
export function speedLines(
  g: CanvasRenderingContext2D, x: number, y: number, p: number,
  o: { count?: number; inner: number; outer: number; color?: string; width?: number; seed?: number; arc?: [number, number] },
) {
  add(g);
  const rand = rng(o.seed ?? 5);
  const a = clamp(p * 8) * (1 - p) ** 1.4;
  for (let i = 0; i < (o.count ?? 40); i++) {
    const [a0, a1] = o.arc ?? [0, TAU];
    const angle = lerp(a0, a1, rand());
    const r0 = o.inner * (1 + rand() * 0.6) + (o.outer - o.inner) * ease.out(p) * 0.5;
    const r1 = r0 + (o.outer - o.inner) * (0.25 + rand() * 0.5);
    g.fillStyle = rgba(o.color ?? '#ffffff', a * (0.4 + rand() * 0.6));
    const half = ((o.width ?? 2) * (0.4 + rand())) / 2;
    const nx = -Math.sin(angle) * half, ny = Math.cos(angle) * half;
    const mx = x + Math.cos(angle) * lerp(r0, r1, 0.65), my = y + Math.sin(angle) * lerp(r0, r1, 0.65);
    g.beginPath();
    g.moveTo(x + Math.cos(angle) * r0, y + Math.sin(angle) * r0);
    g.lineTo(mx + nx, my + ny);
    g.lineTo(x + Math.cos(angle) * r1, y + Math.sin(angle) * r1);
    g.lineTo(mx - nx, my - ny);
    g.fill();
  }
}

/** Gelombang kejut berbentuk cincin. */
export function shockRing(g: CanvasRenderingContext2D, x: number, y: number, p: number, r: number, color: string, width = 6) {
  add(g);
  const rr = r * ease.out(p);
  const a = clamp(p * 10) * (1 - p) ** 1.3;
  g.strokeStyle = rgba(color, a * 0.25);
  g.lineWidth = width * (3.2 - p * 2);
  g.beginPath();
  g.arc(x, y, rr, 0, TAU);
  g.stroke();
  g.strokeStyle = rgba(color, a * 0.9);
  g.lineWidth = width * (1 - p * 0.6);
  g.beginPath();
  g.arc(x, y, rr, 0, TAU);
  g.stroke();
  g.strokeStyle = rgba('#ffffff', a * 0.8);
  g.lineWidth = Math.max(1, width * 0.3 * (1 - p));
  g.beginPath();
  g.arc(x, y, rr * 0.985, 0, TAU);
  g.stroke();
}

/** Ledakan bulat: inti putih, lapisan warna, dan cahaya luar. */
export function fireball(g: CanvasRenderingContext2D, x: number, y: number, p: number, r: number, color: string, core = '#ffffff') {
  add(g);
  const rr = r * (0.35 + 0.65 * ease.out(p));
  const a = clamp(p * 12) * (1 - ease.in(p));
  glow(g, x, y, rr * 1.6, color, a * 0.8);
  glow(g, x, y, rr, color, a);
  glow(g, x, y, rr * 0.55, core, a);
}

/** Kepulan asap "poof": gumpalan abu-abu yang mengembang dan memudar. */
export function smokeCloud(g: CanvasRenderingContext2D, x: number, y: number, p: number, r: number, seed = 4, tint = '#e9e9f2') {
  const rand = rng(seed);
  const a = 1 - ease.in(p);
  for (let i = 0; i < 12; i++) {
    const angle = rand() * TAU;
    const dist = r * (0.25 + rand() * 0.6) * ease.out(p);
    const rr = r * (0.28 + rand() * 0.26) * (0.5 + 0.9 * ease.out(p));
    const px = x + Math.cos(angle) * dist;
    const py = y + Math.sin(angle) * dist - r * 0.25 * p;
    const grad = g.createRadialGradient(px, py, 0, px, py, rr);
    grad.addColorStop(0, rgba(tint, 0.95 * a));
    grad.addColorStop(0.7, rgba('#b9b9cc', 0.75 * a));
    grad.addColorStop(1, rgba('#b9b9cc', 0));
    g.fillStyle = grad;
    g.beginPath();
    g.arc(px, py, rr, 0, TAU);
    g.fill();
  }
}

/** Sinar bergelombang dengan inti putih dan lapisan warna. `p` = panjang yang sudah terjulur (0–1). */
export function beamLine(
  g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, p: number, ms: number,
  o: { layers: [string, string, string]; width: number; wobble?: number; fade?: number },
) {
  add(g);
  const len = Math.hypot(x2 - x1, y2 - y1) || 1; // panjang nol di bingkai pertama
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  const steps = 36;
  const reach = clamp(p);
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * reach;
    const w = Math.sin(t * 14 - ms / 55) * (o.wobble ?? 0) * Math.sin(Math.PI * Math.min(1, t * 1.2));
    pts.push([lerp(x1, x2, t) + nx * w, lerp(y1, y2, t) + ny * w]);
  }
  const widths = [o.width, o.width * 0.62, o.width * 0.28];
  const alphas = [0.55, 0.85, 1];
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let l = 0; l < 3; l++) {
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.strokeStyle = rgba(o.layers[l], alphas[l] * (o.fade ?? 1));
    g.lineWidth = widths[l];
    g.stroke();
  }
  const [hx, hy] = pts[pts.length - 1];
  glow(g, hx, hy, o.width * 1.3, o.layers[1], 0.9 * (o.fade ?? 1));
}

/** Lengan chakra dengan telapak bercakar di ujungnya. `ext` = panjang terjulur (0–1). */
export function chakraArm(
  g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, ext: number, ms: number,
  o: { colors: [string, string, string]; width: number; grip?: number },
) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const dirx = (x2 - x1) / len;
  const diry = (y2 - y1) / len;
  const nx = -diry;
  const ny = dirx;
  const at = (t: number): [number, number] => {
    const sway = Math.sin(t * Math.PI * 2 + ms / 90) * o.width * 0.35 * t;
    return [lerp(x1, x2, t * ext) + nx * sway, lerp(y1, y2, t * ext) + ny * sway];
  };
  const steps = 26;
  add(g);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const [px, py] = at(t);
    const rr = o.width * (0.55 + 0.45 * t) * 0.5;
    glow(g, px, py, rr * 2.6, o.colors[0], 0.5);
    g.fillStyle = rgba(o.colors[1], 0.9);
    g.beginPath();
    g.arc(px, py, rr, 0, TAU);
    g.fill();
    g.fillStyle = rgba(o.colors[2], 0.9);
    g.beginPath();
    g.arc(px, py, rr * 0.5, 0, TAU);
    g.fill();
  }
  // Telapak dan lima jari bercakar.
  const [hx, hy] = at(1);
  const grip = o.grip ?? 0;
  const spread = lerp(0.95, 0.15, grip);
  const fingerLen = o.width * lerp(1.5, 0.8, grip);
  for (let f = 0; f < 5; f++) {
    const a = Math.atan2(diry, dirx) + (f - 2) * spread * 0.5;
    const tx = hx + Math.cos(a) * fingerLen;
    const ty = hy + Math.sin(a) * fingerLen;
    g.strokeStyle = rgba(o.colors[1], 0.95);
    g.lineWidth = o.width * 0.22;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(hx, hy);
    g.lineTo(tx, ty);
    g.stroke();
    g.fillStyle = rgba('#ffffff', 0.95);
    g.beginPath();
    g.arc(tx, ty, o.width * 0.11, 0, TAU);
    g.fill();
  }
  glow(g, hx, hy, o.width * 1.4, o.colors[2], 0.8);
}

/** Tebasan melengkung bergaya anime: bulan sabit yang lancip di kedua ujung dan paling tebal di tengah, menyapu cepat. */
export function slash(g: CanvasRenderingContext2D, x: number, y: number, p: number, o: { length: number; angle: number; color: string; width?: number; curve?: number }) {
  add(g);
  const head = ease.out(clamp(p * 1.6));
  const tail = ease.in(clamp((p - 0.25) / 0.75));
  const a = 1 - ease.in(p);
  if (head <= tail) return;
  const half = o.length / 2;
  const steps = 22;
  const w = (o.width ?? 5) * 2.2;
  const spine: [number, number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const t = lerp(tail, head, u) * 2 - 1;
    const px = t * half;
    const py = -(1 - t * t) * (o.curve ?? 0.18) * o.length;
    const c = Math.cos(o.angle);
    const sn = Math.sin(o.angle);
    // Ketebalan: runcing di kedua ujung sapuan, tebal di tengah.
    spine.push([x + px * c - py * sn, y + px * sn + py * c, Math.sin(Math.PI * u) ** 1.35]);
  }
  const outline = (scale: number) => {
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const [px, py, th] = spine[i];
      const [qx, qy] = spine[Math.min(steps, i + 1)];
      const [rx, ry] = spine[Math.max(0, i - 1)];
      const dx = qx - rx;
      const dy = qy - ry;
      const d = Math.hypot(dx, dy) || 1;
      const X = px + (-dy / d) * w * scale * th * 0.5;
      const Y = py + (dx / d) * w * scale * th * 0.5;
      i ? g.lineTo(X, Y) : g.moveTo(X, Y);
    }
    for (let i = steps; i >= 0; i--) {
      const [px, py, th] = spine[i];
      const [qx, qy] = spine[Math.min(steps, i + 1)];
      const [rx, ry] = spine[Math.max(0, i - 1)];
      const dx = qx - rx;
      const dy = qy - ry;
      const d = Math.hypot(dx, dy) || 1;
      // Sisi dalam lebih tipis daripada sisi luar sehingga bentuknya bulan sabit.
      g.lineTo(px - (-dy / d) * w * scale * th * 0.04, py - (dx / d) * w * scale * th * 0.04);
    }
    g.closePath();
  };
  g.shadowColor = o.color;
  g.shadowBlur = w * 1;
  g.fillStyle = rgba(o.color, 0.8 * a);
  outline(1.7);
  g.fill();
  g.shadowBlur = 0;
  g.fillStyle = rgba('#ffffff', a);
  outline(0.8);
  g.fill();
}

/** Teks efek suara/judul yang meletup dengan garis tepi tebal. */
export function bang(g: CanvasRenderingContext2D, text: string, x: number, y: number, p: number, o: { size: number; color: string; rot?: number }) {
  const s = ease.back(clamp(p * 4)) * (1 + 0.05 * Math.sin(p * 22) * (1 - p) ** 2);
  const a = 1 - ease.in(clamp((p - 0.7) / 0.3));
  g.translate(x, y - p * o.size * 0.3);
  g.rotate(o.rot ?? -0.08);
  g.scale(s, s);
  g.globalAlpha = a;
  g.font = `900 ${o.size}px 'Dela Gothic One', 'M PLUS Rounded 1c', sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = o.size * 0.28;
  g.strokeStyle = '#16133f';
  g.strokeText(text, 0, 0);
  g.fillStyle = o.color;
  g.fillText(text, 0, 0);
  g.lineWidth = o.size * 0.04;
  g.strokeStyle = '#ffffff';
  g.strokeText(text, 0, 0);
}

/** Lingkaran segel yang berputar di tanah (evolusi, jurus rahasia). */
export function sealCircle(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number, color: string, alpha = 1) {
  add(g);
  g.save();
  g.translate(x, y);
  g.scale(1, 0.42); // diproyeksikan ke tanah
  g.strokeStyle = rgba(color, 0.9 * alpha);
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.stroke();
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(0, 0, r * 0.82, 0, TAU);
  g.stroke();
  g.rotate(ms / 900);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    g.beginPath();
    g.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
    g.lineTo(Math.cos(a + 2.5) * r * 0.82, Math.sin(a + 2.5) * r * 0.82);
    g.stroke();
    g.fillStyle = rgba('#ffffff', 0.9 * alpha);
    g.beginPath();
    g.arc(Math.cos(a) * r, Math.sin(a) * r, 3, 0, TAU);
    g.fill();
  }
  g.restore();
  glow(g, x, y, r * 1.1, color, 0.25 * alpha);
}

/** Pilar cahaya vertikal. */
export function lightPillar(g: CanvasRenderingContext2D, x: number, y: number, p: number, w: number, h: number, color: string) {
  add(g);
  const a = ease.pulse(p, 0.2, 0.6);
  const grad = g.createLinearGradient(x, y - h, x, y + w * 0.3);
  grad.addColorStop(0, rgba(color, 0));
  grad.addColorStop(0.6, rgba(color, 0.55 * a));
  grad.addColorStop(1, rgba('#ffffff', 0.9 * a));
  g.fillStyle = grad;
  const ww = w * (0.5 + 0.5 * ease.out(clamp(p * 3)));
  g.fillRect(x - ww / 2, y - h, ww, h + w * 0.3);
  glow(g, x, y, w * 1.4, color, 0.7 * a);
}

/** Cincin api berputar di sekeliling sosok (jubah chakra). */
export function cloak(g: CanvasRenderingContext2D, x: number, y: number, r: number, ms: number, colors: string[], alpha = 1) {
  add(g);
  glow(g, x, y, r * 1.5, colors[0], 0.55 * alpha);
  const rand = rng(21);
  for (let i = 0; i < 18; i++) {
    const a = (i * TAU) / 18 + ms / 700;
    const wob = 0.85 + 0.25 * Math.sin(ms / 110 + i * 1.7);
    const px = x + Math.cos(a) * r * wob;
    const py = y + Math.sin(a) * r * wob * 0.9;
    const h = r * (0.35 + rand() * 0.3) * (0.7 + 0.5 * Math.sin(ms / 90 + i));
    g.fillStyle = rgba(colors[i % colors.length], 0.7 * alpha);
    g.beginPath();
    g.ellipse(px, py - h * 0.3, r * 0.09, h, 0, 0, TAU);
    g.fill();
  }
}

// ----- Bahan tambahan: pita, tetesan, riak, pusaran naik -----

/** Pita bergelombang yang meruncing di ujung; kepala bergerak dari titik 1 ke titik 2 (`head` 0–1), ekor menyusul (`tail`). */
export function waveRibbon(
  g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, head: number, tail: number, ms: number,
  o: { color: string; core?: string; width: number; amp: number; waves?: number; alpha?: number },
) {
  add(g);
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  const a = tail >= head ? 0 : 1;
  if (!a) return;
  const steps = 30;
  const side1: [number, number][] = [];
  const side2: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = lerp(tail, head, i / steps);
    const taper = Math.sin(Math.PI * (i / steps)) ** 0.8;
    const w = Math.sin(t * (o.waves ?? 5) * TAU - ms / 70) * o.amp * (0.4 + 0.6 * taper);
    const cx = lerp(x1, x2, t) + nx * w;
    const cy = lerp(y1, y2, t) + ny * w;
    const hw = (o.width / 2) * taper;
    side1.push([cx + nx * hw, cy + ny * hw]);
    side2.push([cx - nx * hw, cy - ny * hw]);
  }
  for (const [scale, color, al] of [[1, o.color, 0.7], [0.45, o.core ?? '#ffffff', 0.95]] as const) {
    g.beginPath();
    side1.forEach(([px, py], i) => {
      const [qx, qy] = side2[i];
      const mx = (px + qx) / 2;
      const my = (py + qy) / 2;
      const X = mx + (px - mx) * scale;
      const Y = my + (py - my) * scale;
      i ? g.lineTo(X, Y) : g.moveTo(X, Y);
    });
    for (let i = steps; i >= 0; i--) {
      const [px, py] = side1[i];
      const [qx, qy] = side2[i];
      const mx = (px + qx) / 2;
      const my = (py + qy) / 2;
      g.lineTo(mx + (qx - mx) * scale, my + (qy - my) * scale);
    }
    g.closePath();
    g.fillStyle = rgba(color, al * (o.alpha ?? 1));
    g.fill();
  }
}

/** Tetesan bening: bola kecil dengan kilau, terlempar lalu jatuh oleh gravitasi. */
export function droplets(
  g: CanvasRenderingContext2D, x: number, y: number, ms: number,
  o: { colors: string[]; count?: number; speed: number; life?: number; size: number; seed?: number; gravity?: number },
) {
  const rand = rng(o.seed ?? 13);
  const life = o.life ?? 900;
  for (let i = 0; i < (o.count ?? 20); i++) {
    const angle = -Math.PI * (0.05 + rand() * 0.9);
    const v = o.speed * (0.35 + rand() * 0.65);
    const s = o.size * (0.5 + rand());
    const L = life * (0.7 + rand() * 0.3);
    if (ms > L) continue;
    const t = ms / 1000;
    const px = x + Math.cos(angle) * v * t;
    const py = y + Math.sin(angle) * v * t + (o.gravity ?? 520) * t * t;
    const a = 1 - ms / L;
    const color = o.colors[i % o.colors.length];
    g.globalCompositeOperation = 'lighter';
    glow(g, px, py, s * 2.2, color, 0.45 * a);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = rgba(color, 0.9 * a);
    g.beginPath();
    g.arc(px, py, s, 0, TAU);
    g.fill();
    g.fillStyle = rgba('#ffffff', 0.9 * a);
    g.beginPath();
    g.arc(px - s * 0.3, py - s * 0.3, s * 0.35, 0, TAU);
    g.fill();
  }
}

/** Riak di permukaan papan: cincin lonjong berlapis yang melebar bergantian. */
export function ripple(g: CanvasRenderingContext2D, x: number, y: number, p: number, r: number, color: string, rings = 3) {
  add(g);
  for (let i = 0; i < rings; i++) {
    const q = clamp(p * 1.4 - i * 0.18);
    if (q <= 0 || q >= 1) continue;
    g.strokeStyle = rgba(i % 2 ? '#ffffff' : color, (1 - q) * 0.85);
    g.lineWidth = Math.max(1, 4 * (1 - q));
    g.beginPath();
    g.ellipse(x, y + r * 0.12, r * ease.out(q), r * 0.5 * ease.out(q), 0, 0, TAU);
    g.stroke();
  }
}

/** Pusaran yang naik: beberapa untai pita melingkar naik dari tanah dan menyempit. */
export function vortex(g: CanvasRenderingContext2D, x: number, y: number, p: number, ms: number, r: number, h: number, colors: string[], strands = 3) {
  add(g);
  const grow = ease.out(clamp(p * 2.2));
  const fade = 1 - ease.in(clamp((p - 0.6) / 0.4));
  g.lineCap = 'round';
  for (let k = 0; k < strands; k++) {
    for (let i = 0; i < 36; i++) {
      const t = i / 36;
      const a = ms / 160 + t * 7 + (k * TAU) / strands;
      const rr = r * (1 - t * 0.55) * grow;
      const px = x + Math.cos(a) * rr;
      const py = y - h * t * grow + Math.sin(a) * rr * 0.38;
      const front = Math.sin(a) > 0 ? 1 : 0.45; // sisi depan lebih terang
      g.fillStyle = rgba(colors[k % colors.length], (0.9 - t * 0.5) * fade * front);
      g.beginPath();
      g.arc(px, py, 2 + (1 - t) * 4, 0, TAU);
      g.fill();
    }
  }
}

/** Bara/percikan api yang melayang naik sambil berkelip. */
export function embers(
  g: CanvasRenderingContext2D, x: number, y: number, ms: number,
  o: { colors: string[]; count?: number; width: number; rise: number; size: number; seed?: number; life?: number },
) {
  add(g);
  const rand = rng(o.seed ?? 19);
  const life = o.life ?? 1100;
  for (let i = 0; i < (o.count ?? 22); i++) {
    const delay = rand() * life * 0.5;
    const t = ms - delay;
    if (t < 0 || t > life) continue;
    const p = t / life;
    const px = x + (rand() - 0.5) * o.width + Math.sin(p * 9 + i) * o.size * 2;
    const py = y - o.rise * ease.out(p);
    const tw = 0.6 + 0.4 * Math.sin(t / 45 + i);
    glow(g, px, py, o.size * (1.2 - p * 0.6) * 2.4, o.colors[i % o.colors.length], (1 - p) * tw * 0.8);
  }
}

/** Bilah lurus yang lancip di kedua ujung (gelondong tipis): untuk garis tembus. `reach` = panjang yang sudah terjulur (0–1). */
export function bladeLine(
  g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, reach: number, alpha: number,
  o: { color: string; core?: string; width: number },
) {
  if (alpha <= 0 || reach <= 0) return;
  add(g);
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  const steps = 24;
  const draw = (scale: number, color: string, a: number) => {
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const th = Math.sin(Math.PI * u) ** 1.6 * o.width * scale * 0.5;
      const t = u * reach;
      const px = lerp(x1, x2, t) + nx * th;
      const py = lerp(y1, y2, t) + ny * th;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    for (let i = steps; i >= 0; i--) {
      const u = i / steps;
      const th = Math.sin(Math.PI * u) ** 1.6 * o.width * scale * 0.5;
      const t = u * reach;
      g.lineTo(lerp(x1, x2, t) - nx * th, lerp(y1, y2, t) - ny * th);
    }
    g.closePath();
    g.fillStyle = rgba(color, a * alpha);
    g.fill();
  };
  g.shadowColor = o.color;
  g.shadowBlur = o.width;
  draw(1.8, o.color, 0.85);
  g.shadowBlur = 0;
  draw(0.8, o.core ?? '#ffffff', 1);
}
