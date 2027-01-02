import { lang, type Lang } from './i18n';
import { showLoader } from './loader';

/** Mengganti bahasa memuat ulang halaman di balik layar loading; permainan dan posisi halaman dilanjutkan. */
export function saveLang(next: Lang) {
  localStorage.setItem('lang', next);
  showLoader();
  // Satu gambar ulang dulu, supaya layar loading sudah tampil saat halaman dimuat.
  setTimeout(() => location.reload(), 220);
}

/** Benar kalau halaman ini hasil muat ulang, bukan kunjungan baru. */
export const wasReloaded = () => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload';

/** Teks di file HTML ditulis dalam English; atribut data-id berisi versi Indonesia. */
export function localizePage() {
  document.documentElement.lang = lang;
  if (lang === 'id') {
    for (const el of document.querySelectorAll<HTMLElement>('[data-id]')) el.innerHTML = el.dataset.id!;
  }
}
