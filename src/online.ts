import { tr } from './i18n';
import { createClient, FunctionsHttpError } from '@supabase/supabase-js';
import type { Mode, RoomState } from '../supabase/functions/game/logic';
import type { Action } from './custom/engine';
import { loadPrefs } from './prefs';
import type { BotMove } from './bot';

export type { RoomState };

export interface LobbyHandle {
  start(msg: { room: string; mode: Mode; hostColor: 'w' | 'b'; bans: string[] }): Promise<unknown>;
  /** Mengganti kabar sendiri yang terlihat di lobi. */
  announce(info: LobbyInfo): void;
  leave(): void;
}

/** Kabar tiap orang di lobi: tuan rumah membagikan pengaturannya, tamu tanda siapnya. */
export interface LobbyInfo { bans?: unknown; color?: unknown; variant?: unknown; /** Pengaturan tuan rumah yang disetujui tamu (lihat settingsKey di menu.ts); kosong = belum siap. */ ready?: string }

export interface LobbyPeers {
  host: boolean;
  guest: boolean;
  /** Tanda siap tamu, belum dicocokkan dengan pengaturan tuan rumah. */
  ready?: string;
  /** Kursi tamu sudah ditempati orang lain. */
  full: boolean;
  /** Pengaturan tuan rumah, belum diperiksa. */
  settings?: LobbyInfo;
}

/** Kursi tamu: penghuninya tetap selama masih ada, selain itu tamu pertama yang datang. */
export const pickSeat = (current: string | null, guests: readonly string[]): string | null =>
  current && guests.includes(current) ? current : guests[0] ?? null;

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

// Server mengirim pesan dalam bahasa Indonesia; terjemahkan di sini supaya fungsi tidak perlu dipasang ulang.
const SERVER_TEXT: Record<string, string> = {
  'Token tidak valid.': 'Invalid token.',
  'Ruangan tidak ditemukan.': 'Room not found.',
  'Ruangan sudah penuh.': 'The room is full.',
  'Ruangan baru saja berubah, coba lagi.': 'The room just changed, try again.',
  'Anda bukan pemain di ruangan ini.': 'You are not a player in this room.',
  'Menunggu teman bergabung.': 'Waiting for your friend to join.',
  'Permainan sudah selesai.': 'The game is over.',
  'Bukan giliran Anda.': 'It is not your turn.',
  'Langkah tidak valid.': 'Invalid move.',
  'Langkah tidak sah.': 'Illegal move.',
  'Langkah keduluan, coba lagi.': 'Another move got there first, try again.',
  'Perintah tidak dikenal.': 'Unknown command.',
  'Server bermasalah.': 'Server error.',
};
const serverText = (message?: string) => message && tr(SERVER_TEXT[message] ?? message, message);

/** null kalau Supabase belum diatur di .env.local. */
export const online = url && key ? createOnline(url, key) : null;

function createOnline(url: string, key: string) {
  const client = createClient(url, key, { auth: { persistSession: false } });

  async function call(body: Record<string, unknown>): Promise<RoomState> {
    const { data, error } = await client.functions.invoke('game', { body });
    if (!error) return data as RoomState;
    const detail = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
    throw new Error(serverText(detail?.error) ?? tr('Cannot reach the server.', 'Tidak bisa menghubungi server.'));
  }

  // Token kursi disimpan per ruangan, jadi muat ulang halaman tetap di kursi yang sama.
  const tokenFor = (id: string) => {
    let token = localStorage.getItem(`room:${id}`);
    if (!token) localStorage.setItem(`room:${id}`, (token = crypto.randomUUID()));
    return token;
  };

  return {
    async create(color: 'w' | 'b', mode: Mode = 'normal') {
      const token = crypto.randomUUID();
      const { heroes, lineups, variant } = loadPrefs();
      const state = await call({ action: 'create', color, mode, variant, heroes, lineup: lineups[color], token });
      // Server lama mengabaikan mode dan membuat ruangan Normal.
      if (mode === 'custom' && state.mode !== 'custom') {
        throw new Error(tr('The server does not support Custom rooms yet.', 'Server belum mendukung ruangan Custom.'));
      }
      if (mode === 'custom' && (state.variant ?? 'free') !== variant) {
        throw new Error(tr('The server does not support this Custom variant yet.', 'Server belum mendukung varian Custom ini.'));
      }
      localStorage.setItem(`room:${state.id}`, token);
      return state;
    },
    join: (id: string) => {
      // Tamu dari lobi membawa susunan yang dipilihnya di sana; lewat link langsung memakai susunan sisinya.
      const { heroes, lineups, color } = loadPrefs();
      const picked = localStorage.getItem(`lineup:${id}`);
      return call({ action: 'join', id, token: tokenFor(id), heroes, lineup: picked ? JSON.parse(picked) : lineups[color] });
    },
    get: (id: string) => call({ action: 'get', id, token: tokenFor(id) }),
    move: (id: string, move: BotMove) => call({ action: 'move', id, token: tokenFor(id), ...move }),

    resign: (id: string) => call({ action: 'resign', id, token: tokenFor(id) }),

    moveCustom: (id: string, move: Action) => call({ action: 'move', id, token: tokenFor(id), move }),

    /**
     * Lobi sebelum ruangan dibuat: tuan rumah dan tamu saling melihat lewat presence. Tamu menandai dirinya siap,
     * lalu tuan rumah membuat ruangan dan mengirim nomornya.
     */
    lobby(
      code: string,
      role: 'host' | 'guest',
      info: LobbyInfo,
      on: { onPeers(peers: LobbyPeers): void; onStart(msg: { room: string; mode: string; hostColor: 'w' | 'b'; bans?: unknown }): void },
    ): LobbyHandle {
      let joined = false;
      let seat: string | null = null; // tamu yang menempati kursi; tuan rumah yang menentukan
      const me = crypto.randomUUID();
      const channel = client.channel(`lobby:${code}`, { config: { presence: { key: me }, broadcast: { self: false } } });
      const track = () => void (joined && channel.track({ role, seat, ...info }));
      channel
        .on('presence', { event: 'sync' }, () => {
          const state = channel.presenceState<{ role: string; seat?: string | null } & LobbyInfo>();
          const host = Object.values(state).flat().find((p) => p.role === 'host');
          if (role === 'host') {
            const next = pickSeat(seat, Object.keys(state).filter((k) => state[k][0]?.role === 'guest'));
            if (next !== seat) {
              seat = next;
              track();
            }
          } else seat = host?.seat ?? null;
          const guest = seat ? state[seat]?.at(-1) : undefined;
          on.onPeers({ host: !!host, guest: !!guest, ready: guest?.ready, full: role === 'guest' && !!seat && seat !== me, settings: host });
        })
        .on('broadcast', { event: 'start' }, ({ payload }) => on.onStart(payload))
        .subscribe((status) => {
          joined = status === 'SUBSCRIBED';
          track();
        });
      return {
        start: (msg) => channel.send({ type: 'broadcast', event: 'start', payload: msg }),
        announce(next) {
          info = next;
          track();
        },
        leave: () => void client.removeChannel(channel),
      };
    },

    /** Memanggil onChange saat ada kabar dari server, sampai `over()` benar. Mengembalikan fungsi untuk berhenti. */
    watch(id: string, onChange: () => void, over: () => boolean) {
      let live = false;
      let checked = Date.now();
      const check = () => {
        if (document.hidden || over()) return;
        checked = Date.now();
        onChange();
      };
      const channel = client
        .channel(`game:${id}`)
        .on('broadcast', { event: 'changed' }, onChange)
        .subscribe((status) => {
          live = status === 'SUBSCRIBED';
          if (live) onChange(); // kejar langkah yang terlewat saat tersambung ulang
        });
      // Tiap panggilan memakan kuota Supabase: 8 detik hanya saat realtime putus, selain itu 1 menit (kalau ada pesan hilang).
      const timer = setInterval(() => (!live || Date.now() - checked >= 60_000) && check(), 8000);
      document.addEventListener('visibilitychange', check);
      return () => {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', check);
        void client.removeChannel(channel);
      };
    },
  };
}
