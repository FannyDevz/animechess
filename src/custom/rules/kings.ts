// Kemampuan Raja roster. Raja bergerak 1 petak segala arah seperti biasa; Kemampuan Raja tidak memakai energi,
// tetapi hanya bisa dipakai mulai giliran ke-`start` pemiliknya, lalu tiap `every` giliran.
// Memakainya menghabiskan giliran (kecuali The World). Penyederhanaan ditandai "Disederhanakan".
import type { Passive } from './spec.ts';

export type KingAbility =
  /** Gerakkan 1 musuh mana pun di papan 1 langkah (boleh menangkap kawannya sendiri). */
  | 'geass'
  /** Petak kosong dalam 3 petak jadi Tembok selama 3 giliran. */
  | 'wall'
  /** Dadu: 4–6 hidupkan 1 Pion, 1 kehilangan giliran berikutnya, 6 lempar lagi. */
  | 'dice'
  /** Singkirkan 1 musuh (bukan Raja, bukan hasil evolusi) dari papan. */
  | 'whisper'
  /** Tulis 1 musuh: ia mati setelah 2 giliran pemiliknya. */
  | 'deathNote'
  /** Tukar posisi 2 musuh mana pun. */
  | 'swap'
  /** Hentikan waktu: dua giliran berturut-turut. */
  | 'theWorld'
  /** Panggil Death Knight di sebelah Raja (6 giliran). */
  | 'summon'
  /** Ambil 1 pasif musuh yang sudah mati, berikan ke 1 sekutu. */
  | 'predator'
  /** Pindahkan 1 sekutu ke petak kosong dalam 3 petak darinya. */
  | 'relocate';

export interface KingRule {
  ability: KingAbility;
  start: number;
  every: number;
  passives: Passive[];
}

export const KING_RULES: Record<string, KingRule> = {
  lelouch: { ability: 'geass', start: 10, every: 10, passives: [{ p: 'twice' }] },
  edward: { ability: 'wall', start: 10, every: 10, passives: [{ p: 'exchange' }] },
  yumeko: { ability: 'dice', start: 10, every: 10, passives: [{ p: 'reroll' }] },
  johan: { ability: 'whisper', start: 14, every: 14, passives: [{ p: 'hush' }] },
  light: { ability: 'deathNote', start: 12, every: 12, passives: [{ p: 'secret' }] },
  aizen: { ability: 'swap', start: 10, every: 10, passives: [{ p: 'scapegoat', near: true }] },
  dio: { ability: 'theWorld', start: 14, every: 14, passives: [{ p: 'immune', to: ['freeze'] }, { p: 'sunWeak' }] },
  ainz: { ability: 'summon', start: 10, every: 12, passives: [{ p: 'pawnAura' }] },
  rimuru: { ability: 'predator', start: 10, every: 10, passives: [{ p: 'sage' }] },
  ayanokoji: { ability: 'relocate', start: 10, every: 10, passives: [{ p: 'poker' }] },
};

/** Lama hidup Tembok dan Death Knight, dalam giliran pemiliknya. */
export const WALL_TURNS = 3;
export const SUMMON_TURNS = 6;
export const DEATH_NOTE_TURNS = 2;
