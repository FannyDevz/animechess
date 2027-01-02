// Antrean cari lawan: memasangkan dua pemain dengan pilihan yang sama. Disimpan di memori server.
// shortcut: hanya untuk satu proses server; pindahkan ke database kalau servernya nanti lebih dari satu.
import type { Mode } from '../supabase/functions/game/logic.ts';

export interface Seeker {
  mode: Mode;
  clock: string;
  rated: boolean;
  rating: number;
  /** Akun pemain; null untuk tamu. */
  user: string | null;
  token: string;
  since: number;
  /** Akun yang tidak boleh jadi lawan: saling blokir, atau sudah mencapai batas permainan peringkat hari ini. */
  avoid: Set<string>;
}

/** Level bot (1 sampai 5) yang sepadan dengan nilai pemain. Nilai awal 1200 mendapat level Sedang. */
export const botLevel = (rating: number) => 1 + [900, 1100, 1400, 1700].filter((limit) => rating >= limit).length;

/** Selisih nilai yang masih diterima: 100 di awal, melebar 15 per detik, dan bebas setelah satu menit. */
export const maxGap = (waitedMs: number) => (waitedMs >= 60_000 ? Infinity : 100 + (waitedMs / 1000) * 15);

/** Pasangan berikutnya: yang paling lama menunggu didahulukan, lawannya yang nilainya paling dekat. `line` urut dari yang terlama. */
export function findPair<T extends Seeker>(line: readonly T[], now: number): [T, T] | null {
  for (const [i, a] of line.entries()) {
    const gap = (b: T) => (a.rated ? Math.abs(a.rating - b.rating) : 0);
    const fits = line.slice(i + 1).filter((b) =>
      a.mode === b.mode && a.clock === b.clock && a.rated === b.rated && a.token !== b.token &&
      !(a.user && a.user === b.user) && !(b.user && a.avoid.has(b.user)) && !(a.user && b.avoid.has(a.user)) && gap(b) <= maxGap(now - a.since));
    if (fits.length) return [a, fits.reduce((best, b) => (gap(b) < gap(best) ? b : best))];
  }
  return null;
}
