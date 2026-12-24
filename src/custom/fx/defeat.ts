// Efek kalah per karakter: cara potretnya lenyap, ditambah butiran bermotif khas dan pijar di lantai.
// Benteng, Ratu, dan Raja memakai tema butiran yang sama dengan lapisan detail jurusnya.
import { SLOW } from './canvas';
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

const themeOf = (hero: string): Theme | undefined => {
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
  };
}
