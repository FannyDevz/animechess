import { tr } from './i18n';
import type { Mode, RoomState } from '../supabase/functions/game/logic';
import type { Action } from './custom/engine';
import { loadPrefs } from './prefs';
import type { BotMove } from './bot';
import type { ClockId } from './clocks';
import { server } from './server-url';

export type { RoomState };

/** Sudah berapa lama (ms) tiap pemain terputus; null = tersambung. `limit`: kapan kemenangan boleh diambil. */
export interface Away { w: number | null; b: number | null; limit: number }

export interface LobbyHandle {
  start(msg: { room: string; mode: Mode; hostColor: 'w' | 'b'; bans: string[] }): Promise<unknown>;
  /** Mengganti kabar sendiri yang terlihat di lobi. */
  announce(info: LobbyInfo): void;
  /** Server membaca akun saat tersambung, jadi setelah masuk atau keluar akun perlu menyambung ulang. */
  redial(): void;
  leave(): void;
}

/** Kabar tiap orang di lobi: tuan rumah membagikan pengaturannya, tamu tanda siapnya. */
export interface LobbyInfo { bans?: unknown; clock?: unknown; rated?: unknown; /** Tamu sudah masuk akun. */ account?: unknown; color?: unknown; variant?: unknown; /** Pengaturan tuan rumah yang disetujui tamu (lihat settingsKey di menu.ts); kosong = belum siap. */ ready?: string }

export interface LobbyPeers {
  host: boolean;
  guest: boolean;
  /** Tanda siap tamu, belum dicocokkan dengan pengaturan tuan rumah. */
  ready?: string;
  account?: boolean;
  /** Nama akun pemain di seberang, dari server; kosong untuk pemain tanpa akun. */
  name?: string;
  /** Nama pemain di layar ini menurut server. */
  me?: string;
  /** Kursi tamu sudah ditempati orang lain. */
  full: boolean;
  /** Pengaturan tuan rumah, belum diperiksa. */
  settings?: LobbyInfo;
}

/** Kursi tamu: penghuninya tetap selama masih ada, selain itu tamu pertama yang datang. */
export const pickSeat = (current: string | null, guests: readonly string[]): string | null =>
  current && guests.includes(current) ? current : guests[0] ?? null;

// Server mengirim pesan dalam bahasa Indonesia; terjemahkan di sini supaya fungsi tidak perlu dipasang ulang.
const SERVER_TEXT: Record<string, string> = {
  'Token tidak valid.': 'Invalid token.',
  'Ruangan tidak ditemukan.': 'Room not found.',
  'Ruangan sudah penuh.': 'The room is full.',
  'Ruangan baru saja berubah, coba lagi.': 'The room just changed, try again.',
  'Anda bukan pemain di ruangan ini.': 'You are not a player in this room.',
  'Menunggu teman bergabung.': 'Waiting for your friend to join.',
  'Permainan sudah selesai.': 'The game is over.',
  'Lawan masih tersambung.': 'Your opponent is still connected.',
  'Belum bisa menawarkan seri.': 'You cannot offer a draw yet.',
  'Permainan belum selesai.': 'The game is not over yet.',
  'Permainan tidak ditemukan.': 'That game was not found. Sign in with the account that played it.',
  'Lawan sudah pergi.': 'Your opponent has left.',
  'Bukan giliran Anda.': 'It is not your turn.',
  'Langkah tidak valid.': 'Invalid move.',
  'Langkah tidak sah.': 'Illegal move.',
  'Langkah keduluan, coba lagi.': 'Another move got there first, try again.',
  'Perintah tidak dikenal.': 'Unknown command.',
  'Server bermasalah.': 'Server error.',
  'Masuk akun dulu untuk bermain peringkat.': 'Sign in to play ranked.',
  'Terlalu banyak permintaan. Tunggu sebentar.': 'Too many requests. Wait a moment.',
};
const serverText = (message?: string) => message && tr(SERVER_TEXT[message] ?? message, message);

/** null kalau VITE_SERVER_URL belum diatur di .env.local. */
export const online = server ? createOnline(server) : null;

export interface Line { send(msg: object): void; /** Menyambung ulang, misalnya dengan akun yang baru. */ redial(): void; close(): void }

/** WebSocket yang menyambung lagi sendiri, dengan jeda yang makin panjang sampai 15 detik. */
export function connect(url: string, on: { open(): void; message(msg: Record<string, unknown>): void; lost?(): void }): Line {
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
    redial: () => ws.close(),
    close() {
      closed = true;
      clearTimeout(timer);
      ws.close();
    },
  };
}

export function createOnline(url: string) {
  const live = url.replace(/^http/, 'ws');

  const call = (body: Record<string, unknown>) =>
    ask('/game', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  async function ask(path: string, init?: RequestInit): Promise<RoomState> {
    const res = await fetch(url + path, { credentials: 'include', ...init }).catch(() => null);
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
    async create(color: 'w' | 'b', mode: Mode = 'normal', rated = false) {
      const token = crypto.randomUUID();
      const { heroes, lineups, variant, clock } = loadPrefs();
      const state = await call({ action: 'create', color, mode, variant, clock, rated, heroes, lineup: lineups[color], token });
      // Server lama mengabaikan mode dan membuat ruangan Normal.
      if (mode === 'custom' && state.mode !== 'custom') {
        throw new Error(tr('The server does not support Anime rooms yet.', 'Server belum mendukung ruangan Anime.'));
      }
      if (mode === 'custom' && (state.variant ?? 'free') !== variant) {
        throw new Error(tr('The server does not support this Anime variant yet.', 'Server belum mendukung varian Anime ini.'));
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

    /** Mengambil kemenangan karena lawan sudah lama terputus. */
    claim: (id: string) => call({ action: 'claim', id, token: tokenFor(id) }),

    /** Menawarkan seri, atau menerima tawaran lawan. */
    draw: (id: string) => call({ action: 'draw', id, token: tokenFor(id) }),
    decline: (id: string) => call({ action: 'decline', id, token: tokenFor(id) }),
    /** Mengajak tanding ulang, atau menerima ajakan lawan. */
    rematch: (id: string) => call({ action: 'rematch', id, token: tokenFor(id) }),
    /** Kursi di ruangan tanding ulang memakai token yang sama. */
    follow: (id: string, next: string) => localStorage.setItem(`room:${next}`, tokenFor(id)),
    /** Permainan selesai milik akun ini, untuk diputar ulang. */
    replay: (id: string) => ask(`/replay/${encodeURIComponent(id)}`),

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
      const onPeers = (list: { key: string; name?: string; info: { role?: string; seat?: string | null } & LobbyInfo }[]) => {
        const hostPeer = list.find((p) => p.info?.role === 'host');
        const host = hostPeer?.info;
        if (role === 'host') {
          const next = pickSeat(seat, list.filter((p) => p.info?.role === 'guest').map((p) => p.key));
          if (next !== seat) {
            seat = next;
            track();
          }
        } else seat = host?.seat ?? null;
        const guestPeer = seat ? list.find((p) => p.key === seat) : undefined;
        const guest = guestPeer?.info;
        on.onPeers({ host: !!host, guest: !!guest, ready: guest?.ready, account: guest?.account === true, name: (role === 'host' ? guestPeer : hostPeer)?.name, me: list.find((p) => p.key === me)?.name, full: role === 'guest' && !!seat && seat !== me, settings: host });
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
        redial: line.redial,
        leave: () => line.close(),
      };
    },

    /** Mencari lawan sampai ketemu; setelah putus, mencari lagi dari awal. Mengembalikan fungsi untuk berhenti. */
    seek(mode: Mode, clock: ClockId, rated: boolean, on: { found(room: string): void; /** Tidak ada lawan: main dengan bot level ini. */ bot(level: number): void; failed(message: string): void; line(connected: boolean): void }) {
      const token = crypto.randomUUID();
      const { heroes, lineups } = loadPrefs([]);
      const line = connect(`${live}/queue/${mode}`, {
        open() {
          line.send({ token, clock, rated, heroes: { w: heroes.w, b: heroes.w }, lineup: lineups.w });
          on.line(true);
        },
        message(msg) {
          line.close();
          if (msg.type === 'bot') return on.bot(Number(msg.level));
          if (msg.type !== 'match') return on.failed(serverText(String(msg.error))!);
          localStorage.setItem(`room:${msg.room}`, token);
          on.found(String(msg.room));
        },
        lost: () => on.line(false),
      });
      return () => line.close();
    },

    /** Memanggil onChange saat ada kabar dari server, sampai `over()` benar. Mengembalikan fungsi untuk berhenti, yang juga bisa mengirim emote. */
    watch(id: string, onChange: () => void, over: () => boolean, on: { away?(msg: Away): void; emote?(seat: 'w' | 'b', id: number): void } = {}) {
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
          line.send({ type: 'here', token: tokenFor(id) });
          onChange(); // kejar langkah yang terlewat saat tersambung ulang
        },
        message(msg) {
          if (msg.type === 'away') on.away?.(msg as unknown as Away);
          else if (msg.type === 'emote') on.emote?.(msg.seat as 'w' | 'b', Number(msg.id));
          else onChange();
        },
        lost: () => void (connected = false),
      });
      // Cadangan: 8 detik saat WebSocket putus, selain itu 1 menit (kalau ada pesan hilang).
      const timer = setInterval(() => (!connected || Date.now() - checked >= 60_000) && check(), 8000);
      document.addEventListener('visibilitychange', check);
      const stop = () => {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', check);
        line.close();
      };
      return Object.assign(stop, { emote: (emote: number) => line.send({ type: 'emote', id: emote }) });
    },
  };
}
