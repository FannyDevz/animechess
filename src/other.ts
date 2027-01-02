// Menu "Lainnya": catatan perubahan, privasi, ketentuan, dan tautan ke pengembang; juga popup harian di beranda.
import { tr } from './i18n';

/** Halaman donasi; kalau dikosongkan, tombolnya hilang di semua tempat. */
export const DONATE_URL = 'https://saweria.co/FannyDev';
/** Ikon baris menu, digambar dengan warna logo seperti ikon bilah menu. */
const ICONS = {
  profile: '<circle cx="16" cy="10.5" r="6.500" fill="#fcf6f3"/><path fill="#a97be8" d="M4 29c0-7 4.500-11 12-11s12 4 12 11z"/>',
  settings: '<g stroke="#a97be8" stroke-width="3.500" stroke-linecap="round"><path d="M4 9h24M4 16h24M4 23h24"/></g><circle cx="11" cy="9" r="4" fill="#f6c065"/><circle cx="21" cy="16" r="4" fill="#fcf6f3"/><circle cx="13" cy="23" r="4" fill="#f6c065"/>',
  changes: '<rect x="5" y="3" width="22" height="26" rx="3" fill="#fcf6f3"/><path fill="#a97be8" d="M5 6a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v4H5z"/><path stroke="#5f3aaa" stroke-width="2.500" stroke-linecap="round" d="M10 16h12M10 22h8"/>',
  privacy: '<path fill="none" stroke="#fcf6f3" stroke-width="3.500" d="M10 15v-4a6 6 0 0 1 12 0v4"/><rect x="5" y="14" width="22" height="15" rx="4" fill="#f6c065"/><path fill="#5f3aaa" d="M16 18a2.500 2.500 0 0 1 1.300 4.600V26h-2.600v-3.400A2.500 2.500 0 0 1 16 18z"/>',
  terms: '<path stroke="#fcf6f3" stroke-width="2.500" stroke-linecap="round" d="M16 4v23M6 8h20M10 28h12"/><path fill="#f6c065" d="M1.500 18 6 8l4.500 10a4.500 4.500 0 0 1-9 0zM21.500 18 26 8l4.500 10a4.500 4.500 0 0 1-9 0z"/>',
  Instagram: '<rect x="4" y="4" width="24" height="24" rx="7" fill="none" stroke="#ff9db4" stroke-width="3"/><circle cx="16" cy="16" r="5.500" fill="none" stroke="#ff9db4" stroke-width="3"/><circle cx="23" cy="9" r="1.800" fill="#ff9db4"/>',
  TikTok: '<path fill="none" stroke="#fcf6f3" stroke-width="4" d="M18 3v18a6 6 0 1 1-6-6"/><path fill="none" stroke="#a97be8" stroke-width="4" d="M18 4c.500 4.500 3.500 7 8 7"/>',
  YouTube: '<rect x="2" y="6" width="28" height="20" rx="6" fill="#ff9db4"/><path fill="#1c0e3d" d="m13 11 9 5-9 5z"/>',
};
const icon = (name: keyof typeof ICONS) => `<svg class="row-icon" viewBox="0 0 32 32" aria-hidden="true">${ICONS[name]}</svg>`;

const SOCIALS = [
  ['Instagram', '@fannydevz', 'https://www.instagram.com/fannydevz'],
  ['TikTok', '@fannydevz', 'https://www.tiktok.com/@fannydevz'],
  ['YouTube', 'FannyDevz', 'https://www.youtube.com/@FannyDevz'],
] as const;

const back = (hash: string) => `<a class="back" href="#${hash}"><span aria-hidden="true">‹</span>${tr('Back', 'Kembali')}</a>`;
const row = (image: keyof typeof ICONS, href: string, label: string, value = '', outside = false) =>
  `<a class="setting" href="${href}" ${outside ? 'target="_blank" rel="noopener"' : ''}>${icon(image)}<span>${label}</span>${value ? `<b>${value}</b>` : ''}<i aria-hidden="true">›</i></a>`;
const socials = () => SOCIALS.map(([name, handle, url]) => row(name, url, name, handle, true)).join('');
export const donateButton = () => (DONATE_URL ? `<a class="button primary donate" href="${DONATE_URL}" target="_blank" rel="noopener"><svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#c2255c" d="M16 28C7 21.500 3 17 3 11.500A7 7 0 0 1 16 8a7 7 0 0 1 13 3.500C29 17 25 21.500 16 28z"/></svg>${tr('Donate', 'Donasi')}</a>` : '');

export const other = () => `
  <h2>${tr('More', 'Lainnya')}</h2>
  <div class="other-page">
  <div class="settings-list one">
    ${row('profile', '#profil', tr('Profile', 'Profil'))}
    <button type="button" class="setting" data-settings="1" aria-haspopup="dialog">${icon('settings')}<span>${tr('Settings', 'Pengaturan')}</span><i aria-hidden="true">›</i></button>
    ${row('changes', '#perubahan', tr('What changed', 'Catatan perubahan'))}
    ${row('privacy', '#privasi', tr('Privacy', 'Privasi'))}
    ${row('terms', '#ketentuan', tr('Terms', 'Ketentuan'))}
  </div>
  <div><h3>${tr('Follow the developer', 'Ikuti pengembangnya')}</h3>
  <div class="settings-list one">${socials()}</div>
  ${donateButton()}</div>
  </div>`;

/** Terbaru di atas. Tambahkan entri tiap kali ada perubahan yang terasa oleh pemain. */
const CHANGES: [date: string, title: string, items: string[]][] = [
  ['2027-01-02', tr('Accounts, ranking, and a new look', 'Akun, peringkat, dan tampilan baru'), [
    tr('Sign in with Google, pick your display name, and keep your games.', 'Masuk dengan Google, pilih nama tampil, dan simpan riwayat permainan.'),
    tr('Ranked games with separate ratings for Normal and Anime, plus a clock.', 'Permainan peringkat dengan nilai terpisah untuk Normal dan Anime, lengkap dengan jam.'),
    tr('If nobody is found in 2 minutes, you play a bot near your rating. That game does not change your rating.', 'Kalau lawan tidak ditemukan dalam 2 menit, Anda melawan bot yang sepadan. Nilai peringkat tidak berubah.'),
    tr('Find an opponent, add friends, and join a room with a code.', 'Cari lawan, tambah teman, dan masuk room lewat kode.'),
    tr('Offer a draw, ask for a rematch, and send short emotes in online games.', 'Tawarkan seri, ajak tanding ulang, dan kirim emote singkat di permainan online.'),
    tr('Block or report a player.', 'Blokir atau laporkan pemain.'),
    tr('Replay your past games move by move.', 'Putar ulang permainan lama Anda langkah demi langkah.'),
    tr('A short tutorial for Anime mode.', 'Tutorial singkat untuk mode Anime.'),
    tr('Skills are now buttons under the board that say what they do and why they can or cannot be used.', 'Jurus kini berupa tombol di bawah papan, dengan penjelasan dan alasan bisa atau belum bisa dipakai.'),
    tr('Changing the language or reloading no longer throws away a game against the computer.', 'Ganti bahasa atau memuat ulang halaman tidak lagi membuang permainan lawan komputer.'),
  ]],
  ['2027-01-01', tr('Clearer checks and online rooms', 'Skak lebih jelas dan room online'), [
    tr('The path of a check turns red, and the pieces that can save your King light up.', 'Jalur skak diwarnai merah, dan bidak yang bisa menyelamatkan Raja menyala.'),
    tr('Checkmate now explains its reason.', 'Skakmat kini disertai alasannya.'),
    tr('Online rooms have a waiting room with a Ready button.', 'Room online punya ruang tunggu dengan tombol Siap.'),
  ]],
  ['2026-12-26', tr('Passives and ban list', 'Pasif dan ban list'), [
    tr('Every hero has a passive, with its own effect.', 'Semua karakter punya pasif dengan efeknya sendiri.'),
    tr('Heroes can be banned for both teams.', 'Karakter bisa dilarang untuk kedua tim.'),
    tr('The hero page can test skills and passives.', 'Halaman karakter bisa dipakai menguji jurus dan pasif.'),
    tr('En passant, threefold repetition, and the 50-move rule in Anime mode.', 'En passant, seri posisi berulang, dan aturan 50 langkah di mode Anime.'),
  ]],
  ['2026-12-16', tr('First version', 'Versi pertama'), [tr('Chess against the computer, and a mode with anime fighters.', 'Catur lawan komputer, dan mode dengan petarung anime.')]],
];

const day = (iso: string) => `<time datetime="${iso}">${new Intl.DateTimeFormat(tr('en-GB', 'id-ID'), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${iso}T00:00`))}</time>`;
const list = (items: string[]) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;

export const changelog = () => `${back('lainnya')}<h2>${tr('What changed', 'Catatan perubahan')}</h2>
  <div class="prose changes">${CHANGES.map(([date, title, items]) => `<section>${day(date)}<div><h3>${title}</h3>${list(items)}</div></section>`).join('')}</div>`;

/** Tanggal isi Privasi dan Ketentuan terakhir diubah. */
const UPDATED = '2027-01-02';
/** Bagian dengan satu kalimat jadi paragraf, lebih dari satu jadi daftar. */
const textPage = (title: string, intro: string, parts: [string, string[]][]) => `${back('lainnya')}<h2>${title}</h2>
  <div class="prose">
    <p class="intro">${intro}</p>
    ${parts.map(([head, lines]) => `<section><h3>${head}</h3>${lines.length > 1 ? list(lines) : `<p>${lines[0]}</p>`}</section>`).join('')}
    <section><h3>${tr('Questions', 'Pertanyaan')}</h3><p>${tr('Message', 'Kirim pesan ke')} <a href="${SOCIALS[0][2]}" target="_blank" rel="noopener">${SOCIALS[0][1]}</a> ${tr('on Instagram.', 'di Instagram.')}</p></section>
    <p class="updated">${tr('Last updated', 'Terakhir diperbarui')} ${day(UPDATED)}</p>
  </div>`;

export const privacy = () => textPage(tr('Privacy', 'Privasi'), tr('What the game stores, who can see it, and how to delete it.', 'Apa yang disimpan game ini, siapa yang bisa melihatnya, dan cara menghapusnya.'), [
  [tr('Playing without an account', 'Bermain tanpa akun'), [
    tr('Settings, hero line-ups, and the game in progress stay in your own browser.', 'Pengaturan, susunan karakter, dan permainan yang berjalan tetap di browser Anda.'),
    tr('Online games are stored on our server so both players can continue them.', 'Permainan online disimpan di server kami supaya kedua pemain bisa melanjutkannya.'),
  ]],
  [tr('When you sign in', 'Saat Anda masuk akun'), [
    tr('We store your email address, display name, friends, games, and ratings.', 'Kami menyimpan alamat email, nama tampil, daftar teman, permainan, dan nilai Anda.'),
    tr('With Google, we also store the Google account ID and sign-in tokens, but not your real name or photo.', 'Kalau lewat Google, ID akun Google dan token masuknya ikut disimpan, tetapi tidak nama asli atau foto Anda.'),
    tr('We also store who you block and the reports you send. The other player is not told.', 'Pemain yang Anda blokir dan laporan yang Anda kirim ikut disimpan. Pemain itu tidak diberi tahu.'),
    tr('Each sign-in records an IP address and browser type, used for security.', 'Tiap kali masuk, alamat IP dan jenis browser dicatat untuk keamanan.'),
  ]],
  [tr('What others can see', 'Yang terlihat orang lain'), [
    tr('Everyone: your display name, rating, and number of games in the ranking.', 'Semua orang: nama tampil, nilai, dan jumlah permainan Anda di peringkat.'),
    tr('Friends: whether you are online or playing.', 'Teman: apakah Anda sedang online atau bermain.'),
    tr('Admins: your display name, ratings, and the reports about you, to act on rule breaking.', 'Admin: nama tampil, nilai, dan laporan tentang Anda, untuk menindak pelanggaran.'),
    tr('Nobody: your email address.', 'Tidak seorang pun: alamat email Anda.'),
  ]],
  [tr('chess.com ratings', 'Nilai chess.com'), [tr('Only if you ask for it, we read your public chess.com profile and store its account number and starting rating.', 'Hanya kalau Anda memintanya, kami membaca profil publik chess.com Anda lalu menyimpan nomor akun dan nilai awalnya.')]],
  [tr('Ads and tracking', 'Iklan dan pelacakan'), [
    tr('No ads and no analytics.', 'Tidak ada iklan dan tidak ada analitik.'),
    tr('A cookie is used only to keep you signed in.', 'Cookie hanya dipakai supaya Anda tetap masuk.'),
  ]],
  [tr('Deleting your data', 'Menghapus data'), [
    tr('You can delete your account in the account window.', 'Akun bisa dihapus lewat jendela akun.'),
    tr('Your email, ratings, and name are removed. Finished games stay, without your name.', 'Email, nilai, dan nama Anda ikut dihapus. Permainan yang sudah selesai tetap ada, tanpa nama Anda.'),
  ]],
]);

export const terms = () => textPage(tr('Terms', 'Ketentuan'), tr('The rules for playing and for having an account.', 'Aturan bermain dan memiliki akun.'), [
  [tr('The game', 'Tentang game ini'), [
    tr('The game is free and offered as it is.', 'Game ini gratis dan disediakan apa adanya.'),
    tr('Features, skills, and ratings may change.', 'Fitur, jurus, dan nilai bisa berubah.'),
    tr('The server may be unavailable at times.', 'Server kadang bisa tidak tersedia.'),
  ]],
  [tr('Not allowed', 'Yang tidak diperbolehkan'), [
    tr('Using a chess engine in ranked games.', 'Memakai mesin catur di permainan peringkat.'),
    tr('Playing ranked against your own second account, or agreeing on results.', 'Melawan akun kedua sendiri di permainan peringkat, atau mengatur hasil.'),
    tr('A display name that insults others or pretends to be someone else.', 'Nama tampil yang menghina atau menyamar sebagai orang lain.'),
  ]],
  [tr('Your account', 'Akun Anda'), [
    tr('Accounts that break these rules can be banned for a while or for good, or removed.', 'Akun yang melanggar bisa dibanned sementara atau selamanya, atau dihapus.'),
    tr('You can delete your own account at any time.', 'Anda juga bisa menghapus akun sendiri kapan saja.'),
  ]],
  [tr('Characters', 'Karakter'), [tr('Anime characters and their names belong to their own rights holders. This is a fan project, not affiliated with or endorsed by them.', 'Karakter anime dan namanya milik pemegang haknya masing-masing. Ini proyek penggemar, tidak berafiliasi dengan atau didukung oleh mereka.')]],
]);

// ----- Popup di beranda, paling banyak sekali sehari -----

const SEEN = 'promo';
/** Tanggal menurut jam pemain, misalnya 2027-01-02. */
export const today = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

export function showPromo() {
  if (localStorage.getItem(SEEN) === today() || document.querySelector('dialog[open]')) return;
  localStorage.setItem(SEEN, today());
  const dialog = document.createElement('dialog');
  dialog.className = 'confirm choose sheet promo';
  dialog.setAttribute('aria-labelledby', 'promo-title');
  dialog.innerHTML = `<img src="/logo.png" alt="" width="88" height="88" />
    <h2 id="promo-title">${tr('Enjoying the game?', 'Suka game ini?')}</h2>
    <p>${tr('Follow FannyDevz for updates and new heroes.', 'Ikuti FannyDevz untuk kabar terbaru dan karakter baru.')}</p>
    <div class="settings-list one">${socials()}</div>
    ${donateButton()}
    <button type="button" class="button" data-close>${tr('Continue to the game', 'Lanjut ke game')}</button>`;
  dialog.addEventListener('click', (event) => (event.target === dialog || (event.target as HTMLElement).closest('[data-close]')) && dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  dialog.querySelector<HTMLElement>('[data-close]')!.focus({ preventScroll: true });
}
