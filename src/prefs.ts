// Pilihan pemain dari menu, disimpan di browser dan dibaca halaman permainan.
import { canPick, DEFAULT_LINEUPS, heroOf, lineupFrom, lineupOf, type Hero, type Lineup, type PieceType, type Picks, variantFrom, type Variant } from './custom/characters';

export type Opponent = 'bot' | 'friend' | 'local';

export interface Prefs {
  opponent: Opponent;
  level: number;
  /** Varian mode Custom. */
  variant: Variant;
  color: 'w' | 'b';
  /** Karakter tiap bidak per tim. */
  lineups: { w: Lineup; b: Lineup };
  /** Jurus Ratu untuk engine; selalu diturunkan dari lineups.q. */
  heroes: { w: Hero; b: Hero };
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
    variant: variantFrom(saved.variant),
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
