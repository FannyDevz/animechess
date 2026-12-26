// Rarity tiap karakter roster (hanya label tampilan; tidak memengaruhi aturan).
import { ROSTER } from './characters';

export type Rarity = 'rare' | 'unique' | 'legendary';

export const RARITY_NAME: Record<Rarity, string> = { rare: 'Rare', unique: 'Unique', legendary: 'Legendary' };

// Disusun dari kekuatan Serangan 2 + 3 dan pasifnya (Pion: ditambah setengah wujud evolusi); Raja dinilai manual.
// Yang tidak tercantum di bawah = Rare.
const LEGENDARY = [
  'gohan', 'todoroki', 'denji', 'ichigo', // Pion
  'yoruichi', 'shinobu', // Kuda
  'kurapika', 'itachi', // Gajah
  'goku', 'kenpachi', // Benteng
  'anos', 'sukuna', 'madara', 'gilgamesh', // Ratu
  'lelouch', 'light', 'dio', 'rimuru', // Raja
];
const UNIQUE = [
  'usopp', 'asta', 'natsu', 'kirito', 'kaneki', 'bakugo', 'sakura', 'yuno', 'gon', 'mob', // Pion
  'levi', 'mikasa', 'hisoka', 'zoro', 'killua', 'toji', // Kuda
  'mustang', 'gojo', 'robin', 'rukia', 'frieren', 'kakashi', // Gajah
  'escanor', 'whitebeard', 'eren', 'vegeta', 'reiner', 'saitama', // Benteng
  'erza', 'luffy', 'sasuke', 'makima', 'meliodas', 'subaru', // Ratu
  'johan', 'aizen', 'ainz', // Raja
];

export function rarityOf(id: string): Rarity | undefined {
  if (LEGENDARY.includes(id)) return 'legendary';
  if (UNIQUE.includes(id)) return 'unique';
  return Object.values(ROSTER).some((list) => list.some((c) => c.id === id)) ? 'rare' : undefined;
}

/** Label berwarna; string kosong untuk bidak di luar roster. */
export function rarityTag(id: string): string {
  const rarity = rarityOf(id);
  return rarity ? `<small class="rarity" data-rarity="${rarity}">${RARITY_NAME[rarity]}</small>` : '';
}
