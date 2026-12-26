import './fonts';
import { openSettings } from './settings';
import { lang, tr } from './i18n';
import { saveLang } from './i18n-dom';
import { mountUiSounds } from './custom/ui-sound';

export function mountTopbar() {
  const header = document.createElement('header');
  header.className = 'topbar';
  // Isinya hanya teks bawaan aplikasi.
  header.innerHTML = `
    <a class="brand" href="/" aria-label="${tr('Anime Chess', 'Catur Anime')}"><img class="mark" src="/favicon.svg" alt="" width="36" height="36" /><span class="brand-name">${tr('Anime Chess', 'Catur Anime')}</span></a>
    <nav>
      <a class="nav-link" href="/katalog.html" ${location.pathname === '/katalog.html' ? 'aria-current="page"' : ''}>${tr('Catalog', 'Katalog')}</a>
      <button type="button" class="nav-link open-settings" aria-haspopup="dialog" aria-label="${tr('Settings', 'Pengaturan')}"><span aria-hidden="true">⚙︎</span><span class="nav-label">${tr('Settings', 'Pengaturan')}</span></button>
      <button type="button" class="lang" aria-label="${tr('Ganti ke Bahasa Indonesia', 'Switch to English')}">${lang === 'en' ? 'ID' : 'EN'}</button>
      <a class="button primary small" href="/#mode">${tr('Play', 'Main')}</a>
    </nav>`;
  header.querySelector('.open-settings')!.addEventListener('click', openSettings);
  header.querySelector('.lang')!.addEventListener('click', () => saveLang(lang === 'en' ? 'id' : 'en'));
  document.body.prepend(header);
  mountUiSounds();
}
