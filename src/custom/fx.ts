// Animasi aksi di atas papan. Dibaca dari selisih state sebelum dan sesudah aksi, jadi cocok untuk jurus apa pun.
// Karakter yang punya animasi khas (fx/heroes.ts) memakai miliknya; yang belum memakai animasi umum.
import type { Action, Piece, State } from './engine';
import { SLOW, Stage } from './fx/canvas';
import { HERO_FX } from './fx/heroes';
import { aura, motionOff, put, words, type FxContext, type Point } from './fx/kit';

export interface FxOptions {
  /** HTML potret bidak (untuk "hantu" bidak yang mati). */
  art: (piece: Piece) => string;
  /** 0, 1, 2 = Serangan 1–3; -1 = gerak biasa. */
  power: number;
  /** Jeda sebelum mulai (mis. menunggu cut-in). */
  delay?: number;
}

const TEAM_COLOR = { w: '#ffd84d', b: '#ff5fa2' } as const;
const STATUS_ICON = { ice: '❄️', fire: '🔥', shield: '🛡️', revive: '✨' } as const;

export function playFx(board: HTMLElement, before: State, after: State, action: Action, options: FxOptions) {
  if (motionOff() || action.kind === 'pass') return;
  const me = before.pieces.find((p) => p.square === action.from);
  if (!me) return;
  const { power, art } = options;
  const start = options.delay ?? 0;
  const color = TEAM_COLOR[me.color];
  const box = board.getBoundingClientRect();

  const layer = document.createElement('div');
  layer.className = 'fx';
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, { left: `${box.left + scrollX}px`, top: `${box.top + scrollY}px`, width: `${box.width}px`, height: `${box.height}px` });
  document.body.append(layer);
  setTimeout(() => layer.remove(), (start + 3200) * SLOW);
  let stage: Stage | undefined;

  const cell = (square: string) => board.querySelector<HTMLElement>(`[data-square="${square}"]`);
  const spot = (square: string): Point | null => {
    const r = cell(square)?.getBoundingClientRect();
    return r ? { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, size: r.width } : null;
  };
  const now = new Map(after.pieces.map((p) => [p.id, p]));
  const died = (old: Piece) => {
    const p = now.get(old.id);
    return !p || (!!p.revived && !old.revived);
  };
  const ctx: FxContext = {
    layer, board, before, after, action, me, meAfter: now.get(me.id), power, start,
    target: action.kind === 'move' ? action.to : action.targets[0],
    victims: before.pieces.filter((p) => p.color !== me.color && died(p)),
    shoved: before.pieces
      .filter((p) => p.id !== me.id && !died(p) && now.get(p.id)!.square !== p.square)
      .map((p): [Piece, string] => [p, now.get(p.id)!.square]),
    spot,
    art,
    stage: () => (stage ??= new Stage(layer, box.width, box.height, start)),
  };
  const add = (className: string, square: string, scale = 1) => {
    const at = spot(square);
    if (!at) return null;
    const el = put(ctx, className, at, scale);
    el.style.setProperty('--fx', color);
    return el;
  };

  // Animasi khas karakter penyerang, kalau ada. Ia mengembalikan saat pukulan mendarat (ms).
  const hero = me.hero ? HERO_FX[me.hero] : undefined;
  let impact = start + 180;
  let custom = false;
  if (hero?.attack && power >= 0) {
    impact = hero.attack(ctx, power, !!me.evolved);
    custom = true;
  } else if (hero?.move && power < 0 && action.kind === 'move') {
    custom = hero.move(ctx);
  }

  // 1. Bidak yang berpindah (penyerang, terdorong, tertarik, mengelak) meluncur dari petak lamanya.
  for (const old of before.pieces) {
    const piece = now.get(old.id);
    if (!piece || piece.square === old.square || (piece.revived && !old.revived)) continue;
    const from = spot(old.square);
    const to = spot(piece.square);
    const target = cell(piece.square);
    const portrait = target?.querySelector<HTMLElement>('.portrait');
    if (!from || !to || !target || !portrait) continue;
    target.style.zIndex = '3';
    const mover = piece.id === me.id;
    // Penyerang tiba saat pukulan mendarat; yang terdorong bergerak sesudahnya.
    const arrive = mover ? Math.max(start, impact - 240) : impact;
    portrait.animate(
      [
        { transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${mover && power >= 0 ? 1.15 : 1})` },
        { transform: 'translate(0, 0) scale(1)' },
      ],
      { duration: mover ? 260 : 320, delay: arrive, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' },
    ).finished.then(() => (target.style.zIndex = ''), () => {});
  }

  // 2. Animasi umum untuk serangan jarak jauh: sinar ke tiap target dan gelombang di pusatnya.
  if (!custom && (action.kind === 'attack' || action.kind === 'skill')) {
    for (const square of action.targets) {
      if (square === action.from) continue;
      const a = spot(action.from);
      const b = spot(square);
      if (!a || !b) continue;
      const beam = document.createElement('div');
      beam.className = 'fx-beam';
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const thick = a.size * (power >= 2 ? 0.3 : 0.16);
      Object.assign(beam.style, {
        left: `${a.x}px`, top: `${a.y - thick / 2}px`, width: `${length}px`, height: `${thick}px`,
        transform: `rotate(${Math.atan2(b.y - a.y, b.x - a.x)}rad)`,
      });
      beam.style.setProperty('--fx', color);
      layer.append(beam);
      beam.animate(
        [{ clipPath: 'inset(0 100% 0 0)', opacity: 1 }, { clipPath: 'inset(0 0 0 0)', opacity: 1, offset: 0.35 }, { clipPath: 'inset(0 0 0 0)', opacity: 0 }],
        { duration: 520, delay: start, easing: 'ease-out', fill: 'both' },
      );
    }
    const ring = add('ring', action.targets[0], power >= 2 ? 3 : 1.6);
    ring?.animate([{ transform: 'scale(.2)', opacity: 0.9 }, { transform: 'scale(1)', opacity: 0 }], { duration: 560, delay: start + 120, easing: 'ease-out', fill: 'both' });
  }

  // 3. Bidak yang mati: animasi kalah khas karakternya, atau potret membesar dan memudar.
  let deaths = 0;
  for (const old of before.pieces) {
    if (!died(old)) continue;
    const piece = now.get(old.id);
    deaths++;
    const delay = impact + deaths * 60;
    const at = spot(old.square);
    const own = old.hero ? HERO_FX[old.hero]?.defeated : undefined;
    if (own && at) own(ctx, old, at, delay);
    else {
      const ghost = add('ghost', old.square);
      if (ghost) {
        ghost.innerHTML = art(old); // potret dari gambar roster sendiri
        ghost.animate(
          [{ transform: 'scale(1) rotate(0)', opacity: 1, filter: 'brightness(1)' }, { transform: 'scale(1.1) rotate(-6deg)', opacity: 1, filter: 'brightness(3)', offset: 0.25 }, { transform: 'scale(.4) rotate(18deg)', opacity: 0 }],
          { duration: 520, delay, easing: 'ease-in', fill: 'both' },
        );
      }
      if (!custom) {
        const flash = add('burst', old.square, power >= 2 ? 1.8 : 1.3);
        flash?.animate([{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }], { duration: 480, delay, easing: 'ease-out', fill: 'both' });
      }
    }
    if (piece) icon(piece.square, 'revive', delay + 300);
  }

  // 4. Status baru.
  for (const piece of after.pieces) {
    const old = before.pieces.find((p) => p.id === piece.id);
    if (!old) continue;
    if (piece.frozen && !old.frozen) icon(piece.square, 'ice', impact + 120);
    if (piece.burnLeft && !old.burnLeft) icon(piece.square, 'fire', impact + 120);
    if (piece.shielded && !old.shielded) icon(piece.square, 'shield', impact + 120);
    // Evolusi: animasi khas wujud baru, atau aura emas.
    if (piece.evolved && !old.evolved) {
      const at = spot(piece.square);
      const own = piece.hero ? HERO_FX[piece.hero]?.evolve : undefined;
      if (at && own) own(ctx, piece, at, impact + 350);
      else if (at) {
        aura(ctx, at, { colors: ['#ffe066', '#fff3b0', '#ffb703'], delay: impact + 350 });
        words(ctx, at, 'EVOLUSI!', { color: '#ffd84d', delay: impact + 450 });
      }
    }
  }

  // 5. Animasi umum: serangan besar atau banyak korban membuat papan bergetar.
  if (!custom && (power >= 2 || deaths >= 3)) {
    board.animate(
      [0, -7, 6, -4, 3, 0].map((x, i) => ({ transform: `translate(${x}px, ${i % 2 ? 3 : -2}px)` })),
      { duration: 380, delay: start + 160, easing: 'linear' },
    );
  }

  function icon(square: string, kind: keyof typeof STATUS_ICON, delay: number) {
    const el = add('icon', square, 0.6);
    if (!el) return;
    el.textContent = STATUS_ICON[kind];
    el.animate(
      [{ transform: 'translateY(30%) scale(.4)', opacity: 0 }, { transform: 'translateY(-10%) scale(1.2)', opacity: 1, offset: 0.3 }, { transform: 'translateY(-70%) scale(1)', opacity: 0 }],
      { duration: 900, delay, easing: 'ease-out', fill: 'both' },
    );
  }
}
