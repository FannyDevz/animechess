// Pilihan pemain dari menu, disimpan di browser dan dibaca halaman permainan.
import { canPick, heroOf, lineupOf, type Hero, type Lineup, type PieceType, type Picks, type SlotType } from './custom/characters';

export type Opponent = 'bot' | 'friend' | 'local';

export interface Prefs {
  opponent: Opponent;
  level: number;
  color: 'w' | 'b';
  /** Karakter tiap bidak per tim. */
  lineups: { w: Lineup; b: Lineup };
  /** Jurus Ratu untuk engine; selalu diturunkan dari lineups.q. */
  heroes: { w: Hero; b: Hero };
}

/** Susunan awal: tiap tim dengan pasangan yang saling memengaruhi (Gon–Killua, Deku–Bakugo, Asta–Yuno, Tanjiro–Nezuko). */
const DEFAULT_LINEUPS: Prefs['lineups'] = {
  w: {
    p: ['naruto', 'hinata', 'sakura', 'gon', 'deku', 'bakugo', 'asta', 'yuno'],
    n: ['killua', 'levi'], b: ['gojo', 'kakashi'], r: ['saitama', 'allmight'], q: 'sasuke', k: 'lelouch',
  },
  b: {
    p: ['tanjiro', 'nezuko', 'zenitsu', 'inosuke', 'rem', 'denji', 'yuji', 'megumi'],
    n: ['zoro', 'mikasa'], b: ['frieren', 'itachi'], r: ['goku', 'eren'], q: 'luffy', k: 'edward',
  },
};

const SLOT_COUNT: Record<SlotType, number> = { p: 8, n: 2, b: 2, r: 2 };

function lineupFrom(saved: unknown, fallback: Lineup): Lineup {
  const given = (saved ?? {}) as Record<string, unknown>;
  const one = (type: 'q' | 'k') => (typeof given[type] === 'string' && canPick(type, given[type] as string) ? (given[type] as string) : fallback[type]);
  const many = (type: SlotType) => {
    const list = Array.isArray(given[type]) ? (given[type] as unknown[]) : [];
    return Array.from({ length: SLOT_COUNT[type] }, (_, i) =>
      typeof list[i] === 'string' && canPick(type, list[i] as string) ? (list[i] as string) : fallback[type][i],
    );
  };
  return { p: many('p'), n: many('n'), b: many('b'), r: many('r'), q: one('q'), k: one('k') };
}

export function loadPrefs(): Prefs {
  let saved: Partial<Prefs> & { picks?: Record<'w' | 'b', Picks> } = {};
  try {
    saved = JSON.parse(localStorage.getItem('setup') ?? '{}') ?? {};
  } catch {
    // isi rusak: pakai bawaan
  }
  // Simpanan lama berisi satu karakter per jenis bidak.
  const old = (team: 'w' | 'b') => (saved.picks?.[team] ? lineupOf({ ...lineupToPicks(DEFAULT_LINEUPS[team]), ...saved.picks[team] }) : undefined);
  const lineups = {
    w: lineupFrom(saved.lineups?.w ?? old('w'), DEFAULT_LINEUPS.w),
    b: lineupFrom(saved.lineups?.b ?? old('b'), DEFAULT_LINEUPS.b),
  };
  return {
    opponent: saved.opponent === 'friend' || saved.opponent === 'local' ? saved.opponent : 'bot',
    level: [1, 2, 3, 4, 5].includes(saved.level!) ? saved.level! : 3,
    color: saved.color === 'b' ? 'b' : 'w',
    lineups,
    heroes: { w: heroOf(lineups.w.q), b: heroOf(lineups.b.q) },
  };
}

const lineupToPicks = (l: Lineup): Picks => ({ p: l.p[0], n: l.n[0], b: l.b[0], r: l.r[0], q: l.q, k: l.k });

export function savePrefs(change: Partial<Omit<Prefs, 'heroes'>>) {
  const { heroes: _, ...current } = loadPrefs();
  localStorage.setItem('setup', JSON.stringify({ ...current, ...change }));
}

/** Mengganti karakter satu bidak (`slot` = urutan bidak sejenis) atau semua bidak sejenis (`slot` = 'all'). */
export function savePick(team: 'w' | 'b', type: PieceType, id: string, slot: number | 'all' = 'all') {
  if (!canPick(type, id)) return;
  const { lineups } = loadPrefs();
  const lineup = { ...lineups[team] };
  if (type === 'q' || type === 'k') lineup[type] = id;
  else lineup[type] = lineup[type].map((old, i) => (slot === 'all' || slot === i ? id : old));
  savePrefs({ lineups: { ...lineups, [team]: lineup } });
}
