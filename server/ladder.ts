// Peringkat Elo; tipe-tipenya juga dipakai halaman game.
import type { Mode, Player } from '../supabase/functions/game/logic.ts';

export const START_RATING = 1200;
const FLOOR = 100;

/** Perubahan peringkat satu pemain. `score`: 1 menang, 0.5 seri, 0 kalah. 20 permainan pertama bergerak lebih cepat. */
export function eloDelta(mine: number, rival: number, score: number, games: number): number {
  const expected = 1 / (1 + 10 ** ((rival - mine) / 400));
  return Math.max(FLOOR - mine, Math.round((games < 20 ? 40 : 20) * (score - expected)));
}

/** Satu baris di papan peringkat. */
export interface Standing { name: string; rating: number; games: number }
export interface Standings {
  top: Standing[];
  /** Juga terisi sebelum permainan pertama (`games` 0) kalau nilai awalnya diimpor. */
  me: (Standing & { wins: number; losses: number; rank: number }) | null;
  recent: { id: string; rival: string | null; result: 'win' | 'loss' | 'draw'; by: string; delta: number | null; at: number }[];
}

/** Bagian peringkat dari penyimpanan, di luar yang dipakai aturan ruangan. */
export interface Ladder {
  standings(mode: Mode, user: string | null): Promise<Standings>;
  /** Nilai awal Normal dari akun chess.com. `late`: sudah punya nilai. `taken`: akun chess.com itu sudah dipakai. */
  startFrom(player: Player, chesscomId: number, rating: number): Promise<'ok' | 'late' | 'taken'>;
  rename(user: string, name: string): Promise<void>;
  /** Menghapus jejak akun: peringkat, nama, dan pemilik kursi. */
  forget(user: string): Promise<void>;
  /** Ruangan yang waktunya habis atau peringkatnya belum dihitung. */
  overdue(now: number): Promise<string[]>;
}
export const TOP = 50;
