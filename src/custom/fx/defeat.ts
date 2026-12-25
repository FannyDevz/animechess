// Efek kalah per karakter: cara potretnya lenyap, ditambah butiran bermotif khas dan pijar di lantai.
// Benteng, Ratu, dan Raja memakai tema butiran yang sama dengan lapisan detail jurusnya.
import { clamp, ease, flames, glow, rgba, rng, shockRing, smokeCloud, SLOW, type Stage } from './canvas';
import { scorch, shed, THEMES, type Shape, type Theme } from './detail';
import { put, type FxContext, type Point } from './kit';
import type { Piece } from '../engine';

type Style =
  | 'poof' // lenyap dalam kepulan
  | 'shatter' // pecah berkeping
  | 'slice' // terbelah dua
  | 'burn' // hangus jadi abu
  | 'soul' // arwah melayang naik
  | 'sink' // ditelan bayangan di lantai
  | 'vortex' // tersedot berputar
  | 'freeze' // membeku lalu runtuh
  | 'topple' // roboh dan jatuh
  | 'launch' // terpental ke langit
  | 'glitch'; // bergetar lalu terhapus

/** [cara lenyap, butiran, warna utama, warna terang, butiran jatuh?]; tanpa butiran = pakai tema jurusnya. */
type Death = [Style, Shape?, string?, string?, boolean?];

export const DEATHS: Record<string, Death> = {
  // Pion
  naruto: ['poof', 'leaf', '#ff9a2a', '#fff0d0'], tanjiro: ['slice', 'petal', '#3ac0ff', '#ff6a3a', true], deku: ['launch', 'bolt', '#40e890', '#e0fff0'],
  anya: ['poof', 'star', '#ff9ac8', '#ffe066'], gon: ['launch', 'glint', '#8ae040', '#fff8c0'], yuji: ['shatter', 'ember', '#2a1a3a', '#ff4a6a'],
  ichigo: ['soul', 'slash', '#1a1020', '#ff7a2a'], asta: ['sink', 'feather', '#1a1018', '#c02030', true], denji: ['slice', 'drop', '#c01020', '#ff8a2a', true],
  natsu: ['burn', 'ember', '#ff6a1a', '#ffe066'], armin: ['burn', 'smoke', '#e8d8b0', '#fff8e8'], zenitsu: ['glitch', 'bolt', '#ffd820', '#ffffff'],
  lee: ['topple', 'leaf', '#4ac050', '#d0ffb0', true], gohan: ['launch', 'star', '#ffd23a', '#ffffff'], kirito: ['shatter', 'tile', '#8ae8ff', '#ffffff'],
  nezuko: ['soul', 'petal', '#ff8ab0', '#ffe0ec', true], sakura: ['soul', 'petal', '#ffa0c0', '#ffffff', true], rem: ['freeze', 'shard', '#8ab8ff', '#ffffff', true],
  yor: ['slice', 'petal', '#b0102a', '#ff8a9a', true], hinata: ['soul', 'bubble', '#c0b0ff', '#ffffff'], megumi: ['sink', 'smoke', '#141024', '#4a3a80'],
  usopp: ['topple', 'leaf', '#70b040', '#e8d880', true], inosuke: ['topple', 'slash', '#8aa0b0', '#ffffff'], bakugo: ['shatter', 'ember', '#ff8a1a', '#fff0a0'],
  todoroki: ['freeze', 'shard', '#a0e8ff', '#ff6a3a', true], chopper: ['poof', 'petal', '#ffb0c8', '#ffffff', true], mob: ['vortex', 'glint', '#b080ff', '#e8fffc'],
  yuno: ['soul', 'feather', '#70e0a0', '#ffffff', true], mash: ['launch', 'shard', '#d8b080', '#fff0d0'], kaneki: ['shatter', 'butterfly', '#d01830', '#f0f0f0'],
  // Kuda
  levi: ['slice', 'slash', '#b8d0e0', '#ffffff'], killua: ['glitch', 'bolt', '#70c0ff', '#ffffff'], zoro: ['slice', 'slash', '#30c060', '#e0ffe8'],
  mikasa: ['topple', 'feather', '#a01828', '#e8e0d8', true], minato: ['glitch', 'streak', '#ffd820', '#ffffff'], sanji: ['burn', 'ember', '#ff8a1a', '#ffd080'],
  yoruichi: ['poof', 'bolt', '#b070ff', '#f0e0ff'], toji: ['sink', 'slash', '#40485a', '#d0d8e8'], hisoka: ['poof', 'card', '#ffffff', '#ff3a8a', true],
  shinobu: ['soul', 'butterfly', '#b080ff', '#a0ffe0'],
  // Gajah
  gojo: ['vortex', 'rune', '#a050ff', '#70d0ff'], frieren: ['soul', 'glint', '#c8e0ff', '#ffffff'], rukia: ['freeze', 'shard', '#d0f0ff', '#ffffff', true],
  megumin: ['burn', 'star', '#ff3a20', '#ffd060'], itachi: ['poof', 'feather', '#14101c', '#d02030', true], kakashi: ['vortex', 'bolt', '#9ad8ff', '#ffffff'],
  mustang: ['burn', 'ember', '#ff5a10', '#ffd060'], tatsumaki: ['launch', 'leaf', '#50e080', '#d0ffe0'], kurapika: ['shatter', 'tick', '#e0b020', '#ff3040'],
  robin: ['soul', 'petal', '#c060c0', '#ffc0e8', true],
  // Benteng
  saitama: ['launch'], goku: ['soul'], eren: ['burn'], vegeta: ['shatter'], allmight: ['poof'],
  whitebeard: ['topple'], kenpachi: ['slice'], escanor: ['burn'], reiner: ['shatter'], guy: ['burn'],
  // Ratu
  sasuke: ['glitch'], subaru: ['vortex'], luffy: ['launch'], sukuna: ['slice'], madara: ['burn'],
  meliodas: ['sink'], anos: ['shatter'], makima: ['topple'], erza: ['shatter'], gilgamesh: ['soul'],
  // Raja
  lelouch: ['soul'], edward: ['shatter'], yumeko: ['topple'], johan: ['sink'], light: ['topple'],
  aizen: ['soul'], dio: ['burn'], ainz: ['sink'], rimuru: ['vortex'], ayanokoji: ['glitch'],
};

export const themeOf = (hero: string): Theme | undefined => {
  const [, shape, main, light, falls] = DEATHS[hero] ?? [];
  return shape ? { shape, colors: [main!, light!], ground: main!, falls } : THEMES[hero];
};

const STILL = { transform: 'none', opacity: 1, filter: 'brightness(1)' };
const HIT = { transform: 'scale(1.08)', opacity: 1, filter: 'brightness(2.6)', offset: 0.15 };

/** Potongan potret untuk tiap cara lenyap: [bentuk potong, keyframe akhir] (bentuk '' = potret utuh). */
function parts(style: Style, S: number, color: string): [string, Keyframe[]][] {
  const to = (transform: string, filter = 'brightness(1)', opacity = 0): Keyframe => ({ transform, filter, opacity });
  const whole = (...frames: Keyframe[]): [string, Keyframe[]][] => [['', frames]];
  switch (style) {
    case 'poof': return whole(STILL, HIT, to('scale(1.5)', 'brightness(3) blur(6px)'));
    case 'burn': return whole(STILL, { ...STILL, filter: `sepia(1) saturate(6) drop-shadow(0 0 8px ${color})`, offset: 0.3 }, to(`translateY(${-S * 0.3}px) scale(.8, 1.1)`, 'brightness(0) blur(3px)'));
    case 'soul': return whole(STILL, HIT, to(`translateY(${-S * 1.1}px) scale(.85)`, `brightness(2) drop-shadow(0 0 10px ${color})`));
    case 'sink': return [['', [{ ...STILL, clipPath: 'inset(0 0 0 0)' }, { ...STILL, filter: 'brightness(.35)', clipPath: 'inset(0 0 0 0)', offset: 0.3 }, { ...to(`translateY(${S * 0.9}px)`, 'brightness(0)', 1), clipPath: 'inset(0 0 100% 0)' }]]];
    case 'vortex': return whole(STILL, HIT, to('rotate(720deg) scale(0)', `drop-shadow(0 0 8px ${color})`));
    case 'freeze': return whole(STILL, { ...STILL, filter: 'sepia(1) hue-rotate(160deg) saturate(3) brightness(1.4)', offset: 0.35 }, { ...STILL, filter: 'sepia(1) hue-rotate(160deg) saturate(3) brightness(1.4)', offset: 0.6 }, to(`translateY(${S * 0.35}px) scale(1.15, .3)`, 'sepia(1) hue-rotate(160deg) brightness(2)'));
    case 'topple': return whole(STILL, HIT, { transform: `translate(${S * 0.2}px, ${S * 0.05}px) rotate(80deg)`, opacity: 1, offset: 0.55 }, to(`translate(${S * 0.3}px, ${S * 0.55}px) rotate(95deg) scale(.8)`, 'grayscale(1)'));
    case 'launch': return whole(STILL, HIT, to(`translate(${S * 1.6}px, ${-S * 2.6}px) rotate(900deg) scale(.15)`, 'brightness(2)'));
    case 'glitch': return whole(STILL, ...[-1, 1, -1, 1].map((d, i) => ({ transform: `translateX(${d * S * 0.18}px) skewX(${d * 18}deg)`, opacity: 1, filter: `hue-rotate(${i * 90}deg) brightness(1.8)` })), to('scale(2, .02)', 'brightness(4)'));
    case 'slice': return [-1, 1].map((d) => [
      d < 0 ? 'polygon(0 0, 100% 0, 0 100%)' : 'polygon(100% 0, 100% 100%, 0 100%)',
      [STILL, { ...STILL, filter: 'brightness(3)', offset: 0.25 }, to(`translate(${d * S * 0.45}px, ${d * S * 0.45}px) rotate(${d * 14}deg)`, `drop-shadow(0 0 6px ${color})`)],
    ]);
    case 'shatter': {
      // Enam juring dari tengah potret, masing-masing terlempar ke arahnya sendiri.
      const rim = ['50% 0', '100% 0', '100% 60%', '75% 100%', '25% 100%', '0 60%', '0 0', '50% 0'];
      const shards = [[rim[0], rim[1]], [rim[1], rim[2]], [rim[2], rim[3]], [rim[3], rim[4]], [rim[4], rim[5]], [rim[5], rim[6], rim[7]]];
      return shards.map((points, i) => {
        const a = -Math.PI / 3 + (i * Math.PI) / 3;
        return [`polygon(50% 50%, ${points.join(', ')})`, [STILL, HIT, to(`translate(${Math.cos(a) * S * 0.9}px, ${Math.sin(a) * S * 0.9 + S * 0.2}px) rotate(${(i % 2 ? 1 : -1) * 110}deg) scale(.5)`)]];
      });
    }
  }
}

const TAU = Math.PI * 2;

/** Sentuhan tambahan sesuai cara lenyapnya: digambar di kanvas, di sekitar potret yang sedang hilang. */
function flourish(st: Stage, style: Style, at: number, c: Point, t: Theme) {
  const S = c.size;
  const [main, light] = t.colors;
  const draw = (start: number, dur: number, fn: (g: CanvasRenderingContext2D, p: number, ms: number) => void) =>
    st.act(at + start, dur, (g, p, ms) => {
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1 - ease.in(clamp((p - 0.6) / 0.4));
      g.lineCap = 'round';
      fn(g, p, ms);
    });
  const line = (g: CanvasRenderingContext2D, color: string, width: number, pts: number[]) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
    g.stroke();
  };
  switch (style) {
    case 'poof':
      draw(150, 800, (g, p) => smokeCloud(g, c.x, c.y, p, S * 0.9, 401, light));
      draw(150, 500, (g, p) => shockRing(g, c.x, c.y, p, S * 1.1, main, 6));
      break;
    case 'slice':
      // Kilat bekas tebasan miring, lalu dua riak.
      draw(140, 420, (g, p) => {
        const k = ease.out(clamp(p * 3)), x = c.x - S * 0.95, y = c.y + S * 0.95;
        line(g, main, S * 0.14 * (1 - p), [x, y, x + S * 1.9 * k, y - S * 1.9 * k]);
        line(g, '#ffffff', S * 0.05 * (1 - p), [x, y, x + S * 1.9 * k, y - S * 1.9 * k]);
      });
      draw(230, 500, (g, p) => shockRing(g, c.x, c.y, p, S, light, 5));
      break;
    case 'shatter':
      draw(150, 750, (g, p) => {
        const rand = rng(403);
        g.fillStyle = light;
        for (let i = 0; i < 18; i++) {
          const a = rand() * TAU, d = S * (0.3 + rand() * 1.3) * ease.out(p), r = S * (0.06 + rand() * 0.1) * (1 - p);
          const x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d + p * p * S * 0.7;
          g.beginPath();
          g.moveTo(x + Math.cos(a) * r * 2, y + Math.sin(a) * r * 2);
          g.lineTo(x + Math.cos(a + 2.2) * r, y + Math.sin(a + 2.2) * r);
          g.lineTo(x + Math.cos(a - 2.2) * r, y + Math.sin(a - 2.2) * r);
          g.fill();
        }
      });
      break;
    case 'burn':
      draw(150, 950, (g, p, ms) => flames(g, c.x, c.y + S * 0.45, ms, { colors: [main, main, light], width: S * 0.95, rise: S * 1.5 * ease.pulse(p, 0.2, 0.6), size: S * 0.12, count: 20, alpha: g.globalAlpha }));
      draw(600, 800, (g, p) => smokeCloud(g, c.x, c.y - S * 0.2, p, S * 0.6, 407, '#6a6058'));
      break;
    case 'soul':
      // Lingkaran cahaya di atas kepala dan arwah kecil yang berkelok naik.
      draw(150, 1100, (g, p, ms) => {
        const y = c.y - S * (0.7 + p * 1.1);
        g.strokeStyle = '#ffe27a';
        g.lineWidth = S * 0.07;
        g.beginPath();
        g.ellipse(c.x, y - S * 0.3, S * 0.34, S * 0.1, 0, 0, TAU);
        g.stroke();
        for (const m of [-1, 1]) {
          const pts: number[] = [];
          for (let i = 0; i <= 10; i++) pts.push(c.x + m * S * 0.55 + Math.sin(ms / 130 + i * 0.6 + m) * S * 0.16, y + S * 0.3 + i * S * 0.08);
          line(g, rgba(light, 0.8), S * 0.06, pts);
          glow(g, pts[0]!, pts[1]!, S * 0.22, main, g.globalAlpha);
        }
      });
      break;
    case 'sink':
      draw(100, 1000, (g, p, ms) => {
        const r = S * 0.8 * ease.pulse(p, 0.25, 0.7);
        for (const [k, color] of [[1.15, main], [0.9, '#05040a']] as const) {
          g.fillStyle = color;
          g.beginPath();
          for (let i = 0; i < 30; i++) {
            const a = (i / 30) * TAU, w = k * (1 + 0.14 * Math.sin(a * 5 + ms / 130));
            g.lineTo(c.x + Math.cos(a) * r * w, c.y + S * 0.42 + Math.sin(a) * r * w * 0.4);
          }
          g.fill();
        }
      });
      break;
    case 'vortex':
      draw(100, 950, (g, p, ms) => {
        for (let arm = 0; arm < 4; arm++) {
          const pts: number[] = [];
          for (let i = 0; i <= 14; i++) {
            const u = i / 14, a = (arm / 4) * TAU + u * 3.4 + ms / 110, r = S * 1.35 * u * (1 - p * 0.7);
            pts.push(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r);
          }
          line(g, arm % 2 ? light : main, S * 0.07, pts);
        }
      });
      break;
    case 'freeze':
      draw(200, 900, (g, p) => {
        const up = ease.back(clamp(p * 3));
        for (let i = -2; i <= 2; i++) {
          const x = c.x + i * S * 0.27, h = S * (1.05 - Math.abs(i) * 0.24) * up, y = c.y + S * 0.48;
          g.fillStyle = i % 2 ? '#bfe9ff' : '#e8faff';
          g.strokeStyle = '#3a8ad8';
          g.lineWidth = S * 0.03;
          g.beginPath();
          g.moveTo(x - S * 0.13, y);
          g.lineTo(x + i * S * 0.09, y - h);
          g.lineTo(x + S * 0.13, y);
          g.closePath();
          g.fill();
          g.stroke();
        }
      });
      break;
    case 'topple':
      draw(500, 750, (g, p) => smokeCloud(g, c.x + S * 0.3, c.y + S * 0.5, p, S * 0.9, 409, '#cabca8'));
      // Bintang pusing berputar di atas sebelum roboh.
      draw(150, 600, (g, _p, ms) => {
        g.fillStyle = '#ffe27a';
        for (let i = 0; i < 3; i++) {
          const a = ms / 110 + (i / 3) * TAU, x = c.x + Math.cos(a) * S * 0.5, y = c.y - S * 0.6 + Math.sin(a) * S * 0.14;
          g.beginPath();
          for (let n = 0; n < 10; n++) {
            const b = (n / 10) * TAU - Math.PI / 2, rr = n % 2 ? S * 0.06 : S * 0.15;
            g.lineTo(x + Math.cos(b) * rr, y + Math.sin(b) * rr);
          }
          g.fill();
        }
      });
      break;
    case 'launch':
      // Garis lintasan dan kelip di ujung langit.
      draw(150, 600, (g, p) => {
        for (let i = 0; i < 3; i++) {
          const off = (i - 1) * S * 0.18, k = ease.out(p);
          line(g, i === 1 ? '#ffffff' : light, S * 0.05 * (1 - p), [c.x + off, c.y, c.x + off + S * 1.6 * k, c.y - S * 2.6 * k]);
        }
      });
      draw(700, 500, (g, p) => {
        const x = c.x + S * 1.6, y = c.y - S * 2.6, r = S * 0.55 * Math.sin(Math.PI * p);
        line(g, '#ffffff', S * 0.07, [x - r, y, x + r, y]);
        line(g, '#ffffff', S * 0.07, [x, y - r, x, y + r]);
      });
      break;
    case 'glitch':
      draw(120, 750, (g, _p, ms) => {
        const rand = rng(419 + Math.floor(ms / 70));
        for (let i = 0; i < 12; i++) {
          g.fillStyle = [main, light, '#ffffff'][i % 3]!;
          g.fillRect(c.x + (rand() - 0.5) * S * 1.6, c.y + (rand() - 0.5) * S * 1.4, S * (0.15 + rand() * 0.55), S * (0.03 + rand() * 0.06));
        }
      });
      break;
  }
}

/** Animasi kalah khas `hero`, atau undefined kalau karakternya tidak punya. */
export function defeatOf(hero: string): ((ctx: FxContext, piece: Piece, at: Point, delay: number) => void) | undefined {
  const death = DEATHS[hero];
  const theme = themeOf(hero);
  if (!death || !theme) return;
  return (ctx, piece, at, delay) => {
    for (const [clip, frames] of parts(death[0], at.size, theme.colors[0])) {
      const el = put(ctx, 'ghost', at, 1, ctx.art(piece));
      if (clip) el.style.clipPath = clip;
      ctx.layer.prepend(el); // di bawah kanvas, supaya butiran menutupinya
      // fill both: potret tetap terlihat sampai pukulannya mendarat.
      el.animate(frames, { duration: 850 * SLOW, delay: delay * SLOW, easing: 'ease-in', fill: 'both' });
    }
    const st = ctx.stage();
    scorch(st, delay, at, theme.ground, 0);
    shed(st, delay + 130, at, theme, 14, 211);
    flourish(st, death[0], delay, at, theme);
  };
}
