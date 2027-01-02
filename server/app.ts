// Server online: satu alamat HTTP untuk perintah ruangan, satu WebSocket untuk kabar langkah dan lobi.
import { createServer, type IncomingMessage } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { handle, type Store } from '../supabase/functions/game/logic.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};
const MAX_BODY = 16_384;
const MAX_LOBBY = 8;
const WS_PATH = /^\/(game|lobby)\/([a-z0-9-]{6,36})$/;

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

/** Hosting memutus sambungan yang diam sekitar 60 detik, jadi tiap sambungan diberi sinyal tiap 25 detik. */
export function createGameServer(store: Store, beatMs = 25_000) {
  const watchers = new Map<string, Set<WebSocket>>();
  const lobbies = new Map<string, Map<WebSocket, { key: string; info?: unknown }>>();

  const http = createServer(async (req, res) => {
    const send = (status: number, body: unknown) =>
      res.writeHead(status, { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
    if (req.method === 'OPTIONS') return void res.writeHead(204, CORS).end();
    if (req.method === 'GET' && req.url === '/') return send(200, { ok: true });
    if (req.method !== 'POST' || req.url !== '/game') return send(404, { error: 'Alamat tidak dikenal.' });
    try {
      const result = await handle(await readBody(req), store);
      // Pesan hanya "ada perubahan"; pemain lalu mengambil data lewat alamat ini.
      if (result.status === 200 && result.changed) for (const ws of watchers.get(result.body.id) ?? []) ws.send('{"type":"changed"}');
      send(result.status, result.body);
    } catch (e) {
      console.error(e);
      send(500, { error: 'Server bermasalah.' });
    }
  });

  function watchGame(ws: WebSocket, id: string) {
    const set = watchers.get(id) ?? new Set();
    watchers.set(id, set.add(ws));
    ws.on('close', () => set.delete(ws) && !set.size && watchers.delete(id));
  }

  function joinLobby(ws: WebSocket, code: string) {
    const members = lobbies.get(code) ?? new Map<WebSocket, { key: string; info?: unknown }>();
    if (members.size >= MAX_LOBBY) return ws.close(1013, 'penuh');
    lobbies.set(code, members.set(ws, { key: '' }));
    const tellPeers = () => {
      const peers = [...members.values()].filter((m) => m.key).map(({ key, info }) => ({ key, info }));
      for (const other of members.keys()) other.send(JSON.stringify({ type: 'peers', peers }));
    };
    ws.on('message', (data) => {
      let msg: { type?: unknown; key?: unknown; info?: unknown; payload?: unknown } | null;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }
      if (msg?.type === 'track' && typeof msg.key === 'string' && msg.key) {
        members.set(ws, { key: msg.key, info: msg.info });
        tellPeers();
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

  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_BODY });
  http.on('upgrade', (req, socket, head) => {
    const path = WS_PATH.exec(req.url ?? '');
    if (!path) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.on('error', () => ws.terminate());
      alive.add(ws);
      ws.on('pong', () => alive.add(ws));
      if (path[1] === 'game') watchGame(ws, path[2]);
      else joinLobby(ws, path[2]);
    });
  });

  const alive = new WeakSet<WebSocket>();
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.delete(ws)) ws.terminate();
      else ws.ping();
    }
  }, beatMs);
  http.on('close', () => clearInterval(beat));
  return { http, wss };
}
