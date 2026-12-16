import { lang, tr, type Lang } from './i18n';
import { saveLang } from './i18n-dom';
// Menu: halaman utama → mode → (karakter) → level → permainan. Navigasi memakai #hash.
import { bust, portrait } from './custom/art';
import { home, stage } from './home';
import { mountTopbar } from './topbar';
import { characterOf, heroOf, ROLE_NAME, ROSTER, ROSTER_KINGS, ROSTER_PAWNS, shownAs, SLOT_FILES, type Hero, type Lineup, type PieceType, type SlotType } from './custom/characters';
import { kingSheetOf, passiveName, sheetOf, type Sheet } from './custom/rules/describe';
import { LEVELS } from './levels';
import { online, type LobbyHandle } from './online';
import { loadPrefs, savePick, savePrefs, type Opponent } from './prefs';
import { applyTheme, currentTheme, saveTheme, THEMES } from './theme';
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

function mode() {
  const squad = ['luffy', 'sasuke', 'subaru'].map((id) => bust(id)).join('');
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
      ${door('#vs/normal', 'normal', 'Normal', '<b>♜︎</b><b>♚︎</b><b>♞︎</b>',
        tr('The chess you already know.', 'Catur yang sudah Anda kenal.'),
        [tr('Standard rules', 'Aturan biasa'), tr('5 bot levels', '5 level bot'), tr('Online with a friend', 'Online dengan teman')],
        tr('Play Normal', 'Main Normal'))}
      ${door('#vs/custom', 'custom', 'Custom', squad,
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
      ${card(bot, '🤖', tr('VS Bot', 'Lawan Bot'), current === 'custom' ? tr('Pick heroes and team, then a level.', 'Pilih karakter dan tim, lalu level.') : tr('Pick a level and your color.', 'Pilih level dan warna.'))}
      ${card(`#host/${current}`, '🧑‍🤝‍🧑', tr('With a friend', 'Dengan teman'), tr('Online. Send a link, then pick sides once they join.', 'Online. Kirim link, pilih sisi setelah teman bergabung.'))}
    </div>
    ${current === 'custom' ? `<a class="button" href="#karakter/lokal">${tr('2 players, 1 screen', '2 pemain 1 layar')}</a>` : ''}`;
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

/** Tombol pilihan karakter roster untuk satu jenis bidak. */
function choices(type: PieceType, lineup: Lineup) {
  const ids = ROSTER[type].map((c) => c.id);
  const slot = isSlotType(type) ? slots[type] : 0;
  const pressed = (id: string) =>
    isSlotType(type) && slot === 'all' ? lineup[type].every((x) => x === id) : id === currentId(type, lineup);
  return `<div class="choices">${ids
    .map((id) => {
      const hero = heroOf(type === 'q' ? id : lineup.q);
      const shown = shownAs(type, hero, id);
      return `<button type="button" data-choose="${type}:${id}" aria-pressed="${pressed(id)}" title="${shown.anime}">
        ${portrait(shown.image, team)}<span>${shown.name.split(',')[0]}</span></button>`;
    })
    .join('')}</div>`;
}

/** Deretan bidak sejenis (mis. 8 Pion a–h) untuk memilih bidak mana yang diatur. */
function slotStrip(type: SlotType, lineup: Lineup, hero: Hero) {
  const files = SLOT_FILES[type];
  const all = `<button type="button" data-slot="${type}:all" aria-pressed="${slots[type] === 'all'}">${tr('All', 'Semua')}</button>`;
  const each = lineup[type].map((id, i) => {
    const shown = shownAs(type, hero, id);
    return `<button type="button" data-slot="${type}:${i}" aria-pressed="${slots[type] === i}" title="${shown.name}">
      ${portrait(shown.image, team)}<span>${files[i]}</span></button>`;
  });
  return `<div class="slots" role="group" aria-label="${tr('Which piece', 'Bidak mana')}">${all}${each.join('')}</div>`;
}

/** Aturan roster (Pion, Kuda, Gajah, Benteng) yang sudah berjalan di permainan. */
function rosterRules(type: PieceType, id: string) {
  const base = sheetOf(id, false);
  if (!base) return '';
  const list = (sheet: Sheet, evolved: boolean) => `
    <p>${tr('Moves', 'Gerak')}: ${sheet.move}.</p>
    <ol class="attacks">${sheet.attacks.map((a) => `<li><strong>${a.name}</strong> (${a.cost} ${tr('energy', 'energi')}): ${a.text}</li>`).join('')}</ol>
    ${sheet.passives.map((p) => `<p class="passive">${tr('Passive', 'Pasif')} — ${passiveName(id, evolved)}: ${p}.</p>`).join('')}`;
  const roster = ROSTER_PAWNS.find((c) => c.id === id);
  const evo = sheetOf(id, true);
  if (type !== 'p' || !roster || !evo) return list(base, false);
  return `
    ${list(base, false)}
    <p>${tr('Evolves', 'Evolusi')}: ${base.evolve}.</p>
    <details class="planned">
      <summary>${tr('Evolved form', 'Wujud evolusi')}: ${roster.evolution.name}</summary>
      ${list(evo, true)}
    </details>`;
}

/** Kemampuan Raja roster yang berjalan di permainan. */
function kingRules(id: string) {
  const sheet = kingSheetOf(id);
  if (!sheet) return '';
  return `
    <p>${tr('Moves', 'Gerak')}: ${sheet.move}.</p>
    <p><strong>${sheet.ability.name}</strong>: ${sheet.ability.text}. <em>${sheet.ability.when}.</em></p>
    ${sheet.passives.map((p) => `<p class="passive">${tr('Passive', 'Pasif')} — ${passiveName(id, false)}: ${p}.</p>`).join('')}`;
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

function characters(local = false) {
  const prefs = loadPrefs();
  const lineup = prefs.lineups[team];
  const hero = prefs.heroes[team];
  const tabs = (['w', 'b'] as const)
    .map((c) => `<button type="button" data-team="${c}" aria-pressed="${c === team}">${c === 'w' ? tr('White team', 'Tim Putih') : tr('Black team', 'Tim Hitam')}</button>`)
    .join('');
  const cards = PIECES.map(([type, piece]) => {
    const id = currentId(type, lineup);
    const c = characterOf(type, hero);
    const shown = shownAs(type, hero, id);
    const rules = type === 'k' ? kingRules(id) : rosterRules(type, id);
    const original = `
          <p>${c.movement}</p>
          <p><strong>${c.skillName}</strong> (${c.cost} ${tr('energy', 'energi')}): ${c.description}</p>
          ${c.passive ? `<p class="passive">${tr('Passive', 'Pasif')}: ${c.passive}</p>` : ''}`;
    return `
      <article class="character wide">
        <div class="character-art">${portrait(shown.image, team)}</div>
        <div>
          <p class="piece-name">${piece}</p>
          <h3>${shown.name}</h3>
          <p class="anime">${shown.anime}</p>
          ${rules || original + plannedMoves(type, id)}
        </div>
        ${isSlotType(type) ? slotStrip(type, lineup, hero) : ''}
        ${choices(type, lineup)}
      </article>`;
  }).join('');
  return `
    ${back('vs/custom')}
    <h2>${local ? tr('Set up both teams', 'Atur kedua tim') : tr('Set up heroes', 'Atur karakter')}</h2>
    ${local ? `<p class="subtitle">${tr('Two players share this screen. Use the tabs to pick the heroes of White and of Black.', 'Dua pemain berbagi layar ini. Pakai tab untuk memilih karakter Putih dan Hitam.')}</p>` : ''}
    <p class="subtitle">${tr(
      'Pick a hero for every piece; each Pawn, Knight, Bishop and Rook can be different. Every piece plays with its own attacks and passives (Pawns also evolve), and every King has its own King Ability. Online games still use the original skills for now.',
      'Pilih karakter untuk tiap bidak; tiap Pion, Kuda, Gajah, dan Benteng boleh berbeda. Semua bidak bermain dengan serangan dan pasifnya sendiri (Pion juga berevolusi), dan tiap Raja punya Kemampuan Raja sendiri. Main online untuk sementara masih memakai jurus bawaan.',
    )}</p>
    <div class="segmented">${tabs}</div>
    <div class="roster">${cards}</div>
    ${local
      ? `<button type="button" class="button primary" data-opponent="local" data-mode="custom">${tr('Start playing', 'Mulai main')} →</button>`
      : `<a class="button primary" href="#level/custom">${tr('Choose level', 'Lanjut pilih level')} →</a>`}`;
}

function levels(current: Mode) {
  const prefs = loadPrefs();
  const colors = (['w', 'b'] as const)
    .map((c) => `<button type="button" data-color="${c}" aria-pressed="${c === prefs.color}">${c === 'w' ? tr('White', 'Putih') : tr('Black', 'Hitam')}</button>`)
    .join('');
  const list = LEVELS.map(
    (level) => `
      <button type="button" class="level${level.id === prefs.level ? ' chosen' : ''}" data-level="${level.id}" data-mode="${current}">
        <strong>${level.id}. ${level.name}</strong>
        <span class="stars" aria-hidden="true">${'★'.repeat(level.id)}${'☆'.repeat(5 - level.id)}</span>
        <span>${LEVEL_NOTES[level.id - 1]}</span>
      </button>`,
  ).join('');
  return `
    ${back(current === 'normal' ? 'vs/normal' : 'karakter')}
    <h2>${tr('Choose a level', 'Pilih level')}</h2>
    <p class="subtitle">${tr('Your color', 'Warna Anda')}</p>
    <div class="segmented">${colors}</div>
    <div class="stack">${list}</div>`;
}

// ----- Lobi online: tunggu teman bergabung, baru pilih sisi -----

interface Lobby {
  role: 'host' | 'guest';
  code: string;
  mode: Mode;
  peers: { host: boolean; guest: boolean };
  handle?: LobbyHandle;
  starting: boolean;
  error: string;
}
let lobby: Lobby | null = null;

const gameUrl = (id: string, mode: Mode) => `/${mode}.html?room=${id}`;
const inviteLink = (l: Lobby) => `${location.origin}/?lobby=${l.code}&mode=${l.mode}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function enterLobby(route: string) {
  leaveLobby();
  const [kind, a, b] = route.split('/');
  const host = kind === 'host' && (a === 'normal' || a === 'custom');
  const guest = kind === 'join' && /^[a-z0-9]{6,12}$/.test(a ?? '') && (b === 'normal' || b === 'custom');
  if (!host && !guest) return;
  const mine: Lobby = {
    role: host ? 'host' : 'guest',
    code: host ? Math.random().toString(36).slice(2, 10).padEnd(8, '0') : a,
    mode: (host ? a : b) as Mode,
    peers: { host: host, guest: !host },
    starting: false,
    error: '',
  };
  lobby = mine;
  if (!online) return;
  mine.handle = online.lobby(mine.code, mine.role, {
    onPeers(peers) {
      mine.peers = peers;
      if (lobby === mine) render();
    },
    // Hanya tamu yang menerima ini: tuan rumah sudah membuat ruangannya.
    onStart(msg) {
      if (mine.role !== 'guest' || lobby !== mine || !UUID.test(String(msg.room)) || (msg.mode !== 'normal' && msg.mode !== 'custom')) return;
      const prefs = loadPrefs();
      const guestColor: Color = msg.hostColor === 'w' ? 'b' : 'w';
      savePick(guestColor, 'q', prefs.lineups[prefs.color].q);
      savePrefs({ color: guestColor, opponent: 'friend' });
      location.assign(gameUrl(msg.room, msg.mode));
    },
  });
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
  const prefs = loadPrefs();
  team = prefs.color;
  const queen = characterOf('q', prefs.heroes[team]);
  const queens =
    l.mode === 'custom'
      ? `<p class="subtitle">${tr('Your Queen', 'Ratu Anda')}</p>
         ${choices('q', prefs.lineups[team])}
         <p class="subtitle">${queen.skillName}: ${queen.description}</p>`
      : '';
  const colors = (['w', 'b'] as const)
    .map((c) => `<button type="button" data-color="${c}" aria-pressed="${c === prefs.color}">${c === 'w' ? tr('White', 'Putih') : tr('Black', 'Hitam')}</button>`)
    .join('');
  let body: string;
  if (l.role === 'host' && !l.peers.guest) {
    body = `<p>${tr('Send this link to your friend:', 'Kirim link ini ke teman:')}</p>
       <input id="invite" readonly value="${inviteLink(l)}" aria-label="${tr('Invite link', 'Link undangan')}" />
       <button type="button" class="button" data-copy="1">${tr('Copy link', 'Salin link')}</button>
       <p role="status" class="waiting">${tr('Waiting for your friend to join…', 'Menunggu teman bergabung…')}</p>`;
  } else if (l.role === 'host') {
    body = `<p role="status"><strong>${tr('Your friend joined!', 'Teman sudah bergabung!')}</strong></p>
       <p class="subtitle">${tr('Your side', 'Sisi Anda')}</p>
       <div class="segmented">${colors}</div>
       ${queens}
       <button type="button" class="button primary" data-start="1" ${l.starting ? 'disabled' : ''}>${l.starting ? tr('Starting…', 'Memulai…') : tr('Start game', 'Mulai permainan')}</button>`;
  } else {
    body = l.peers.host
      ? `<p role="status" class="waiting">${tr('Connected. Waiting for the host to pick sides…', 'Tersambung. Menunggu tuan rumah memilih sisi…')}</p>${queens}`
      : `<p role="status" class="waiting">${tr('Looking for the host…', 'Mencari tuan rumah…')}</p>`;
  }
  return `${head}<section class="panel">${body}</section><p role="alert">${l.error}</p>`;
}

async function startLobbyGame() {
  const l = lobby;
  if (!l?.handle || l.starting || !online) return;
  l.starting = true;
  l.error = '';
  render();
  try {
    const color = loadPrefs().color;
    const state = await online.create(color, l.mode);
    savePrefs({ opponent: 'friend' });
    await l.handle.start({ room: state.id, mode: l.mode, hostColor: color });
    location.assign(gameUrl(state.id, l.mode));
  } catch (e) {
    l.error = (e as Error).message;
    l.starting = false;
    render();
  }
}

function settings() {
  const themes = THEMES.map(
    (t) => `<button type="button" data-set-theme="${t.id}" aria-pressed="${t.id === currentTheme()}">
      <span class="swatch" data-theme="${t.id}"><i></i><i></i></span>${t.name}</button>`,
  ).join('');
  return `
    ${back('')}
    <h2>${tr('Settings', 'Pengaturan')}</h2>
    <p class="subtitle">${tr('Language', 'Bahasa')}</p>
    <div class="segmented">
      <button type="button" data-lang="en" aria-pressed="${lang === 'en'}">English</button>
      <button type="button" data-lang="id" aria-pressed="${lang === 'id'}">Bahasa Indonesia</button>
    </div>
    <p class="subtitle">${tr('Color theme', 'Tema warna')}</p>
    <div class="themes">${themes}</div>
    <p class="credit">${tr('Normal mode bot', 'Bot mode Normal')}: <a href="https://github.com/nmrugg/stockfish.js">Stockfish.js</a> (<a href="/engine/Copying.txt">GPLv3</a>)</p>`;
}

function render() {
  const route = location.hash.slice(1);
  const views: Record<string, () => string> = {
    mode,
    karakter: () => characters(),
    'karakter/lokal': () => characters(true),
    'level/normal': () => levels('normal'),
    'level/custom': () => levels('custom'),
    pengaturan: settings,
    'vs/normal': () => versus('normal'),
    'vs/custom': () => versus('custom'),
  };
  const view = views[route] ?? (/^(host|join)\//.test(route) ? lobbyView : home);
  // Seluruh isi berasal dari data bawaan aplikasi, bukan masukan pengguna.
  app.innerHTML = view();
  app.dataset.view = route && (views[route] || /^(host|join)\//.test(route)) ? route : 'utama';
}

const play = (mode: string) => location.assign(mode === 'custom' ? '/custom.html' : '/normal.html');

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
  if (data.level) {
    savePrefs({ level: Number(data.level), opponent: 'bot' });
    return play(data.mode!);
  }
  if (data.start) return void startLobbyGame();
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
  if (data.lang) return saveLang(data.lang as Lang);
  if (data.team) {
    team = data.team as Color;
    slots = { p: 'all', n: 'all', b: 'all', r: 'all' };
  }
  if (data.slot) {
    const [type, slot] = data.slot.split(':');
    slots[type as SlotType] = slot === 'all' ? 'all' : Number(slot);
  }
  if (data.color) savePrefs({ color: data.color as Color });
  if (data.choose) {
    const [type, id] = data.choose.split(':');
    savePick(team, type as PieceType, id, isSlotType(type as PieceType) ? slots[type as SlotType] : 'all');
  }
  if (data.setTheme) saveTheme(data.setTheme);
  render();
  // Gambar ulang menghapus fokus; kembalikan ke tombol yang sama untuk pengguna keyboard.
  const [key] = Object.keys(data);
  if (key) app.querySelector<HTMLElement>(`button[data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${data[key]}"]`)?.focus();
});

window.addEventListener('hashchange', () => {
  enterLobby(location.hash.slice(1));
  render();
  window.scrollTo(0, 0);
});
applyTheme();
mountTopbar();
document.documentElement.lang = lang;
document.title = tr('Anime Chess', 'Catur Anime');
// Link undangan lama mengarah ke "/?room=...".
const query = new URLSearchParams(location.search);
if (query.has('room')) location.replace(`/normal.html${location.search}`);
else {
  // Link undangan lobi: /?lobby=KODE&mode=custom
  if (query.has('lobby')) history.replaceState(null, '', `/#join/${query.get('lobby')}/${query.get('mode') === 'custom' ? 'custom' : 'normal'}`);
  enterLobby(location.hash.slice(1));
  render();
}
