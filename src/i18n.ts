// English adalah bawaan; Indonesia dipilih di Settings.
// File ini juga dipakai server dan worker, yang tidak punya document: keduanya memakai English.
export type Lang = 'en' | 'id';

const browser = globalThis as { document?: unknown; localStorage?: { getItem(key: string): string | null } };

export const lang: Lang = browser.document && browser.localStorage?.getItem('lang') === 'id' ? 'id' : 'en';

export const tr = (en: string, id: string) => (lang === 'id' ? id : en);
