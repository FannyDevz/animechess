import { tr } from './i18n';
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

const server = import.meta.env.VITE_SERVER_URL as string | undefined;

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

/** null kalau VITE_SERVER_URL belum diatur di .env.local. */
export const online = server ? createOnline(server.replace(/\/+$/, '')) : null;

interface Line { send(msg: object): void; close(): void }

/** WebSocket yang menyambung lagi sendiri, dengan jeda yang makin panjang sampai 15 detik. */
function connect(url: string, on: { open(): void; message(msg: Record<string, unknown>): void; lost?(): void }): Line {
  let ws: WebSocket;
  let wait = 1000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  const dial = () => {
    ws = new WebSocket(url);
    ws.onopen = () => {
      wait = 1000;
      on.open();
    };
    ws.onmessage = (e) => !closed && on.message(JSON.parse(String(e.data)));
    ws.onclose = () => {
      if (closed) return;
      on.lost?.();
      timer = setTimeout(dial, wait * (0.5 + Math.random() / 2)); // acak, supaya semua pemain tidak menyambung bersamaan
      wait = Math.min(wait * 2, 15_000);
    };
  };
  dial();
  return {
    send: (msg) => void (ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(msg))),
    close() {
      closed = true;
      clearTimeout(timer);
      ws.close();
    },
  };
}

export function createOnline(url: string) {
  const live = url.replace(/^http/, 'ws');

  async function call(body: Record<string, unknown>): Promise<RoomState> {
    const res = await fetch(`${url}/game`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (res?.ok && data) return data as RoomState;
    throw new Error(serverText(data?.error) ?? tr('Cannot reach the server.', 'Tidak bisa menghubungi server.'));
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
      let seat: string | null = null; // tamu yang menempati kursi; tuan rumah yang menentukan
      let started: (() => void) | undefined;
      const me = crypto.randomUUID();
      const track = () => line.send({ type: 'track', key: me, info: { role, seat, ...info } });
      const onPeers = (list: { key: string; info: { role?: string; seat?: string | null } & LobbyInfo }[]) => {
        const host = list.find((p) => p.info?.role === 'host')?.info;
        if (role === 'host') {
          const next = pickSeat(seat, list.filter((p) => p.info?.role === 'guest').map((p) => p.key));
          if (next !== seat) {
            seat = next;
            track();
          }
        } else seat = host?.seat ?? null;
        const guest = seat ? list.find((p) => p.key === seat)?.info : undefined;
        on.onPeers({ host: !!host, guest: !!guest, ready: guest?.ready, full: role === 'guest' && !!seat && seat !== me, settings: host });
      };
      const line = connect(`${live}/lobby/${code}`, {
        open: track,
        message(msg) {
          if (msg.type === 'peers') onPeers(msg.peers as Parameters<typeof onPeers>[0]);
          else if (msg.type === 'start') on.onStart(msg.payload as Parameters<typeof on.onStart>[0]);
          else if (msg.type === 'started') started?.();
        },
      });
      return {
        // Menunggu server meneruskannya, karena setelah ini halaman berpindah dan sambungannya putus.
        start: (payload) =>
          new Promise<void>((resolve, reject) => {
            const late = setTimeout(() => reject(new Error(tr('Cannot reach the server.', 'Tidak bisa menghubungi server.'))), 5000);
            started = () => {
              clearTimeout(late);
              resolve();
            };
            line.send({ type: 'start', payload });
          }),
        announce(next) {
          info = next;
          track();
        },
        leave: () => line.close(),
      };
    },

    /** Memanggil onChange saat ada kabar dari server, sampai `over()` benar. Mengembalikan fungsi untuk berhenti. */
    watch(id: string, onChange: () => void, over: () => boolean) {
      let connected = false;
      let checked = Date.now();
      const check = () => {
        if (document.hidden || over()) return;
        checked = Date.now();
        onChange();
      };
      const line = connect(`${live}/game/${id}`, {
        open() {
          connected = true;
          onChange(); // kejar langkah yang terlewat saat tersambung ulang
        },
        message: onChange,
        lost: () => void (connected = false),
      });
      // Cadangan: 8 detik saat WebSocket putus, selain itu 1 menit (kalau ada pesan hilang).
      const timer = setInterval(() => (!connected || Date.now() - checked >= 60_000) && check(), 8000);
      document.addEventListener('visibilitychange', check);
      return () => {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', check);
        line.close();
      };
    },
  };
}
