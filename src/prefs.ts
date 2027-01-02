// Pilihan pemain dari menu, disimpan di browser dan dibaca halaman permainan.
import { clockFrom, type ClockId } from './clocks';
import { bansFrom, canPick, DEFAULT_LINEUPS, heroOf, lineupFrom, lineupOf, type Hero, type Lineup, type PieceType, type Picks, variantFrom, withoutBans, type Variant } from './custom/characters';

export type Mode = 'normal' | 'custom';
export const MODE_NAME: Record<Mode, string> = { normal: 'Normal', custom: 'Anime' };

export type Opponent = 'bot' | 'friend' | 'local';

export interface Prefs {
  /** Mode yang terakhir dipilih di menu. */
  mode: Mode;
  opponent: Opponent;
  level: number;
  /** Varian mode Custom. */
  variant: Variant;
  color: 'w' | 'b';
  /** Jam catur untuk ruangan online yang dibuat pemain ini. */
  clock: ClockId;
  /** Ruangan online yang dibuat dihitung untuk peringkat, kalau syaratnya terpenuhi. */
  rated: boolean;
  /** Ban list: karakter yang tidak boleh dipakai siapa pun; hanya berlaku kalau `banOn`. */
  banOn: boolean;
  bans: string[];
  /** Karakter tiap bidak per tim. */
  lineups: { w: Lineup; b: Lineup };
  /** Jurus Ratu untuk engine; selalu diturunkan dari lineups.q. */
  heroes: { w: Hero; b: Hero };
}

/** Larangan yang sedang berlaku. */
export const activeBans = (prefs: Prefs) => (prefs.banOn ? prefs.bans : []);

/** Pilihan pemain dengan ban list diterapkan. `bans` menggantikan ban list sendiri (tamu memakai milik tuan rumah). */
export function loadPrefs(bans?: readonly string[]): Prefs {
  const saved = savedPrefs();
  const banned = bans ?? activeBans(saved);
  const lineups = { w: withoutBans(saved.lineups.w, banned), b: withoutBans(saved.lineups.b, banned) };
  return { ...saved, lineups, heroes: { w: heroOf(lineups.w.q), b: heroOf(lineups.b.q) } };
}

/** Pilihan apa adanya, supaya karakter yang dilarang kembali saat larangannya dicabut. */
function savedPrefs(): Prefs {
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
    mode: saved.mode === 'normal' ? 'normal' : 'custom',
    opponent: saved.opponent === 'friend' || saved.opponent === 'local' ? saved.opponent : 'bot',
    level: [1, 2, 3, 4, 5].includes(saved.level!) ? saved.level! : 3,
    color: saved.color === 'b' ? 'b' : 'w',
    variant: variantFrom(saved.variant),
    clock: clockFrom(saved.clock, '10+5'),
    rated: saved.rated === true,
    banOn: saved.banOn === true,
    bans: bansFrom(saved.bans),
    lineups,
    heroes: { w: heroOf(lineups.w.q), b: heroOf(lineups.b.q) },
  };
}

const lineupToPicks = (l: Lineup): Picks => ({ p: l.p[0], n: l.n[0], b: l.b[0], r: l.r[0], q: l.q, k: l.k });

export function savePrefs(change: Partial<Omit<Prefs, 'heroes'>>) {
  const { heroes: _, ...current } = savedPrefs();
  localStorage.setItem('setup', JSON.stringify({ ...current, ...change }));
}

/** Mengganti karakter satu bidak (`slot` = urutan bidak sejenis) atau semua bidak sejenis (`slot` = 'all'). */
export function savePick(team: 'w' | 'b', type: PieceType, id: string, slot: number | 'all' = 'all') {
  if (!canPick(type, id)) return;
  const { lineups } = savedPrefs();
  const lineup = { ...lineups[team] };
  if (type === 'q' || type === 'k') lineup[type] = id;
  else lineup[type] = lineup[type].map((old, i) => (slot === 'all' || slot === i ? id : old));
  savePrefs({ lineups: { ...lineups, [team]: lineup } });
}
