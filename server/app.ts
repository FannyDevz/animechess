// Server online: satu alamat HTTP untuk perintah ruangan, satu WebSocket untuk kabar langkah dan lobi.
import { createServer, type IncomingMessage } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { closeOverdue, handle, hashToken, MAX_PAIR_GAMES, UUID, viewOf, type Mode, type Player, type Seat, type Store } from '../supabase/functions/game/logic.ts';
import type { Accounts } from './accounts.ts';
import { createAdmin } from './admin.ts';
import type { AdminStore } from './admin-types.ts';
import { BOT_AFTER_MS, QUEUE_CLOCKS } from '../src/clocks.ts';
import { botLevel, findPair, type Seeker } from './queue.ts';
import { importRating } from './chesscom.ts';
import type { FriendStore, Status } from './friend-types.ts';
import { createFriends } from './friends.ts';
import { limiter } from './limit.ts';
import { START_RATING, type Ladder } from './ladder.ts';

const CORS = {
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};
const MAX_BODY = 16_384;
const MAX_LOBBY = 8;
const EMOTE_MS = 1500;
const WS_PATH = /^\/(game|lobby|queue|live)\/([a-z0-9-]{6,36})$/;

async function readBody(req: IncomingMessage): Promise<unknown> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of req) {
    if ((size += part.length) > MAX_BODY) return null;
    parts.push(part);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString());
  } catch {
    return null;
  }
}

/** Proxy hosting menambahkan alamat asli di akhir X-Forwarded-For; isian sebelumnya bisa dipalsukan pemain. */
const ipOf = (req: IncomingMessage) => String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim() || req.socket.remoteAddress || '';

interface Options {
  /** Hosting memutus sambungan yang diam sekitar 60 detik, jadi tiap sambungan diberi sinyal tiap 25 detik. */
  beatMs?: number;
  /** Setelah selama ini terputus, lawannya boleh mengambil kemenangan. */
  awayMs?: number;
  /** Jarak pemeriksaan ruangan yang ditinggal kedua pemainnya. */
  sweepMs?: number;
  /** Jarak pemeriksaan antrean; selisih nilai yang diterima melebar selama menunggu. */
  pairMs?: number;
  /** Setelah menunggu selama ini, pemain diberi lawan bot. */
  botMs?: number;
  /** Jalur depan semua alamat, misalnya /server; kosong di hosting. */
  /** Jeda sebelum pemain yang terputus terlihat offline oleh temannya. */
  graceMs?: number;
  /** Diganti saat tes supaya tidak menghubungi chess.com. */
  get?: typeof fetch;
  base?: string;
  accounts?: Accounts | null;
  /** Batas per alamat IP. Longgar, karena banyak pemain seluler berbagi satu alamat. */
  limits?: { calls: number; creates: number; sockets: number };
}

export function createGameServer(store: Store & Ladder & FriendStore & AdminStore, { beatMs = 25_000, awayMs = 60_000, sweepMs = 30_000, pairMs = 2000, botMs = BOT_AFTER_MS, graceMs, get = fetch, base = '', accounts = null, limits = { calls: 600, creates: 40, sockets: 200 } }: Options = {}) {
  const mayCall = limiter(limits.calls, 60_000);
  const mayCreate = limiter(limits.creates, 600_000);
  const friends = accounts && createFriends(store, accounts, graceMs);
  const admin = accounts && createAdmin(store, accounts, (user) => {
    friends?.kick(user);
    for (const { ws, player } of line) if (player?.id === user) ws.close();
  });
  const mayImport = limiter(10, 600_000); // per akun
  const mayConnect = limiter(limits.sockets, 60_000);
  /** Yang sedang membuka tiap ruangan, dan sejak kapan tiap pemain tidak terlihat. */
  const rooms = new Map<string, { sockets: Map<WebSocket, Seat | null>; gone: Partial<Record<Seat, number>> }>();
  const away = (id: string, seat: Seat) => Date.now() - (rooms.get(id)?.gone[seat] ?? Infinity) >= awayMs;

  const here = (id: string, seat: Seat) => [...(rooms.get(id)?.sockets.values() ?? [])].includes(seat);

  /** Pesannya hanya "ada perubahan"; pemain lalu mengambil data lewat POST /game. */
  function tellChanged(id: string) {
    for (const ws of rooms.get(id)?.sockets.keys() ?? []) ws.send('{"type":"changed"}');
  }

  function tellAway(id: string) {
    const room = rooms.get(id);
    if (!room) return;
    const seen = new Set(room.sockets.values());
    for (const seat of ['w', 'b'] as const) {
      if (seen.has(seat)) delete room.gone[seat];
      else room.gone[seat] ??= Date.now();
    }
    const since = (seat: Seat) => (room.gone[seat] === undefined ? null : Date.now() - room.gone[seat]);
    const msg = JSON.stringify({ type: 'away', w: since('w'), b: since('b'), limit: awayMs });
    for (const ws of room.sockets.keys()) ws.send(msg);
  }

  /** `name` diisi server dari akunnya, bukan dari kabar pemain, supaya tidak bisa meniru nama orang lain. */
  interface LobbyMember { key: string; info?: unknown; name?: string }
  const lobbies = new Map<string, Map<WebSocket, LobbyMember>>();

  const http = createServer(async (req, res) => {
    const { origin } = req.headers;
    // Cookie akun hanya untuk alamat game yang dikenal. Tanpa akun tidak ada yang perlu dijaga.
    const known = !!origin && (!accounts || accounts.allows(origin));
    const cors = { ...CORS, Vary: 'Origin', ...(known ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true' } : { 'Access-Control-Allow-Origin': '*' }) };
    const send = (status: number, body: unknown) =>
      res.writeHead(status, { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
    const path = req.url?.startsWith(base) ? req.url.slice(base.length) : '';
    const ip = ipOf(req);
    if (accounts && path.startsWith('/auth/')) {
      if (origin && known) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Headers', 'content-type');
        res.setHeader('Vary', 'Origin');
      }
      if (req.method === 'OPTIONS') return void res.writeHead(204).end();
      req.headers['x-client-ip'] = ip;
      return void accounts.handle(req, res);
    }
    if (req.method === 'OPTIONS') return void res.writeHead(204, cors).end();
    if (req.method === 'GET' && path === '/') return send(200, { ok: true });
    if (req.method === 'GET' && path === '/methods') return send(200, accounts?.methods ?? { google: false, email: false });
    const ladder = /^\/ladder\/(normal|custom)$/.exec(path)?.[1] as 'normal' | 'custom' | undefined;
    if (req.method === 'GET' && ladder && accounts) {
      if (!mayCall(ip)) return send(429, { error: 'Terlalu banyak permintaan. Tunggu sebentar.' });
      try {
        return send(200, await store.standings(ladder, (await accounts.userOf(req))?.id ?? null));
      } catch (e) {
        console.error(e);
        return send(500, { error: 'Server bermasalah.' });
      }
    }
    const replay = /^\/replay\/([^/]+)$/.exec(path)?.[1];
    if (req.method === 'GET' && replay && accounts) {
      if (!mayCall(ip)) return send(429, { error: 'Terlalu banyak permintaan. Tunggu sebentar.' });
      try {
        const [user, row] = await Promise.all([accounts.userOf(req), UUID.test(replay) ? store.get(replay) : null]);
        const seat = !user || !row?.winner ? null : row.white_user === user.id ? 'w' : row.black_user === user.id ? 'b' : user.admin ? 'w' : null;
        return seat ? send(200, viewOf(row!, seat, Date.now())) : send(404, { error: 'Permainan tidak ditemukan.' });
      } catch (e) {
        console.error(e);
        return send(500, { error: 'Server bermasalah.' });
      }
    }
    if ((req.method === 'POST' || req.method === 'GET') && path === '/friends' && accounts && friends) {
      // GET tanpa Origin wajar untuk alamat yang sama; perintah selalu membawanya.
      if (!known && (origin || req.method === 'POST')) return send(403, { code: 'FORBIDDEN' });
      if (!mayCall(ip)) return send(429, { code: '' });
      try {
        const player = await accounts.userOf(req);
        if (!player) return send(401, { code: 'UNAUTHORIZED' });
        if (req.method === 'GET') return send(200, await friends.list(player));
        const reply = await friends.act(await readBody(req), player);
        return send(reply.status, reply.body);
      } catch (e) {
        console.error(e);
        return send(500, { code: '' });
      }
    }
    const adminPath = /^\/admin(\/reports)?(?:\?(.*))?$/.exec(path);
    if ((req.method === 'POST' || req.method === 'GET') && adminPath && accounts && admin) {
      if (!known && (origin || req.method === 'POST')) return send(403, { code: 'FORBIDDEN' });
      if (!mayCall(ip)) return send(429, { code: '' });
      try {
        const player = await accounts.userOf(req);
        if (!player) return send(401, { code: 'UNAUTHORIZED' });
        if (!player.admin) return send(403, { code: 'NOT_ADMIN' });
        if (req.method === 'GET') return send(200, adminPath[1] ? await admin.reports() : await admin.list(new URLSearchParams(adminPath[2])));
        const reply = await admin.act(await readBody(req));
        return send(reply.status, reply.body);
      } catch (e) {
        console.error(e);
        return send(500, { code: '' });
      }
    }
    if (req.method === 'POST' && path === '/chesscom' && accounts) {
      if (!known) return send(403, { code: 'FORBIDDEN' });
      if (!mayCall(ip)) return send(429, { code: '' });
      try {
        const [body, player] = await Promise.all([readBody(req), accounts.userOf(req)]);
        if (!player) return send(401, { code: 'UNAUTHORIZED' });
        if (!mayImport(player.id)) return send(429, { code: '' });
        const reply = await importRating(body, player, store, accounts.sign, get);
        return send(reply.status, reply.body);
      } catch (e) {
        console.error(e);
        return send(500, { code: '' });
      }
    }
    if (req.method !== 'POST' || path !== '/game') return send(404, { error: 'Alamat tidak dikenal.' });
    if (!mayCall(ip)) return send(429, { error: 'Terlalu banyak permintaan. Tunggu sebentar.' });
    try {
      const body = await readBody(req);
      const action = (body as { action?: unknown } | null)?.action;
      if (action === 'create' && !mayCreate(ip)) return send(429, { error: 'Terlalu banyak permintaan. Tunggu sebentar.' });
      const user = accounts && (action === 'create' || action === 'join') ? await accounts.userOf(req) : null;
      const result = await handle(body, store, { now: Date.now(), away, here, user });
      if (result.status === 200 && result.changed) {
        tellChanged(result.body.id);
        // Tamu baru masuk: waktu menunggunya tidak dihitung sebagai terputus.
        const room = rooms.get(result.body.id);
        if (action === 'join' && room) {
          room.gone = {};
          tellAway(result.body.id);
        }
      }
      send(result.status, result.body);
    } catch (e) {
      console.error(e);
      send(500, { error: 'Server bermasalah.' });
    }
  });

  function watchGame(ws: WebSocket, id: string) {
    const room = rooms.get(id) ?? { sockets: new Map<WebSocket, Seat | null>(), gone: {} };
    rooms.set(id, room);
    room.sockets.set(ws, null);
    // Pemain memperkenalkan diri sekali dengan token kursinya.
    let spoke = 0;
    let introduced = false;
    ws.on('message', async (data) => {
      try {
        const { type, token, id: emote } = JSON.parse(String(data)) as { type?: unknown; token?: unknown; id?: unknown };
        const known = room.sockets.get(ws);
        if (type === 'emote') {
          if (!known || !Number.isInteger(emote) || Date.now() - spoke < EMOTE_MS) return;
          spoke = Date.now();
          for (const other of room.sockets.keys()) if (other !== ws) other.send(JSON.stringify({ type: 'emote', seat: known, id: emote }));
          return;
        }
        if (introduced) return;
        introduced = true;
        const [hash, row] = await Promise.all([hashToken(String(token)), store.get(id)]);
        const seat = row?.white_hash === hash ? 'w' : row?.black_hash === hash ? 'b' : null;
        if (!seat || !room.sockets.has(ws)) return;
        room.sockets.set(ws, seat);
        tellAway(id);
      } catch {
        // pesan rusak: tetap dianggap penonton
      }
    });
    ws.on('close', () => {
      const seat = room.sockets.get(ws);
      room.sockets.delete(ws);
      if (!room.sockets.size) rooms.delete(id);
      else if (seat) tellAway(id);
    });
  }

  function joinLobby(ws: WebSocket, req: IncomingMessage, code: string) {
    const members = lobbies.get(code) ?? new Map<WebSocket, LobbyMember>();
    if (members.size >= MAX_LOBBY) return ws.close(1013, 'penuh');
    lobbies.set(code, members.set(ws, { key: '' }));
    const tellPeers = () => {
      const peers = [...members.values()].filter((m) => m.key);
      for (const other of members.keys()) other.send(JSON.stringify({ type: 'peers', peers }));
    };
    const named = playerOf(req).then((player) => player?.name, (e) => void console.error(e));
    ws.on('message', (data) => {
      let msg: { type?: unknown; key?: unknown; info?: unknown; payload?: unknown } | null;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }
      if (msg?.type === 'track' && typeof msg.key === 'string' && msg.key) {
        const { key, info } = msg;
        void named.then((name) => {
          if (!members.has(ws)) return; // sudah pergi
          members.set(ws, { key, info, name });
          tellPeers();
        });
      } else if (msg?.type === 'start') {
        for (const other of members.keys()) other.send(JSON.stringify(other === ws ? { type: 'started' } : { type: 'start', payload: msg.payload }));
      }
    });
    ws.on('close', () => {
      members.delete(ws);
      if (members.size) tellPeers();
      else lobbies.delete(code);
    });
  }

  // ----- Cari lawan -----

  interface Waiting extends Seeker { ws: WebSocket; player: Player | null; setup: object }
  /** Urut dari yang paling lama menunggu. */
  let line: Waiting[] = [];
  const wait = (who: Waiting) => {
    if (who.ws.readyState === who.ws.OPEN) line = [...line, who].sort((a, b) => a.since - b.since);
  };

  /** HP yang mati atau kehilangan sinyal bisa terlihat tersambung sampai semenit, jadi ditanya dulu sebelum dipasangkan. */
  const answers = (ws: WebSocket) =>
    new Promise<boolean>((resolve) => {
      const done = (ok: boolean) => {
        clearTimeout(late);
        ws.off('pong', yes).off('close', no);
        resolve(ok);
      };
      const yes = () => done(true);
      const no = () => done(false);
      const late = setTimeout(no, 3000);
      ws.on('pong', yes).on('close', no);
      if (ws.readyState === ws.OPEN) ws.ping();
      else no();
    });

  async function open(a: Waiting, b: Waiting) {
    const here = await Promise.all([answers(a.ws), answers(b.ws)]);
    if (!here[0] || !here[1]) {
      for (const [i, who] of [a, b].entries()) if (here[i]) wait(who);
        else who.ws.terminate();
      return;
    }
    if (a.rated && ((await store.pairGames?.(a.user!, b.user!)) ?? 0) >= MAX_PAIR_GAMES) {
      a.avoid.add(b.user!);
      b.avoid.add(a.user!);
      wait(a);
      wait(b);
      return;
    }
    const ctx = { now: Date.now(), away };
    const color = Math.random() < 0.5 ? 'w' : 'b';
    const made = await handle({ ...a.setup, action: 'create', color, mode: a.mode, clock: a.clock, rated: a.rated, variant: 'free', token: a.token }, store, { ...ctx, user: a.player });
    if (made.status !== 200) throw new Error(JSON.stringify(made.body));
    const { id } = made.body;
    const joined = await handle({ ...b.setup, action: 'join', id, token: b.token }, store, { ...ctx, user: b.player });
    if (joined.status !== 200) throw new Error(JSON.stringify(joined.body));
    for (const { ws } of [a, b]) ws.send(JSON.stringify({ type: 'match', room: id }));
  }

  function pairUp() {
    for (let pair; (pair = findPair(line, Date.now())); ) {
      const [a, b] = pair;
      // Keluar dari antrean lebih dulu, supaya tidak dipasangkan dua kali.
      line = line.filter((w) => w !== a && w !== b);
      open(a, b).catch((e) => {
        console.error(e);
        for (const { ws } of [a, b]) ws.send(JSON.stringify({ type: 'error', error: 'Server bermasalah.' }));
      });
    }
    // Permainannya berjalan di browser pemain; server hanya memilih levelnya.
    const late = line.filter((w) => Date.now() - w.since >= botMs);
    line = line.filter((w) => !late.includes(w));
    for (const { ws, rating } of late) ws.send(JSON.stringify({ type: 'bot', level: botLevel(rating) }));
  }

  /** Cookie hanya dipercaya dari alamat game sendiri; situs lain juga bisa membuka WebSocket. */
  async function playerOf(req: IncomingMessage) {
    const { origin } = req.headers;
    return accounts && origin && accounts.allows(origin) ? accounts.userOf(req) : null;
  }

  function joinQueue(ws: WebSocket, req: IncomingMessage, mode: Mode) {
    const refuse = (error: string) => ws.send(JSON.stringify({ type: 'error', error }));
    ws.once('message', async (data) => {
      try {
        const { token, clock, rated, heroes, lineup } = JSON.parse(String(data)) as Record<string, unknown>;
        if (typeof token !== 'string' || !UUID.test(token)) return refuse('Token tidak valid.');
        if (!QUEUE_CLOCKS.some((c) => c === clock)) return refuse('Perintah tidak dikenal.');
        const player = await playerOf(req);
        if (rated === true && !player) return refuse('Masuk akun dulu untuk bermain peringkat.');
        const rating = player ? await store.ratingOf!(player.id, mode) : START_RATING;
        const blocks = player ? await store.blocksOf(player.id) : [];
        wait({ ws, player, setup: { heroes, lineup }, mode, clock: clock as string, rated: rated === true, rating, user: player?.id ?? null, token, since: Date.now(), avoid: new Set(blocks.map((b) => b.id)) });
        pairUp();
      } catch (e) {
        console.error(e);
        refuse('Server bermasalah.');
      }
    });
    ws.on('close', () => void (line = line.filter((w) => w.ws !== ws)));
  }

  async function goLive(ws: WebSocket, req: IncomingMessage, status: Status) {
    const player = await playerOf(req).catch(() => null);
    if (!player || !friends) return ws.send('{"type":"guest"}'); // browser berhenti menyambung
    if (ws.readyState === ws.OPEN) friends.connect(ws, player.id, status);
  }

  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_BODY });
  http.on('upgrade', (req, socket, head) => {
    const path = WS_PATH.exec(req.url?.startsWith(base) ? req.url.slice(base.length) : '');
    if (!path || (path[1] === 'live' && path[2] !== 'online' && path[2] !== 'playing') || (path[1] === 'queue' && path[2] !== 'normal' && path[2] !== 'custom') || !mayConnect(ipOf(req))) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.on('error', () => ws.terminate());
      alive.add(ws);
      ws.on('pong', () => alive.add(ws));
      if (path[1] === 'game') watchGame(ws, path[2]);
      else if (path[1] === 'queue') joinQueue(ws, req, path[2] as Mode);
      else if (path[1] === 'live') void goLive(ws, req, path[2] as Status);
      else joinLobby(ws, req, path[2]);
    });
  });

  const alive = new WeakSet<WebSocket>();
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.delete(ws)) ws.terminate();
      else ws.ping();
    }
  }, beatMs);
  const sweep = setInterval(async () => {
    try {
      for (const id of await store.overdue(Date.now())) if (await closeOverdue(id, store, Date.now())) tellChanged(id);
    } catch (e) {
      console.error(e);
    }
  }, sweepMs);
  const pairing = setInterval(pairUp, pairMs);
  http.on('close', () => {
    clearInterval(pairing);
    clearInterval(beat);
    clearInterval(sweep);
  });
  return { http, wss };
}
