// Khusus aplikasi Android (Capacitor). Di browser tidak melakukan apa-apa.
import { confirmDialog } from './confirm';
import { tr } from './i18n';
import { isEnded } from './result';

export const inApp = 'Capacitor' in globalThis;

/** Tombol kembali Android: tutup jendela yang terbuka, lalu mundur, lalu keluar dari aplikasi. */
export async function mountBackButton(playing: boolean) {
  if (!inApp) return;
  const { App } = await import('@capacitor/app');
  await App.addListener('backButton', async ({ canGoBack }) => {
    const popover = document.querySelector<HTMLElement>(':popover-open');
    if (popover) return popover.hidePopover();
    const dialog = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1);
    // Sama dengan Esc: jendela yang harus dijawab (promosi) menolak ditutup.
    if (dialog) return void (dialog.dispatchEvent(new Event('cancel', { cancelable: true })) && dialog.close());
    if (playing) {
      const running = !isEnded() && document.querySelector('#history li');
      if (running && !(await confirmDialog({
        title: tr('Leave this game?', 'Tinggalkan permainan ini?'),
        text: tr('A game against the computer is lost. An online game keeps running, and so does its clock.', 'Permainan lawan komputer akan hilang. Permainan online tetap berjalan, begitu juga jamnya.'),
        confirm: tr('Leave', 'Tinggalkan'),
      }))) return;
      return location.assign('/#');
    }
    if (location.pathname === '/' && location.hash.length < 2) return App.exitApp();
    if (canGoBack) history.back();
    else location.assign('/#');
  });
}
