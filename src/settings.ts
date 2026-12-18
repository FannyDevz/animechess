// Pengaturan sebagai modal, supaya bisa dibuka tanpa meninggalkan halaman (mis. di tengah permainan).
import { lang, tr, type Lang } from './i18n';
import { saveLang } from './i18n-dom';
import { setSound, soundOn, type SoundKind } from './custom/sound-prefs';
import { currentTheme, saveTheme, THEMES } from './theme';

function soundSetting(kind: SoundKind, label: string) {
  const option = (on: boolean, name: string) => `<button type="button" data-sound="${kind}" data-on="${on}" aria-pressed="${soundOn(kind) === on}">${name}</button>`;
  return `
    <p class="subtitle">${label}</p>
    <div class="segmented">${option(true, tr('On', 'Nyala'))}${option(false, tr('Off', 'Mati'))}</div>`;
}

function content() {
  const themes = THEMES.map(
    (t) => `<button type="button" data-set-theme="${t.id}" aria-pressed="${t.id === currentTheme()}">
      <span class="swatch" data-theme="${t.id}"><i></i><i></i></span>${t.name}</button>`,
  ).join('');
  // Isinya hanya teks bawaan aplikasi.
  return `
    <h2 id="settings-title">${tr('Settings', 'Pengaturan')}</h2>
    <p class="subtitle">${tr('Language', 'Bahasa')}</p>
    <div class="segmented">
      <button type="button" data-lang="en" aria-pressed="${lang === 'en'}">English</button>
      <button type="button" data-lang="id" aria-pressed="${lang === 'id'}">Bahasa Indonesia</button>
    </div>
    <p class="credit">${tr('Changing the language reloads the page; a game in progress starts over.', 'Ganti bahasa memuat ulang halaman; permainan yang berjalan diulang.')}</p>
    ${soundSetting('music', tr('Music', 'Musik'))}
    ${soundSetting('sound', tr('Sound effects', 'Efek suara'))}
    <p class="subtitle">${tr('Accent color', 'Warna aksen')}</p>
    <div class="themes">${themes}</div>
    <p class="credit">${tr('Normal mode bot', 'Bot mode Normal')}: <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noopener">Stockfish.js</a> (<a href="/engine/Copying.txt" target="_blank">GPLv3</a>)</p>
    <button type="button" class="choose-cancel" data-close>${tr('Close', 'Tutup')}</button>`;
}

export function openSettings() {
  if (document.querySelector('dialog.settings')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'confirm choose settings';
  dialog.setAttribute('aria-labelledby', 'settings-title');
  dialog.innerHTML = content();
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) return dialog.close(); // klik di luar kotak
    const button = (event.target as HTMLElement).closest('button');
    if (!button) return;
    const data = button.dataset;
    if ('close' in data) return dialog.close();
    if (data.lang) return data.lang === lang ? undefined : saveLang(data.lang as Lang);
    if (data.setTheme) saveTheme(data.setTheme);
    if (data.sound) setSound(data.sound as SoundKind, data.on === 'true');
    // Tandai pilihan aktif tanpa menggambar ulang, supaya gulir dan fokus tetap.
    for (const other of button.parentElement!.querySelectorAll('button')) other.ariaPressed = String(other === button);
  });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
