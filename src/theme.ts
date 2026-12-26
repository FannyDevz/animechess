import { tr } from './i18n';

/** Tema hanya mengganti warna aksen; tampilan dasarnya selalu sama. */
export const THEMES = [
  { id: 'cyan', name: 'Cyan' },
  { id: 'merah', name: tr('Red', 'Merah') },
  { id: 'biru', name: tr('Blue', 'Biru') },
  { id: 'hijau', name: tr('Green', 'Hijau') },
  { id: 'ungu', name: tr('Purple', 'Ungu') },
  { id: 'jingga', name: tr('Orange', 'Jingga') },
] as const;

export function currentTheme(): string {
  const saved = localStorage.getItem('theme');
  return THEMES.some((t) => t.id === saved) ? saved! : THEMES[0].id;
}

export function applyTheme(id = currentTheme()) {
  document.documentElement.dataset.theme = id;
}

export function saveTheme(id: string) {
  localStorage.setItem('theme', id);
  applyTheme(id);
}
