// Urutan jurus yang dipakai: Serangan 1 harus berupa efek saat menangkap (otomatis, gratis).
// Karakter yang jurus 1 aslinya tembak/tarik/area ditukar dengan jurusnya yang berupa tangkapan.
// Nilai = nomor slot lama (0–2) untuk tiap slot baru. Kunci "id+" = wujud evolusi.
// Efek visual (fx) dan nama jurus tetap mengikuti slot lama lewat `oldSlot`.
export const SLOT_ORDER: Record<string, readonly [number, number, number]> = {
  'hisoka': [2, 1, 0],
  'shinobu': [1, 0, 2],
  'vegeta': [1, 0, 2],
  'luffy': [1, 0, 2],
  'sukuna': [1, 0, 2],
  'naruto+': [2, 1, 0],
  'deku': [1, 0, 2],
  'deku+': [2, 1, 0],
  'anya+': [2, 1, 0],
  'ichigo+': [1, 0, 2],
  'asta+': [2, 1, 0],
  'denji+': [1, 0, 2],
  'armin+': [1, 0, 2],
  'zenitsu': [1, 0, 2],
  'kirito+': [1, 0, 2],
  'nezuko+': [1, 0, 2],
  'yor+': [2, 1, 0],
  'inosuke+': [2, 1, 0],
  'bakugo': [1, 0, 2],
  'bakugo+': [1, 0, 2],
  'todoroki+': [2, 1, 0],
  'mob': [2, 1, 0],
  'mob+': [1, 0, 2],
  'yuno+': [1, 0, 2],
  'kaneki+': [1, 0, 2],
};

const keyOf = (hero: string, evolved: boolean) => (evolved ? `${hero}+` : hero);

/** Slot lama dari jurus di slot baru `tier` (untuk memilih efek visual). */
export const oldSlot = (hero: string, evolved: boolean, tier: number): number => SLOT_ORDER[keyOf(hero, evolved)]?.[tier] ?? tier;

/** Susun daftar tiga jurus (atau namanya) sesuai urutan baru. */
export function reorder<T>(hero: string, evolved: boolean, list: readonly T[]): T[] {
  const order = SLOT_ORDER[keyOf(hero, evolved)];
  return order ? order.map((i) => list[i]) : [...list];
}

/** Jurus 1 gratis, jadi hanya tangkapan catur biasa (wujud evolusi Pion dikecualikan): efek tambahannya di data aturan diabaikan. */
export const plainFirst = <T extends { effects?: unknown }>([first, ...rest]: T[]): T[] => [{ ...first, effects: undefined }, ...rest];
