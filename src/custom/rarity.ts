// Rarity tiap karakter roster (hanya label tampilan; tidak memengaruhi aturan).
import { ROSTER } from './characters';

export type Rarity = 'rare' | 'unique' | 'legendary';

export const RARITY_NAME: Record<Rarity, string> = { rare: 'Rare', unique: 'Unique', legendary: 'Legendary' };

// Yang tidak tercantum di bawah = Rare.
const LEGENDARY = [
  'naruto', 'tanjiro', 'ichigo', 'gohan', // Pion
  'levi', 'mikasa', 'zoro', // Kuda
  'gojo', 'itachi', // Gajah
  'saitama', 'goku', // Benteng
  'sukuna', 'madara', 'anos', 'gilgamesh', // Ratu
  'lelouch', 'light', 'dio', 'rimuru', // Raja
];
const UNIQUE = [
  'deku', 'gon', 'yuji', 'asta', 'denji', 'zenitsu', 'kirito', 'todoroki', 'mob', 'kaneki',
  'killua', 'toji', 'hisoka', 'yoruichi', 'shinobu',
  'frieren', 'megumin', 'kakashi', 'mustang', 'kurapika',
  'eren', 'vegeta', 'allmight', 'whitebeard', 'escanor', 'kenpachi',
  'sasuke', 'luffy', 'meliodas', 'erza', 'makima',
  'johan', 'aizen', 'ainz',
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
