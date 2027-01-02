import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { memoryStore } from '../scripts/memory-store.ts';
import { createOnline, type LobbyPeers } from '../src/online.ts';
import { MAX_PAIR_GAMES } from '../supabase/functions/game/logic.ts';
import type { Accounts } from './accounts.ts';
import { createGameServer } from './app.ts';
import { botLevel, findPair, maxGap, type Seeker } from './queue.ts';

const seeker = (token: string, more: Partial<Seeker> = {}): Seeker => ({ mode: 'normal', clock: '10+5', rated: false, rating: 0, user: null, token, since: 0, avoid: new Set(), ...more });
const pair = (line: Seeker[], now = 0) => findPair(line, now)?.map((s) => s.token) ?? null;

it('hanya memasangkan pilihan yang sama, yang terlama lebih dulu', () => {
  expect(pair([seeker('a'), seeker('b', { mode: 'custom' }), seeker('c', { clock: '5+3' }), seeker('d', { rated: true, user: 'd' })])).toBeNull();
  expect(pair([seeker('a', { clock: '5+3' }), seeker('b'), seeker('c'), seeker('d')])).toEqual(['b', 'c']);
  expect(pair([seeker('a', { user: 'x' }), seeker('b', { user: 'x' })])).toBeNull();
  expect(pair([seeker('a'), seeker('a')])).toBeNull();
});

it('peringkat: nilai terdekat, dan jaraknya melebar selama menunggu', () => {
  const rated = (token: string, rating: number, more = {}) => seeker(token, { rated: true, user: token, rating, ...more });
  expect(pair([rated('a', 1200), rated('b', 1290), rated('c', 1210)])).toEqual(['a', 'c']);
  expect(pair([rated('a', 1200), rated('b', 1500)], 5_000)).toBeNull();
  expect(pair([rated('a', 1200), rated('b', 1500)], 14_000)).toEqual(['a', 'b']);
  expect(maxGap(60_000)).toBe(Infinity);
  expect(pair([rated('a', 1200, { avoid: new Set(['b']) }), rated('b', 1200)], 99_000)).toBeNull();
});

it('level bot mengikuti nilai; nilai awal mendapat Sedang', () => {
  expect([100, 899, 900, 1100, 1200, 1399, 1400, 1700, 2500].map(botLevel)).toEqual([1, 1, 2, 3, 3, 3, 4, 5, 5]);
});

const GAME = 'https://game.test';
const store = memoryStore();
// Akun tiruan: isi cookie adalah id pemain.
const accounts = { allows: (o: string) => o === GAME, userOf: async (r: { headers: { cookie?: string } }) => (r.headers.cookie ? { id: r.headers.cookie, name: r.headers.cookie } : null) } as unknown as Accounts;
const server = createGameServer(store, { accounts, pairMs: 50 });
const impatient = createGameServer(store, { accounts, pairMs: 50, botMs: 400 });
let url: string;
const open: WebSocket[] = [];
beforeAll(async () => {
  await new Promise<void>((ok) => server.http.listen(0, '127.0.0.1', ok));
  url = `ws://127.0.0.1:${(server.http.address() as AddressInfo).port}/queue/`;
});
afterEach(() => open.splice(0).forEach((ws) => ws.terminate()));
afterAll(() => Promise.all([server, impatient].map((s) => new Promise((ok) => s.http.close(ok)))));

function seek(more: { user?: string; mode?: string; origin?: string; autoPong?: boolean; [k: string]: unknown } = {}) {
  const { user, mode = 'normal', origin = GAME, autoPong = true, ...body } = more;
  const token = crypto.randomUUID();
  const ws = new WebSocket(url + mode, { origin, autoPong, headers: user ? { cookie: user } : {} });
  open.push(ws);
  const got = vi.fn();
  ws.on('message', (data) => got(JSON.parse(String(data))));
  ws.on('error', () => {});
  ws.on('open', () => ws.send(JSON.stringify({ token, clock: '10+5', ...body })));
  return { ws, token, got, match: () => vi.waitFor(() => { expect(got).toHaveBeenCalled(); return got.mock.calls[0][0] as { type: string; room: string; error?: string }; }, 2000) };
}
const quiet = () => new Promise((ok) => setTimeout(ok, 300));

it('dua tamu dapat ruangan yang sama dengan kursi berbeda', async () => {
  const [a, b] = [seek(), seek()];
  const [one, two] = [await a.match(), await b.match()];
  expect(one).toEqual({ type: 'match', room: two.room });
  expect(await store.get(one.room)).toMatchObject({ mode: 'normal', clock: '10+5', rated: false, turn: 'w' });
  const seats = await Promise.all([a, b].map(async ({ token }) => {
    const res = await fetch(url.replace('ws', 'http').replace('/queue/', '/game'), { method: 'POST', body: JSON.stringify({ action: 'get', id: one.room, token }) });
    return ((await res.json()) as { color: string }).color;
  }));
  expect(seats.sort()).toEqual(['b', 'w']);
});

it('empat pemain bersamaan: dua ruangan, tidak ada yang dipakai dua kali', async () => {
  const rooms = await Promise.all([seek(), seek(), seek(), seek()].map((s) => s.match()));
  const count = rooms.reduce<Record<string, number>>((n, r) => ({ ...n, [r.room]: (n[r.room] ?? 0) + 1 }), {});
  expect(Object.values(count)).toEqual([2, 2]);
});

it('peringkat butuh akun, dan cookie dari situs lain tidak dipercaya', async () => {
  expect((await seek({ rated: true }).match()).type).toBe('error');
  expect((await seek({ rated: true, user: 'ana', origin: 'https://jahat.test' }).match()).type).toBe('error');
  const room = (await Promise.all([seek({ rated: true, user: 'ana', mode: 'custom' }), seek({ rated: true, user: 'budi', mode: 'custom' })].map((s) => s.match())))[0].room;
  expect(await store.get(room)).toMatchObject({ rated: true, mode: 'custom', variant: 'free' });
});

it('pasangan yang sudah mencapai batas harian tidak dipertemukan lagi', async () => {
  for (let i = 0; i < MAX_PAIR_GAMES; i++) await store.create({ mode: 'normal', rated: true, white_user: 'caca', black_user: 'dodi' } as Parameters<typeof store.create>[0]);
  const [c, d] = [seek({ rated: true, user: 'caca' }), seek({ rated: true, user: 'dodi' })];
  await quiet();
  expect(c.got.mock.calls.length + d.got.mock.calls.length).toBe(0);
  const e = seek({ rated: true, user: 'eka' });
  await e.match();
});

it('pemain yang saling blokir tidak dipertemukan, siapa pun yang memblokir', async () => {
  await store.block('fifi', 'gani');
  const [f, g] = [seek({ user: 'fifi' }), seek({ user: 'gani' })];
  await quiet();
  expect(f.got.mock.calls.length + g.got.mock.calls.length).toBe(0);
  const h = seek({ user: 'hani' });
  await h.match();
});

it('lama tidak ketemu: diberi bot sesuai nilai di mode itu, tanpa membuat ruangan', async () => {
  await new Promise<void>((ok) => impatient.http.listen(0, '127.0.0.1', ok));
  const main = url;
  url = `ws://127.0.0.1:${(impatient.http.address() as AddressInfo).port}/queue/`;
  await store.startFrom({ id: 'juara', name: 'juara' }, 77, 1900);
  const [guest, strong] = [seek(), seek({ user: 'juara', rated: true })];
  const other = seek({ user: 'juara', mode: 'custom' });
  url = main;
  expect(await guest.match()).toEqual({ type: 'bot', level: 3 });
  expect(await strong.match()).toEqual({ type: 'bot', level: 5 });
  expect(await other.match()).toEqual({ type: 'bot', level: 3 });
  await quiet();
  expect(guest.got).toHaveBeenCalledTimes(1); // sudah keluar dari antrean
});

it('batal mencari keluar dari antrean; isian rusak ditolak', async () => {
  const gone = seek();
  await quiet();
  gone.ws.close();
  await quiet();
  const next = seek();
  await quiet();
  expect(next.got).not.toHaveBeenCalled();
  expect((await seek({ clock: '' }).match()).type).toBe('error');
  expect((await seek({ token: 'x' }).match()).type).toBe('error');
});

it('pemain yang sinyalnya mati dilewati, lawannya tetap dapat pasangan lain', async () => {
  const dead = seek({ autoPong: false });
  await quiet();
  const a = seek();
  await new Promise((ok) => setTimeout(ok, 3300));
  expect(a.got).not.toHaveBeenCalled();
  const b = seek();
  expect((await a.match()).room).toBe((await b.match()).room);
  expect(dead.got).not.toHaveBeenCalled();
}, 10_000);

it('lobi: nama berasal dari akun, bukan dari kabar pemain, dan tamu tanpa akun tidak bernama', async () => {
  const join = (key: string, headers: Record<string, string>, origin = GAME) => {
    const ws = new WebSocket(url.replace('/queue/', '/lobby/') + 'room1234', { origin, headers });
    open.push(ws);
    const got = vi.fn();
    ws.on('message', (data) => got(JSON.parse(String(data))));
    ws.on('open', () => ws.send(JSON.stringify({ type: 'track', key, name: 'Palsu', info: { role: 'guest' } })));
    return got;
  };
  const got = join('a', { cookie: 'ana' });
  join('b', {});
  join('c', { cookie: 'budi' }, 'https://lain.test');
  await vi.waitFor(() => {
    const { peers } = got.mock.lastCall![0] as { peers: { key: string; name?: string }[] };
    expect(Object.fromEntries(peers.map((p) => [p.key, p.name]))).toEqual({ a: 'ana', b: undefined, c: undefined });
    expect(peers).toHaveLength(3);
  });
});

it('lobi: nama terisi setelah masuk akun dan menyambung ulang, di kursi yang sama', async () => {
  let cookie = '';
  vi.stubGlobal('WebSocket', class extends WebSocket { constructor(to: string) { super(to, { origin: GAME, headers: { cookie } }); } });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });
  const online = createOnline(url.replace('ws', 'http').replace('/queue/', ''));
  const seen: Record<string, LobbyPeers> = {};
  const join = (role: 'host' | 'guest') => online.lobby('room5678', role, {}, { onPeers: (p) => (seen[role] = p), onStart() {} });
  const guest = join('guest');
  const host = join('host');
  await vi.waitFor(() => expect(seen.guest).toMatchObject({ host: true, name: undefined, full: false }));
  cookie = 'ana';
  host.redial();
  await vi.waitFor(() => expect(seen).toMatchObject({ guest: { host: true, name: 'ana', full: false }, host: { guest: true, me: 'ana' } }), 3000);
  host.leave();
  guest.leave();
  vi.unstubAllGlobals();
});
