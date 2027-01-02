// Dipakai server, penyimpanan, dan halaman game.
export type Link = 'friend' | 'incoming' | 'outgoing';
export type Status = 'online' | 'playing' | 'offline';
export interface FriendList { friends: { name: string; status: Status }[]; incoming: string[]; outgoing: string[] }

/** Bagian teman dari penyimpanan. */
export interface FriendStore {
  links(user: string): Promise<{ id: string; link: Link }[]>;
  /** Meminta berteman; kalau orang itu sudah lebih dulu meminta, langsung berteman. */
  befriend(from: string, to: string): Promise<void>;
  /** Menghapus teman, menolak, atau membatalkan permintaan. */
  unfriend(a: string, b: string): Promise<void>;
}
