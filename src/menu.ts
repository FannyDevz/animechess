import { lang, tr } from './i18n';
// Menu: beranda → permainan baru → cari lawan, teman, atau bot. Navigasi memakai #hash.
import { closeX } from './confirm';
import { portrait, poster } from './custom/art';
import { playBoard } from './demo-board';
import { home, profile, showBoard } from './home';
import { rarityTag } from './custom/rarity';
import { bindTips, hideTip, howToRead, tipFor } from './custom/tip';
import { mountTopbar } from './topbar';
import { banLimit, bansFrom, characterOf, heroOf, ROLE_NAME, ROSTER, ROSTER_KINGS, ROSTER_PAWNS, shownAs, SLOT_FILES, type Hero, type Lineup, type PieceType, type SlotType, uniformLineup, variantFrom, type Variant } from './custom/characters';
import { kingSheetOf, passiveName, sheetOf, type Sheet as RuleSheet } from './custom/rules/describe';
import { LEVELS } from './levels';
import { online, type LobbyHandle, type LobbyInfo, type LobbyPeers } from './online';
import { accountsOn, escape, openAccount, quitAccount, signedIn, userName } from './account';
import { addFriend, findFriend, friendButton, friendsView, invite, onlineFriends, paint as paintFriends } from './friends';
import { ladderView, loadLadder, loadOwn, paintLadder, paintOwn, pickLadder } from './ladder';
import { hideLoader, showLoader } from './loader';
import { changelog, other, privacy, showPromo, terms } from './other';
import { openSettings } from './settings';
import { turnPage } from './pager';
import { joinRoute, makeCode } from './room-code';
import { botMatchUrl } from './bot-match';
import { BOT_AFTER_MS, CLOCKS, QUEUE_CLOCKS, clockFrom, clockMs, type ClockId } from './clocks';
import { playUi } from './custom/ui-sound';
import { activeBans, loadPrefs, MODE_NAME, savePick, savePrefs, type Mode, type Opponent } from './prefs';
import './style.css';

type Color = 'w' | 'b';

const app = document.getElementById('menu')!;
app.innerHTML = '<div id="stage"></div><section id="panel"></section>';
const stage = document.getElementById('stage')!;
const panel = document.getElementById('panel')!;
/** Lembar bawah (di layar lebar: modal) untuk pilihan dan detail; isinya digambar ulang bersama halaman. */
const sheetEl = Object.assign(document.createElement('dialog'), { className: 'confirm choose sheet' });
app.append(sheetEl);
type Sheet = '' | 'color' | 'clock' | 'rated' | 'variant' | 'bans' | 'invite' | 'code' | 'hero';
let sheet: Sheet = '';
let sheetDrawn = '';
/** Karakter yang sedang dibaca di lembar 'hero'. */
let peek = '';
let team: Color = 'w'; // tim yang sedang diatur di halaman karakter

const LEVEL_NOTES = [
  tr('Just learning.', 'Baru belajar.'), tr('Relaxed.', 'Santai.'), tr('An even match.', 'Lawan seimbang.'), tr('Rarely slips.', 'Jarang salah.'), tr('No mercy.', 'Tanpa ampun.'),
];
const PIECES: [PieceType, string][] = [
  ['q', tr('Queen', 'Ratu')], ['k', tr('King', 'Raja')], ['r', tr('Rook', 'Benteng')], ['b', tr('Bishop', 'Gajah')], ['n', tr('Knight', 'Kuda')], ['p', tr('Pawn', 'Pion')],
];

const back = (hash: string) => `<a class="back" href="#${hash}"><span aria-hidden="true">‹</span>${tr('Back', 'Kembali')}</a>`;

/** Satu layar untuk memulai: mode, jam, jenis permainan, lalu lawannya. */
/** Kartu menuju Atur karakter, memperlihatkan tim sendiri: satu karakter dari tiap jenis bidak. */
function teamCard() {
  const { lineups, heroes } = loadPrefs();
  const faces = PIECES.map(([type]) => portrait(shownAs(type, heroes.w, isSlotType(type) ? lineups.w[type][0] : lineups.w[type]).image, 'w')).join('');
  return `<a class="team-card" href="#karakter">
    <span><strong>${tr('Set up my heroes', 'Atur karakter saya')}</strong><i aria-hidden="true">›</i></span>
    <span class="team-faces" aria-hidden="true">${faces}</span></a>`;
}

function newGame() {
  const prefs = loadPrefs([]);
  const { mode } = prefs;
  const clock = queueClock();
  const rated = prefs.rated && signedIn();
  const card = (id: Mode, art: string, note: string) => `<button type="button" class="mode-card" data-go="${id}" aria-pressed="${id === mode}">
    <span class="mode-art" aria-hidden="true">${art}</span><strong>${MODE_NAME[id]}</strong><small>${note}</small></button>`;
  return `
    ${back('')}<h2>${tr('New game', 'Permainan baru')}</h2>
    <div class="mode-cards" role="group" aria-label="Mode">
      ${card('custom', portrait('sasuke', 'w'), tr('Fighters with skills', 'Petarung berjurus'))}
      ${card('normal', '<span class="piece white">♞\uFE0E</span>', tr('Classic chess', 'Catur biasa'))}
    </div>
    ${mode === 'custom' ? teamCard() : ''}
    <div class="field">
      <p class="field-label">${tr('Clock', 'Jam')}</p>
      <div class="segmented" role="group" aria-label="${tr('Clock', 'Jam')}">${QUEUE_CLOCKS.map((c) => `<button type="button" data-clock="${c}" aria-pressed="${c === clock}">${c}</button>`).join('')}</div>
      <p class="subtitle">${clockLabel(clock)}</p>
    </div>
    ${accountsOn() ? `<div class="field">
      <p class="field-label">${tr('Game type', 'Jenis permainan')}</p>
      <div class="segmented" role="group" aria-label="${tr('Game type', 'Jenis permainan')}">
        <button type="button" data-rated="0" aria-pressed="${!rated}">${tr('Casual', 'Santai')}</button>
        <button type="button" data-rated="1" aria-pressed="${rated}" ${signedIn() ? '' : 'disabled'}>${tr('Ranked', 'Peringkat')}</button></div>
      <p class="subtitle">${!signedIn() ? tr('Sign in to play ranked.', 'Masuk akun dulu untuk bermain peringkat.')
        : rated ? tr('You meet players near your rating, and the result changes it.', 'Anda bertemu pemain yang nilainya dekat, dan hasilnya mengubah nilai Anda.')
        : tr('Ratings do not change.', 'Nilai peringkat tidak berubah.')}</p></div>` : ''}
    <div class="ways">
      <a class="button" href="#level/${mode}">${tr('Play the computer', 'Lawan komputer')}</a>
      <a class="button" href="#host/${mode}">${tr('Create a room', 'Buat room')}</a>
      ${online ? `<button type="button" data-sheet="code">${tr('Enter a room code', 'Masukkan kode room')}</button>` : ''}
      ${mode === 'custom' ? `<a class="button" href="#karakter/lokal">${tr('Two players, one screen', 'Dua pemain, satu layar')}</a>`
        : `<button type="button" class="button" data-opponent="local" data-mode="normal">${tr('Two players, one screen', 'Dua pemain, satu layar')}</button>`}
      ${mode === 'custom' ? `<a class="button" href="/custom.html?belajar">${tr('Learn Anime mode', 'Belajar mode Anime')}</a>` : ''}
    </div>
    ${online ? `<div class="sticky"><button type="button" class="button primary big" data-seek="${mode}">${tr('Find an opponent', 'Cari lawan')}</button></div>` : ''}`;
}

/** Alamat lama #vs/<mode>, dipakai setelah permainan online selesai. */
const newGameIn = (mode: Mode) => () => {
  savePrefs({ mode });
  return newGame();
};

/** Bidak yang sedang diatur per jenis: urutan bidak, atau 'all' untuk semua bidak sejenis. */
let slots: Record<SlotType, number | 'all'> = { p: 'all', n: 'all', b: 'all', r: 'all' };
const isSlotType = (type: PieceType): type is SlotType => type !== 'q' && type !== 'k';

/** Karakter yang sedang ditampilkan untuk satu jenis bidak. */
function currentId(type: PieceType, lineup: Lineup): string {
  if (!isSlotType(type)) return lineup[type];
  const slot = slots[type];
  return lineup[type][slot === 'all' ? 0 : slot];
}

/** Pilihan pemain; tamu di lobi mengikuti ban list tuan rumah. */
const prefsNow = () => loadPrefs(lobby?.role === 'guest' ? lobby.bans : undefined);

/** Lembar ban list: sakelar, jenis bidak beserta jumlah larangannya, lalu karakternya. */
function banSheet() {
  const { banOn, bans } = loadPrefs();
  const button = (on: boolean, label: string) => `<button type="button" data-ban-on="${on ? 1 : 0}" aria-pressed="${on === banOn}">${label}</button>`;
  const count = (type: PieceType) => ROSTER[type].filter((c) => bans.includes(c.id)).length;
  const full = count(piece) >= banLimit(piece);
  const tabs = PIECES.map(([type, label]) => `<button type="button" data-piece="${type}" aria-pressed="${type === piece}">${label}<small>${count(type)}/${banLimit(type)}</small></button>`).join('');
  const heroes = ROSTER[piece].map((c) => {
    const shown = shownAs(piece, 'penyihir', c.id);
    const banned = bans.includes(c.id);
    return `<button type="button" data-ban="${c.id}" aria-pressed="${banned}" class="${banned ? 'banned' : ''}" ${full && !banned ? 'disabled' : ''} aria-label="${shown.name} (${shown.anime})${banned ? `, ${tr('banned', 'dilarang')}` : ''}">
      ${portrait(shown.image, 'w')}<span>${shown.name.split(',')[0]}</span>${rarityTag(c.id)}</button>`;
  }).join('');
  return `<h2 id="sheet-title">Ban list</h2>
    <p>${tr('Banned heroes cannot be used by either team.', 'Karakter yang dilarang tidak bisa dipakai kedua tim.')}</p>
    <div class="segmented" role="group" aria-label="Ban list">${button(false, tr('Off', 'Mati'))}${button(true, tr('On', 'Aktif'))}</div>
    ${banOn ? `
    <div class="ban-types" role="group" aria-label="${tr('Piece type', 'Jenis bidak')}">${tabs}</div>
    <p class="subtitle">${full ? tr('This piece type has reached its limit. Unban one to ban another.', 'Jenis bidak ini sudah penuh. Bebaskan satu untuk melarang yang lain.') : `${tr('Tap to ban or unban.', 'Ketuk untuk melarang atau membolehkan.')} ${howToRead(tr('a hero', 'karakter'))} ${tr('to read its skills.', 'untuk membaca jurusnya.')}`}</p>
    <div class="choices">${heroes}</div>` : ''}
    <div class="sheet-foot">${banOn && bans.length ? `<button type="button" data-ban-clear="1">${tr(`Clear all (${bans.length})`, `Hapus semua (${bans.length})`)}</button>` : ''}
    <button type="button" class="button primary" data-sheet-close="1">${tr('Done', 'Selesai')}</button></div>`;
}

// ----- Baris pengaturan: nilainya terlihat di halaman, pilihannya dibuka di lembar -----

const VARIANTS: [Variant, string, string][] = [
  ['free', tr('Every piece', 'Bebas per bidak'), tr('Every single piece can be a different hero.', 'Tiap bidak boleh memakai karakter berbeda.')],
  ['role', tr('One per piece type', 'Satu per jenis'), tr('One hero for each piece type: all your Pawns are the same hero, so are both Knights, and so on.', 'Satu karakter per jenis bidak: semua Pion sama, kedua Kuda sama, dan seterusnya.')],
  ['basic', tr('Normal chess', 'Catur biasa'), tr('Anime heroes on a normal game of chess: no Attacks 2 and 3, no King Abilities, no Passives.', 'Karakter anime di catur biasa: tanpa jurus 2 dan 3, tanpa Kemampuan Raja, tanpa Pasif.')],
];
const variantName = (id: Variant) => VARIANTS.find(([v]) => v === id)![1];
const sideName = (color: Color) => (color === 'w' ? tr('White', 'Putih') : tr('Black', 'Hitam'));
const clockName = (id: ClockId) => id || tr('No clock', 'Tanpa jam');
const banText = (count: number) => (count ? tr(`${count} banned`, `${count} dilarang`) : tr('Off', 'Mati'));

/** Satu baris; tanpa `key` hanya untuk dibaca (tamu di room). */
function settingRow(key: Sheet, label: string, value: string, note = '') {
  const text = `<span>${label}${note ? `<small>${note}</small>` : ''}</span><b>${value}</b>`;
  return key ? `<button type="button" class="setting" data-sheet="${key}" aria-haspopup="dialog">${text}<i aria-hidden="true">›</i></button>` : `<p class="setting">${text}</p>`;
}
const teamRules = () => {
  const prefs = loadPrefs();
  return settingRow('variant', tr('Variant', 'Varian'), variantName(prefs.variant)) + settingRow('bans', 'Ban list', banText(activeBans(prefs).length));
};

function optionSheet(title: string, attr: string, current: string, options: [value: string, label: string, detail: string, disabled?: boolean][]) {
  return `${closeX('data-sheet-close="1"')}<h2 id="sheet-title">${title}</h2><div class="choose-list">${options.map(([value, label, detail, disabled]) => `
    <button type="button" class="choose-item" data-${attr}="${value}" aria-pressed="${value === current}" ${disabled ? 'disabled' : ''}>
      <span class="choose-top"><strong>${label}</strong></span>${detail ? `<span class="choose-detail">${detail}</span>` : ''}</button>`).join('')}</div>`;
}

function sheetHtml(): string {
  const prefs = prefsNow();
  const block = lobby ? ratedBlock(lobby.mode) : '';
  const close = closeX('data-sheet-close="1"');
  switch (sheet) {
    case 'bans': return banSheet();
    case 'variant': return optionSheet(tr('Variant', 'Varian'), 'variant', prefs.variant, VARIANTS);
    case 'color': return optionSheet(tr('Your side', 'Sisi Anda'), 'color', prefs.color, [['w', sideName('w'), tr('You move first.', 'Anda melangkah lebih dulu.')], ['b', sideName('b'), tr('Your friend moves first.', 'Teman melangkah lebih dulu.')]]);
    case 'clock': return optionSheet(tr('Clock', 'Jam'), 'clock', prefs.clock || 'off', CLOCKS.map((c) => [c || 'off', clockName(c), c ? clockLabel(c) : tr('Think as long as you like. Not available for ranked games.', 'Berpikir tanpa batas waktu. Tidak bisa untuk permainan peringkat.')]));
    case 'rated': return optionSheet(tr('Game type', 'Jenis permainan'), 'rated', lobby && ratedNow(lobby.mode) ? '1' : '0', [
      ['0', tr('Casual', 'Santai'), tr('Ratings do not change.', 'Nilai peringkat tidak berubah.')],
      ['1', tr('Ranked', 'Peringkat'), block || tr('The result changes both ratings.', 'Hasilnya mengubah nilai kalian berdua.'), !!block]]);
    case 'invite': return `${close}<h2 id="sheet-title">${tr('Invite a friend', 'Ajak teman')}</h2><div data-friends="invite"></div><p id="sheet-note" role="status"></p>`;
    case 'code': return `${close}<h2 id="sheet-title">${tr('Enter a room code', 'Masukkan kode room')}</h2>
      <p>${tr('Ask the room master for the 7-character code.', 'Minta kode 7 huruf atau angka ke pemilik room.')}</p>
      <form class="code-form" data-join-code>
        <label for="room-code">${tr('Room code', 'Kode room')}</label>
        <input id="room-code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="200" required />
        <p id="sheet-note" role="status"></p>
        <button class="button primary">${tr('Join', 'Gabung')}</button></form>`;
    case 'hero': {
      const [type, id] = peek.split(':') as [PieceType, string];
      const lineup = prefs.lineups[team];
      const used = isSlotType(type) && slots[type] === 'all' ? lineup[type].every((x) => x === id) : id === currentId(type, lineup);
      return `${heroDetail(type, prefs.heroes[team], id, lobby?.role === 'guest' ? lobby.variant : prefs.variant)}
        <div class="sheet-foot"><button type="button" data-sheet-close="1">${tr('Back', 'Kembali')}</button>
        <button type="button" class="button primary" data-choose="${peek}" ${used ? 'disabled' : ''}>${used ? tr('In use', 'Sedang dipakai') : tr('Use this hero', 'Pakai karakter ini')}</button></div>`;
    }
    default: return '';
  }
}

function drawSheet() {
  if (!sheet) return;
  const html = sheetHtml();
  sheetEl.setAttribute('aria-labelledby', 'sheet-title');
  // Kabar dari lobi menggambar ulang halaman; yang sedang diketik di lembar tidak boleh ikut hilang.
  if (html !== sheetDrawn || !sheetEl.open) {
    const top = sheetEl.scrollTop;
    sheetEl.innerHTML = sheetDrawn = html;
    sheetEl.scrollTop = top;
    if (sheet === 'invite') paintFriends();
  }
  if (!sheetEl.open) sheetEl.showModal();
}
/** Menutup lembar dan mengembalikan fokus ke tombol pembukanya. */
function closeSheet() {
  const from = sheet;
  sheet = '';
  sheetDrawn = '';
  sheetEl.close();
  if (from) panel.querySelector<HTMLElement>(from === 'hero' ? `[data-choose="${peek}"]` : `[data-sheet="${from}"]`)?.focus({ preventScroll: true });
}
sheetEl.addEventListener('cancel', (event) => {
  event.preventDefault(); // Esc dan tombol Back Android
  closeSheet();
});

/** Tombol pilihan karakter roster untuk satu jenis bidak. */
function choices(type: PieceType, lineup: Lineup, bans: readonly string[]) {
  const ids = ROSTER[type].map((c) => c.id);
  const slot = isSlotType(type) ? slots[type] : 0;
  const pressed = (id: string) =>
    isSlotType(type) && slot === 'all' ? lineup[type].every((x) => x === id) : id === currentId(type, lineup);
  return `<div class="choices">${ids
    .map((id) => {
      const hero = heroOf(type === 'q' ? id : lineup.q);
      const shown = shownAs(type, hero, id);
      const banned = bans.includes(id);
      return `<button type="button" data-choose="${type}:${id}" aria-pressed="${pressed(id)}" ${banned ? 'disabled' : ''} class="${banned ? 'banned' : ''}" aria-label="${shown.name} (${shown.anime})${banned ? `, ${tr('banned', 'dilarang')}` : ''}">
        ${portrait(shown.image, team)}<span>${shown.name.split(',')[0]}</span><small class="from">${shown.anime}</small>${rarityTag(id)}</button>`;
    })
    .join('')}</div>`;
}

/** Baris awal bidak sejenis, digambar seperti petak papan (mis. 8 Pion a sampai h), untuk memilih bidak mana yang diatur. */
function slotStrip(type: SlotType, lineup: Lineup, hero: Hero) {
  const files = SLOT_FILES[type];
  const label = PIECES.find(([t]) => t === type)![1];
  const all = slots[type] === 'all';
  const squares = lineup[type].map((id, i) => {
    const shown = shownAs(type, hero, id);
    // Petak a1 gelap dan warnanya berselang-seling; Pion mulai satu baris di atasnya.
    const dark = ('abcdefgh'.indexOf(files[i]) + (type === 'p' ? 1 : 0)) % 2 === 0;
    return `<button type="button" class="${dark ? 'dark' : 'light'}" data-slot="${type}:${i}" aria-pressed="${slots[type] === i}" aria-label="${label} ${files[i]}: ${shown.name}">
      ${portrait(shown.image, team)}<span>${files[i]}</span></button>`;
  });
  return `<div class="slots" role="group" aria-label="${tr('Which piece', 'Bidak mana')}">
    <p>${tr('Changing', 'Mengatur')}: <strong>${all ? tr(`every ${label}`, `semua ${label}`) : `${label} ${files[slots[type] as number]}`}</strong></p>
    <button type="button" class="slots-all" data-slot="${type}:all" aria-pressed="${all}">${tr('Select all', 'Pilih semua')}</button>
    <div class="slots-row" style="max-width: ${files.length * 84}px">${squares.join('')}</div></div>`;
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
  const list = (sheet: RuleSheet, evolved: boolean) => `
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
function picker(saved: Lineup, hero: Hero, variant: Variant, bans: readonly string[]) {
  if (variant === 'role') slots = { p: 'all', n: 'all', b: 'all', r: 'all' };
  const lineup = variant === 'role' ? uniformLineup(saved) : saved;
  const tabs = PIECES.map(([type, label]) => {
    const shown = shownAs(type, hero, currentId(type, lineup));
    return `<button type="button" data-piece="${type}" aria-pressed="${type === piece}">${portrait(shown.image, team)}<span>${label}</span></button>`;
  }).join('');
  const id = currentId(piece, lineup);
  return `
    <div class="picker">
      <div class="picker-tabs" role="group" aria-label="${tr('Piece type', 'Jenis bidak')}">${tabs}</div>
      ${isSlotType(piece) && variant !== 'role' ? slotStrip(piece, lineup, hero) : ''}
      <p class="touch-hint">${tr('Tap a hero to pick it.', 'Ketuk karakter untuk memilih.')} ${howToRead(tr('a hero', 'karakter'))} ${tr('to read its skills.', 'untuk membaca jurusnya.')}</p>
      ${choices(piece, lineup, bans)}
      <article class="picker-detail" aria-live="polite">${heroDetail(piece, hero, id, variant)}</article>
    </div>`;
}

/** Gambar, jurus, dan pasif satu karakter: di kolom samping, atau di lembar bawah pada HP. */
function heroDetail(type: PieceType, hero: Hero, id: string, variant: Variant) {
  const c = characterOf(type, hero);
  const shown = shownAs(type, hero, id);
  const rules = type === 'k' ? kingRules(id) : rosterRules(type, id);
  const original = `
    <p>${c.movement}</p>
    <p><strong>${c.skillName}</strong> (${c.cost} ${tr('energy', 'energi')}): ${c.description}</p>
    ${c.passive ? `<p class="passive">${tr('Passive', 'Pasif')}: ${c.passive}</p>` : ''}`;
  return `
    <div class="detail-art">${poster(shown.image)}</div>
    <h3>${shown.name} ${rarityTag(id)}</h3>
    <p class="anime">${shown.anime}</p>
    ${variant === 'basic'
      ? `<p>${tr('Normal chess: this hero is only a look. It moves like a normal chess piece; Attacks 2 and 3, King Abilities and Passives are off.', 'Catur biasa: karakter hanya tampilan. Bidaknya bergerak seperti catur biasa; jurus 2 dan 3, Kemampuan Raja, dan Pasif tidak aktif.')}</p>`
      : rules || original + plannedMoves(type, id)}`;
}

function characters(local = false) {
  const prefs = loadPrefs();
  // Lawan bot hanya mengatur tim sendiri.
  if (!local) team = 'w';
  const tabs = (['w', 'b'] as const)
    .map((c) => `<button type="button" data-team="${c}" aria-pressed="${c === team}">${c === 'w' ? tr('White team', 'Tim Putih') : tr('Black team', 'Tim Hitam')}</button>`)
    .join('');
  return `
    ${back('main')}
    <div class="title-row"><h2>${local ? tr('Set up both teams', 'Atur kedua tim') : tr('Set up heroes', 'Atur karakter')}</h2>
    ${local
      ? `<button type="button" class="button primary" data-opponent="local" data-mode="custom">${tr('Start playing', 'Mulai main')}</button>`
      : `<a class="button primary" href="#main">${tr('Done', 'Selesai')}</a>`}</div>
    <p class="subtitle">${local ? tr('Two players share this screen. Use the tabs to pick the heroes of White and of Black.', 'Dua pemain berbagi layar ini. Pakai tab untuk memilih karakter Putih dan Hitam.') : tr("This is your team, whichever color you play. Variant and ban list apply to the computer and to friend rooms. When you find an opponent online, every piece is free and nothing is banned.", 'Ini tim Anda, apa pun warnanya. Varian dan ban list berlaku untuk lawan komputer dan room teman. Lewat Cari lawan, tiap bidak bebas dan tidak ada larangan.')}</p>
    <div class="settings-list">${teamRules()}</div>
    <section class="panel heroes-card">${local ? `<div class="segmented">${tabs}</div>` : `<h3>${tr('Your heroes', 'Karakter Anda')}</h3>`}
    ${picker(prefs.lineups[team], prefs.heroes[team], prefs.variant, activeBans(prefs))}</section>`;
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
    ${back('main')}
    <h2>${tr('Play the computer', 'Lawan komputer')}</h2>
    <p class="field-label">${tr('Your color', 'Warna Anda')}</p>
    <div class="segmented">${colors}</div>
    <p class="field-label">${tr('Level', 'Level')}</p>
    <div class="levels">${list}</div>
    ${current === 'custom' ? teamCard() : ''}
    <div class="sticky"><button type="button" class="button primary big" data-play="${current}">${tr('Play', 'Main')}</button></div>`;
}

// ----- Lobi online: tunggu teman bergabung, baru pilih sisi -----

interface Lobby {
  role: 'host' | 'guest';
  code: string;
  mode: Mode;
  peers: LobbyPeers;
  /** Server sudah mengabarkan isi lobi. */
  heard?: boolean;
  handle?: LobbyHandle;
  starting: boolean;
  error: string;
  /** Tanda siap milik tamu di layar ini. */
  ready: boolean;
  /** Pengaturan tuan rumah (dipakai tamu). */
  bans: string[];
  variant: Variant;
  hostColor: Color;
  clock: ClockId;
  rated: boolean;
  /** Kabar ajakan ke teman. */
  invited: string;
}
let lobby: Lobby | null = null;
/** Teman yang dipilih di halaman teman; diajak begitu room dibuka. */
let inviting = '';

async function inviteToLobby(name: string) {
  const l = lobby;
  if (l?.role !== 'host') return;
  const sent = await invite(name, l.code, l.mode);
  if (lobby !== l) return;
  l.invited = sent.text;
  render();
  const note = sheetEl.querySelector('#sheet-note');
  if (note) note.innerHTML = sent.text; // nama sudah lewat escape()
}

const gameUrl = (id: string, mode: Mode) => `/${mode}.html?room=${id}`;
const inviteLink = (l: Lobby) => `${location.origin}/?lobby=${l.code}&mode=${l.mode}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Kode lobi tuan rumah tetap sama setelah halaman dimuat ulang, supaya link yang sudah dikirim tetap berlaku. */
function hostCode(mode: Mode): string {
  const saved = sessionStorage.getItem(`room-code:${mode}`);
  const code = saved ?? makeCode(mode);
  sessionStorage.setItem(`room-code:${mode}`, code);
  return code;
}

/** Kenapa ruangan ini belum bisa dihitung untuk peringkat; kosong kalau bisa. */
function ratedBlock(mode: Mode): string {
  const { clock, variant } = loadPrefs();
  if (!signedIn()) return tr('Sign in to play ranked.', 'Masuk akun dulu untuk bermain peringkat.');
  if (!clock) return tr('Ranked games need a clock.', 'Permainan peringkat butuh jam.');
  if (mode === 'custom' && variant === 'basic') return tr('The normal chess variant is never ranked.', 'Varian catur biasa tidak dihitung untuk peringkat.');
  return '';
}
const ratedNow = (mode: Mode) => loadPrefs().rated && !ratedBlock(mode);

/** Yang dibagikan layar ini ke lobi. */
function lobbyInfo(l: Lobby): LobbyInfo {
  if (l.role === 'guest') return { account: signedIn(), ready: l.ready ? settingsKey({ bans: l.bans, color: l.hostColor, variant: l.variant, clock: l.clock, rated: l.rated }) : '' };
  const prefs = loadPrefs();
  return { bans: activeBans(prefs), color: prefs.color, variant: prefs.variant, clock: prefs.clock, rated: ratedNow(l.mode) };
}

const settingsKey = (s: LobbyInfo) => JSON.stringify([bansFrom(s.bans), s.color === 'b' ? 'b' : 'w', variantFrom(s.variant), clockFrom(s.clock), s.rated === true]);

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
    clock: '',
    rated: false,
    starting: false,
    invited: '',
    error: '',
    bans: [],
  };
  lobby = mine;
  if (!online) return;
  if (host && inviting) void inviteToLobby(inviting);
  inviting = '';
  mine.handle = online.lobby(mine.code, mine.role, lobbyInfo(mine), {
    onPeers(peers) {
      const was = { guest: mine.peers.guest, ready: mine.role === 'host' && friendReady(mine) };
      mine.peers = peers;
      mine.heard = true;
      if (mine.role === 'host') {
        if (peers.guest && !was.guest) notify(tr('Your friend joined!', 'Teman sudah bergabung!'));
        else if (friendReady(mine) && !was.ready) notify(tr('Your friend is ready!', 'Teman sudah siap!'));
      } else if (peers.settings) {
        const agreed = lobbyInfo(mine).ready;
        mine.bans = bansFrom(peers.settings.bans);
        mine.variant = variantFrom(peers.settings.variant);
        mine.rated = peers.settings.rated === true;
        mine.clock = clockFrom(peers.settings.clock);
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

function clockLabel(id: ClockId): string {
  if (!id) return tr('No clock', 'Tanpa jam');
  const { base, step } = clockMs(id);
  return tr(`Clock: ${base / 60_000} minutes each, +${step / 1000} seconds per turn`, `Jam: ${base / 60_000} menit tiap pemain, +${step / 1000} detik tiap giliran`);
}

function lobbyView() {
  const l = lobby;
  if (!l) return `${back('main')}<p role="alert">${tr('That link is not valid.', 'Link itu tidak valid.')}</p>`;
  const head = `${back(l.role === 'host' ? 'main' : '')}<h2>${tr(`${MODE_NAME[l.mode]} game with a friend`, `Main ${MODE_NAME[l.mode]} dengan teman`)}</h2>`;
  if (!online) return `${head}<p>${tr('Online mode is not set up. See the README.', 'Mode online belum diatur. Lihat README.')}</p>`;
  const prefs = prefsNow();
  const bans = l.role === 'host' ? activeBans(prefs) : l.bans;
  team = prefs.color;
  const isHost = l.role === 'host';
  const heroes = l.mode === 'custom'
    ? `<section class="panel heroes-card"><h3>${tr('Your heroes', 'Karakter Anda')}</h3>${picker(prefs.lineups[team], prefs.heroes[team], isHost ? prefs.variant : l.variant, bans)}</section>`
    : '';
  const code = `<p class="room-code"><span>${tr('Room code', 'Kode room')}</span><b>${l.code.toUpperCase()}</b></p>`;
  const rated = ratedNow(l.mode);
  // Tuan rumah mengubah lewat lembar; tamu hanya membaca.
  const settings = `<div class="settings-list" role="group" aria-label="${tr('Room settings', 'Pengaturan room')}">${isHost
    ? settingRow('color', tr('Your side', 'Sisi Anda'), sideName(prefs.color))
      + settingRow('clock', tr('Clock', 'Jam'), clockName(prefs.clock))
      + (accountsOn() ? settingRow('rated', tr('Game type', 'Jenis permainan'), rated ? tr('Ranked', 'Peringkat') : tr('Casual', 'Santai'),
          rated && l.peers.guest && !l.peers.account ? tr('Your friend is not signed in, so this game will not count.', 'Teman belum masuk akun, jadi permainan ini tidak akan dihitung.') : '') : '')
      + (l.mode === 'custom' ? teamRules() : '')
    : settingRow('', tr('Your side', 'Sisi Anda'), sideName(l.hostColor === 'w' ? 'b' : 'w'))
      + settingRow('', tr('Clock', 'Jam'), clockName(l.clock))
      + settingRow('', tr('Game type', 'Jenis permainan'), l.rated ? tr('Ranked', 'Peringkat') : tr('Casual', 'Santai'),
          l.rated && !signedIn() ? tr('Sign in if you want this game to count for your rating.', 'Masuk akun kalau ingin permainan ini dihitung untuk peringkat Anda.') : '')
      + (l.mode === 'custom' ? settingRow('', tr('Variant', 'Varian'), variantName(l.variant)) + settingRow('', 'Ban list', banText(bans.length)) : '')}</div>`;
  let body: string;
  let action = ''; // tombol utama, menempel di tepi bawah
  if (isHost) {
    const free = onlineFriends();
    body = l.peers.guest
      ? `<p role="status"><strong>${friendReady(l) ? tr('Everyone is ready. You can start the game.', 'Semua sudah siap. Permainan bisa dimulai.') : tr('Your friend joined! The game can start once they press Ready.', 'Teman sudah bergabung! Permainan bisa dimulai setelah teman menekan Siap.')}</strong></p>`
      : `${code}
       <p class="subtitle">${tr('Your friend enters this code under New game, or opens the link.', 'Teman memasukkan kode ini di Permainan baru, atau membuka link-nya.')}</p>
       <input id="invite" type="hidden" value="${inviteLink(l)}" />
       <div class="room-share"><button type="button" class="button" data-copy="1">${tr('Copy link', 'Salin link')}</button>
       ${free ? `<button type="button" class="button" data-sheet="invite" aria-haspopup="dialog">${tr(`Invite (${free} online)`, `Ajak teman (${free} online)`)}</button>` : ''}</div>
       ${l.invited ? `<p role="status">${l.invited}</p>` : ''}
       <p role="status" class="waiting">${tr('Waiting for your friend to join…', 'Menunggu teman bergabung…')}</p>`;
    body += settings;
    if (l.peers.guest) action = `<button type="button" class="button primary big" data-start="1" ${l.starting || !friendReady(l) ? 'disabled' : ''}>${l.starting ? tr('Starting…', 'Memulai…') : friendReady(l) ? tr('Start game', 'Mulai permainan') : tr('Waiting for Ready', 'Menunggu teman siap')}</button>`;
  } else if (l.peers.full) body = `<p role="status">${tr('This room already has two players. Ask the host for a new code.', 'Room ini sudah berisi dua pemain. Minta kode baru ke tuan rumah.')}</p>`;
  else if (!l.peers.host) body = `${code}<p role="status" class="waiting">${tr('Looking for the host…', 'Mencari tuan rumah…')}</p>
      <p class="subtitle">${tr('If this takes long, check the code and make sure your friend still has the room open.', 'Kalau lama, periksa kodenya dan pastikan teman masih membuka room-nya.')}</p>`;
  else {
    body = `<p role="status" class="${l.ready ? 'waiting' : ''}">${l.ready ? tr('You are ready. Waiting for the host to start', 'Anda sudah siap. Menunggu tuan rumah memulai') : tr('Connected. Check the settings, then press Ready.', 'Tersambung. Periksa pengaturannya, lalu tekan Siap.')}</p>${settings}`;
    action = `<button type="button" class="button big${l.ready ? ' cancel' : ' primary'}" data-ready="1" aria-pressed="${l.ready}">${l.ready ? tr('Cancel ready', 'Batal siap') : tr('Ready', 'Siap')}</button>`;
  }
  const seat = (here: boolean, name: string, host: boolean, ready: boolean) => `<span class="${here ? 'here' : ''}${here && ready ? ' ready' : ''}">${name}<small>${
    !here ? tr('Not here yet', 'Belum datang') : host ? tr('Room master', 'Pemilik room') : ready ? tr('✓ Ready', '✓ Siap') : tr('Joined, not ready yet', 'Sudah masuk, belum siap')}</small></span>`;
  const you = userName() ? `${userName()} ${tr('(you)', '(Anda)')}` : tr('You', 'Anda');
  const friend = l.peers.name ? escape(l.peers.name) : tr('Your friend', 'Teman');
  const seats = `<div class="panel-seats">${l.role === 'host' ? seat(true, you, true, false) + seat(l.peers.guest, friend, false, friendReady(l)) : seat(l.peers.host, friend, true, false) + seat(true, you, false, l.ready)}</div>`;
  return `${head}<section class="panel">${l.peers.full ? '' : seats}${body}</section><p role="alert">${l.error}</p>${isHost || l.peers.host ? heroes : ''}${action ? `<div class="sticky">${action}</div>` : ''}`;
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
    const state = await online.create(color, l.mode, ratedNow(l.mode));
    savePrefs({ opponent: 'friend' });
    await l.handle.start({ room: state.id, mode: l.mode, hostColor: color, bans: activeBans(prefs) });
    sessionStorage.removeItem(`room-code:${l.mode}`); // permainan berikutnya memakai link baru
    location.assign(gameUrl(state.id, l.mode));
  } catch (e) {
    l.error = (e as Error).message;
    l.starting = false;
    render();
  }
}

// ----- Cari lawan -----

interface Search { mode: Mode; since: number; connected: boolean; stop?: () => void; timer?: ReturnType<typeof setInterval> }
let search: Search | null = null;
let searchError = '';

function stopSearch() {
  search?.stop?.();
  clearInterval(search?.timer);
  search = null;
  searchError = '';
}

const queueClock = () => QUEUE_CLOCKS.find((c) => c === loadPrefs().clock) ?? '10+5';
const SLOW_MS = 30_000;

function startSearch(mode: Mode) {
  stopSearch();
  const mine: Search = { mode, since: Date.now(), connected: false };
  search = mine;
  let slow = false;
  mine.timer = setInterval(() => {
    const waited = Date.now() - mine.since;
    const shown = document.getElementById('waited');
    if (shown) shown.textContent = waitedText(waited);
    if (!slow && waited >= SLOW_MS) {
      slow = true;
      render();
    }
  }, 1000);
  const clock = queueClock();
  mine.stop = online!.seek(mode, clock, loadPrefs().rated && signedIn(), {
    found(room) {
      clearInterval(mine.timer);
      notify(tr('Opponent found!', 'Lawan ditemukan!'));
      location.assign(gameUrl(room, mode));
    },
    bot(level) {
      clearInterval(mine.timer);
      notify(tr('You are playing a bot', 'Anda melawan bot'));
      location.assign(botMatchUrl(mode, { level, clock, color: Math.random() < 0.5 ? 'w' : 'b' }));
    },
    failed(message) {
      stopSearch();
      searchError = message;
      render();
    },
    line(connected) {
      if (mine.connected === connected) return;
      mine.connected = connected;
      if (connected) mine.since = Date.now(); // server menghitung dari saat tersambung
      render();
    },
  });
}

const waitedText = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

const TIPS: Record<Mode, string[]> = {
  custom: [
    tr('You gain 1 energy every turn. Save it for Attack 3.', 'Energi bertambah 1 tiap giliran. Simpan untuk Serangan 3.'),
    tr('Attack 1 is free and triggers on every capture.', 'Serangan 1 gratis dan keluar tiap kali menangkap.'),
    `${howToRead(tr('a piece', 'bidak'))} ${tr('to read its skills.', 'untuk membaca jurusnya.')}`,
  ],
  normal: [
    tr('Castle early to keep your King safe.', 'Rokade lebih awal supaya Raja aman.'),
    tr('Look at every check and capture before you move.', 'Periksa semua skak dan tangkapan sebelum melangkah.'),
  ],
};

function searchView(mode: Mode) {
  if (!online) return `${back('main')}<p>${tr('Online mode is not set up. See the README.', 'Mode online belum diatur. Lihat README.')}</p>`;
  if (!search) return `<h2>${tr('Search stopped', 'Pencarian berhenti')}</h2><p role="alert">${searchError}</p>
    <button type="button" class="button primary" data-seek="${mode}">${tr('Search again', 'Cari lagi')}</button><a class="button" href="#main">${tr('Back', 'Kembali')}</a>`;
  const waited = Date.now() - search.since;
  const tips = TIPS[mode];
  return `
    <h2 role="status" class="waiting">${search.connected ? tr('Looking for an opponent', 'Mencari lawan') : tr('Connecting to the server', 'Menyambung ke server')}</h2>
    <p class="searching" id="waited" role="timer" aria-label="${tr('Time spent searching', 'Lama mencari')}">${waitedText(waited)}</p>
    <p class="subtitle">${MODE_NAME[mode]}. ${clockLabel(queueClock())}. ${loadPrefs().rated && signedIn() ? tr('Ranked', 'Peringkat') : tr('Casual', 'Santai')}.</p>
    <p class="bubble">${waited >= SLOW_MS
      ? tr(`Nobody is free right now. After ${BOT_AFTER_MS / 60_000} minutes you will play a bot near your rating. That game does not change your rating.`, `Belum ada lawan yang cocok. Setelah ${BOT_AFTER_MS / 60_000} menit Anda melawan bot yang sepadan dengan nilai Anda. Nilai peringkat tidak berubah.`)
      : tips[Math.floor(search.since / 1000) % tips.length]}</p>
    <a class="button cancel" href="#main">${tr('Cancel', 'Batal')}</a>`;
}

let drawn = ''; // papan pajangan hanya digambar ulang kalau isinya berubah

function render() {
  const route = location.hash.slice(1);
  const views: Record<string, () => string> = {
    main: newGame,
    mode: newGame,
    'vs/normal': newGameIn('normal'),
    'vs/custom': newGameIn('custom'),
    profil: profile,
    lainnya: other,
    perubahan: changelog,
    privasi: privacy,
    ketentuan: terms,
    peringkat: ladderView,
    teman: friendsView,
    karakter: () => characters(),
    'karakter/lokal': () => characters(true),
    'level/normal': () => levels('normal'),
    'level/custom': () => levels('custom'),
    'cari/normal': () => searchView('normal'),
    'cari/custom': () => searchView('custom'),
  };
  const inLobby = /^(host|join)\//.test(route);
  const view = views[route] ?? (inLobby ? lobbyView : home);
  // Seluruh isi berasal dari data bawaan aplikasi; nama pemain lain sudah lewat escape().
  const top = panel.querySelector('.choices')?.scrollTop ?? 0;
  panel.innerHTML = view();
  const grid = panel.querySelector('.choices');
  if (grid) grid.scrollTop = top;
  drawSheet();
  // Halaman dengan pemilih karakter atau daftar memakai lebar penuh; sisanya menemani papan.
  app.dataset.view = search ? 'search' : /^karakter/.test(route) || lobby?.mode === 'custom' ? 'wide' : /^(teman|peringkat|profil|lainnya|perubahan|privasi|ketentuan)$/.test(route) ? 'page' : 'board';
  const shown = /(normal|custom)$/.exec(route)?.[1] as Mode | undefined;
  const board = showBoard(shown ?? loadPrefs([]).mode);
  if (board !== drawn) {
    stage.innerHTML = `${(drawn = board)}<img class="seek-mark" src="/logo.png" alt="" width="120" height="120" />`;
    playBoard(stage);
  }
  if (route === 'peringkat') void loadLadder();
  if (view === home || view === profile) void loadOwn();
}

// Jeda sebentar supaya bunyi tombol mulai sempat terdengar sebelum halaman berganti.
const play = (mode: string) => void setTimeout(() => location.assign(mode === 'custom' ? '/custom.html' : '/normal.html'), 450);

// Info jurus dan pasif saat pilihan karakter atau bidaknya disorot lama atau ditahan.
bindTips(app, '[data-choose], [data-slot], [data-ban]', (el) => {
  if (el.dataset.ban) return tipFor({ type: piece, hero: 'penyihir', id: el.dataset.ban });
  if (sheet === 'hero') return null; // detailnya sudah terbuka
  const lineup = prefsNow().lineups[team];
  const [type, which] = (el.dataset.choose ?? el.dataset.slot!).split(':') as [PieceType, string];
  if (which === 'all') return null;
  const id = el.dataset.choose ? which : lineup[type as SlotType][Number(which)];
  return tipFor({ type, hero: heroOf(type === 'q' ? id : lineup.q), id });
});

app.addEventListener('click', (event) => {
  if (event.target === sheetEl) return closeSheet(); // ketukan di luar lembar
  const button = (event.target as HTMLElement).closest('button');
  // Tombol formulir ditangani 'submit'; menggambar ulang di sini menghapus formulirnya sebelum terkirim.
  if (!button || button.form) return;
  const data = button.dataset;
  if (data.settings) return openSettings();
  if (data.sheetClose) return closeSheet();
  if (data.sheet) {
    sheet = data.sheet as Sheet;
    return drawSheet();
  }
  if (data.turn) {
    turnPage(data.turn);
    paintOwn();
    paintLadder();
    return paintFriends();
  }
  // Di HP kolom detail tidak muat: ketukan membuka lembarnya dulu, memakai karakternya dari sana.
  if (data.choose && sheet !== 'hero' && matchMedia('(max-width: 720px)').matches) {
    [sheet, peek] = ['hero', data.choose];
    return drawSheet();
  }
  if (data.friend) {
    const name = data.name ?? '';
    if (data.friend === 'invite') void inviteToLobby(name);
    else if (data.friend === 'normal' || data.friend === 'custom') {
      inviting = name;
      location.hash = `#host/${data.friend}`;
    } else void friendButton(data.friend, name);
    return;
  }
  if (data.account) return openAccount();
  if (data.signOut) {
    button.disabled = true;
    return void quitAccount().finally(() => (button.disabled = false));
  }
  if (data.go) {
    savePrefs({ mode: data.go as Mode });
    if (location.hash !== '#main') return void (location.hash = '#main');
  }
  // Level hanya dipilih; permainan baru mulai lewat tombol Play.
  if (data.level) savePrefs({ level: Number(data.level) });
  if (data.play) {
    savePrefs({ opponent: 'bot' });
    return play(data.play);
  }
  if (data.start) return void startLobbyGame();
  if (data.seek) {
    if (location.hash !== `#cari/${data.seek}`) return void (location.hash = `#cari/${data.seek}`); // pencarian dimulai saat halamannya terbuka
    startSearch(data.seek as Mode);
  }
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
  if (data.rated) savePrefs({ rated: data.rated === '1' });
  if (data.ladder) pickLadder(data.ladder);
  if (data.clock) savePrefs({ clock: clockFrom(data.clock) });
  if (data.variant) savePrefs({ variant: data.variant as Variant });
  if (data.banOn) savePrefs({ banOn: data.banOn === '1' });
  if (data.banClear) savePrefs({ bans: [] });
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
  if (lobby?.role === 'host' && (data.banOn || data.banClear || data.ban || data.color || data.variant || data.clock || data.rated)) lobby.handle?.announce(lobbyInfo(lobby));
  // Susunan diubah setelah siap: tandai belum siap lagi.
  if (lobby?.ready && data.choose) setReady(lobby, false);
  // Lembar berisi satu pilihan selesai begitu dipilih.
  const chosen = ['color', 'clock', 'rated', 'variant', 'hero'].includes(sheet) && !data.form;
  const opener = sheet;
  if (chosen) closeSheet();
  render();
  if (chosen && opener !== 'hero') return panel.querySelector<HTMLElement>(`[data-sheet="${opener}"]`)?.focus({ preventScroll: true });
  // Gambar ulang menghapus fokus; kembalikan ke tombol yang sama untuk pengguna keyboard.
  const [key] = Object.keys(data);
  if (key) (sheetEl.open ? sheetEl : panel).querySelector<HTMLElement>(`button[data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${data[key]}"]`)?.focus({ preventScroll: true });
});

app.addEventListener('submit', (event) => {
  event.preventDefault();
  const join = (event.target as HTMLElement).closest('[data-join-code]');
  if (join) {
    const route = joinRoute(join.querySelector('input')!.value);
    if (route) location.hash = route;
    else join.querySelector('#sheet-note')!.textContent = tr('That is not a room code. It has 7 characters, such as A7KQ2MX.', 'Itu bukan kode room. Kodenya 7 huruf atau angka, misalnya A7KQ2MX.');
    return;
  }
  const form = (event.target as HTMLElement).closest<HTMLFormElement>('[data-add-friend]');
  if (form) void addFriend(form);
});

app.addEventListener('input', (event) => {
  const input = event.target as HTMLInputElement;
  if (input.matches('[data-find-friend]')) findFriend(input.value);
});
// Daftar teman baru datang setelah halaman digambar: jumlah yang online di room ikut diperbarui.
addEventListener('friends', () => lobby && render());

const seekMode = () => (online ? (/^#cari\/(normal|custom)$/.exec(location.hash)?.[1] as Mode | undefined) : undefined);

/** Menu utama di file yang sama; Karakter adalah file tersendiri dan memang dimuat dari awal. */
const MENUS = ['', 'teman', 'peringkat', 'lainnya', 'profil'];
window.addEventListener('hashchange', (event) => {
  // Pindah menu memakai layar loading yang sama dengan Karakter; langkah di dalam satu menu tetap langsung.
  if (MENUS.includes(location.hash.slice(1)) && event.newURL !== event.oldURL) {
    showLoader();
    setTimeout(() => void hideLoader(), 350);
  }
  hideTip();
  closeSheet();
  stopSearch();
  enterLobby(location.hash.slice(1));
  const seek = seekMode();
  if (seek) startSearch(seek);
  render();
  window.scrollTo(0, 0);
});
// Masuk atau keluar akun mengubah syarat peringkat di lobi dan isi halaman peringkat.
addEventListener('account', () => {
  if (lobby) {
    lobby.handle?.announce(lobbyInfo(lobby));
    if (lobby.heard && escape(lobby.peers.me ?? '') !== userName()) lobby.handle?.redial();
  }
  // Pencarian yang berjalan memakai akun lama: mulai lagi dengan yang baru.
  const seek = search && seekMode();
  if (seek) startSearch(seek);
  if (!/^#(karakter|level)/.test(location.hash)) render();
});
mountTopbar();
document.documentElement.lang = lang;
document.title = PAGE_TITLE;
// Link undangan lama mengarah ke "/?room=...".
const query = new URLSearchParams(location.search);
if (query.has('room')) location.replace(`/normal.html${location.search}`);
else {
  // Link undangan lobi: /?lobby=KODE&mode=custom
  if (query.has('lobby')) history.replaceState(null, '', `/#join/${query.get('lobby')}/${query.get('mode') === 'custom' ? 'custom' : 'normal'}`);
  // Tab yang dibuka ulang tidak boleh diam-diam mencari lawan lagi.
  if (seekMode()) history.replaceState(null, '', '/#main');
  enterLobby(location.hash.slice(1));
  render();
}
void hideLoader().then(() => !location.hash.slice(1) && showPromo());
