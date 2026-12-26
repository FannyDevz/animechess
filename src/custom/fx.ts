// Animasi aksi di atas papan. Dibaca dari selisih state sebelum dan sesudah aksi, jadi cocok untuk jurus apa pun.
// Karakter yang punya animasi khas (fx/heroes.ts) memakai miliknya; yang belum memakai animasi umum.
import { freezeSkinOf, SKIN_COLOR } from './status';
import type { Action, Piece, State } from './engine';
import { bang, beamLine, burst, ease, fireball, flames, glow, shockRing, SLOW, Stage, fading, } from './fx/canvas';
import { HERO_FX } from './fx/heroes';
import { defeatOf, themeOf } from './fx/defeat';
import { ascend, detail, fine } from './fx/detail';
import { passiveFx } from './fx/passives';
import { oldSlot } from './rules/order';
import { sheetOf } from './rules/describe';
import { aura, motionOff, put, words, type FxContext, type Point } from './fx/kit';
import { playMove } from './move-sound';

export interface FxOptions {
  /** HTML potret bidak (untuk "hantu" bidak yang mati). */
  art: (piece: Piece) => string;
  /** 0, 1, 2 = Serangan 1–3; -1 = gerak biasa. */
  power: number;
  /** Jeda sebelum mulai (mis. menunggu cut-in). */
  delay?: number;
}

const TEAM_COLOR = { w: '#ffd84d', b: '#ff5fa2' } as const;
const STATUS_ICON = { shield: '🛡️', revive: '✨' } as const;

export function playFx(board: HTMLElement, before: State, after: State, action: Action, options: FxOptions) {
  if (action.kind === 'pass') return;
  const me = before.pieces.find((p) => p.square === action.from);
  if (!me) return;
  // Dibunyikan lebih dulu: suara tetap ada walau animasi dimatikan.
  playMove(after.pieces.length < before.pieces.length, (options.delay ?? 0) * SLOW);
  if (motionOff()) return;
  const { power, art } = options;
  const start = options.delay ?? 0;
  const color = TEAM_COLOR[me.color];
  const box = board.getBoundingClientRect();

  const layer = document.createElement('div');
  layer.className = 'fx';
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, { left: `${box.left + scrollX}px`, top: `${box.top + scrollY}px`, width: `${box.width}px`, height: `${box.height}px` });
  document.body.append(layer);
  setTimeout(() => layer.remove(), (start + 6500) * SLOW);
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
    target: action.kind === 'move' ? action.to : action.targets.find((t) => !t.startsWith('dead:')) ?? action.from,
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
  // Salinan Predator menyerang dengan jurus donornya, jadi efeknya juga efek donor.
  const caster = me.copied ?? { hero: me.hero, evolved: !!me.evolved };
  const hero = caster.hero ? HERO_FX[caster.hero] : undefined;
  let impact = start + 180;
  let custom = false;
  const slot = hero && power >= 0 ? oldSlot(caster.hero!, caster.evolved, power) : -1;
  if (hero?.attack && power >= 0) {
    const landed = hero.attack(ctx, slot, caster.evolved);
    if (landed !== null) {
      impact = landed;
      custom = true;
      detail(ctx, caster.hero!, power, impact);
      const theme = themeOf(caster.hero!);
      if (theme) fine(ctx, theme, power, impact);
      stage?.linger(impact);
    }
  } else if (hero?.move && power < 0 && action.kind === 'move') {
    custom = hero.move(ctx);
  }

  // Setiap jurus menuliskan namanya; yang tidak punya teriakan sendiri dapat tulisan ini.
  const label = caster.hero && power >= 0 ? sheetOf(caster.hero, caster.evolved)?.attacks[power]?.name.toUpperCase() : undefined;
  const origin = spot(action.from);
  if (label && origin && !stage?.named) {
    const st = ctx.stage(), S = origin.size;
    st.act(start + 60, 1100, (g, p) => {
      const size = Math.min(S * 0.34, st.w / (label.length * 0.7)), half = label.length * size * 0.34;
      bang(g, label, Math.min(st.w - half, Math.max(half, origin.x)), Math.max(size, origin.y - S * 0.8), p, { size, color: '#ffffff' });
    });
  }

  // 0. Yang baru dihasilkan jurus (tembok, panggilan) disembunyikan sampai efeknya selesai.
  const reveal = start + (custom ? (hero?.reveal ?? impact - start) : 0) * SLOW; // SLOW: ikut ?fxslow
  for (const piece of after.pieces) {
    const old = before.pieces.find((p) => p.id === piece.id);
    if (!old) {
      cell(piece.square)?.querySelector<HTMLElement>('.wall, .portrait, .piece')?.animate(
        [{ transform: 'translateY(45%) scale(1, 0)', opacity: 0 }, { transform: 'translateY(-8%) scale(1.06, 1.12)', opacity: 1, offset: 0.65 }, { transform: 'none', opacity: 1 }],
        { duration: 520, delay: reveal, easing: 'ease-out', fill: 'backwards' },
      );
      continue;
    }
    // Pindah pihak (Kontrak): warna lama bertahan sampai rantainya selesai mengikat, baru berganti.
    if (old.color !== piece.color && impact > 0) {
      const ghost = add('ghost', piece.square);
      if (ghost) {
        ghost.innerHTML = art(old);
        layer.prepend(ghost); // di bawah kanvas, supaya rantainya menutupi
        ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, delay: impact * SLOW, fill: 'both' });
      }
      cell(piece.square)?.querySelector<HTMLElement>('.portrait, .piece')?.animate(
        [{ opacity: 0, filter: 'brightness(3)', scale: '1.25' }, { opacity: 1, filter: 'brightness(1)', scale: '1' }],
        { duration: 320, delay: impact * SLOW, fill: 'backwards' },
      );
    }
    // Tampilan beku juga menunggu pukulannya mendarat.
    const target = cell(piece.square);
    const fresh = [piece.frozen && !old.frozen && 'frozen', piece.chained && !old.chained && 'chained', piece.illusion && !old.illusion && 'genjutsu', !!piece.burnLeft && !old.burnLeft && (piece.venom ? 'poisoned' : 'burning'), !!piece.counterLeft && !old.counterLeft && 'countering', !!piece.confused && !old.confused && 'confused', piece.shielded && !old.shielded && 'shielded', piece.color === after.timeStop && before.timeStop !== after.timeStop && 'timestop'].filter((c): c is string => !!c);
    if (!target || !fresh.length || impact <= 0) continue;
    target.classList.remove(...fresh);
    // Racun baru tampak sesudah efek sengatannya selesai, bukan saat mengenai.
    setTimeout(() => target.classList.add(...fresh.filter((c) => c !== 'poisoned')), impact * SLOW);
    if (fresh.includes('poisoned')) setTimeout(() => target.classList.add('poisoned'), (impact + 900) * SLOW);
  }

  // 1. Bidak yang berpindah (penyerang, terdorong, tertarik, mengelak) meluncur dari petak lamanya.
  for (const old of before.pieces) {
    const piece = now.get(old.id);
    if (!piece || piece.square === old.square || (piece.revived && !old.revived)) continue;
    const from = spot(old.square);
    const to = spot(piece.square);
    const target = cell(piece.square);
    const portrait = target?.querySelector<HTMLElement>('.portrait, .piece'); // .piece: bidak uji katalog
    if (!from || !to || !target || !portrait) continue;
    target.style.zIndex = '3';
    const mover = piece.id === me.id;
    // Penyerang tiba saat pukulan mendarat; yang terdorong bergerak sesudahnya.
    const after = !custom ? undefined : typeof hero?.moveAt === 'function' ? hero.moveAt(slot, caster.evolved) : hero?.moveAt; // menunggu seluruh efek selesai
    const slide = custom ? hero?.slide?.(slot, caster.evolved) : undefined;
    const knocked = custom && !mover && !!hero?.knockback?.(slot, caster.evolved);
    const arrive = knocked ? impact : after !== undefined ? start + after * SLOW : mover ? Math.max(start, impact - 240) : impact;
    const leap = custom && mover ? hero?.leap?.(slot, caster.evolved) : undefined;
    if (leap?.dash) {
      // Lari ke depan sasaran, diam selama `bind`, naik, lalu jatuh tepat di petak tujuan.
      const total = leap.dash + (leap.bind ?? 0) + leap.up + leap.down;
      const d = Math.hypot(to.x - from.x, to.y - from.y) || 1;
      const hold = `translate(${((from.x - to.x) / d) * to.size * 0.45}px, ${((from.y - to.y) / d) * to.size * 0.45}px)`;
      portrait.animate(
        [
          { transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)`, easing: 'cubic-bezier(.4,0,.8,.6)' },
          { transform: hold, offset: leap.dash / total },
          { transform: hold, offset: (leap.dash + (leap.bind ?? 0)) / total, easing: 'cubic-bezier(.2,.8,.4,1)' },
          { transform: `${hold} translateY(${-leap.lift * to.size}px) scale(1.25)`, offset: (total - leap.down) / total, easing: 'cubic-bezier(.6,0,1,.6)' },
          { transform: 'translate(0, 0)' },
        ],
        { duration: total, delay: start + leap.at * SLOW, fill: 'backwards' },
      ).finished.then(() => (target.style.zIndex = ''), () => {});
      continue;
    }
    if (leap) {
      const lift = Math.max(from.size * 0.5, (from.y + to.y) / 2 - leap.lift * from.size) - to.y;
      portrait.animate(
        [
          { transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(1)`, easing: 'cubic-bezier(.5,1,.89,1)' },
          { transform: `translate(${(from.x - to.x) / 2}px, ${lift}px) scale(1.4)`, offset: leap.up / (leap.up + leap.down), easing: 'cubic-bezier(.11,0,.5,0)' },
          { transform: 'translate(0, 0) scale(1)' },
        ],
        { duration: leap.up + leap.down, delay: start + leap.at * SLOW, fill: 'backwards' },
      ).finished.then(() => (target.style.zIndex = ''), () => {});
      continue;
    }
    portrait.animate(
      [
        { transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${mover && power >= 0 ? 1.15 : 1})` },
        { transform: 'translate(0, 0) scale(1)' },
      ],
      { duration: knocked ? 320 : slide ?? (mover ? 260 : 320), delay: arrive, easing: slide ? 'cubic-bezier(.25,.46,.45,.94)' : 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' },
    ).finished.then(() => (target.style.zIndex = ''), () => {});
  }

  // 2. Animasi umum untuk serangan jarak jauh: sinar ke tiap target dan gelombang di pusatnya.
  if (!custom && (action.kind === 'attack' || action.kind === 'skill')) {
    const a = spot(action.from);
    for (const square of action.targets) {
      const b = square === action.from ? null : spot(square);
      if (!a || !b) continue;
      const st = ctx.stage();
      const width = a.size * (power >= 2 ? 0.34 : 0.2);
      st.act(start, 520, (g, p, ms) => {
        const fade = 1 - ease.in(p);
        beamLine(g, a.x, a.y, b.x, b.y, ease.out(Math.min(1, p * 3)), ms, { layers: [color, color, '#ffffff'], width: width * fade + 1, fade });
        glow(g, a.x, a.y, a.size * 0.6 * fade, color, fade);
      });
    }
    const center = spot(action.targets[0]) ?? a;
    if (center) ctx.stage().act(start + 140, 640, (g, p) => shockRing(g, center.x, center.y, p, center.size * (power >= 2 ? 1.6 : 0.9), color, 5));
  }

  // 3. Bidak yang mati: animasi kalah khas karakternya, atau potret membesar dan memudar.
  let deaths = 0;
  for (const old of before.pieces) {
    if (!died(old)) continue;
    const piece = now.get(old.id);
    deaths++;
    const delay = impact + deaths * 60;
    const at = spot(old.square);
    // Korban yang potretnya sudah dianimasikan jurus penyerang tidak diberi animasi kalah lagi.
    const taken = custom && old.square === ctx.target && !!hero?.takes?.(slot, caster.evolved);
    const own = old.hero ? HERO_FX[old.hero]?.defeated ?? defeatOf(old.hero) : undefined;
    if (own && at && !taken) own(ctx, old, at, delay);
    else {
      const ghost = taken ? null : add('ghost', old.square);
      if (ghost) {
        ghost.innerHTML = art(old); // potret dari gambar roster sendiri
        layer.prepend(ghost); // di bawah kanvas, supaya tidak menutupi efek jurus
        ghost.animate(
          [{ transform: 'scale(1) rotate(0)', opacity: 1, filter: 'brightness(1)' }, { transform: 'scale(1.1) rotate(-6deg)', opacity: 1, filter: 'brightness(3)', offset: 0.25 }, { transform: 'scale(.4) rotate(18deg)', opacity: 0 }],
          { duration: 520, delay, easing: 'ease-in', fill: 'both' },
        );
      }
      if (!custom) {
        if (at) {
          const st = ctx.stage();
          const size = at.size * (power >= 2 ? 1.1 : 0.8);
          st.act(delay, 520, (g, p) => fireball(g, at.x, at.y, p, size * 0.7, color));
          st.act(delay, 700, fading((g, ms) => burst(g, at.x, at.y, ms, { colors: [color, '#ffffff'], count: 18, speed: size * 1.3, life: 650 })));
        }
      }
    }
    if (piece) icon(piece.square, 'revive', delay + 300);
  }

  // Return by Death: aksi pembunuhnya baru saja dilarang dan pasif korbannya tercatat.
  const rewound = (after.banned?.length ?? 0) > (before.banned?.length ?? 0);
  for (const old of before.pieces) {
    const piece = now.get(old.id);
    const own = old.hero && old.color !== me.color ? HERO_FX[old.hero]?.survived : undefined;
    const at = spot(old.square);
    if (own && piece && at && !died(old) && rewound && after.procs?.some((p) => p.square === old.square && p.hero === old.hero)) own(ctx, piece, at, impact + 100);
  }

  // Pasif yang bekerja: adegan khas pemiliknya, sekali per bidak. Return by Death sudah digambar di atas.
  const shown = new Set<string>();
  for (const { square, hero: owner } of after.procs ?? []) {
    if (shown.has(square) || (rewound && HERO_FX[owner]?.survived)) continue;
    shown.add(square);
    passiveFx(ctx, owner, square, impact + 80);
  }

  // Full Counter: kubah berkilat di pemiliknya, lalu kilatan balik menghantam penyerang.
  for (const old of before.pieces) {
    if (!old.counterLeft || old.color === me.color || !now.has(old.id)) continue;
    const at = spot(old.square);
    const back = spot(action.from);
    if (!at || !back || !(died(me) || ctx.target === old.square)) continue;
    const st = ctx.stage();
    st.act(impact, 520, (g, p) => {
      shockRing(g, at.x, at.y, p, at.size * 1.4, '#3dffa0', 7);
      glow(g, at.x, at.y, at.size * (1 - p * 0.5), '#eafff4', 1 - p);
    });
    st.act(impact + 120, 420, (g, p, ms) => {
      const fade = 1 - ease.in(p);
      beamLine(g, at.x, at.y, back.x, back.y, ease.out(Math.min(1, p * 3)), ms, { layers: ['#14c46c', '#3dffa0', '#ffffff'], width: at.size * 0.4 * fade + 1, fade });
    });
    st.act(impact + 260, 600, fading((g, ms) => burst(g, back.x, back.y, ms, { colors: ['#3dffa0', '#ffffff'], count: 24, speed: at.size * 1.3, life: 550, seed: 79 })));
    st.act(impact + 100, 900, (g, p) => bang(g, 'COUNTER!', at.x, at.y - at.size * 0.8, p, { size: at.size * 0.34, color: '#3dffa0' }));
  }

  // 4. Status baru.
  for (const piece of after.pieces) {
    const old = before.pieces.find((p) => p.id === piece.id);
    if (!old) continue;
    if (piece.frozen && !old.frozen && !piece.chained && !piece.illusion) freezeOver(piece.square, impact, SKIN_COLOR[freezeSkinOf(piece)]);
    // Tanda terkunci baru muncul saat jurusnya mendarat.
    if (piece.frozen && !old.frozen) cell(piece.square)?.querySelector('.st-ice, .st-bind, .st-genjutsu')?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: impact * SLOW, fill: 'backwards' });
    // Judgment Chain: rantai penanda (dan potret abu-abunya) baru muncul setelah hati terbelit selesai.
    if (piece.sealed && !old.sealed) {
      const target = cell(piece.square);
      const wait = { duration: (impact + 1300) * SLOW, fill: 'backwards' as const };
      target?.querySelector('.st-sealed')?.animate([{ opacity: 0 }, { opacity: 0 }], wait);
      target?.querySelector('.portrait, .piece')?.animate([{ filter: 'none' }, { filter: 'none' }], wait);
    }
    if (piece.illusion && !old.illusion) entrance(piece.square, impact);
    if (piece.burnLeft && !old.burnLeft) ignite(piece.square, impact, !!piece.blackFire, !!piece.venom);
    if (piece.shielded && !old.shielded) icon(piece.square, 'shield', impact + 120);
    // Evolusi: animasi khas wujud baru, atau aura emas.
    if (piece.evolved && !old.evolved) {
      const at = spot(piece.square);
      const own = piece.hero ? HERO_FX[piece.hero]?.evolve : undefined;
      // Potret lama ditahan selama ancang-ancang, lalu diganti saat tertutup kilatan.
      const face = cell(piece.square)?.querySelector<HTMLElement>('.portrait');
      if (at && face) {
        const swap = impact + 350 + 420;
        const evolvedArt = face.innerHTML;
        face.innerHTML = art(old);
        setTimeout(() => (face.innerHTML = evolvedArt), swap * SLOW);
      }
      const theme = piece.hero ? themeOf(piece.hero) : undefined;
      if (at && theme) ascend(ctx, theme, at, impact + 350);
      if (at && own) own(ctx, piece, at, impact + 350);
      else if (at) {
        aura(ctx, at, { colors: ['#ffe066', '#fff3b0', '#ffb703'], delay: impact + 350 });
        words(ctx, at, 'EVOLVE!', { color: '#ffd84d', delay: impact + 450 });
      }
      // Kilatan penutup: digambar paling akhir supaya berada di atas animasi evolusinya.
      if (at) ctx.stage().act(impact + 350 + 420 - 260, 620, (g, p) => {
        const r = at.size * 0.85;
        const light = g.createRadialGradient(at.x, at.y, 0, at.x, at.y, r);
        light.addColorStop(0, '#ffffff');
        light.addColorStop(0.65, '#ffffff');
        light.addColorStop(1, 'rgba(255,240,190,0)');
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = Math.min(1, Math.sin(Math.PI * p) * 1.8);
        g.fillStyle = light;
        g.beginPath();
        g.arc(at.x, at.y, r, 0, Math.PI * 2);
        g.fill();
      });
    }
  }

  // 5. Animasi umum: serangan besar atau banyak korban membuat papan bergetar.
  if (!custom && (power >= 2 || deaths >= 3)) {
    board.animate(
      [0, -7, 6, -4, 3, 0].map((x, i) => ({ transform: `translate(${x}px, ${i % 2 ? 3 : -2}px)` })),
      { duration: 380, delay: start + 160, easing: 'linear' },
    );
  }

  /** Tanda terkunci: serpihan tersedot masuk, lalu pecah, berwarna sesuai jurusnya. */
  function freezeOver(square: string, delay: number, color: string) {
    const at = spot(square);
    if (!at) return;
    const st = ctx.stage();
    st.act(delay, 420, (g, p) => shockRing(g, at.x, at.y, 1 - p, at.size * 1.3, color, 5));
    st.act(delay, 500, (g, p) => glow(g, at.x, at.y, at.size * 0.9, color, ease.out(1 - p)));
    st.act(delay + 80, 750, fading((g, ms) => burst(g, at.x, at.y, ms, { colors: ['#ffffff', color], count: 22, speed: at.size * 1.1, life: 650, seed: 71 })));
  }

  /** Genjutsu: pandangan menggelap, pusaran merah menyempit ke korban. */
  function entrance(square: string, delay: number) {
    const at = spot(square);
    if (!at) return;
    const st = ctx.stage();
    st.act(delay, 700, (g, p) => glow(g, at.x, at.y, at.size * (1.6 - p), '#e0142c', 0.8 * (1 - p)));
    st.act(delay, 600, (g, p) => shockRing(g, at.x, at.y, 1 - p, at.size * 1.5, '#e0142c', 4));
    st.act(delay + 150, 800, fading((g, ms) => burst(g, at.x, at.y, ms, { colors: ['#14020a', '#e0142c'], count: 20, speed: at.size * 0.9, life: 700, seed: 41 })));
  }

  /** Api menyambar petak; hitam untuk Amaterasu. */
  function ignite(square: string, delay: number, black: boolean, venom: boolean) {
    const at = spot(square);
    if (!at) return;
    const st = ctx.stage();
    const colors = venom ? ['#7dff9a', '#9a4ae0'] : black ? ['#05010a', '#3a0a2e'] : ['#ff5a1a', '#ffc13a'];
    st.act(delay, 800, (g, p, ms) => {
      if (black || venom) {
        // Asap hitam, atau gelembung racun.
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = venom ? '#7dff9a' : '#05010a';
        for (let i = 0; i < 16; i++) {
          const q = (ms / 500 + i / 16) % 1;
          g.globalAlpha = (1 - q) * (1 - p);
          g.beginPath();
          g.arc(at.x + Math.sin(i * 7.3) * at.size * 0.4, at.y + at.size * (0.35 - q * 1.1), at.size * 0.16 * (1 - q), 0, Math.PI * 2);
          g.fill();
        }
        glow(g, at.x, at.y, at.size, '#b0145a', 0.5 * (1 - p));
      } else flames(g, at.x, at.y + at.size * 0.3, ms, { colors, width: at.size * 0.8, rise: at.size * 1.3, size: at.size * 0.16, count: 30, alpha: 1 - p });
    });
    st.act(delay, 700, fading((g, ms) => burst(g, at.x, at.y, ms, { colors: black ? ['#d0246e', '#7b2cff'] : colors, count: 18, speed: at.size, life: 600, seed: 73 })));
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
