// Efek jurus Kuda: Levi, Killua, Zoro, Mikasa, Minato, Sanji, Yoruichi, Toji, Hisoka, Shinobu.
// Semuanya abstrak dan digambar prosedural di kanvas.
import type { HeroFx } from './heroes';
import type { FxContext } from './kit';
import {
  bladeLine, burst, clamp, debris, ease, flames, glow, lerp, rgba, rng, shockRing,
  SLOW, smokeCloud, speedLines, spiralOrb, vortex, type Stage,
} from './canvas';
import { flash, ghost, put, shake, type Point } from './kit';
import { darkSlash, hit, polar, scene, starburst, title, veil, weapon } from './queens';
import { charge, dome, sparks, strike, swingArc, windCone } from './rooks';

const TAU = Math.PI * 2;
type G = CanvasRenderingContext2D;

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

/** Sabetan lurus berpusat di `c`, menyambar dari satu ujung ke ujung lain. */
function cut(st: Stage, at: number, c: Point, angle: number, len: number, color: string, width = 0.2, dur = 420) {
  const dx = Math.cos(angle) * len / 2, dy = Math.sin(angle) * len / 2;
  st.act(at, dur, (g, p) => bladeLine(g, c.x - dx, c.y - dy, c.x + dx, c.y + dy, ease.out(clamp(p * 4)), 1 - ease.in(p), { color, width: c.size * width }));
}

/** Kilat gerak dari `a` ke `b`: garis cahaya yang segera memudar. */
function dash(st: Stage, at: number, a: Point, b: Point, color: string, width = 0.45, dur = 340) {
  st.act(at, dur, (g, p) => {
    const k = ease.out(clamp(p * 3));
    bladeLine(g, a.x, a.y, lerp(a.x, b.x, k), lerp(a.y, b.y, k), 1, 1 - ease.in(p), { color, width: a.size * width * 0.55 });
  });
}

/** Aura lembut yang berdenyut di sekitar petak. */
const halo = (st: Stage, at: number, dur: number, c: Point, color: string, r = 1) =>
  st.act(at, dur, (g, p, ms) => glow(g, c.x, c.y, c.size * r * (1 + 0.08 * Math.sin(ms / 50)), color, ease.pulse(p, 0.2, 0.75) * 0.85));

/** Kilau mata berbentuk bintang empat. */
function glint(st: Stage, at: number, c: Point, color: string) {
  st.act(at, 380, (g, p) => {
    const r = c.size * 0.8 * ease.pulse(p, 0.3, 0.5);
    glow(g, c.x, c.y, r * 0.7, color, 0.9);
    bladeLine(g, c.x - r, c.y, c.x + r, c.y, 1, 1, { color, width: c.size * 0.08 });
    bladeLine(g, c.x, c.y - r * 0.6, c.x, c.y + r * 0.6, 1, 1, { color, width: c.size * 0.06 });
  });
}

const gone = (p: number) => 1 - ease.in(clamp((p - 0.75) / 0.25));

// ----- Levi & Mikasa: kabel manuver -----
/** Kabel kawat melesat dari `a` dan berkait di `b`. */
function wire(st: Stage, at: number, dur: number, a: Point, b: Point) {
  st.act(at, dur, (g, p) => {
    const k = ease.out(clamp(p * 3.5));
    const x = lerp(a.x, b.x, k), y = lerp(a.y, b.y, k);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = gone(p);
    for (const [w, c] of [[4, '#1c222c'], [1.8, '#dfe6f0']] as const) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(x, y);
      g.stroke();
    }
    g.translate(x, y);
    g.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    poly(g, [a.size * 0.14, 0, -a.size * 0.06, -a.size * 0.1, 0, 0, -a.size * 0.06, a.size * 0.1], '#e8eef8', '#1c222c');
  });
}

/** Potret penyerang pergi ke `there` (berangkat `go`, tiba `arrive`), lalu pulang antara `leave` dan `home`. */
function visit(ctx: FxContext, from: Point, there: Point, go: number, arrive: number, leave: number, home: number) {
  const move = `translate(${there.x - from.x}px, ${there.y - from.y}px)`;
  const total = home - go;
  ctx.board.querySelector<HTMLElement>(`[data-square="${ctx.me.square}"] .portrait`)?.animate(
    [
      { transform: 'translate(0, 0)', offset: 0 },
      { transform: move, offset: (arrive - go) / total },
      { transform: move, offset: (leave - go) / total },
      { transform: 'translate(0, 0)', offset: 1 },
    ],
    { duration: total * SLOW, delay: go * SLOW, easing: 'linear' },
  );
}

const anchors = (st: Stage, to: Point) => [-1, 1].map((m) => ({ x: clamp(to.x + m * to.size * 2.2, 8, st.w - 8), y: Math.max(8, to.y - to.size * 2.2), size: to.size }));

const levi: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    const hooks = anchors(st, to);
    veil(st, t0, 1700, '#0a1410', 0.45);
    for (const h of hooks) wire(st, t0, tier === 2 ? 1500 : 1000, from, h);
    st.act(t0 + 80, 500, (g, p) => smokeCloud(g, from.x, from.y + S * 0.3, p, S * 0.8, 3, '#e8eef0'));
    const go = t0 + 320;
    dash(st, go, from, to, '#bfe8d0', 0.55);
    ghost(ctx, { x: lerp(from.x, to.x, 0.5), y: lerp(from.y, to.y, 0.5) - S, size: S }, ctx.art(ctx.me), { delay: go, ms: 260, tint: '#bfe8d0' });
    const end = go + (tier === 2 ? 620 : 180);
    title(st, t0 + 80, ['LIGHTNING SLASH', 'ODM SPIN', 'PRECISION STRIKE'][tier]!, from.x, from.y + S * 0.9, S, '#d8ffe8', 0.3);
    if (tier === 0) {
      cut(st, end, to, ang + 0.7, S * 2.6, '#e8fff4', 0.24);
      cut(st, end + 70, to, ang - 0.7, S * 2.6, '#e8fff4', 0.24);
    } else if (tier === 1) {
      // Pusaran bilah: dua putaran penuh yang juga menyapu musuh di sebelah.
      swingArc(st, end - 140, 180, to, S * 1.35, 0, TAU * 0.98, '#8fe8c0');
      swingArc(st, end + 40, 180, to, S * 1.0, Math.PI, Math.PI + TAU * 0.98, '#e8fff4');
      for (const [i, v] of others.entries()) cut(st, end + 60 + i * 60, v, i + 0.6, S * 1.8, '#e8fff4');
    } else {
      // Serangan Presisi: zig-zag kilat lalu satu tebasan tengkuk.
      let prev = from;
      for (let i = 0; i < 6; i++) {
        const next = i === 5 ? to : polar(to, i * 2.6 + 0.4, S * 1.6);
        dash(st, go + i * 90, prev, next, '#bfe8d0', 0.3);
        cut(st, go + i * 90 + 30, to, i * 1.1, S * 1.6, '#cfe8dc', 0.08);
        prev = next;
      }
      st.freeze(end, 200);
      cut(st, end, to, -0.5, S * 5, '#ffffff', 0.34, 700);
      for (const [i, v] of others.entries()) cut(st, end + 80 + i * 60, v, -0.5, S * 2.2, '#e8fff4');
    }
    hit(st, end, to, '#5fc89a', '#e8fff4', tier === 2 ? 1.6 : 1.1, tier === 2 ? 0 : 100);
    shake(ctx, 8 + tier * 3, end);
    return end;
  },
};

// ----- Killua -----
const VOLT = '#8fb8ff';

const killua: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, others, t0, S } = s;
    veil(st, t0, tier === 2 ? 2000 : 1500, '#050a24', 0.6);
    st.act(t0, 600, (g, p, ms) => {
      glow(g, from.x, from.y, S * 1.2, VOLT, ease.pulse(p, 0.2, 0.7));
      sparks(g, from.x, from.y, S * 0.9, ms, '#eaf2ff', 1 - ease.in(p), 10);
    });
    glint(st, t0 + 100, { x: from.x, y: from.y - S * 0.15, size: S }, '#9fc8ff');
    if (tier === 0) {
      title(st, t0 + 100, 'NARUKAMI!', from.x, from.y - S, S, '#cfe0ff', 0.36);
      const end = t0 + 620;
      strike(st, end, to, VOLT);
      strike(st, end + 70, to, '#ffffff');
      for (const [i, v] of others.entries()) strike(st, end + 110 + i * 70, v, VOLT);
      st.freeze(end, 100);
      hit(st, end, to, VOLT, '#ffffff', 1.3, 0);
      st.act(end + 100, 800, (g, p, ms) => {
        for (const v of [to, ...others]) sparks(g, v.x, v.y, S * 0.6, ms, '#cfe0ff', 1 - p, 5);
      });
      flash(ctx, '#cfe0ff', end, 0.55);
      shake(ctx, 11, end);
      return end;
    }
    if (tier === 1) {
      // Gema Irama: bayangan berputar mengelilingi sasaran, satu sayatan, lalu kembali.
      title(st, t0 + 60, 'RHYTHM ECHO', from.x, from.y - S, S, '#cfe0ff', 0.32);
      const art = ctx.art(ctx.me);
      for (let i = 0; i < 6; i++) ghost(ctx, polar(to, (i / 6) * TAU, S * 1.2), art, { delay: t0 + 250 + i * 70, ms: 300, tint: VOLT });
      const end = t0 + 750;
      dash(st, end - 120, from, to, VOLT, 0.3);
      cut(st, end, to, 0.8, S * 2.4, '#dfe8ff', 0.2);
      st.freeze(end, 100);
      hit(st, end, to, VOLT, '#ffffff', 1.1, 80);
      dash(st, end + 260, to, from, VOLT, 0.3);
      // Selama bayangannya menyerang, potret Killua sendiri menghilang dari petak asal.
      ctx.board.querySelector<HTMLElement>(`[data-square="${ctx.me.square}"] .portrait`)?.animate(
        [{ opacity: 1, offset: 0 }, { opacity: 0, offset: 0.08 }, { opacity: 0, offset: 0.9 }, { opacity: 1, offset: 1 }],
        { duration: 900 * SLOW, delay: (t0 + 200) * SLOW },
      );
      shake(ctx, 8, end);
      return end;
    }
    // Godspeed: kilat zig-zag dari sasaran ke sasaran.
    title(st, t0 + 100, 'GODSPEED', from.x, from.y - S, S, '#ffffff', 0.44);
    st.act(t0 + 100, 1500, (g, p, ms) => sparks(g, from.x, from.y, S * 1.4, ms, VOLT, gone(p), 14));
    const stops = [to, ...others];
    let prev = from, at = t0 + 620;
    for (const v of stops) {
      const mid = { x: (prev.x + v.x) / 2 + S * 0.9, y: (prev.y + v.y) / 2 - S * 0.5, size: S };
      dash(st, at, prev, mid, VOLT, 0.45);
      dash(st, at + 60, mid, v, '#eaf2ff', 0.45);
      strike(st, at + 120, v, VOLT);
      hit(st, at + 120, v, VOLT, '#ffffff', 1.2, 0);
      cut(st, at + 130, v, -0.7, S * 2.2, '#ffffff', 0.18);
      prev = v;
      at += 260;
    }
    const end = t0 + 740;
    st.freeze(end, 130);
    flash(ctx, '#eaf2ff', end, 0.65);
    shake(ctx, 14, end);
    return end;
  },
};

// ----- Roronoa Zoro -----
const BLADE = '#7dffb0';

const zoro: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    veil(st, t0, tier === 2 ? 2400 : 1500, '#03140a', 0.55);
    halo(st, t0, 700, from, '#2fbf6a', 1.1);
    if (tier === 0) {
      // Oni Giri: tiga bilah disilangkan, lalu menyambar bersamaan.
      title(st, t0 + 80, 'ONI GIRI', from.x, from.y - S, S, '#c8ffd8', 0.38);
      st.act(t0 + 80, 520, (g, p) => {
        const q = ease.back(clamp(p * 2.5));
        for (const a of [-2.3, -0.85, -Math.PI / 2]) {
          const tip = polar(from, a, S * 1.1 * q);
          weapon(g, tip.x, tip.y, a, S * 1.1 * q, '#e8f4ff', '#2a5a3a');
        }
      });
      const end = t0 + 700;
      dash(st, end - 160, from, polar(to, ang, S), BLADE, 0.6);
      for (const [i, a] of [ang + 0.75, ang - 0.75, ang + Math.PI / 2].entries()) darkCut(st, end + i * 35, to, a, S * 3);
      st.freeze(end, 150);
      hit(st, end, to, BLADE, '#eafff0', 1.3, 0);
      shake(ctx, 11, end);
      return end;
    }
    if (tier === 1) {
      // Tatsumaki: pusaran angin tebasan yang melempar musuh di sekitarnya.
      title(st, t0 + 80, 'TATSUMAKI!', from.x, from.y - S, S, '#c8ffd8', 0.38);
      const end = t0 + 700;
      dash(st, t0 + 280, from, to, BLADE, 0.4);
      st.act(t0 + 420, 1000, (g, p, ms) => {
        const a = ease.pulse(p, 0.2, 0.7);
        for (let i = 0; i < 6; i++) {
          const r = S * (0.5 + i * 0.22), y = to.y + S * 0.4 - i * S * 0.42;
          g.strokeStyle = rgba(i % 2 ? '#eafff0' : BLADE, a);
          g.lineWidth = S * 0.09;
          g.beginPath();
          g.ellipse(to.x, y, r, r * 0.28, 0, ms / 55 + i, ms / 55 + i + 4.2);
          g.stroke();
        }
        vortex(g, to.x, to.y + S * 0.4, p, ms, S * 1.3, S * 2.6, [BLADE, '#eafff0']);
      });
      for (let i = 0; i < 4; i++) darkCut(st, end - 100 + i * 90, polar(to, i * 1.7, S * 0.5), i * 1.3, S * 2);
      hit(st, end, to, BLADE, '#eafff0', 1.2, 90);
      for (const v of others) hit(st, end + 150, v, BLADE, '#eafff0', 0.9, 0);
      shake(ctx, 12, end);
      return end;
    }
    // Asura: raksasa bertanduk bangkit, Zoro jadi tiga wajah enam lengan dengan sembilan pedang, lalu tiga gelombang tebasan dan satu silang raksasa.
    const end = t0 + 1900;
    title(st, t0 + 250, 'KIKI KYUTORYU — ASURA', st.w / 2, S * 1.1, S, '#c8ffd8', 0.42);
    // Raksasa bayangan di belakang.
    st.act(t0 + 80, 1900, (g, p, ms) => {
      const q = ease.out(clamp(p * 2.6)), a = gone(p);
      const y = from.y - S * 2.1 * q, r = S * 0.9 * q;
      glow(g, from.x, y, S * 3 * q, '#4a1a7a', 0.75 * a);
      flames(g, from.x, from.y + S * 0.45, ms, { colors: ['#14062a', '#4a1a7a', '#2fbf6a'], width: S * 2.6, rise: S * 3.2, size: S * 0.3, count: 40, alpha: a });
      if (r <= 1) return;
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 0.85 * a;
      g.fillStyle = '#12061f';
      g.beginPath();
      g.arc(from.x, y, r, 0, TAU);
      g.fill();
      for (const m of [-1, 1]) {
        poly(g, [from.x + m * r * 0.45, y - r * 0.8, from.x + m * r * 1.35, y - r * 1.55, from.x + m * r * 0.9, y - r * 0.35], '#12061f', '#7a4ab0', 2);
        poly(g, [from.x + m * r * 0.62, y - r * 0.22, from.x + m * r * 0.12, y + r * 0.04, from.x + m * r * 0.55, y + r * 0.12], '#ff2a3a');
      }
      poly(g, [from.x - r * 0.5, y + r * 0.42, from.x - r * 0.25, y + r * 0.62, from.x, y + r * 0.45, from.x + r * 0.25, y + r * 0.62, from.x + r * 0.5, y + r * 0.42, from.x, y + r * 0.8], '#f4ecd8');
    });
    // Enam lengan, masing-masing sebilah pedang, dan tiga bilah di mulut.
    st.act(t0 + 350, 1600, (g, p) => {
      const q = ease.back(clamp(p * 3.2)), a = gone(p);
      if (q <= 0) return;
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = a;
      g.lineCap = 'round';
      for (const m of [-1, 1]) {
        for (const [i, lift] of [-1.05, -0.15, 0.75].entries()) {
          const shoulder = { x: from.x + m * S * 0.25, y: from.y + S * 0.05 };
          const hand = { x: from.x + m * S * (1.15 + (i === 1 ? 0.3 : 0)) * q, y: from.y + S * lift * q };
          for (const [w, c] of [[S * 0.2, '#14062a'], [S * 0.13, '#d8a070']] as const) {
            g.strokeStyle = c;
            g.lineWidth = w;
            g.beginPath();
            g.moveTo(shoulder.x, shoulder.y);
            g.quadraticCurveTo(from.x + m * S * 0.9 * q, (shoulder.y + hand.y) / 2 + S * 0.2, hand.x, hand.y);
            g.stroke();
          }
          const ang2 = (m < 0 ? Math.PI : 0) + m * [-0.95, -0.2, 0.6][i]!;
          weapon(g, hand.x + Math.cos(ang2) * S * 0.6, hand.y + Math.sin(ang2) * S * 0.6, ang2, S * 1.4 * q, '#e4f0fa', '#2a5a3a');
        }
      }
      for (const dx of [-0.8, 0, 0.8]) weapon(g, from.x + dx * S, from.y + S * 0.14, 0, S * 0.8 * q, '#e4f0fa', '#3a1a5a');
    });
    // Dua wajah tambahan di kiri dan kanan.
    for (const m of [-1, 1]) {
      const face = put(ctx, 'ghost', { x: from.x + m * S * 0.8, y: from.y - S * 0.12, size: S }, 0.85, ctx.art(ctx.me));
      face.animate(
        [
          { transform: `translateX(${-m * S * 0.8}px)`, opacity: 0, filter: 'brightness(1)' },
          { transform: 'translateX(0)', opacity: 0.85, filter: 'brightness(0.6) sepia(1) hue-rotate(220deg) saturate(3)', offset: 0.25 },
          { transform: 'translateX(0)', opacity: 0.85, filter: 'brightness(0.6) sepia(1) hue-rotate(220deg) saturate(3)', offset: 0.8 },
          { transform: 'translateX(0)', opacity: 0, filter: 'brightness(2)' },
        ],
        { duration: 1600 * SLOW, delay: (t0 + 300) * SLOW, fill: 'both' },
      );
    }
    charge(st, t0 + 900, 700, from, S * 0.4, '#2fbf6a');
    dash(st, end - 250, from, polar(to, ang, S * 1.4), BLADE, 0.9);
    st.freeze(end, 200);
    for (let w = 0; w < 3; w++) {
      const at = end + w * 170;
      for (let i = 0; i < 3; i++) darkCut(st, at + i * 30, to, -1.3 + w * 0.9 + i * 0.35, S * (3 + w * 0.5));
      st.act(at, 450, (g, p) => shockRing(g, to.x, to.y, p, S * (1.6 + w * 0.6), w % 2 ? '#eafff0' : BLADE, 7));
      shake(ctx, 10 + w * 3, at);
    }
    hit(st, end, to, BLADE, '#eafff0', 1.6, 0);
    const finale = end + 620;
    st.freeze(finale, 260);
    darkCut(st, finale, to, Math.PI / 4, S * 6);
    darkCut(st, finale + 40, to, -Math.PI / 4, S * 6);
    hit(st, finale, to, '#b060ff', '#eafff0', 2.4, 0);
    st.act(finale, 900, (g, _p, ms) => debris(g, to.x, to.y, ms, { speed: S * 3, size: S * 0.12, count: 26, life: 850, color: '#2a3a30' }));
    for (const [i, v] of others.entries()) {
      darkCut(st, end + 120 + i * 90, v, 0.8 - i * 1.6, S * 2.6);
      hit(st, end + 120 + i * 90, v, BLADE, '#eafff0', 1.1, 0);
    }
    flash(ctx, '#c8ffd8', end, 0.4);
    flash(ctx, '#e8d0ff', finale, 0.7);
    shake(ctx, 20, finale);
    return end;
  },
};

/** Tebasan berinti hitam bertepi hijau. */
function darkCut(st: Stage, at: number, c: Point, angle: number, len: number) {
  const dx = Math.cos(angle) * len / 2, dy = Math.sin(angle) * len / 2;
  st.act(at, 460, (g, p) => darkSlash(g, c.x - dx, c.y - dy, c.x + dx, c.y + dy, ease.out(clamp(p * 4)), 1 - ease.in(p), c.size * 0.3, BLADE));
}

// ----- Mikasa -----
/** Syal merah berkibar mengikuti lintasan. */
function scarf(st: Stage, at: number, dur: number, a: Point, b: Point) {
  const S = a.size;
  st.act(at, dur, (g, p, ms) => {
    const head = ease.out(clamp(p * 2.2)), tail = ease.io(clamp((p - 0.25) / 0.75));
    if (head - tail < 0.02) return;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = gone(p);
    const top: number[] = [], bottom: number[][] = [];
    for (let i = 0; i <= 18; i++) {
      const k = i / 18, u = lerp(tail, head, k);
      const x = lerp(a.x, b.x, u), y = lerp(a.y, b.y, u) + Math.sin(k * 9 - ms / 60) * S * 0.18 * (1 - k * 0.5);
      const w = S * 0.14 * (0.3 + 0.7 * k);
      top.push(x, y - w);
      bottom.unshift([x, y + w]);
    }
    poly(g, [...top, ...bottom.flat()], '#c81e2c', '#5a0810', 1.5);
  });
}

const mikasa: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    veil(st, t0, 1700, '#160608', 0.45);
    if (tier === 2) {
      // Thunder Spear: dua tombak petir di lengan ditembakkan, menancap, lalu picunya ditarik dan meledak.
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      const fire = t0 + 450, stick = fire + 240, pull = stick + 300, end = pull + 260;
      title(st, t0 + 60, 'THUNDER SPEAR!', from.x, from.y + S * 0.9, S, '#ffd27a', 0.32);
      for (const m of [-1, 1]) {
        const hand = { x: from.x + nx * m * S * 0.3, y: from.y + ny * m * S * 0.3 };
        const mark = { x: to.x + nx * m * S * 0.16, y: to.y + ny * m * S * 0.16 };
        st.act(t0, fire - t0, (g, p) => weapon(g, hand.x + Math.cos(ang) * S * 0.6 * ease.back(p), hand.y + Math.sin(ang) * S * 0.6 * ease.back(p), ang, S * 1.15, '#c8d0dc', '#4a4038', true));
        st.act(fire, stick - fire, (g, p) => {
          const x = lerp(hand.x, mark.x, ease.in(p)), y = lerp(hand.y, mark.y, ease.in(p));
          bladeLine(g, hand.x, hand.y, x, y, 1, 0.8, { color: '#ffb060', width: S * 0.14 });
          weapon(g, x, y, ang, S * 1.15, '#e0e6f0', '#4a4038', true);
        });
        st.act(fire, 800, (g, p) => smokeCloud(g, hand.x, hand.y, p, S * 0.55, 9 + m, '#d8d0c8'));
        st.act(stick, end - stick, (g, _p, ms) => {
          weapon(g, mark.x, mark.y, ang, S * 1.15, '#e0e6f0', '#4a4038', true);
          // Kedip merah makin cepat sampai meledak.
          if (Math.floor(ms / (ms > 320 ? 45 : 90)) % 2) glow(g, mark.x, mark.y, S * 0.4, '#ff3a1a', 1);
        });
        // Kawat picu dari tangan ke tombak, tersentak saat ditarik.
        st.act(stick, pull - stick + 180, (g, p, ms) => {
          const jerk = ms > pull - stick ? Math.sin(ms / 18) * S * 0.07 : 0;
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = 1 - ease.in(clamp((p - 0.8) / 0.2));
          g.strokeStyle = '#2a2a30';
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(hand.x, hand.y);
          g.quadraticCurveTo((hand.x + mark.x) / 2 + jerk, (hand.y + mark.y) / 2 + S * 0.3 + jerk, mark.x, mark.y);
          g.stroke();
        });
      }
      st.act(pull, 500, (g, p) => smokeCloud(g, from.x, from.y + S * 0.3, p, S * 0.7, 3, '#e8eef0'));
      st.freeze(end, 180);
      dome(st, end, to, S * 2, '#ffa020', '#d03000');
      st.act(end, 1000, (g, _p, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.6, size: S * 0.11, count: 24, life: 900, color: '#54382a' }));
      st.act(end + 200, 900, (g, p) => smokeCloud(g, to.x, to.y - S * 0.4, p, S * 1.5, 13, '#5a4a48'));
      hit(st, end, to, '#ff8a1a', '#fff0b0', 1.7, 0);
      for (const v of others) hit(st, end + 80, v, '#ff8a1a', '#fff0b0', 1, 0);
      flash(ctx, '#ffd27a', end, 0.75);
      shake(ctx, 18, end);
      return end;
    }
    const go = t0 + 320, end = go + 180;
    // Dua kabel manuver, dari pinggang kiri dan kanan, masing-masing ke kaitnya.
    for (const [i, h] of anchors(st, to).entries()) wire(st, t0 + i * 60, tier ? 1500 : 1100, { x: from.x + (i ? 1 : -1) * S * 0.28, y: from.y + S * 0.12, size: S }, h);
    if (tier === 1) {
      // Cross Cut: potretnya benar-benar melesat ke musuh, menebas, lalu kembali ke petak asal.
      visit(ctx, from, polar(to, ang, S * 0.9), go, end, end + 430, end + 680);
    }
    title(st, t0 + 60, tier ? 'CROSS CUT' : 'QUICK SLASH', from.x, from.y + S * 0.9, S, '#ffb0b8', 0.32);
    scarf(st, go, 800, from, polar(to, ang, S * 0.9));
    dash(st, go, from, polar(to, ang, S * 0.9), '#ffd0d4', 0.3);
    if (tier === 0) cut(st, end, to, ang + Math.PI / 2, S * 3, '#ffe8ea', 0.28);
    else {
      cut(st, end, to, ang + 0.8, S * 3.2, '#ffffff', 0.28, 560);
      cut(st, end + 110, to, ang - 0.8, S * 3.2, '#ff5a6a', 0.28, 520);
      scarf(st, end + 320, 700, to, from);
    }
    st.freeze(end, 110);
    hit(st, end, to, '#e8354a', '#ffe8ea', 1.2, tier ? 0 : 90);
    shake(ctx, 9 + tier * 2, end);
    return end;
  },
};

// ----- Minato -----
const FLASH = '#ffe24a';

/** Kunai bermata tiga dengan ujung di (x, y). */
function kunai(g: G, x: number, y: number, a: number, S: number) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.globalCompositeOperation = 'source-over';
  poly(g, [0, 0, -S * 0.3, -S * 0.11, -S * 0.42, 0, -S * 0.3, S * 0.11], '#c8d2e0', '#1a2030');
  for (const m of [-1, 1]) poly(g, [-S * 0.18, m * S * 0.06, -S * 0.34, m * S * 0.26, -S * 0.36, m * S * 0.06], '#c8d2e0', '#1a2030', 1);
  g.fillStyle = '#e8d8a0';
  g.fillRect(-S * 0.68, -S * 0.045, S * 0.27, S * 0.09);
  g.restore();
}

/** Segel Hiraishin di lantai: garis-garis aksara abstrak. */
function mark(st: Stage, at: number, dur: number, c: Point) {
  const S = c.size;
  st.act(at, dur, (g, p) => {
    const a = gone(p), r = S * 0.55 * ease.back(clamp(p * 4));
    if (r <= 0) return;
    glow(g, c.x, c.y, r * 2, FLASH, 0.55 * a);
    g.translate(c.x, c.y + S * 0.15);
    g.scale(1, 0.55);
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = rgba('#3a2a00', a);
    g.lineWidth = S * 0.06;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.moveTo(-r * 0.7, 0);
    g.lineTo(r * 0.7, 0);
    g.moveTo(0, -r * 0.7);
    g.lineTo(0, r * 0.7);
    for (const m of [-1, 1]) {
      g.moveTo(m * r * 0.45, -r * 0.45);
      g.lineTo(m * r * 0.2, r * 0.45);
    }
    g.stroke();
  });
}

/** Kilatan kuning: hilang di `a`, muncul di `b`. */
function blink(st: Stage, at: number, a: Point, b: Point) {
  for (const c of [a, b]) {
    st.act(at, 300, (g, p) => {
      glow(g, c.x, c.y, c.size * 1.2 * (1 - p), FLASH, 1 - p);
      bladeLine(g, c.x, c.y - c.size * 1.6, c.x, c.y + c.size * 0.8, 1, 1 - p, { color: FLASH, width: c.size * 0.3 * (1 - p) });
    });
  }
  dash(st, at, a, b, FLASH, 0.18, 260);
}

function rasengan(st: Stage, at: number, dur: number, c: Point | ((p: number) => Point), r: number) {
  st.act(at, dur, (g, p, ms) => {
    const q = typeof c === 'function' ? c(p) : c;
    glow(g, q.x, q.y, r * 2.2, '#5ab8ff', 0.7);
    spiralOrb(g, q.x, q.y, r * ease.back(clamp(p * 3)), ms * 2.4, { color: '#4fa8ff', core: '#ffffff', arms: 6, twist: 5, spin: 5 });
  });
}

const minato: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, t0, S } = s;
    veil(st, t0, 1700, '#0c1030', 0.45);
    const behind = polar(to, ang, S * 0.55);
    if (tier === 0) {
      title(st, t0 + 60, 'RASENGAN!', from.x, from.y - S, S, '#cfe8ff', 0.38);
      const hand = polar(from, ang, S * 0.45);
      const go = t0 + 420, end = go + 240;
      rasengan(st, t0, 420, hand, S * 0.34);
      rasengan(st, go, 240, (p) => ({ x: lerp(hand.x, to.x, ease.in(p)), y: lerp(hand.y, to.y, ease.in(p)), size: S }), S * 0.4);
      dash(st, go, from, to, FLASH, 0.3);
      st.freeze(end, 130);
      rasengan(st, end, 520, to, S * 0.95);
      st.act(end, 600, (g, p) => shockRing(g, to.x, to.y, p, S * 2.2, '#cfe8ff', 7));
      hit(st, end, to, '#4fa8ff', '#ffffff', 1.2, 0);
      shake(ctx, 11, end);
      return end;
    }
    // Kunai bertanda dilempar; Minato menghilang dan muncul di sana.
    title(st, t0 + 60, tier === 1 ? 'MARKED KUNAI' : 'HIRAISHIN LV.2', from.x, from.y + S * 0.9, S, '#fff0a0', 0.32);
    const fly = t0 + 180, arrive = fly + 300, end = arrive + 140;
    st.act(fly, 300, (g, p) => {
      const q = tier === 1 ? to : behind;
      const x = lerp(from.x, q.x, p), y = lerp(from.y, q.y, p);
      bladeLine(g, lerp(from.x, x, 0.6), lerp(from.y, y, 0.6), x, y, 1, 0.7, { color: FLASH, width: S * 0.1 });
      kunai(g, x, y, ang, S);
    });
    mark(st, fly + 100, 1300, from);
    blink(st, arrive, from, behind);
    if (tier === 1) {
      // Teleport ke kunai di target, menebas, lalu teleport pulang.
      const leave = end + 420;
      visit(ctx, from, behind, arrive - 40, arrive, leave, leave + 40);
      blink(st, leave, behind, from);
      cut(st, end, to, ang + Math.PI / 2, S * 2.6, '#fff6c0', 0.24);
      st.act(end, 700, (g, p) => {
        g.globalAlpha = gone(p);
        kunai(g, from.x, from.y + S * 0.3, Math.PI / 2, S);
      });
    } else {
      mark(st, arrive, 900, behind);
      rasengan(st, arrive, 300, behind, S * 0.42);
      blink(st, end - 60, behind, polar(to, ang - 1.9, S * 0.8));
      st.freeze(end, 140);
      rasengan(st, end, 500, to, S * 0.9);
      st.act(end, 600, (g, p) => shockRing(g, to.x, to.y, p, S * 2.4, '#fff0a0', 7));
      flash(ctx, '#fff6c0', end, 0.55);
    }
    hit(st, end, to, FLASH, '#fffbe0', 1.2, tier === 1 ? 90 : 0);
    shake(ctx, 8 + tier * 2, end);
    return end;
  },
};

// ----- Sanji -----
/** Sabit tendangan: busur di sekitar sasaran, disertai api bila diberi warna api. */
function kick(st: Stage, at: number, to: Point, from: number, sweep: number, r: number, color: string, fire?: [string, string, string]) {
  swingArc(st, at, 140, to, r, from, from + sweep, color);
  if (!fire) return;
  st.act(at, 520, (g, p, ms) => {
    for (let i = 0; i <= 6; i++) {
      const q = polar(to, from + (sweep * i) / 6, r * 0.9);
      flames(g, q.x, q.y + to.size * 0.15, ms, { colors: fire, width: to.size * 0.4, rise: to.size * 0.8, size: to.size * 0.14, count: 8, seed: 21 + i, alpha: 1 - p });
    }
  });
}

const sanji: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, others, t0, S } = s;
    const FIRE: [string, string, string] = tier === 2 ? ['#2a4aff', '#ff3a6a', '#ffd0ff'] : ['#d01a00', '#ff8a1a', '#fff0b0'];
    const color = ['#ffd86b', '#ff8a1a', '#ff3a6a'][tier]!;
    veil(st, t0, tier === 2 ? 1900 : 1500, '#180804', tier ? 0.55 : 0.35);
    title(st, t0 + 60, ['COLLIER SHOOT', 'DIABLE JAMBE', 'IFRIT JAMBE'][tier]!, from.x, from.y - S, S, tier === 2 ? '#ffb0d0' : '#ffd8a0', 0.36);
    // Kaki dipanaskan dengan berputar.
    if (tier) {
      st.act(t0, 620, (g, p, ms) => {
        const foot = polar(from, ms / 45, S * 0.45);
        glow(g, foot.x, foot.y, S * 0.6 * p, color, 1);
        flames(g, from.x, from.y + S * 0.45, ms, { colors: FIRE, width: S * 0.9, rise: S * (0.6 + p), size: S * 0.17, count: 20, alpha: ease.pulse(p, 0.2, 0.8) });
      });
    }
    const go = t0 + (tier ? 600 : 300), end = go + 180;
    dash(st, go, from, to, color, 0.5);
    if (tier === 0) kick(st, end - 130, to, -2.6, 2.6, S * 1.15, color);
    else if (tier === 1) {
      kick(st, end - 130, to, -2.8, 3, S * 1.3, color, FIRE);
      for (const v of others) kick(st, end + 150, v, 0.4, -2.6, S * 0.9, color, FIRE);
    } else {
      // Rentetan tendangan api iblis lalu satu tendangan pamungkas dari atas.
      for (let i = 0; i < 4; i++) {
        kick(st, go + i * 110, to, i * 1.7 - 2, i % 2 ? -2.2 : 2.2, S * (0.9 + i * 0.12), color);
        st.act(go + i * 110 + 90, 250, (g, p) => glow(g, to.x, to.y, S * (1 - p), '#ff8ac0', 1 - p));
      }
    }
    const last = tier === 2 ? end + 420 : end;
    if (tier === 2) {
      kick(st, last - 140, to, -Math.PI, Math.PI * 1.5, S * 1.9, '#ff3a6a', FIRE);
      dome(st, last, to, S * 1.6, '#ff3a6a', '#2a4aff');
      for (const [i, v] of others.entries()) hit(st, last + 60 + i * 60, v, '#ff3a6a', '#ffd0ff', 1, 0);
      flash(ctx, '#ffb0d0', last, 0.55);
    }
    st.freeze(last, tier ? 150 : 100);
    hit(st, last, to, color, '#fff0d0', 1.1 + tier * 0.35, 0);
    st.act(last, 500, (g, p) => speedLines(g, to.x, to.y, p, { inner: S * 0.4, outer: S * (1.6 + tier * 0.4), color: '#ffffff', count: 26, width: 2.6, seed: 5 }));
    shake(ctx, 9 + tier * 4, last);
    return end;
  },
};

// ----- Yoruichi -----
const SHUNKO = '#ffe9a0';

/** Pusaran angin dan petir yang membungkus lengan serta punggung. */
function shunko(st: Stage, at: number, dur: number, c: Point, size = 1) {
  const S = c.size * size;
  st.act(at, dur, (g, p, ms) => {
    const a = ease.pulse(p, 0.15, 0.8);
    glow(g, c.x, c.y, S * 1.2, SHUNKO, 0.6 * a);
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = rgba('#ffffff', a);
    g.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.ellipse(c.x, c.y, S * (0.55 + i * 0.13), S * 0.25, i * 0.8 + ms / 400, ms / 60 + i * 1.6, ms / 60 + i * 1.6 + 2.6);
      g.stroke();
    }
    sparks(g, c.x, c.y, S, ms, SHUNKO, a, 9);
  });
}

/** Sayap petir di punggung; ikut meluncur ke `to` bersama potretnya antara `go` dan `land`. */
function thunderWings(st: Stage, at: number, dur: number, from: Point, to: Point, go: number, land: number) {
  const S = from.size;
  st.act(at, dur, (g, p, ms) => {
    const k = ease.out(clamp((at + ms - go) / (land - go)));
    const c = { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k) };
    const q = ease.back(clamp(p * 3)), a = gone(p);
    for (const m of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const tip = { x: c.x + m * S * (1.8 - i * 0.15) * q, y: c.y - S * (1.5 - i * 0.55) * q };
        bladeLine(g, c.x, c.y, tip.x, tip.y + Math.sin(ms / 50 + i) * S * 0.08, 1, a * 0.9, { color: SHUNKO, width: S * 0.18 });
      }
    }
  });
}

/** Kucing petir Yoruichi: siluet gelap bertepi kilat, menghadap `dir`. */
function thunderCat(g: G, x: number, y: number, r: number, dir: number, ms: number, a: number) {
  if (r <= 1 || a <= 0.02) return;
  glow(g, x, y, r * 2, SHUNKO, 0.5 * a);
  g.save();
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = a;
  g.translate(x, y);
  g.scale(dir, 1);
  const ink = 'rgba(30,14,48,0.95)';
  // Ekor berkibar, badan, lalu kepala bertelinga runcing.
  g.lineCap = 'round';
  for (const [w, c] of [[r * 0.3, SHUNKO], [r * 0.2, '#1e0e30']] as const) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(-r * 0.9, r * 0.1);
    g.quadraticCurveTo(-r * 2, r * 0.4 + Math.sin(ms / 90) * r * 0.5, -r * 1.7, -r * 0.8);
    g.stroke();
  }
  poly(g, [-r, -r * 0.1, -r * 0.3, -r * 0.55, r * 0.6, -r * 0.35, r * 0.75, r * 0.2, r * 1.35, r * 0.75, r * 0.9, r * 0.8, r * 0.3, r * 0.35, -r * 0.5, r * 0.3, -r * 1.3, r * 0.85, -r * 1.25, r * 0.4], ink, SHUNKO, 3);
  poly(g, [r * 0.35, -r * 0.45, r * 0.45, -r * 1.35, r * 0.85, -r * 0.9, r * 1.25, -r * 1.4, r * 1.4, -r * 0.5, r * 1.15, r * 0.02, r * 0.65, 0], ink, SHUNKO, 3);
  poly(g, [r * 0.68, -r * 0.55, r * 0.92, -r * 0.45, r * 0.72, -r * 0.34], '#ffd23a');
  poly(g, [r * 1.28, -r * 0.55, r * 1.05, -r * 0.45, r * 1.24, -r * 0.34], '#ffd23a');
  g.restore();
  sparks(g, x, y, r * 1.6, ms, '#ffffff', a, 12);
}

const yoruichi: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, others, t0, S } = s;
    veil(st, t0, tier === 2 ? 2000 : 1500, '#140a24', 0.55);
    shunko(st, t0, 800, from, 1 + tier * 0.2);
    glint(st, t0 + 120, { x: from.x, y: from.y - S * 0.15, size: S }, '#ffd23a');
    title(st, t0 + 60, ['SHUNKO!', 'RAIJIN SENKO', 'RAIJUJIN'][tier]!, from.x, from.y - S, S, '#fff0b8', 0.38);
    const go = t0 + 520, end = go + 160;
    if (tier === 1) thunderWings(st, t0 + 150, 1500, from, to, end - 240, end + 20);
    // Langkah Kilat: menghilang lalu muncul di sasaran.
    for (let i = 1; i <= 3; i++) ghost(ctx, { x: lerp(from.x, to.x, i / 4), y: lerp(from.y, to.y, i / 4), size: S }, ctx.art(ctx.me), { delay: go + i * 30, ms: 220, tint: SHUNKO });
    dash(st, go, from, to, SHUNKO, 0.4);
    if (tier < 2) {
      strike(st, end, to, SHUNKO);
      shunko(st, end, 600, to, 1.3);
      windCone(st, end, to, s.ang, '#fff8d8', 3);
      for (const [i, v] of others.entries()) strike(st, end + 100 + i * 70, v, SHUNKO);
    } else {
      // Raijujin: kucing petir raksasa terbentuk, menerkam dengan lompatan melengkung, lalu mencakar 3×3.
      const leap = end - 300;
      st.act(t0 + 200, end - t0 + 600, (g, p, ms) => {
        const now = t0 + 200 + ms;
        const q = ease.back(clamp(ms / 350)), k = ease.in(clamp((now - leap) / (end - leap)));
        const x = lerp(from.x, to.x, k);
        const y = lerp(from.y - S * 1.2, to.y - S * 0.5, k) - Math.sin(Math.PI * k) * S * 2;
        thunderCat(g, x, y, S * (1.1 + k * 0.5) * q, to.x < from.x ? -1 : 1, ms, gone(p));
      });
      strike(st, t0 + 320, from, SHUNKO);
      st.freeze(end, 200);
      for (const [n, tilt] of [1.1, Math.PI - 1.1].entries()) {
        for (let i = -1; i <= 1; i++) cut(st, end + n * 160 + (i + 1) * 30, { x: to.x + i * S * 0.5, y: to.y, size: S }, tilt, S * 3.4, i ? SHUNKO : '#ffffff', 0.3, 520);
      }
      st.act(end, 700, (g, p) => shockRing(g, to.x, to.y, p, S * 2.6, SHUNKO, 9));
      for (const [i, v] of [to, ...others].entries()) strike(st, end + 120 + i * 80, v, SHUNKO);
      flash(ctx, '#fff0b8', end, 0.6);
    }
    st.freeze(end, 100);
    hit(st, end, to, '#ffc83a', '#fffbe8', 1.1 + tier * 0.3, 0);
    for (const v of others) hit(st, end + 110, v, '#ffc83a', '#fffbe8', 0.9, 0);
    shake(ctx, 10 + tier * 3, end);
    return end;
  },
};

// ----- Toji -----
/** Pedang Toji untuk Tombak Langit: bilah lurus dengan cabang kait di dekat gagang. */
function skySword(g: G, x: number, y: number, a: number, length: number, blade: string) {
  if (length <= 1) return;
  weapon(g, x, y, a, length, blade, '#2a1a3a');
  g.save();
  g.translate(x, y);
  g.rotate(a);
  poly(g, [-length * 0.66, -length * 0.07, -length * 0.5, -length * 0.22, -length * 0.3, -length * 0.24, -length * 0.46, -length * 0.16, -length * 0.56, -length * 0.06], blade, '#2a1a3a', 1.5);
  g.restore();
}

const toji: HeroFx = {
  moveAt: (tier) => (tier === 0 ? 260 : undefined),
  slide: (tier) => (tier === 0 ? 240 : undefined),
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    veil(st, t0, 1600, '#0a0c10', 0.5);
    title(st, t0 + 60, ['SPLIT SOUL KATANA', 'INVERTED SPEAR', 'PLAYFUL CLOUD'][tier]!, from.x, from.y + S * 0.9, S, '#e0e4ec', 0.3);
    if (tier === 0) {
      // Split Soul Katana: Toji melesat bersama potretnya, satu tebasan tipis saat tiba.
      const go = t0 + 260, end = go + 240;
      const hand = polar(from, ang, S * 0.35);
      st.act(t0 + 60, go - t0 - 60, (g, p) => weapon(g, hand.x + Math.cos(ang) * S * 0.6 * ease.back(p), hand.y + Math.sin(ang) * S * 0.6 * ease.back(p), ang, S * 1.2 * ease.back(p), '#f0f4fc', '#3a3030'));
      st.act(go, end - go, (g, p) => {
        const q = ease.out(p), a2 = ang - 1.6 + 2.4 * q;
        const x = lerp(from.x, to.x, q) + Math.cos(a2) * S * 0.75, y = lerp(from.y, to.y, q) + Math.sin(a2) * S * 0.75;
        weapon(g, x, y, a2, S * 1.2, '#f0f4fc', '#3a3030');
      });
      dash(st, go, from, to, '#c8d0e0', 0.35);
      st.freeze(end, 110);
      cut(st, end, to, ang + Math.PI / 2, S * 3, '#f4f8ff', 0.22);
      hit(st, end, to, '#aab4cc', '#ffffff', 1.1, 90);
      shake(ctx, 9, end);
      return end;
    }
    if (tier === 1) {
      // Tombak Langit Terbalik berbentuk pedang pendek bercabang; menembus pelindung, segi enam perisai tercerai.
      const go = t0 + 420, end = go + 200;
      st.act(t0, 420, (g, p) => {
        const q = ease.back(clamp(p * 2));
        const tip = polar(from, ang, S * 0.9 * q);
        skySword(g, tip.x, tip.y, ang, S * 1.3 * q, '#e8e0ff');
      });
      dash(st, go, from, to, '#b890ff', 0.35);
      st.act(go, 200, (g, p) => {
        const tip = polar({ x: lerp(from.x, to.x, p), y: lerp(from.y, to.y, p), size: S }, ang, S * 0.5);
        skySword(g, tip.x, tip.y, ang, S * 1.4, '#f4f0ff');
      });
      st.freeze(end, 170);
      st.act(end, 800, (g, p) => {
        const rand = rng(17);
        g.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 18; i++) {
          const a = rand() * TAU, d = S * (0.4 + rand() * 1.8) * ease.out(p), r = S * (0.08 + rand() * 0.14);
          const x = to.x + Math.cos(a) * d, y = to.y + Math.sin(a) * d + p * p * S;
          g.globalAlpha = 1 - ease.in(p);
          poly(g, [x, y - r, x + r * 0.8, y + r * 0.5, x - r * 0.8, y + r * 0.3], 'rgba(150,210,255,0.75)', '#ffffff', 1);
        }
      });
      cut(st, end, to, ang, S * 3, '#c8a8ff', 0.26);
      hit(st, end, to, '#9a6aff', '#f0e8ff', 1.3, 0);
      for (const [i, v] of others.entries()) hit(st, end + 90 + i * 60, v, '#9a6aff', '#f0e8ff', 0.8, 0);
      shake(ctx, 11, end);
      return end;
    }
    // Playful Cloud: tongkat tiga ruas merah diputar lalu dihantamkan.
    const go = t0 + 620, end = go + 190;
    const staff = (g: G, c: Point, spin: number) => {
      let p0 = { x: c.x + Math.cos(spin) * S * 1.4, y: c.y + Math.sin(spin) * S * 1.4 };
      g.globalCompositeOperation = 'source-over';
      g.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = spin + Math.PI + (i - 1) * 0.55;
        const p1 = { x: p0.x + Math.cos(a) * S * 0.85, y: p0.y + Math.sin(a) * S * 0.85 };
        for (const [w, col] of [[S * 0.19, '#2a0406'], [S * 0.12, '#c4202a']] as const) {
          g.strokeStyle = col;
          g.lineWidth = w;
          g.beginPath();
          g.moveTo(lerp(p0.x, p1.x, 0.08), lerp(p0.y, p1.y, 0.08));
          g.lineTo(lerp(p0.x, p1.x, 0.86), lerp(p0.y, p1.y, 0.86));
          g.stroke();
        }
        glow(g, p1.x, p1.y, S * 0.12, '#e8ecf8', 1);
        g.globalCompositeOperation = 'source-over';
        p0 = p1;
      }
    };
    st.act(t0 + 80, 540, (g, _p, ms) => staff(g, from, ms / 55));
    swingArc(st, t0 + 200, 380, from, S * 1.4, 0, TAU * 0.98, '#e85a5a');
    dash(st, go, from, to, '#ff8a80', 0.5);
    st.act(go, 500, (g, p, ms) => {
      g.globalAlpha = gone(p);
      staff(g, to, 2 + ease.out(clamp(ms / 190)) * 4);
    });
    swingArc(st, go, 190, to, S * 1.6, -2.8, 0.9, '#e85a5a');
    st.freeze(end, 200);
    for (let i = 0; i < 3; i++) st.act(end + i * 110, 600, (g, p) => shockRing(g, to.x, to.y, p, S * (1.8 + i * 0.7), '#ffffff', 9));
    st.act(end, 900, (g, ms) => debris(g, to.x, to.y, ms, { speed: S * 2.2, size: S * 0.1, count: 22, life: 800, color: '#6a6470' }));
    windCone(st, end, to, ang, '#ffffff', 4);
    hit(st, end, to, '#d8303a', '#ffe0e0', 1.8, 0);
    for (const [i, v] of others.entries()) hit(st, end + 90 + i * 60, v, '#d8303a', '#ffe0e0', 1, 0);
    shake(ctx, 18, end);
    return end;
  },
};

// ----- Hisoka -----
const GUM = '#ff5ab4';

/** Kartu remi berputar; `suit` digambar di tengahnya. */
function card(g: G, x: number, y: number, a: number, S: number, suit = '♠', flip = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(Math.max(0.12, Math.abs(flip)), 1);
  g.globalCompositeOperation = 'source-over';
  const w = S * 0.36, h = S * 0.5;
  g.fillStyle = '#fdfaf4';
  g.strokeStyle = '#7a2a5a';
  g.lineWidth = 2;
  g.fillRect(-w / 2, -h / 2, w, h);
  g.strokeRect(-w / 2, -h / 2, w, h);
  g.fillStyle = suit === '♥' || suit === '♦' ? '#d8102a' : '#1a1020';
  g.font = `bold ${S * 0.3}px serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(suit, 0, 0);
  g.restore();
}

function throwCard(st: Stage, at: number, dur: number, a: Point, b: Point, suit: string) {
  const S = a.size;
  st.act(at, dur, (g, p, ms) => {
    const x = lerp(a.x, b.x, p), y = lerp(a.y, b.y, p);
    bladeLine(g, a.x, a.y, x, y, 1, 0.6 * (1 - p * 0.6), { color: '#ffd0ec', width: S * 0.1 });
    card(g, x, y, ms / 30, S, suit);
  });
}

const hisoka: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    const hand = polar(from, ang, S * 0.4);
    veil(st, t0, tier ? 2000 : 1500, '#1a0420', 0.5);
    halo(st, t0, 800, from, '#c02a8a', 1.1);
    title(st, t0 + 60, ['RUBBER SNAP', 'BUNGEE GUM', 'TEXTURE SURPRISE'][tier]!, from.x, from.y + S * 0.9, S, '#ffb8e0', 0.3);
    const fan = (at: number, dur: number) =>
      st.act(at, dur, (g, p) => {
        const q = ease.back(clamp(p * 2.5));
        g.globalAlpha = gone(p);
        ['♥', '♠', '♦', '♣', '♠'].forEach((suit, i) => {
          const a = (i - 2) * 0.42 * q;
          card(g, from.x + Math.sin(a) * S * 0.9, from.y - S * 0.2 - Math.cos(a) * S * 0.8, a, S, suit);
        });
      });
    if (tier === 0) {
      // Rubber Snap: aura, hujan kartu dari segala arah, Joker terbuka, karet melilit tetangga sasaran, lalu semuanya disentak.
      const end = t0 + 1300;
      st.act(t0, end - t0 + 300, (g, p, ms) => flames(g, from.x, from.y + S * 0.4, ms, { colors: ['#2a0420', '#8a1a58', GUM], width: S * 1.5, rise: S * 2, size: S * 0.22, count: 26, alpha: gone(p) }));
      fan(t0, 500);
      fan(t0 + 150, 500);
      // Delapan kartu melengkung masuk dan menancap melingkari sasaran.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + 0.3, suit = ['♥', '♠', '♦', '♣'][i % 4]!;
        const mark = polar(to, a, S * 0.5);
        const at = t0 + 300 + i * 55;
        throwCard(st, at, 240, polar(from, ang - Math.PI / 2 + i * 0.45, S * 0.9), mark, suit);
        st.act(at + 240, end - at - 240, (g) => card(g, mark.x, mark.y, a + Math.PI / 2, S * 0.75, suit));
        st.act(at + 240, 260, (g, _p, ms) => burst(g, mark.x, mark.y, ms, { colors: [GUM, '#ffffff'], count: 6, speed: S * 0.7, life: 220, seed: i + 3 }));
        // Lalu semua kartu berhamburan keluar saat sentakan.
        throwCard(st, end + i * 12, 380, to, polar(to, a, S * 2.6), suit);
      }
      st.act(t0 + 800, end - t0 - 800 + 200, (g, p) => {
        g.globalAlpha = gone(p);
        g.translate(to.x, to.y - S * 0.35);
        const k = 1 + ease.back(clamp(p * 2.5)) * 1.1;
        g.scale(k, k);
        card(g, 0, 0, 0, S, '★', Math.cos(clamp(p / 0.55) * Math.PI * 3));
      });
      for (const [piece, square] of ctx.shoved) {
        const a = ctx.spot(piece.square), b = ctx.spot(square);
        if (!a || !b) continue;
        const stick = t0 + 850;
        st.act(stick, end - stick + 620, (g, p, ms) => {
          const reach = ease.out(clamp(ms / 220)), snap = ease.back(clamp((ms - (end - stick)) / 300));
          const x = lerp(lerp(hand.x, a.x, reach), b.x, snap), y = lerp(lerp(hand.y, a.y, reach), b.y, snap);
          // Karet bergetar makin kencang menjelang disentak.
          const sag = Math.sin(ms / 22) * S * 0.06 * clamp((ms - 220) / 200) * (1 - clamp(snap));
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = gone(p);
          g.lineCap = 'round';
          for (const bend of [-0.45, 0, 0.45]) {
            const mx = (hand.x + x) / 2 - Math.sin(ang) * (S * bend * (1 - clamp(snap)) + sag);
            const my = (hand.y + y) / 2 + Math.cos(ang) * (S * bend * (1 - clamp(snap)) + sag);
            for (const [w, col] of [[S * 0.15, '#8a1a58'], [S * 0.085, GUM], [S * 0.025, '#ffd0ec']] as const) {
              g.strokeStyle = col;
              g.lineWidth = bend ? w * 0.65 : w;
              g.beginPath();
              g.moveTo(hand.x, hand.y);
              g.quadraticCurveTo(mx, my, x, y);
              g.stroke();
            }
          }
          if (ms <= 220) return;
          // Lilitan karet di sekeliling bidak yang ditarik.
          for (let i = 0; i < 3; i++) {
            for (const [w, col] of [[S * 0.14, '#8a1a58'], [S * 0.08, GUM]] as const) {
              g.strokeStyle = col;
              g.lineWidth = w;
              g.beginPath();
              g.ellipse(x, y + (i - 1) * S * 0.22, S * 0.46, S * 0.13, (i - 1) * 0.25, 0, TAU * clamp((ms - 220 - i * 70) / 180));
              g.stroke();
            }
          }
        });
        st.act(end + 280, 500, (g, p) => shockRing(g, b.x, b.y, p, S * 1.3, GUM, 7));
        hit(st, end + 280, b, GUM, '#ffd0ec', 1, 0);
      }
      st.freeze(end, 180);
      cut(st, end, to, ang + 1, S * 3.4, '#ffe0f4', 0.28);
      cut(st, end + 70, to, ang - 1, S * 3.4, GUM, 0.28);
      hit(st, end, to, GUM, '#ffe0f4', 1.8, 0);
      st.act(end, 600, (g, p) => shockRing(g, to.x, to.y, p, S * 2.2, '#ffe0f4', 8));
      st.act(end, 900, (g, _p, ms) => burst(g, to.x, to.y, ms, { colors: [GUM, '#ffd0ec', '#ffffff'], count: 34, speed: S * 2, life: 800, seed: 41 }));
      flash(ctx, '#ffb8e0', end, 0.6);
      shake(ctx, 16, end);
      return end;
    }
    if (tier === 1) {
      // Bungee Gum: karet merah muda melesat, menempel, lalu bergetar menahan sasaran.
      const end = t0 + 620;
      st.act(t0 + 250, 1400, (g, p, ms) => {
        const k = ease.out(clamp(ms / 340));
        const x = lerp(hand.x, to.x, k), y = lerp(hand.y, to.y, k);
        const sag = Math.sin(ms / 60) * S * 0.5 * Math.exp(-ms / 420);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = gone(p);
        g.lineCap = 'round';
        for (const [w, col, off] of [[S * 0.15, '#8a1a58', 0], [S * 0.09, GUM, 0], [S * 0.025, '#ffd0ec', -2]] as const) {
          g.strokeStyle = col;
          g.lineWidth = w;
          g.beginPath();
          g.moveTo(hand.x, hand.y + off);
          g.quadraticCurveTo((hand.x + x) / 2 - Math.sin(ang) * sag, (hand.y + y) / 2 + Math.cos(ang) * sag + off, x, y + off);
          g.stroke();
        }
        g.fillStyle = GUM;
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU, r = S * (i ? 0.13 : 0.3) * clamp((ms - 320) / 120);
          if (r <= 0) continue;
          g.beginPath();
          g.arc(x + Math.cos(a) * S * 0.28, y + Math.sin(a) * S * 0.28, r, 0, TAU);
          g.fill();
        }
      });
      st.freeze(end, 130);
      st.act(end, 500, (g, ms) => burst(g, to.x, to.y, ms, { colors: [GUM, '#ffd0ec'], count: 18, speed: S, life: 450, seed: 23 }));
      shake(ctx, 7, end);
      return end;
    }
    // Texture Surprise: kartu palsu berputar, terbuka menjadi Joker, lalu menyambar.
    fan(t0, 650);
    const reveal = { x: to.x, y: to.y - S * 0.2, size: S };
    throwCard(st, t0 + 450, 300, hand, reveal, '♥');
    st.act(t0 + 750, 750, (g, p) => {
      const flip = Math.cos(clamp(p / 0.55) * Math.PI * 3);
      g.translate(reveal.x, reveal.y);
      const k = 1.3 + ease.back(clamp(p * 2)) * 0.9;
      g.scale(k, k);
      g.globalAlpha = gone(p);
      card(g, 0, 0, 0, S, p > 0.55 ? '★' : '♥', p > 0.55 ? 1 : flip);
    });
    const end = t0 + 1250;
    dash(st, end - 160, from, to, GUM, 0.45);
    st.freeze(end, 170);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      throwCard(st, end + i * 18, 420, to, polar(to, a, S * 2.4), ['♥', '♠', '♦', '♣'][i % 4]!);
    }
    cut(st, end, to, ang + 1, S * 3, '#ffe0f4', 0.26);
    hit(st, end, to, GUM, '#ffe0f4', 1.4, 0);
    for (const v of others) hit(st, end + 120, v, GUM, '#ffe0f4', 0.8, 0);
    flash(ctx, '#ffb8e0', end, 0.45);
    shake(ctx, 12, end);
    return end;
  },
};

// ----- Shinobu -----
const VENOM = '#b06bff';

/** Kupu-kupu dengan sayap mengepak. */
function butterfly(g: G, x: number, y: number, r: number, flap: number, alpha: number, color = VENOM) {
  if (r <= 1 || alpha <= 0.02) return;
  g.save();
  g.translate(x, y);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = alpha;
  const w = 0.35 + Math.abs(Math.sin(flap)) * 0.65;
  for (const m of [-1, 1]) {
    poly(g, [0, 0, m * r * w, -r * 0.9, m * r * 1.15 * w, -r * 0.2, m * r * 0.35 * w, r * 0.05], color, '#2a0a4a', 1);
    poly(g, [0, 0, m * r * 0.75 * w, r * 0.25, m * r * 0.45 * w, r * 0.85, 0, r * 0.25], '#e8c8ff', '#2a0a4a', 1);
  }
  g.fillStyle = '#1a0a24';
  g.fillRect(-r * 0.07, -r * 0.4, r * 0.14, r * 0.85);
  g.restore();
}

const flutter = (st: Stage, at: number, dur: number, c: Point, count = 8, spread = 1.6) =>
  st.act(at, dur, (g, p, ms) => {
    const rand = rng(83);
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU + ms / 700, d = c.size * (0.3 + rand() * spread) * ease.out(clamp(p * 1.6));
      butterfly(g, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.75 - p * c.size * 0.6, c.size * (0.2 + rand() * 0.14), ms / 55 + i * 2, ease.pulse(p, 0.15, 0.7));
    }
  });

/** Tusukan jarum pedang dari arah `a`, disertai cipratan racun. */
function sting(st: Stage, at: number, to: Point, a: number) {
  const S = to.size;
  const from = polar(to, a + Math.PI, S * 1.8), past = polar(to, a, S * 0.35);
  dash(st, at - 80, from, past, '#e0c0ff', 0.16, 300);
  st.act(at, 320, (g, p) => {
    g.globalAlpha = gone(p);
    weapon(g, past.x, past.y, a, S * 1.3, '#f0e8ff', '#5a2a8a', true);
  });
  st.act(at, 600, (g, ms) => burst(g, past.x, past.y, ms, { colors: [VENOM, '#7dff9a'], count: 14, speed: S, life: 520, seed: 29, gravity: 90 }));
}

const shinobu: HeroFx = {
  attack(ctx, tier) {
    const s = scene(ctx);
    if (!s) return ctx.start + 200;
    const { st, from, to, ang, others, t0, S } = s;
    veil(st, t0, 1800, '#12042a', 0.5);
    flutter(st, t0, 1300, from, 7, 1.1);
    title(st, t0 + 60, ['POISON STING', 'BUTTERFLY DANCE', 'CENTIPEDE STING'][tier]!, from.x, from.y + S * 0.9, S, '#e0c0ff', 0.3);
    if (tier === 0) {
      const end = t0 + 520;
      sting(st, end, to, ang);
      st.freeze(end, 110);
      st.act(end + 100, 900, (g, p) => glow(g, to.x, to.y, S * (0.7 + 0.4 * p), VENOM, ease.pulse(p, 0.2, 0.5)));
      hit(st, end, to, VENOM, '#f0e0ff', 0.9, 0);
      shake(ctx, 6, end);
      return end;
    }
    if (tier === 1) {
      const end = t0 + 640;
      flutter(st, t0 + 250, 1300, to, 16, 1.8);
      for (let i = 0; i < 3; i++) sting(st, end - 160 + i * 80, to, ang + (i - 1) * 1.9);
      st.freeze(end, 130);
      hit(st, end, to, VENOM, '#f0e0ff', 1.2, 90);
      dash(st, end + 250, to, from, '#e0c0ff', 0.25);
      shake(ctx, 9, end);
      return end;
    }
    // Sengatan Kelabang: lintasan meliuk seperti kelabang menyambar dua sasaran.
    const stops = [to, ...others].slice(0, 2);
    const end = t0 + 900;
    stops.forEach((v, n) => {
      const start = t0 + 350 + n * 200;
      const len = Math.hypot(v.x - from.x, v.y - from.y) || 1;
      const nx = -(v.y - from.y) / len, ny = (v.x - from.x) / len;
      st.act(start, 900, (g, p, ms) => {
        const reach = ease.in(clamp(p / 0.55));
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = gone(p);
        for (let i = 0; i <= 26; i++) {
          const k = (i / 26) * reach;
          const off = Math.sin(k * 16 - ms / 60) * S * 0.45 * Math.sin(Math.PI * k);
          const x = lerp(from.x, v.x, k) + nx * off, y = lerp(from.y, v.y, k) + ny * off;
          g.strokeStyle = '#e0c0ff';
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(x - nx * S * 0.2, y - ny * S * 0.2);
          g.lineTo(x + nx * S * 0.2, y + ny * S * 0.2);
          g.stroke();
          g.fillStyle = i % 2 ? '#7a2ac0' : '#3a1060';
          g.beginPath();
          g.arc(x, y, S * 0.085, 0, TAU);
          g.fill();
        }
      });
      sting(st, start + 500, v, Math.atan2(v.y - from.y, v.x - from.x));
      hit(st, start + 500, v, VENOM, '#f0e0ff', 1.2, 0);
      starburst(st, start + 500, v, S * 1.2, '#7dff9a');
    });
    flutter(st, end, 900, to, 14);
    st.freeze(end - 50, 140);
    flash(ctx, '#d8b8ff', end - 50, 0.4);
    shake(ctx, 11, end - 50);
    return end - 50;
  },
};

export const knights = { levi, killua, zoro, mikasa, minato, sanji, yoruichi, toji, hisoka, shinobu };
