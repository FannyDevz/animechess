// Navigasi: sidebar di layar lebar; kepala kecil dan bilah bawah di HP. Halaman permainan di HP tanpa bilah bawah.
import './fonts';
import { mountBackButton } from './app';
import { openSettings } from './settings';
import { mountAccount } from './account';
import { mountFriends } from './friends';
import { tr } from './i18n';
import { mountUiSounds } from './custom/ui-sound';

/** Ikon digambar dengan warna logo: gading, emas mahkota, ungu surai, dan merah muda. */
const PAGES: [id: string, href: string, label: string, icon: string][] = [
  ['home', '/#', tr('Home', 'Beranda'), '<path fill="#f6c065" d="M6 26h20v4H6z"/><path fill="#fcf6f3" d="M11 15h10c0 5 1 8 3.5 11h-17C10 23 11 20 11 15z"/><path fill="#cdb2ea" d="M17 15h4c0 5 1 8 3.5 11H19c-1.5-3-2-6-2-11z"/><rect x="8.5" y="12.5" width="15" height="3.5" rx="1.7" fill="#f6c065"/><circle cx="16" cy="7.5" r="5.5" fill="#fcf6f3"/><path fill="#cdb2ea" d="M17.5 2.2a5.5 5.5 0 0 1 0 10.6 8 8 0 0 0 0-10.6z"/>'],
  ['karakter', '/katalog.html', tr('Heroes', 'Karakter'), '<rect x="12" y="4" width="16" height="23" rx="3" fill="#a97be8" transform="rotate(12 20 15)"/><rect x="4" y="4" width="17" height="24" rx="3" fill="#fcf6f3"/><rect x="6.5" y="6.5" width="12" height="19" rx="1.5" fill="#5f3aaa"/><path fill="#f6c065" d="m12.500 9.500 1.900 4.200 4.100.5-3 3 .8 4.300-3.800-2.200-3.800 2.200.8-4.300-3-3 4.100-.5z"/>'],
  ['teman', '/#teman', tr('Friends', 'Teman'), '<circle cx="21.5" cy="10" r="5" fill="#ff9db4"/><path fill="#ff9db4" d="M13 27c0-6 3-9.5 8.5-9.5S30 21 30 27z"/><circle cx="11.5" cy="11.5" r="6" fill="#fcf6f3"/><path fill="#f6c065" d="M1.5 29c0-6.5 4-10 10-10s10 3.5 10 10z"/>'],
  ['peringkat', '/#peringkat', tr('Ranking', 'Peringkat'), '<path fill="none" stroke="#d99a3a" stroke-width="3" d="M9 7H4.5c0 6 2 8.5 6 9M23 7h4.5c0 6-2 8.5-6 9"/><path fill="#f6c065" d="M8 3h16v9c0 5-3 8-8 8s-8-3-8-8z"/><path fill="#ffe3ae" d="M10.5 5h3v8c0 2 .6 3.5 1.5 4.5-3-.5-4.5-2.7-4.5-6z"/><path fill="#d99a3a" d="M14 19.5h4V25h-4z"/><path fill="#cdb2ea" d="M8.5 25h15v4.500h-15z"/>'],
  ['lainnya', '/#lainnya', tr('More', 'Lainnya'), '<rect x="3" y="3" width="26" height="26" rx="7" fill="#a97be8"/><rect x="7" y="8.500" width="4" height="4" rx="1.300" fill="#f6c065"/><rect x="7" y="14" width="4" height="4" rx="1.300" fill="#f6c065"/><rect x="7" y="19.500" width="4" height="4" rx="1.300" fill="#f6c065"/><path fill="#fcf6f3" d="M13.500 8.500H25v4H13.500zm0 5.500H25v4H13.500zm0 5.500H25v4H13.500z"/>'],
];

const INFO = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="12" cy="12" r="9.500"/><path d="M12 11v6M12 7h.01"/></g></svg>';
const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor"><circle cx="12" cy="12" r="5.700" stroke-width="3.600"/><path stroke-width="4" d="M12 1.500v4M12 18.500v4M1.500 12h4M18.500 12h4M4.600 4.600l2.800 2.800M16.600 16.600l2.800 2.800M19.400 4.600l-2.800 2.800M7.400 16.600l-2.800 2.800"/></g></svg>';

/** Tombol yang membuka panel kanan berisi keterangan mode, riwayat, dan aturan. Mode Normal tidak punya: isinya langsung di samping papan. */
function infoButton() {
  const sheet = document.getElementById('info-sheet') as HTMLDialogElement | null;
  if (!sheet) return [];
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'tool open-info', innerHTML: `${INFO}<span class="nav-label">Info</span>` });
  button.ariaLabel = tr('Game info', 'Info permainan');
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('click', () => {
    sheet.showModal();
    const history = document.getElementById('history')!;
    history.scrollTop = history.scrollHeight; // langkah terbaru
  });
  sheet.querySelector('header button')!.ariaLabel = tr('Close', 'Tutup');
  sheet.addEventListener('click', (event) => event.target === sheet && sheet.close());
  return [button];
}

export function mountTopbar() {
  // Di halaman permainan tidak ada akun: masuk lewat Google berpindah halaman dan membuang permainan lawan bot.
  const playing = /^\/(normal|custom)/.test(location.pathname);
  const name = tr('Anime Chess', 'Catur Anime');
  const header = document.createElement('header');
  header.className = `topbar${playing ? ' playing' : ''}`;
  // Isinya hanya teks bawaan aplikasi.
  header.innerHTML = `
    <a class="brand" href="/#" aria-label="${name}"><img class="mark" src="/logo.png" alt="" width="40" height="40" /><span class="brand-name">${name}</span></a>
    <nav class="tabbar" aria-label="${tr('Main menu', 'Menu utama')}">${PAGES.map(([id, href, label, icon]) =>
      `<a href="${href}" data-page="${id}"><svg viewBox="0 0 32 32" aria-hidden="true">${icon}</svg><span>${label}</span>${id === 'teman' ? '<b class="count" hidden></b>' : ''}</a>`).join('')}</nav>
    <div class="tools">
      <button type="button" class="tool open-settings" aria-haspopup="dialog" aria-label="${tr('Settings', 'Pengaturan')}">${GEAR}<span class="nav-label">${tr('Settings', 'Pengaturan')}</span></button>
    </div>`;
  header.querySelector('.open-settings')!.addEventListener('click', openSettings);
  if (playing) {
    const buttons = ['undo', 'redo', 'new-game', 'resign'].map((id) => document.getElementById(id)!);
    buttons[2].ariaLabel = tr('New game', 'Permainan baru'); // di HP tulisannya hanya "Baru"
    buttons[3].ariaLabel = tr('Resign', 'Menyerah'); // di HP yang sempit hanya ikonnya
    const tools = header.querySelector('.tools')!;
    tools.append(...buttons, ...infoButton());
    // Di layar kecil hanya ikonnya yang tampil: namanya muncul saat disorot.
    for (const button of tools.querySelectorAll('button')) button.title = button.ariaLabel ?? '';
  }
  document.body.prepend(header);

  const mark = () => {
    const hash = location.hash.slice(1);
    const now = playing || location.pathname === '/admin.html' ? '' : location.pathname === '/katalog.html' ? 'karakter' : PAGES.some(([id]) => id === hash) ? hash : /^(perubahan|privasi|ketentuan)$/.test(hash) ? 'lainnya' : hash === 'profil' ? 'profil' : 'home';
    for (const link of header.querySelectorAll<HTMLElement>('[data-page]')) link.toggleAttribute('aria-current', link.dataset.page === now);
    // Profil dibuka dari tombol akun, bukan dari bilah menu.
    header.classList.toggle('on-profile', now === 'profil');
    header.querySelector('[aria-current]')?.setAttribute('aria-current', 'page');
  };
  mark();
  addEventListener('hashchange', mark);

  mountFriends(playing);
  if (!playing) void mountAccount(header.querySelector('.tools')!);
  mountUiSounds();
  void mountBackButton(playing);
}
