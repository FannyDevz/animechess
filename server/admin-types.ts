// Dipakai server, penyimpanan, dan halaman admin.
import type { Mode } from '../supabase/functions/game/logic.ts';
import type { Reason } from './friend-types.ts';

/** `until` kosong: selamanya. `reason` hanya catatan untuk admin. */
export interface Ban { reason: string; until: number | null }
/** Hanya permainan yang sudah selesai, karena baru itu yang bisa diputar ulang. */
export interface ReportedGame { id: string; mode: Mode }
export interface OpenReport { target: string; reporter: string; reason: Reason; game: ReportedGame | null; at: number }
export type Ratings = Partial<Record<Mode, number>>;

/** Bagian admin dari penyimpanan. */
export interface AdminStore {
  /** Ban yang masih berlaku, semua atau milik satu pemain. */
  bans(user?: string): Promise<Map<string, Ban>>;
  ban(user: string, ban: Ban): Promise<void>;
  unban(user: string): Promise<void>;
  /** Laporan yang belum ditangani, terbaru lebih dulu. */
  openReports(): Promise<OpenReport[]>;
  closeReports(target: string): Promise<void>;
  ratingsOf(users: string[]): Promise<Map<string, Ratings>>;
}

export interface AdminUser { id: string; name: string; joined: number; admin: boolean; ban: Ban | null; reports: number; ratings: Ratings }
export interface AdminList { users: AdminUser[]; total: number }
export interface ReportedUser { user: AdminUser; reports: { reporter: string | null; reason: Reason; game: ReportedGame | null; at: number }[] }
