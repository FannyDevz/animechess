import { tr } from './i18n';

export const THEMES = [
  { id: 'kobalt', name: tr('Cobalt', 'Kobalt') },
  { id: 'malam', name: tr('Night', 'Malam') },
  { id: 'sakura', name: 'Sakura' },
  { id: 'matcha', name: 'Matcha' },
  { id: 'senja', name: tr('Sunset', 'Senja') },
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
