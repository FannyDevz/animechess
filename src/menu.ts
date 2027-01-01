import { lang, tr } from './i18n';
// Menu: halaman utama → mode → (karakter) → level → permainan. Navigasi memakai #hash.
import { portrait, poster } from './custom/art';
import { home, stage } from './home';
import { rarityTag } from './custom/rarity';
import { bindTips, hideTip, tipFor } from './custom/tip';
import { mountTopbar } from './topbar';
import { banLimit, bansFrom, characterOf, heroOf, ROLE_NAME, ROSTER, ROSTER_KINGS, ROSTER_PAWNS, shownAs, SLOT_FILES, type Hero, type Lineup, type PieceType, type SlotType, uniformLineup, variantFrom, type Variant } from './custom/characters';
import { kingSheetOf, passiveName, sheetOf, type Sheet } from './custom/rules/describe';
import { LEVELS } from './levels';
import { online, type LobbyHandle, type LobbyInfo, type LobbyPeers } from './online';
import { playUi } from './custom/ui-sound';
import { activeBans, loadPrefs, savePick, savePrefs, type Opponent } from './prefs';
import { applyTheme } from './theme';
import './style.css';

type Mode = 'normal' | 'custom';
type Color = 'w' | 'b';

const app = document.getElementById('menu')!;
let team: Color = 'w'; // tim yang sedang diatur di halaman karakter

const LEVEL_NOTES = [
  tr('Just learning.', 'Baru belajar.'), tr('Relaxed.', 'Santai.'), tr('An even match.', 'Lawan seimbang.'), tr('Rarely slips.', 'Jarang salah.'), tr('No mercy.', 'Tanpa ampun.'),
];
const PIECES: [PieceType, string][] = [
  ['q', tr('Queen', 'Ratu')], ['k', tr('King', 'Raja')], ['r', tr('Rook', 'Benteng')], ['b', tr('Bishop', 'Gajah')], ['n', tr('Knight', 'Kuda')], ['p', tr('Pawn', 'Pion')],
];

const back = (hash: string) => `<a class="back" href="#${hash}">← ${tr('Back', 'Kembali')}</a>`;

/** Cuplikan papan untuk kartu mode: posisi yang sama, dengan bidak klasik atau karakter. */
const MINI: [Color, PieceType, string][] = [
  ['b', 'n', 'killua'], ['b', 'b', 'gojo'], ['b', 'q', 'makima'], ['b', 'k', 'dio'], ['b', 'b', 'rukia'], ['b', 'n', 'zoro'],
  ['w', 'p', 'naruto'], ['b', 'p', 'gon'],
  ['w', 'n', 'levi'], ['w', 'b', 'kakashi'], ['w', 'q', 'sasuke'], ['w', 'k', 'lelouch'], ['w', 'b', 'frieren'], ['w', 'n', 'mikasa'],
];
const GLYPH: Record<PieceType, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
function miniBoard(heroes: boolean) {
  const cells = [...MINI.slice(0, 6), null, null, ...MINI.slice(6, 8), null, null, ...MINI.slice(8)];
  return `<span class="mini-board">${cells.map((cell, i) => {
    const shade = (i + Math.floor(i / 6)) % 2 ? 'dark' : 'light';
    if (!cell) return `<span class="${shade}"></span>`;
    const [color, type, id] = cell;
    const glyph = `${GLYPH[type]}\uFE0E`;
    return `<span class="${shade}">${heroes
      ? `<span class="portrait ${color === 'w' ? 'white-team' : 'black-team'}">${portrait(id, color)}<span class="badge">${glyph}</span></span>`
      : `<span class="piece ${color === 'w' ? 'white' : 'black'}">${glyph}</span>`}</span>`;
  }).join('')}</span>`;
}

function mode() {
  const door = (href: string, kind: string, name: string, art: string, pitch: string, facts: string[], go: string) => `
    <a class="door door-${kind}" href="${href}">
      <span class="door-art" aria-hidden="true">${art}</span>
      <span class="door-body">
        <strong>${name}</strong>
        <span>${pitch}</span>
        <span class="door-facts">${facts.map((f) => `<i>${f}</i>`).join('')}</span>
        <span class="door-go">${go}</span>
      </span>
    </a>`;
  return `
    ${back('')}
    <h2>${tr('Choose a mode', 'Pilih mode')}</h2>
    <div class="doors">
      ${door('#vs/normal', 'normal', 'Normal', miniBoard(false),
        tr('The chess you already know.', 'Catur yang sudah Anda kenal.'),
        [tr('Standard rules', 'Aturan biasa'), tr('5 bot levels', '5 level bot'), tr('Online with a friend', 'Online dengan teman')],
        tr('Play Normal', 'Main Normal'))}
      ${door('#vs/custom', 'custom', 'Custom', miniBoard(true),
        tr('Every piece is a fighter with a skill.', 'Tiap bidak adalah petarung berjurus.'),
        [tr('Energy and skills', 'Energi dan jurus'), tr('5 bot levels', '5 level bot'), tr('Online or 1 screen', 'Online atau 1 layar')],
        tr('Play Custom', 'Main Custom'))}
    </div>`;
}

/** Halaman tambahan setelah memilih mode: lawan bot atau teman. */
function versus(current: Mode) {
  const card = (href: string, icon: string, name: string, note: string) => `
    <a class="pick-card" href="${href}"><span class="pick-icon" aria-hidden="true">${icon}</span><strong>${name}</strong><span>${note}</span></a>`;
  const bot = current === 'custom' ? '#karakter' : '#level/normal';
  return `
    ${back('mode')}
    <h2>${current === 'custom' ? 'Custom' : 'Normal'}</h2>
    <div class="pick-cards">
      ${card(bot, 'BOT', tr('VS Bot', 'Lawan Bot'), current === 'custom' ? tr('Pick heroes and team, then a level.', 'Pilih karakter dan tim, lalu level.') : tr('Pick a level and your color.', 'Pilih level dan warna.'))}
      ${card(`#host/${current}`, '2P', tr('With a friend', 'Dengan teman'), tr('Online. Send a link, then pick sides once they join.', 'Online. Kirim link, pilih sisi setelah teman bergabung.'))}
      ${current === 'custom' ? card('#karakter/lokal', '1:1', tr('Same screen', 'Satu layar'), tr('Two players take turns on this device.', 'Dua pemain bergantian di perangkat ini.')) : ''}
    </div>`;
}

/** Bidak yang sedang diatur per jenis: urutan bidak, atau 'all' untuk semua bidak sejenis. */
let slots: Record<SlotType, number | 'all'> = { p: 'all', n: 'all', b: 'all', r: 'all' };
const isSlotType = (type: PieceType): type is SlotType => type !== 'q' && type !== 'k';

/** Karakter yang sedang ditampilkan untuk satu jenis bidak. */
function currentId(type: PieceType, lineup: Lineup): string {
  if (!isSlotType(type)) return lineup[type];
  const slot = slots[type];
  return lineup[type][slot === 'all' ? 0 : slot];
}

/** Mode ban: mengetuk karakter melarang atau membolehkannya, bukan memilihnya. */
let banning = false;

/** Pilihan pemain; tamu di lobi mengikuti ban list tuan rumah. */
const prefsNow = () => loadPrefs(lobby?.role === 'guest' ? lobby.bans : undefined);

/** Sakelar ban list dan tombol untuk mengatur isinya. */
function banPicker() {
  const { banOn, bans } = loadPrefs();
  const button = (on: boolean, label: string) => `<button type="button" data-ban-on="${on ? 1 : 0}" aria-pressed="${on === banOn}">${label}</button>`;
  const left = banLimit(piece) - ROSTER[piece].filter((c) => bans.includes(c.id)).length;
  return `<div class="field">
    <p class="field-label">Ban list</p>
    <div class="segmented" role="group" aria-label="Ban list">${button(false, tr('Off', 'Mati'))}${button(true, tr('On', 'Aktif'))}</div>
    ${banOn ? `<p class="subtitle">${banning
      ? tr(`Tap a hero to ban or unban it. ${left} more can be banned for this piece type.`, `Ketuk karakter untuk melarang atau membolehkannya. Jenis bidak ini masih bisa dilarang ${left} lagi.`)
      : tr(`${bans.length} heroes banned for both teams.`, `${bans.length} karakter dilarang untuk kedua tim.`)}</p>
    <button type="button" class="button" data-banning="${banning ? 0 : 1}">${banning ? tr('Done', 'Selesai') : tr('Choose bans', 'Pilih yang dilarang')}</button>` : ''}</div>`;
}

/** Tombol pilihan karakter roster untuk satu jenis bidak. */
function choices(type: PieceType, lineup: Lineup, bans: readonly string[], editBans: boolean) {
  const full = ROSTER[type].filter((c) => bans.includes(c.id)).length >= banLimit(type);
  const ids = ROSTER[type].map((c) => c.id);
  const slot = isSlotType(type) ? slots[type] : 0;
  const pressed = (id: string) =>
    isSlotType(type) && slot === 'all' ? lineup[type].every((x) => x === id) : id === currentId(type, lineup);
  return `<div class="choices">${ids
    .map((id) => {
      const hero = heroOf(type === 'q' ? id : lineup.q);
      const shown = shownAs(type, hero, id);
      const banned = bans.includes(id);
      const off = editBans ? full && !banned : banned;
      return `<button type="button" data-${editBans ? 'ban' : 'choose'}="${editBans ? id : `${type}:${id}`}" aria-pressed="${editBans ? banned : pressed(id)}" ${off ? 'disabled' : ''} class="${banned ? 'banned' : ''}" aria-label="${shown.name} (${shown.anime})${banned ? `, ${tr('banned', 'dilarang')}` : ''}">
        ${portrait(shown.image, team)}<span>${shown.name.split(',')[0]}</span>${rarityTag(id)}</button>`;
    })
    .join('')}</div>`;
}

/** Deretan bidak sejenis (mis. 8 Pion a–h) untuk memilih bidak mana yang diatur. */
function slotStrip(type: SlotType, lineup: Lineup, hero: Hero) {
  const files = SLOT_FILES[type];
  const all = `<button type="button" data-slot="${type}:all" aria-pressed="${slots[type] === 'all'}">${tr('All', 'Semua')}</button>`;
  const each = lineup[type].map((id, i) => {
    const shown = shownAs(type, hero, id);
    return `<button type="button" data-slot="${type}:${i}" aria-pressed="${slots[type] === i}" aria-label="${shown.name}">
      ${portrait(shown.image, team)}<span>${files[i]}</span></button>`;
  });
  return `<div class="slots" role="group" aria-label="${tr('Which piece', 'Bidak mana')}">${all}${each.join('')}</div>`;
}

/** Kartu satu jurus: nomor, nama, biaya energi, dan penjelasan. */
const skillCard = (no: string, name: string, badge: string, text: string) => `
  <li class="skill"><span class="skill-no" aria-hidden="true">${no}</span>
    <div><p class="skill-head"><strong>${name}</strong>${badge}</p><p>${text}</p></div></li>`;
const badge = (text: string, free = false) => `<span class="skill-cost${free ? ' free' : ''}">${text}</span>`;
const passiveBox = (id: string, evolved: boolean, text: string) => `
  <p class="skill-passive"><span>${tr('Passive', 'Pasif')} · ${passiveName(id, evolved)}</span>${text}.</p>`;
const moveLine = (move: string) => `<p class="skill-move"><span>${tr('Moves', 'Gerak')}</span>${move}.</p>`;

/** Wujud Pion yang sedang dibaca di panel detail. */
let showEvolved = false;

/** Aturan roster (Pion, Kuda, Gajah, Benteng, Ratu) yang sudah berjalan di permainan. */
function rosterRules(type: PieceType, id: string) {
  const base = sheetOf(id, false);
  if (!base) return '';
  const list = (sheet: Sheet, evolved: boolean) => `
    ${moveLine(sheet.move)}
    <ol class="skills">${sheet.attacks.map((a, i) => skillCard(String(i + 1), a.name, badge(a.cost ? `⚡ ${a.cost}` : tr('Free', 'Gratis'), !a.cost), a.text)).join('')}</ol>
    ${sheet.passives.map((p) => passiveBox(id, evolved, p)).join('')}`;
  const roster = ROSTER_PAWNS.find((c) => c.id === id);
  const evo = sheetOf(id, true);
  if (type !== 'p' || !roster || !evo) return list(base, false);
  const tab = (on: boolean, label: string) => `<button type="button" data-form="${on ? 1 : 0}" aria-pressed="${showEvolved === on}">${label}</button>`;
  return `
    <div class="segmented skill-forms">${tab(false, tr('Base form', 'Wujud awal'))}${tab(true, roster.evolution.name)}</div>
    ${showEvolved ? list(evo, true) : `${list(base, false)}<p class="skill-note">${tr('Evolves', 'Evolusi')}: ${base.evolve}.</p>`}`;
}

/** Kemampuan Raja roster yang berjalan di permainan. */
function kingRules(id: string) {
  const sheet = kingSheetOf(id);
  if (!sheet) return '';
  return `
    ${moveLine(sheet.move)}
    <ol class="skills">${skillCard('♚', sheet.ability.name, badge(tr('No energy', 'Tanpa energi'), true), `${sheet.ability.text}. <em>${sheet.ability.when}.</em>`)}</ol>
    ${sheet.passives.map((p) => passiveBox(id, false, p)).join('')}`;
}

/** Jurus roster yang dirancang, belum dipakai aturan permainan. */
function plannedMoves(type: PieceType, id: string) {
  let role: string;
  let items: string[];
  if (type === 'k') {
    const king = ROSTER_KINGS.find((c) => c.id === id);
    if (!king) return '';
    role = ROLE_NAME.commander;
    items = [
      `<strong>${king.ability.name}</strong>: ${king.ability.effect}`,
      `${tr('When', 'Kapan')}: ${king.ability.trigger}`,
      `${tr('Limit', 'Batasan')}: ${king.ability.limit}`,
      `${tr('Passive', 'Pasif')}: ${king.passive}`,
    ];
  } else {
    const hero = ROSTER[type].find((c) => c.id === id);
    if (!hero) return '';
    role = ROLE_NAME[hero.role];
    items = [...hero.attacks.map((a, i) => `${tr('Attack', 'Serangan')} ${i + 1}: ${a}`), `${tr('Passive', 'Pasif')}: ${hero.passive}`];
  }
  return `<details class="planned">
    <summary>${tr('Roster moves (not in play yet)', 'Jurus roster (belum aktif di permainan)')} · ${role}</summary>
    <ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul></details>`;
}

/** Jenis bidak yang sedang dibuka di pemilih karakter. */
let piece: PieceType = 'q';

/** Pemilih karakter: satu tab per jenis bidak, grid karakter, dan detail pilihan di sampingnya. */
function picker(saved: Lineup, hero: Hero, variant: Variant, bans: readonly string[], editBans = false) {
  if (variant === 'role') slots = { p: 'all', n: 'all', b: 'all', r: 'all' };
  const lineup = variant === 'role' ? uniformLineup(saved) : saved;
  const tabs = PIECES.map(([type, label]) => {
    const shown = shownAs(type, hero, currentId(type, lineup));
    return `<button type="button" data-piece="${type}" aria-pressed="${type === piece}">${portrait(shown.image, team)}<span>${label}</span></button>`;
  }).join('');
  const id = currentId(piece, lineup);
  const c = characterOf(piece, hero);
  const shown = shownAs(piece, hero, id);
  const rules = piece === 'k' ? kingRules(id) : rosterRules(piece, id);
  const original = `
    <p>${c.movement}</p>
    <p><strong>${c.skillName}</strong> (${c.cost} ${tr('energy', 'energi')}): ${c.description}</p>
    ${c.passive ? `<p class="passive">${tr('Passive', 'Pasif')}: ${c.passive}</p>` : ''}`;
  return `
    <div class="picker">
      <div class="picker-tabs" role="group" aria-label="${tr('Piece type', 'Jenis bidak')}">${tabs}</div>
      ${isSlotType(piece) && variant !== 'role' ? slotStrip(piece, lineup, hero) : ''}
      ${editBans ? '' : `<p class="touch-hint">${tr('Hold a hero to see its skills and passive.', 'Tahan karakter untuk melihat jurus dan pasifnya.')}</p>`}
      ${choices(piece, lineup, bans, editBans)}
      <article class="picker-detail" aria-live="polite">
        <div class="detail-art">${poster(shown.image)}</div>
        <h3>${shown.name} ${rarityTag(id)}</h3>
        <p class="anime">${shown.anime}</p>
        ${variant === 'basic'
          ? `<p>${tr('Normal chess: this hero is only a look. It moves like a normal chess piece; Attacks 2 and 3, King Abilities and Passives are off.', 'Catur biasa: karakter hanya tampilan. Bidaknya bergerak seperti catur biasa; jurus 2 dan 3, Kemampuan Raja, dan Pasif tidak aktif.')}</p>`
          : rules || original + plannedMoves(piece, id)}
      </article>
    </div>`;
}

/** Pilihan varian Custom beserta penjelasannya. */
function variantPicker(variant: Variant) {
  const options: [Variant, string, string][] = [
    ['basic', tr('Normal chess', 'Catur biasa'), tr('Anime heroes on a normal game of chess: no Attacks 2 and 3, no King Abilities, no Passives.', 'Karakter anime di catur biasa: tanpa jurus 2 dan 3, tanpa Kemampuan Raja, tanpa Pasif.')],
    ['role', tr('One per piece type', 'Satu per jenis'), tr('One hero for each piece type: all your Pawns are the same hero, so are both Knights, and so on.', 'Satu karakter per jenis bidak: semua Pion sama, kedua Kuda sama, dan seterusnya.')],
    ['free', tr('Every piece', 'Bebas per bidak'), tr('Every single piece can be a different hero.', 'Tiap bidak boleh memakai karakter berbeda.')],
  ];
  return `<div class="field">
    <p class="field-label">${tr('Variant', 'Varian')}</p>
    <div class="segmented" role="group" aria-label="${tr('Custom variant', 'Varian Custom')}">${options
      .map(([id, label]) => `<button type="button" data-variant="${id}" aria-pressed="${id === variant}">${label}</button>`)
      .join('')}</div>
    <p class="subtitle">${options.find(([id]) => id === variant)![2]}</p></div>`;
}

function characters(local = false) {
  const prefs = loadPrefs();
  // Lawan bot hanya mengatur tim sendiri.
  if (!local) team = 'w';
  const tabs = (['w', 'b'] as const)
    .map((c) => `<button type="button" data-team="${c}" aria-pressed="${c === team}">${c === 'w' ? tr('White team', 'Tim Putih') : tr('Black team', 'Tim Hitam')}</button>`)
    .join('');
  return `
    ${back('vs/custom')}
    <div class="title-row"><h2>${local ? tr('Set up both teams', 'Atur kedua tim') : tr('Set up heroes', 'Atur karakter')}</h2>
    ${local
      ? `<button type="button" class="button primary" data-opponent="local" data-mode="custom">${tr('Start playing', 'Mulai main')}</button>`
      : `<a class="button primary" href="#level/custom">${tr('Choose level', 'Lanjut pilih level')}</a>`}</div>
    <p class="subtitle">${local ? tr('Two players share this screen. Use the tabs to pick the heroes of White and of Black.', 'Dua pemain berbagi layar ini. Pakai tab untuk memilih karakter Putih dan Hitam.') : tr("This is your team, whichever color you play. The bot picks its heroes at random every game.", 'Ini tim Anda, apa pun warnanya. Bot memilih karakternya secara acak tiap permainan.')}</p>
    <div class="setup">${variantPicker(prefs.variant)}${banPicker()}</div>
    ${local ? `<div class="segmented">${tabs}</div>` : ''}
    ${picker(prefs.lineups[team], prefs.heroes[team], prefs.variant, activeBans(prefs), prefs.banOn && banning)}`;
}

function levels(current: Mode) {
  const prefs = loadPrefs();
  const colors = (['w', 'b'] as const)
    .map((c) => `<button type="button" data-color="${c}" aria-pressed="${c === prefs.color}">${c === 'w' ? tr('White', 'Putih') : tr('Black', 'Hitam')}</button>`)
    .join('');
  const list = LEVELS.map(
    (level) => `
      <button type="button" class="level${level.id === prefs.level ? ' chosen' : ''}" data-level="${level.id}" style="--n: ${level.id}" aria-pressed="${level.id === prefs.level}">
        <strong>${level.id}. ${level.name}</strong>
        <span class="stars" aria-hidden="true">${'★'.repeat(level.id)}${'☆'.repeat(5 - level.id)}</span>
        <span>${LEVEL_NOTES[level.id - 1]}</span>
      </button>`,
  ).join('');
  return `
    ${back(current === 'normal' ? 'vs/normal' : 'karakter')}
    <h2>${tr('Choose a level', 'Pilih level')}</h2>
    <p class="field-label">${tr('Your color', 'Warna Anda')}</p>
    <div class="segmented">${colors}</div>
    <div class="levels">${list}</div>
    <button type="button" class="button primary play-level" data-play="${current}">${tr('Play', 'Main')}</button>`;
}

// ----- Lobi online: tunggu teman bergabung, baru pilih sisi -----

interface Lobby {
  role: 'host' | 'guest';
  code: string;
  mode: Mode;
  peers: LobbyPeers;
  handle?: LobbyHandle;
  starting: boolean;
  error: string;
  /** Tanda siap milik tamu di layar ini. */
  ready: boolean;
  /** Pengaturan tuan rumah (dipakai tamu). */
  bans: string[];
  variant: Variant;
  hostColor: Color;
}
let lobby: Lobby | null = null;

const gameUrl = (id: string, mode: Mode) => `/${mode}.html?room=${id}`;
const inviteLink = (l: Lobby) => `${location.origin}/?lobby=${l.code}&mode=${l.mode}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Kode lobi tuan rumah tetap sama setelah halaman dimuat ulang, supaya link yang sudah dikirim tetap berlaku. */
function hostCode(mode: Mode): string {
  const saved = sessionStorage.getItem(`lobby:${mode}`);
  const code = saved ?? Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  sessionStorage.setItem(`lobby:${mode}`, code);
  return code;
}

/** Yang dibagikan layar ini ke lobi. */
function lobbyInfo(l: Lobby): LobbyInfo {
  if (l.role === 'guest') return { ready: l.ready ? settingsKey({ bans: l.bans, color: l.hostColor, variant: l.variant }) : '' };
  const prefs = loadPrefs();
  return { bans: activeBans(prefs), color: prefs.color, variant: prefs.variant };
}

const settingsKey = (s: LobbyInfo) => JSON.stringify([bansFrom(s.bans), s.color === 'b' ? 'b' : 'w', variantFrom(s.variant)]);

/** Untuk tuan rumah: teman siap dengan pengaturan yang sekarang, bukan yang lama. */
const friendReady = (l: Lobby) => l.peers.guest && l.peers.ready === settingsKey(lobbyInfo(l));

/** Kabar untuk tuan rumah: bunyi, dan judul tab kalau ia sedang membuka halaman lain. */
function notify(text: string) {
  playUi('start');
  if (document.hidden) document.title = `● ${text}`;
}
const PAGE_TITLE = tr('Anime Chess', 'Catur Anime');
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) document.title = PAGE_TITLE;
});

function enterLobby(route: string) {
  leaveLobby();
  const [kind, a, b] = route.split('/');
  const host = kind === 'host' && (a === 'normal' || a === 'custom');
  const guest = kind === 'join' && /^[a-z0-9]{6,12}$/.test(a ?? '') && (b === 'normal' || b === 'custom');
  if (!host && !guest) return;
  const mine: Lobby = {
    role: host ? 'host' : 'guest',
    code: host ? hostCode(a) : a,
    mode: (host ? a : b) as Mode,
    peers: { host: host, guest: !host, full: false },
    ready: false,
    variant: 'free',
    hostColor: 'w',
    starting: false,
    error: '',
    bans: [],
  };
  lobby = mine;
  if (!online) return;
  mine.handle = online.lobby(mine.code, mine.role, lobbyInfo(mine), {
    onPeers(peers) {
      const was = { guest: mine.peers.guest, ready: mine.role === 'host' && friendReady(mine) };
      mine.peers = peers;
      if (mine.role === 'host') {
        if (peers.guest && !was.guest) notify(tr('Your friend joined!', 'Teman sudah bergabung!'));
        else if (friendReady(mine) && !was.ready) notify(tr('Your friend is ready!', 'Teman sudah siap!'));
      } else if (peers.settings) {
        const agreed = lobbyInfo(mine).ready;
        mine.bans = bansFrom(peers.settings.bans);
        mine.variant = variantFrom(peers.settings.variant);
        mine.hostColor = peers.settings.color === 'b' ? 'b' : 'w';
        // Aturan berubah setelah tamu siap: ia harus melihat dan menyetujuinya lagi.
        if (mine.ready && agreed !== settingsKey(peers.settings)) {
          setReady(mine, false);
          mine.error = tr('The host changed the settings. Check them, then press Ready again.', 'Tuan rumah mengubah pengaturan. Periksa, lalu tekan Siap lagi.');
        }
      }
      if (lobby === mine) render();
    },
    // Hanya tamu yang menerima ini: tuan rumah sudah membuat ruangannya.
    onStart(msg) {
      if (mine.role !== 'guest' || lobby !== mine || mine.peers.full || !UUID.test(String(msg.room)) || (msg.mode !== 'normal' && msg.mode !== 'custom')) return;
      const prefs = loadPrefs(bansFrom(msg.bans));
      const guestColor: Color = msg.hostColor === 'w' ? 'b' : 'w';
      // Susunan yang dipilih di lobi ikut ke ruangan, apa pun warna yang didapat.
      localStorage.setItem(`lineup:${msg.room}`, JSON.stringify(prefs.lineups[prefs.color]));
      savePrefs({ color: guestColor, opponent: 'friend' });
      location.assign(gameUrl(msg.room, msg.mode));
    },
  });
}

function setReady(l: Lobby, ready: boolean) {
  l.ready = ready;
  l.error = '';
  l.handle?.announce(lobbyInfo(l));
}

function leaveLobby() {
  lobby?.handle?.leave();
  lobby = null;
}

function lobbyView() {
  const l = lobby;
  if (!l) return `${back('mode')}<p role="alert">${tr('That link is not valid.', 'Link itu tidak valid.')}</p>`;
  const head = `${back(l.role === 'host' ? `vs/${l.mode}` : '')}<h2>${l.mode === 'custom' ? 'Custom' : 'Normal'} · ${tr('Online', 'Online')}</h2>`;
  if (!online) return `${head}<p>${tr('Online mode is not set up. See the README.', 'Mode online belum diatur. Lihat README.')}</p>`;
  const prefs = prefsNow();
  const bans = l.role === 'host' ? activeBans(prefs) : l.bans;
  team = prefs.color;
  const heroes =
    l.mode === 'custom'
      ? `<p class="subtitle">${tr('Your heroes, from Queen to Pawn', 'Karakter Anda, dari Ratu sampai Pion')}</p>
         ${l.role === 'host'
           ? `<div class="setup">${variantPicker(prefs.variant)}${banPicker()}</div>`
           : `${bans.length ? `<p class="subtitle">${tr(`The host banned ${bans.length} heroes.`, `Tuan rumah melarang ${bans.length} karakter.`)}</p>` : ''}`}
         ${picker(prefs.lineups[team], prefs.heroes[team], l.role === 'host' ? prefs.variant : l.variant, bans, l.role === 'host' && prefs.banOn && banning)}`
      : '';
  const colors = (['w', 'b'] as const)
    .map((c) => `<button type="button" data-color="${c}" aria-pressed="${c === prefs.color}">${c === 'w' ? tr('White', 'Putih') : tr('Black', 'Hitam')}</button>`)
    .join('');
  let body: string;
  if (l.role === 'host' && !l.peers.guest) {
    body = `<p>${tr('Send this link to your friend:', 'Kirim link ini ke teman:')}</p>
       <input id="invite" readonly value="${inviteLink(l)}" aria-label="${tr('Invite link', 'Link undangan')}" />
       <button type="button" class="button" data-copy="1">${tr('Copy link', 'Salin link')}</button>
       <p role="status" class="waiting">${tr('Waiting for your friend to join…', 'Menunggu teman bergabung…')}</p>
       ${heroes}`;
  } else if (l.role === 'host') {
    body = `<p role="status"><strong>${tr('Your friend joined!', 'Teman sudah bergabung!')}</strong></p>
       <p class="subtitle">${friendReady(l) ? tr('Everyone is ready. You can start the game.', 'Semua sudah siap. Permainan bisa dimulai.') : tr('The game can start once your friend presses Ready.', 'Permainan bisa dimulai setelah teman menekan Siap.')}</p>
       <p class="subtitle">${tr('Your side', 'Sisi Anda')}</p>
       <div class="segmented">${colors}</div>
       <button type="button" class="button primary" data-start="1" ${l.starting || !friendReady(l) ? 'disabled' : ''}>${l.starting ? tr('Starting…', 'Memulai…') : friendReady(l) ? tr('Start game', 'Mulai permainan') : tr('Waiting for Ready', 'Menunggu teman siap')}</button>
       ${heroes}`;
  } else {
    const variants: Record<Variant, string> = { basic: tr('Normal chess', 'Catur biasa'), role: tr('One per piece type', 'Satu per jenis'), free: tr('Every piece', 'Bebas per bidak') };
    const rules = [l.hostColor === 'w' ? tr('You play Black', 'Anda Hitam') : tr('You play White', 'Anda Putih'), ...(l.mode === 'custom' ? [`${tr('Variant', 'Varian')}: ${variants[l.variant]}`] : [])].join(' · ');
    body = l.peers.full
      ? `<p role="status">${tr('This room already has two players. Ask the host for a new link.', 'Room ini sudah berisi dua pemain. Minta link baru ke tuan rumah.')}</p>`
      : l.peers.host
      ? `<p role="status" class="${l.ready ? 'waiting' : ''}">${l.ready ? tr('You are ready. Waiting for the host to start', 'Anda sudah siap. Menunggu tuan rumah memulai') : tr('Connected. Press Ready when you are done.', 'Tersambung. Tekan Siap kalau sudah selesai.')}</p>
         <p class="subtitle">${rules}</p>
         <button type="button" class="button${l.ready ? '' : ' primary'}" data-ready="1" aria-pressed="${l.ready}">${l.ready ? tr('Cancel ready', 'Batal siap') : tr('Ready', 'Siap')}</button>${heroes}`
      : `<p role="status" class="waiting">${tr('Looking for the host…', 'Mencari tuan rumah…')}</p>`;
  }
  const seat = (here: boolean, name: string, host: boolean, ready: boolean) => `<span class="${here ? 'here' : ''}${here && ready ? ' ready' : ''}">${name}<small>${
    !here ? tr('Not here yet', 'Belum datang') : host ? tr('Room master', 'Pemilik room') : ready ? tr('✓ Ready', '✓ Siap') : tr('Joined, not ready yet', 'Sudah masuk, belum siap')}</small></span>`;
  const you = tr('You', 'Anda');
  const friend = tr('Your friend', 'Teman');
  const seats = `<div class="panel-seats">${l.role === 'host' ? seat(true, you, true, false) + seat(l.peers.guest, friend, false, friendReady(l)) : seat(l.peers.host, friend, true, false) + seat(true, you, false, l.ready)}</div>`;
  return `${head}<section class="panel">${l.peers.full ? '' : seats}${body}</section><p role="alert">${l.error}</p>`;
}

async function startLobbyGame() {
  const l = lobby;
  if (!l?.handle || l.starting || !friendReady(l) || !online) return;
  l.starting = true;
  l.error = '';
  render();
  try {
    const prefs = loadPrefs();
    const color = prefs.color;
    const state = await online.create(color, l.mode);
    savePrefs({ opponent: 'friend' });
    await l.handle.start({ room: state.id, mode: l.mode, hostColor: color, bans: activeBans(prefs) });
    sessionStorage.removeItem(`lobby:${l.mode}`); // permainan berikutnya memakai link baru
    location.assign(gameUrl(state.id, l.mode));
  } catch (e) {
    l.error = (e as Error).message;
    l.starting = false;
    render();
  }
}

function render() {
  const route = location.hash.slice(1);
  const views: Record<string, () => string> = {
    mode,
    karakter: () => characters(),
    'karakter/lokal': () => characters(true),
    'level/normal': () => levels('normal'),
    'level/custom': () => levels('custom'),
    'vs/normal': () => versus('normal'),
    'vs/custom': () => versus('custom'),
  };
  const view = views[route] ?? (/^(host|join)\//.test(route) ? lobbyView : home);
  // Seluruh isi berasal dari data bawaan aplikasi, bukan masukan pengguna.
  app.innerHTML = view();
  app.dataset.view = route && (views[route] || /^(host|join)\//.test(route)) ? route : 'utama';
}

// Jeda sebentar supaya bunyi tombol mulai sempat terdengar sebelum halaman berganti.
const play = (mode: string) => void setTimeout(() => location.assign(mode === 'custom' ? '/custom.html' : '/normal.html'), 450);

// Info jurus dan pasif saat pilihan karakter atau bidaknya disorot.
bindTips(app, '[data-choose], [data-slot]', (el) => {
  const lineup = prefsNow().lineups[team];
  const [type, which] = (el.dataset.choose ?? el.dataset.slot!).split(':') as [PieceType, string];
  if (which === 'all') return null;
  const id = el.dataset.choose ? which : lineup[type as SlotType][Number(which)];
  return tipFor({ type, hero: heroOf(type === 'q' ? id : lineup.q), id });
});

app.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest('button');
  if (!button) return;
  const data = button.dataset;
  if (data.pick) {
    // Hanya panggungnya yang diganti, supaya posisi gulir dan fokus tetap.
    app.querySelector('#stage')!.innerHTML = stage(Number(data.pick));
    for (const other of app.querySelectorAll<HTMLElement>('[data-pick]')) other.ariaPressed = String(other === button);
    return;
  }
  // Level hanya dipilih; permainan baru mulai lewat tombol Play.
  if (data.level) savePrefs({ level: Number(data.level) });
  if (data.play) {
    savePrefs({ opponent: 'bot' });
    return play(data.play);
  }
  if (data.start) return void startLobbyGame();
  if (data.ready && lobby) setReady(lobby, !lobby.ready);
  if (data.copy) {
    const input = app.querySelector<HTMLInputElement>('#invite')!;
    input.select();
    void navigator.clipboard.writeText(input.value).then(() => (button.textContent = tr('Copied', 'Tersalin')));
    return;
  }
  if (data.opponent) {
    savePrefs({ opponent: data.opponent as Opponent });
    return play(data.mode!);
  }
  if (data.variant) savePrefs({ variant: data.variant as Variant });
  if (data.banOn) {
    savePrefs({ banOn: data.banOn === '1' });
    banning = data.banOn === '1' && !loadPrefs().bans.length; // daftar masih kosong: langsung pilih
  }
  if (data.banning) banning = data.banning === '1';
  if (data.ban) {
    const { bans } = loadPrefs();
    savePrefs({ bans: bans.includes(data.ban) ? bans.filter((id) => id !== data.ban) : bansFrom([...bans, data.ban]) });
  }
  if (data.team) {
    team = data.team as Color;
    slots = { p: 'all', n: 'all', b: 'all', r: 'all' };
  }
  if (data.piece) piece = data.piece as PieceType;
  if (data.form) showEvolved = data.form === '1';
  if (data.slot) {
    const [type, slot] = data.slot.split(':');
    slots[type as SlotType] = slot === 'all' ? 'all' : Number(slot);
  }
  if (data.color) savePrefs({ color: data.color as Color });
  if (data.choose) {
    const [type, id] = data.choose.split(':');
    savePick(team, type as PieceType, id, isSlotType(type as PieceType) ? slots[type as SlotType] : 'all');
  }
  if (lobby?.role === 'host' && (data.banOn || data.ban || data.color || data.variant)) lobby.handle?.announce(lobbyInfo(lobby));
  // Susunan diubah setelah siap: tandai belum siap lagi.
  if (lobby?.ready && data.choose) setReady(lobby, false);
  render();
  // Gambar ulang menghapus fokus; kembalikan ke tombol yang sama untuk pengguna keyboard.
  const [key] = Object.keys(data);
  if (key) app.querySelector<HTMLElement>(`button[data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${data[key]}"]`)?.focus();
});

window.addEventListener('hashchange', () => {
  hideTip();
  banning = false;
  enterLobby(location.hash.slice(1));
  render();
  window.scrollTo(0, 0);
});
applyTheme();
mountTopbar();
document.documentElement.lang = lang;
document.title = PAGE_TITLE;
// Link undangan lama mengarah ke "/?room=...".
const query = new URLSearchParams(location.search);
if (query.has('room')) location.replace(`/normal.html${location.search}`);
else {
  // Link undangan lobi: /?lobby=KODE&mode=custom
  if (query.has('lobby')) history.replaceState(null, '', `/#join/${query.get('lobby')}/${query.get('mode') === 'custom' ? 'custom' : 'normal'}`);
  enterLobby(location.hash.slice(1));
  render();
}
