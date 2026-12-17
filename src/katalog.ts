// Katalog efek: papan uji untuk melihat dan mencoba serangan serta pasif setiap karakter roster.
import { addStatus } from './custom/status';
import { tr } from './i18n';
import { localizePage } from './i18n-dom';
import { mountTopbar } from './topbar';
import { applyTheme } from './theme';
import './style.css';
import { imageOf, portrait, WALL_SVG } from './custom/art';
import { cutIn, cutInMs } from './custom/cutin';
import { playFx } from './custom/fx';
import { RARITY_NAME, rarityOf, rarityTag, type Rarity } from './custom/rarity';
import { chooseDead, deadChoices } from './custom/donors';
import { playSkillSfx } from './custom/clips';
import { ROSTER, shownAs, type PieceType } from './custom/characters';
import { actionsFor, apply, attackerOf, formOf, kingRuleOf, newGame, nextAttack, pieceAt, type Action, type Color, type Piece, type State } from './custom/engine';
import { kingSheetOf, passiveName, sheetOf } from './custom/rules/describe';

type Kind = PieceType;
const KINDS: [Kind, string][] = [['p', tr('Pawns', 'Pion')], ['n', tr('Knights', 'Kuda')], ['b', tr('Bishops', 'Gajah')], ['r', tr('Rooks', 'Benteng')], ['q', tr('Queens', 'Ratu')], ['k', tr('Kings', 'Raja')]];
const GLYPHS: Record<PieceType, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const HOME = 'd4';

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const boardEl = byId('board');

let kind: Kind = 'p';
let hero = ROSTER.p[0].id;
let evolved = false;
let state: State;
let selected: string | null = null;
let aiming = false;
let rarity: Rarity | 'all' = 'all';
let picked: string[] = [];
let log: string[] = [];

/** Musuh dan sekutu di sekitar d4, supaya hampir semua pola punya sasaran. */
const ENEMIES: [PieceType, string][] = [
  ['p', 'c5'], ['n', 'e5'], ['b', 'd6'], ['p', 'd7'], ['p', 'b5'], ['r', 'c6'], ['p', 'e6'], ['n', 'f5'], ['p', 'f3'], ['b', 'g4'], ['p', 'b3'],
];
/** Untuk Raja: musuh tidak langsung mengancam d4 (Johan tidak bisa memakai kemampuannya saat terancam). */
const KING_ENEMIES: [PieceType, string][] = [['p', 'd7'], ['n', 'b8'], ['p', 'a7'], ['b', 'h6'], ['r', 'g7'], ['p', 'f7'], ['n', 'g6'], ['p', 'b6']];
let demoCount = 0;
const ALLIES: [PieceType, string][] = [['p', 'c3'], ['p', 'e3'], ['n', 'b2']];

function board(extra: [Color, PieceType, string][] = [], enemies = kind === 'k' ? KING_ENEMIES : ENEMIES): State {
  const next = newGame();
  const list: [Color, PieceType, string][] = [
    ...(kind === 'k' ? [] : [['w', 'k', 'a1'] as [Color, PieceType, string]]), ['b', 'k', 'h7'], ['w', kind, HOME],
    ...ALLIES.map(([t, s]): [Color, PieceType, string] => ['w', t, s]),
    ...enemies.map(([t, s]): [Color, PieceType, string] => ['b', t, s]),
    ...extra,
  ];
  next.pieces = list.map(([color, type, square], id) => {
    const piece: Piece = { id, color, type, square, home: square, shielded: false, frozen: false, revived: false };
    if (square === HOME) {
      piece.hero = hero;
      if (evolved) Object.assign(piece, { evolved: true, promoted: true });
    }
    return piece;
  });
  next.energy = { w: 10, b: 10 };
  if (kind === 'k' || hero === 'anos') {
    // Kemampuan Raja langsung siap: anggap sudah giliran ke-21. Ada Pion gugur (dadu) dan musuh gugur berpasif (Predator).
    // Ply berbeda tiap demo supaya dadu Yumeko tidak selalu sama.
    next.ply = 40 + 2 * (demoCount++ % 12);
    next.fallenPawns.w = 2;
    next.fallen = [
      { id: 90, color: 'w', type: 'p', square: 'a2', home: 'a2', hero: 'naruto', shielded: false, frozen: false, revived: false },
      { id: 93, color: 'w', type: 'p', square: 'b2', home: 'b2', hero: 'deku', shielded: false, frozen: false, revived: false },
      { id: 91, color: 'b', type: 'p', square: 'g7', home: 'g7', hero: 'gon', shielded: false, frozen: false, revived: false },
      { id: 92, color: 'b', type: 'r', square: 'h8', home: 'h8', hero: 'vegeta', shielded: false, frozen: false, revived: false },
    ];
  }
  return next;
}

const heroPiece = () => state.pieces.find((p) => p.hero === hero && p.color === 'w');
const shownOf = (piece: Piece) => shownAs(piece.type, state.heroes[piece.color], piece.hero ?? '', !!piece.evolved);
const art = (piece: Piece) => portrait(shownOf(piece).image, piece.color);

function reset(message = '') {
  state = board();
  selected = null;
  aiming = false;
  picked = [];
  log = message ? [message] : [];
  render();
}

// ----- Ringkasan hasil aksi -----

function describe(before: State, after: State): string {
  const now = new Map(after.pieces.map((p) => [p.id, p]));
  const name = (p: Piece) => (p.hero ? shownAs(p.type, before.heroes[p.color], p.hero, !!p.evolved).name.split(' ')[0] : `${GLYPHS[p.type]}︎`) + ` ${p.square}`;
  const parts: [string, string[]][] = [
    [tr('Killed', 'Mati'), before.pieces.filter((p) => !now.has(p.id)).map(name)],
    [tr('Revived', 'Bangkit'), before.pieces.filter((p) => now.get(p.id)?.revived && !p.revived).map(name)],
    [tr('Moved', 'Pindah'), before.pieces.filter((p) => { const n = now.get(p.id); return n && n.square !== p.square && !(n.revived && !p.revived); }).map((p) => `${name(p)}→${now.get(p.id)!.square}`)],
    [tr('Switched sides', 'Pindah pihak'), after.pieces.filter((p) => before.pieces.find((b) => b.id === p.id && b.color !== p.color)).map(name)],
    [tr('Frozen', 'Beku'), after.pieces.filter((p) => p.frozen && !before.pieces.find((b) => b.id === p.id)?.frozen).map(name)],
    [tr('Burning', 'Bakar'), after.pieces.filter((p) => p.burnLeft && !before.pieces.find((b) => b.id === p.id)?.burnLeft).map(name)],
    [tr('Shielded', 'Perisai'), after.pieces.filter((p) => p.shielded && !before.pieces.find((b) => b.id === p.id)?.shielded).map(name)],
    [tr('Cannot capture', 'Tak bisa menangkap'), after.pieces.filter((p) => p.disarmed && !before.pieces.find((b) => b.id === p.id)?.disarmed).map(name)],
    [tr('Evolved', 'Berevolusi'), after.pieces.filter((p) => p.evolved && !before.pieces.find((b) => b.id === p.id)?.evolved).map(name)],
    [tr('Appeared', 'Muncul'), after.pieces.filter((p) => !before.pieces.some((b) => b.id === p.id)).map((p) => (p.wall ? `${tr('Wall', 'Tembok')} ${p.square}` : name(p)))],
    [tr('Name written (Death Note)', 'Nama tertulis (Death Note)'), after.pieces.filter((p) => p.doomLeft && !before.pieces.find((b) => b.id === p.id)?.doomLeft).map(name)],
    [tr('Copied an enemy', 'Menyalin musuh'), after.pieces.filter((p) => p.copied && !before.pieces.find((b) => b.id === p.id)?.copied).map(name)],
  ];
  const text = parts.filter(([, list]) => list.length).map(([label, list]) => `${label}: ${list.join(', ')}`);
  if (after.bonus) text.push(tr('Extra move!', 'Gerak tambahan!'));
  if (after.roll && after.roll !== before.roll) text.unshift(`🎲 ${after.roll.join(', ')}`);
  if (after.skipNext) text.push(after.skipNext === 'w' ? tr('You lose your next turn!', 'Kehilangan giliran berikutnya!') : tr('The enemy loses their next turn!', 'Lawan kehilangan giliran berikutnya!'));
  if (after.turn === before.turn && after.ply === before.ply && !after.bonus) text.push(tr('Turn not used!', 'Giliran tidak terpakai!'));
  return text.join(' · ') || tr('No visible effect.', 'Tidak ada efek terlihat.');
}

// ----- Menjalankan aksi -----

function attackLabel(piece: Piece): string {
  const next = nextAttack(state, piece);
  const source = attackerOf(piece);
  const sheet = sheetOf(source.hero, source.evolved);
  return next && sheet ? sheet.attacks[next.tier].name : '';
}

function perform(action: Action, label: string) {
  const before = state;
  const piece = pieceAt(state, action.from)!;
  const next = piece.hero ? nextAttack(state, piece) : null;
  const target = action.kind === 'move' ? pieceAt(state, action.to) : undefined;
  const powered = !!next?.ready && (action.kind === 'attack' || (action.kind === 'move' && !!target && target.color !== piece.color && next.attack.hit.kind === 'capture' && !state.bonus));
  const kingSkill = action.kind === 'skill' && kingRuleOf(piece) ? kingSheetOf(piece.hero!)!.ability.name : '';
  const power = kingSkill ? 2 : powered ? next!.tier : -1;
  if (power === 2) cutIn(piece.type, state.heroes[piece.color], piece.color, shownOf(piece).image, kingSkill || attackLabel(piece), kingSkill ? '♚ King skill' : undefined);
  const name = piece.hero ? shownOf(piece).name.split(' ')[0] : `${GLYPHS[piece.type]}︎`;
  const what = kingSkill || (powered ? attackLabel(piece) : tr('move', 'gerak'));
  state = apply(state, action);
  const result = describe(before, state);
  // Musuh diam: giliran hitam diisi langkah Raja bolak-balik supaya hitungan Beku/Bakar tetap berjalan.
  for (let i = 0; i < 3 && state.turn === 'b' && !state.winner; i++) state = enemyIdle(state);
  if (byId<HTMLInputElement>('infinite').checked) state.energy.w = 10;
  log.push(`${label || `${name} (${what})`}: ${result}`);
  selected = state.bonus ? (state.pieces.find((p) => p.id === state.bonus!.ids[0])?.square ?? null) : null;
  aiming = false;
  picked = [];
  render();
  playSkillSfx(piece.hero ?? '', action.kind, power);
  playFx(boardEl, before, state, action, { power, delay: power === 2 ? cutInMs(kingSkill ? 'king' : undefined) : 0, art: ghostArt(before) });
}

/** Gambar "hantu" bidak yang mati: potret roster, atau simbol catur untuk bidak uji. */
const ghostArt = (before: State) => (p: Piece) =>
  p.hero ? portrait(shownAs(p.type, before.heroes[p.color], p.hero, !!p.evolved).image, p.color) : `<span class="piece ${p.color === 'w' ? 'white' : 'black'}">${GLYPHS[p.type]}\uFE0E</span>`;

function enemyIdle(s: State): State {
  const king = s.pieces.find((p) => p.color === 'b' && p.type === 'k');
  const step = king && actionsFor(s, king.square).find((a) => a.kind === 'move' && !pieceAt(s, a.to));
  if (step) return apply(s, step);
  return { ...s, turn: 'w', ply: s.ply + 1 };
}

/** Demo serangan ke-`tier`: susun ulang papan, lalu pakai aksi dengan efek terbanyak. */
function demo(tier: number) {
  state = board();
  if (byId<HTMLInputElement>('infinite').checked) state.energy.w = 10;
  const piece = heroPiece()!;
  piece.tier = tier;
  const next = nextAttack(state, piece);
  const all = actionsFor(state, HOME);
  const pool = !next ? all.filter((a) => a.kind === 'skill')
    : next.attack.hit.kind === 'capture'
    ? all.filter((a) => a.kind === 'move' && pieceAt(state, a.to)?.color === 'b')
    : all.filter((a) => a.kind === 'attack');
  log = [];
  if (!pool.length) {
    log.push(tr('No target for this attack on the test board.', 'Serangan ini tidak punya target di papan uji.'));
    render();
    return;
  }
  const score = (a: Action) => {
    const after = apply(state, a);
    const now = new Map(after.pieces.map((p) => [p.id, p]));
    return state.pieces.reduce((sum, p) => {
      const n = now.get(p.id);
      if (!n) return sum + (p.color === 'b' ? 3 : 1);
      return sum + (n.color !== p.color ? 3 : 0) + (n.square !== p.square ? 1 : 0) + (n.frozen !== p.frozen ? 1 : 0) + (!!n.burnLeft !== !!p.burnLeft ? 1 : 0) + (n.shielded !== p.shielded ? 1 : 0) + (n.disarmed !== p.disarmed ? 1 : 0);
    }, (after.bonus ? 1 : 0) + (after.pieces.length > state.pieces.length ? 2 : 0) + after.pieces.filter((p) => p.doomLeft || p.copied).length * 2 + (after.skipNext === 'b' ? 3 : 0));
  };
  const best = pool.map((a) => [a, score(a)] as const).sort((a, b) => b[1] - a[1])[0][0];
  render();
  const title = next ? `${tr('Attack', 'Serangan')} ${tier + 1} — ${sheetOf(hero, evolved)!.attacks[tier].name}` : kingSheetOf(hero)!.ability.name;
  setTimeout(() => perform(best, `Demo ${title}`), 250);
}

/** Uji pasif: musuh menyerang karakter ini. */
function attacked(how: 'rook' | 'pawn' | 'shot') {
  const enemies: [PieceType, string][] = how === 'rook' ? [['r', 'd8']] : how === 'pawn' ? [['p', 'e5'], ['p', 'c5']] : [];
  state = board([], enemies);
  if (how === 'shot') {
    // Penembak roster hitam: Vegeta (Galick Gun) di d8.
    state.pieces.push({ id: 99, color: 'b', type: 'r', square: 'd8', home: 'd8', hero: 'vegeta', shielded: false, frozen: false, revived: false });
  }
  state.turn = 'b';
  log = [];
  const all = state.pieces.filter((p) => p.color === 'b').flatMap((p) => actionsFor(state, p.square));
  const hit = how === 'shot'
    ? all.find((a) => a.kind === 'attack' && a.targets[0] === HOME)
    : all.find((a) => a.kind === 'move' && a.to === HOME);
  render();
  if (!hit) {
    log.push(tr('The enemy cannot attack this hero (passive or immunity).', 'Musuh tidak bisa menyerang karakter ini (pasif atau kekebalan).'));
    state.turn = 'w';
    render();
    return;
  }
  setTimeout(() => {
    const before = state;
    state = apply(state, hit);
    const survived = state.pieces.some((p) => p.hero === hero && p.color === 'w');
    log.push(`${tr('Enemy attacks', 'Musuh menyerang')}: ${survived ? tr('the hero survived (evade or passive)!', 'karakter selamat (mengelak atau pasif)!') : describe(before, state)}`);
    if (state.turn === 'w' || state.winner) {
      render();
    } else {
      state = { ...state, turn: 'w' };
      render();
    }
    playFx(boardEl, before, state, hit, { power: hit.kind === 'attack' ? 0 : -1, art: ghostArt(before) });
  }, 250);
}

// ----- Klik papan -----

function options(): Action[] {
  if (!selected || state.winner) return [];
  return actionsFor(state, selected).filter((a) => (aiming ? a.kind === 'attack' || a.kind === 'skill' : a.kind === 'move' || a.kind === 'pass'))
    .filter((a) => a.kind === 'move' || a.kind === 'pass' || picked.every((s, i) => a.targets[i] === s));
}
const nextSquare = (a: Action) => (a.kind === 'move' ? a.to : a.kind === 'pass' ? '' : a.targets[picked.length]);

function onSquare(square: string) {
  const piece = pieceAt(state, square);
  const choice = options().filter((a) => nextSquare(a) === square);
  if (choice.length) {
    const done = choice.find((a) => a.kind === 'move' || a.kind === 'pass' || a.targets.length === picked.length + 1);
    if (done) return perform(done, '');
    picked.push(square);
    return render();
  }
  if (piece?.color === 'w' && !state.bonus) {
    selected = square;
    aiming = false;
    picked = [];
  } else if (!state.bonus) selected = null;
  render();
}

// ----- Tampilan -----

function render() {
  const targets = new Set(options().map(nextSquare));
  boardEl.replaceChildren();
  for (const rank of '87654321') {
    for (const file of 'abcdefgh') {
      const square = `${file}${rank}`;
      const piece = pieceAt(state, square);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.dataset.square = square;
      cell.className = `square ${(file.charCodeAt(0) + Number(rank)) % 2 ? 'light' : 'dark'}`;
      if (square === selected || picked.includes(square)) cell.classList.add('selected');
      if (targets.has(square)) cell.classList.add(aiming ? 'aim' : piece ? 'capture' : 'target');
      let label = square;
      if (piece) {
        const span = document.createElement('span');
        span.className = `portrait ${piece.color === 'w' ? 'white-team' : 'black-team'}`;
        if (piece.wall) {
          span.className = 'wall';
          span.innerHTML = WALL_SVG; // SVG buatan sendiri
          label += `, ${tr('Wall', 'Tembok')}`;
        } else if (piece.hero) {
          label += `, ${shownOf(piece).name}`;
          span.innerHTML = art(piece); // gambar roster sendiri
          const badge = Object.assign(document.createElement('span'), { className: 'badge', textContent: `${GLYPHS[piece.type]}︎` });
          span.append(badge);
        } else {
          span.className = `piece ${piece.color === 'w' ? 'white' : 'black'}`;
          span.textContent = `${GLYPHS[piece.type]}︎`;
          label += `, ${piece.color === 'w' ? tr('White', 'Putih') : tr('Black', 'Hitam')} ${GLYPHS[piece.type]}`;
        }
        cell.append(span);
        addStatus(cell, piece);
        if (piece.color === state.timeStop) cell.classList.add('timestop');
        if (piece.shielded) cell.classList.add('shielded');
      }
      cell.ariaLabel = label;
      cell.addEventListener('click', () => onSquare(square));
      boardEl.append(cell);
    }
  }

  const piece = heroPiece();
  const sheet = sheetOf(hero, evolved);
  const kingSheet = kind === 'k' ? kingSheetOf(hero) : null;
  const shown = shownAs(kind, 'penyihir', hero, evolved);
  byId('card-art').innerHTML = portrait(shown.image, 'w');
  byId('card-name').textContent = `${shown.name} (${shown.anime})`;
  byId('card-name').insertAdjacentHTML('beforeend', ` ${rarityTag(hero)}`);
  byId('evolve-row').hidden = kind !== 'p';
  byId<HTMLInputElement>('evolve').checked = evolved;
  byId('card-move').textContent = sheet ? `${tr('Moves', 'Gerak')}: ${sheet.move}.` : kingSheet ? `${tr('Moves', 'Gerak')}: ${kingSheet.move}.` : '';
  const next = piece ? nextAttack(state, piece) : null;
  const list = byId('attacks');
  const rows = kingSheet ? [{ name: kingSheet.ability.name, cost: -1, text: `${kingSheet.ability.text}. ${kingSheet.ability.when}.` }] : (sheet?.attacks ?? []);
  list.replaceChildren(...rows.map((a, i) => {
    const li = document.createElement('li');
    if (next?.tier === i) li.className = 'next';
    // Teks dari rules/describe.ts, bukan masukan pengguna.
    li.innerHTML = `<strong>${a.name}</strong>${a.cost >= 0 ? ` (${a.cost} ${tr('energy', 'energi')})` : ''}: ${a.text} `;
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'small', textContent: '▶ Demo' });
    button.addEventListener('click', () => demo(i));
    li.append(button);
    return li;
  }));
  byId('passives').innerHTML = (sheet?.passives ?? kingSheet?.passives ?? [])
    .map((p) => `<p class="passive">${tr('Passive', 'Pasif')} — ${passiveName(hero, evolved)}: ${p}.</p>`)
    .join('') + (sheet?.evolve ? `<p class="passive">${tr('Evolves', 'Evolusi')}: ${sheet.evolve}.</p>` : '');

  const aim = byId<HTMLButtonElement>('aim');
  const attacks = piece && !state.bonus ? actionsFor(state, piece.square).filter((a) => a.kind === 'attack' || a.kind === 'skill') : [];
  aim.disabled = !attacks.length && !aiming;
  aim.textContent = aiming ? tr('Cancel', 'Batal')
    : piece && next ? `${tr('Use', 'Pakai')} ${attackLabel(piece)} (${next.cost})`
    : kingSheet ? `${tr('Use', 'Pakai')} ${kingSheet.ability.name}`
    : tr('Use attack', 'Pakai serangan');
  byId('status').textContent = state.winner ? tr('A King fell. Press Reset board.', 'Raja jatuh. Tekan Susun ulang papan.')
    : state.bonus ? tr('Extra move: pick a square, or Skip 1 turn.', 'Gerak tambahan: pilih petak, atau Lewati 1 giliran.')
    : aiming ? tr('Pick a target square.', 'Pilih petak target.')
    : selected ? tr('Pick a square to move or capture.', 'Pilih petak untuk gerak atau menangkap.')
    : tr('Click your hero (d4) to try its moves.', 'Klik karakter (d4) untuk mencoba geraknya.');
  byId('history').replaceChildren(...log.map((text) => Object.assign(document.createElement('li'), { textContent: text })));

  byId('heroes').querySelectorAll<HTMLButtonElement>('[data-hero]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hero === hero)));
}

function heroList() {
  const query = byId<HTMLInputElement>('search').value.trim().toLowerCase();
  byId('tabs').innerHTML = KINDS.map(([k, label]) => `<button type="button" role="tab" data-kind="${k}" aria-selected="${k === kind}">${label}</button>`).join('');
  const found = (ROSTER[kind] as readonly { id: string; name: string; anime: string }[])
    .filter((c) => !query || `${c.name} ${c.anime}`.toLowerCase().includes(query));
  // Saringan rarity, lengkap dengan jumlahnya.
  byId('rarity').innerHTML = (['all', 'legendary', 'unique', 'rare'] as const).map((r) => `
    <button type="button" data-filter="${r}" aria-pressed="${r === rarity}">
      ${r === 'all' ? tr('All', 'Semua') : RARITY_NAME[r]} <b>${found.filter((c) => r === 'all' || rarityOf(c.id) === r).length}</b>
    </button>`).join('');
  const order = { legendary: 0, unique: 1, rare: 2 };
  const list = found.filter((c) => rarity === 'all' || rarityOf(c.id) === rarity)
    .sort((a, b) => order[rarityOf(a.id)!] - order[rarityOf(b.id)!]);
  // Nama dan gambar dari data roster sendiri.
  byId('heroes').innerHTML = list.map((c) => `
    <button type="button" class="choice" data-hero="${c.id}" data-rarity="${rarityOf(c.id)}" aria-pressed="${c.id === hero}">
      <img src="${imageOf(c.id)}" alt="" loading="lazy" decoding="async" />
      <span class="hero-info"><strong>${c.name}</strong><span>${c.anime}</span></span>
      ${rarityTag(c.id)}
    </button>`).join('') || `<p class="hero-empty">${tr('No hero matches.', 'Tidak ada karakter yang cocok.')}</p>`;
}

function pick(id: string) {
  hero = id;
  evolved = false;
  reset();
  // Tes cepat: karakter ini benar punya aturan roster.
  if (!formOf(heroPiece()!) && !kingRuleOf(heroPiece()!)) log.push(tr('This hero has no rules yet.', 'Karakter ini belum punya aturan.'));
}

byId('tabs').addEventListener('click', (event) => {
  const k = (event.target as HTMLElement).closest<HTMLElement>('[data-kind]')?.dataset.kind as Kind | undefined;
  if (!k || k === kind) return;
  kind = k;
  heroList();
  pick(ROSTER[kind][0].id);
});
byId('heroes').addEventListener('click', (event) => {
  const id = (event.target as HTMLElement).closest<HTMLElement>('[data-hero]')?.dataset.hero;
  if (id) pick(id);
});
byId('search').addEventListener('input', heroList);
byId('rarity').addEventListener('click', (event) => {
  const r = (event.target as HTMLElement).closest<HTMLElement>('[data-filter]')?.dataset.filter as Rarity | 'all' | undefined;
  if (!r) return;
  rarity = r;
  heroList();
});
byId('evolve').addEventListener('change', () => {
  evolved = byId<HTMLInputElement>('evolve').checked;
  reset();
});
byId('aim').addEventListener('click', () => {
  aiming = !aiming;
  selected = aiming ? (heroPiece()?.square ?? null) : null;
  picked = [];
  render();
  void pickFallen();
});

/** Predator dan dadu Yumeko: pilih dulu yang gugur lewat modal, baru petaknya di papan. */
async function pickFallen() {
  const piece = aiming && selected ? pieceAt(state, selected) : undefined;
  const dead = piece ? deadChoices(state, piece.square) : [];
  if (!piece || !dead.length) return;
  const at = state;
  const dice = kingRuleOf(piece)?.ability === 'dice';
  const revive = !kingRuleOf(piece);
  const id = await chooseDead(dead, state.heroes,
    revive ? tr('Revive which ally?', 'Bangkitkan siapa?') : dice ? tr('Revive which Pawn?', 'Hidupkan Pion yang mana?') : tr('Copy which fallen enemy?', 'Salin dari musuh gugur yang mana?'),
    revive ? tr('It returns near its home square.', 'Ia kembali di dekat petak awalnya.') : dice ? tr('Then pick an empty Pawn home square on the board.', 'Lalu pilih petak asal Pion yang kosong di papan.') : tr('Then pick the ally that receives it.', 'Lalu pilih sekutu penerimanya.'));
  if (at !== state) return;
  if (id) picked = [id];
  else aiming = false;
  const ready = id && revive ? options().find((a) => a.kind === 'attack') : undefined;
  if (ready) return perform(ready, '');
  render();
}
byId('hit-rook').addEventListener('click', () => attacked('rook'));
byId('hit-pawn').addEventListener('click', () => attacked('pawn'));
byId('hit-shot').addEventListener('click', () => attacked('shot'));
byId('wait').addEventListener('click', () => {
  const before = state;
  if (state.bonus) {
    const piece = state.pieces.find((p) => p.id === state.bonus!.ids[0]);
    if (piece) state = apply(state, { kind: 'pass', from: piece.square });
  } else {
    // Langkah Raja putih bolak-balik.
    const king = state.pieces.find((p) => p.color === 'w' && p.type === 'k')!;
    const step = actionsFor(state, king.square).find((a) => a.kind === 'move' && !pieceAt(state, a.to));
    if (step) state = apply(state, step);
  }
  if (state.turn === 'b' && !state.winner) state = enemyIdle(state);
  log.push(`${tr('Turn skipped', 'Giliran dilewati')}: ${describe(before, state)}`);
  selected = null;
  render();
});
byId('reset').addEventListener('click', () => reset());

applyTheme();
localizePage();
mountTopbar();
byId<HTMLInputElement>('search').placeholder = tr('Search heroes', 'Cari karakter');
const fromHash = location.hash.slice(1);
for (const [k] of KINDS) if ((ROSTER[k] as readonly { id: string }[]).some((c) => c.id === fromHash)) [kind, hero] = [k, fromHash];
heroList();
reset();
