// English adalah bawaan; Indonesia dipilih di Settings.
// File ini juga dipakai server dan worker, yang tidak punya document: keduanya memakai English.
export type Lang = 'en' | 'id';

const browser = globalThis as { document?: unknown; localStorage?: { getItem(key: string): string | null } };

export const lang: Lang = browser.document && browser.localStorage?.getItem('lang') === 'id' ? 'id' : 'en';

/** Padanan English tiap teks Indonesia (juga nama di depan " — "), untuk tampilan efek yang selalu English. */
const english = new Map<string, string>();
export const toEnglish = (text: string) => english.get(text) ?? text;

export const tr = (en: string, id: string) => {
  if (lang !== 'id') return en;
  english.set(id, en);
  english.set(id.split(' — ')[0], en.split(' — ')[0]);
  return id;
};
