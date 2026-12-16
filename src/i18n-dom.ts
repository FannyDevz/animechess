import { lang, type Lang } from './i18n';

/** Mengganti bahasa memuat ulang halaman. */
export function saveLang(next: Lang) {
  localStorage.setItem('lang', next);
  location.reload();
}

/** Teks di file HTML ditulis dalam English; atribut data-id berisi versi Indonesia. */
export function localizePage() {
  document.documentElement.lang = lang;
  if (lang === 'id') {
    for (const el of document.querySelectorAll<HTMLElement>('[data-id]')) el.innerHTML = el.dataset.id!;
  }
}
