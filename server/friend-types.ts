// Dipakai server, penyimpanan, dan halaman game.
export type Link = 'friend' | 'incoming' | 'outgoing';
export type Status = 'online' | 'playing' | 'offline';
export interface FriendList { friends: { name: string; status: Status }[]; incoming: string[]; outgoing: string[]; blocked: string[] }

export const REASONS = ['cheat', 'name', 'quit', 'rude'] as const;
export type Reason = (typeof REASONS)[number];
export interface Report { reporter: string; target: string; reason: Reason; game: string | null }

/** Bagian teman dari penyimpanan. */
export interface FriendStore {
  links(user: string): Promise<{ id: string; link: Link }[]>;
  /** Meminta berteman; kalau orang itu sudah lebih dulu meminta, langsung berteman. */
  befriend(from: string, to: string): Promise<void>;
  /** Menghapus teman, menolak, atau membatalkan permintaan. */
  unfriend(a: string, b: string): Promise<void>;
  /** Blokir ke dua arah; `mine` benar kalau pemain ini yang memblokir. */
  blocksOf(user: string): Promise<{ id: string; mine: boolean }[]>;
  block(owner: string, target: string): Promise<void>;
  unblock(owner: string, target: string): Promise<void>;
  report(report: Report): Promise<void>;
}
