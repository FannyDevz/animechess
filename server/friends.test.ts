import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { memoryStore } from '../scripts/memory-store.ts';
import { createAccounts } from './accounts.ts';
import { createGameServer } from './app.ts';
import { pgStore } from './store.ts';

const GAME = 'https://game.test';
const database = process.env.TEST_DATABASE_URL;
let ip = 0;

describe.each([['memori', undefined], ...(database ? [['PostgreSQL', database] as const] : [])])('teman (%s)', (_name, db) => {
  let server: ReturnType<typeof createGameServer>;
  let accounts: Awaited<ReturnType<typeof createAccounts>>;
  let store: ReturnType<typeof memoryStore> | Awaited<ReturnType<typeof pgStore>>;
  let url: string;
  const codes = new Map<string, string>();
  const stamp = Date.now().toString(36).slice(-6);

  beforeAll(async () => {
    store = db ? await pgStore(db) : memoryStore();
    accounts = await createAccounts({ ladder: store, url: 'https://api.test', origins: [GAME], secret: 'rahasia-uji-yang-cukup-panjang-123', database: db, sendCode: async (email, code) => void codes.set(email, code) });
    server = createGameServer(store, { accounts, graceMs: 50 });
    await new Promise<void>((ok) => server.http.listen(0, '127.0.0.1', ok));
    url = `127.0.0.1:${(server.http.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    server.wss.clients.forEach((c) => c.terminate());
    await new Promise((ok) => server.http.close(ok));
    await accounts.close();
    await (store as { close?(): Promise<void> }).close?.();
  });

  async function person(who: string) {
    let cookie = '';
    const from = `198.51.100.${++ip}`;
    const send = async (path: string, body?: object, origin = GAME) => {
      const res = await fetch(`http://${url}${path}`, { method: body ? 'POST' : 'GET', headers: { origin, cookie, 'x-forwarded-for': from, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
      for (const c of res.headers.getSetCookie()) cookie = c.split(';')[0];
      return { status: res.status, body: await res.json().catch(() => null) };
    };
    const email = `${who}-${stamp}-${ip}@contoh.test`.toLowerCase();
    await send('/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
    await send('/auth/sign-in/email-otp', { email, otp: codes.get(email) });
    const name = `${who} ${stamp}${ip}`;
    expect((await send('/auth/update-user', { name })).status).toBe(200);
    const live = (status: string, origin = GAME) => {
      const got = vi.fn();
      const ws = new WebSocket(`ws://${url}/live/${status}`, { origin, headers: { cookie } });
      ws.on('message', (d) => got(JSON.parse(String(d))));
      return { got, close: () => ws.close() };
    };
    return { name, send, live, act: (action: string, other: string, more = {}) => send('/friends', { action, name: other, ...more }), list: async () => (await send('/friends')).body };
  }

  it('nama unik tanpa membedakan huruf besar, dan boleh mengubah hurufnya sendiri', async () => {
    const [ana, budi] = [await person('Ana'), await person('Budi')];
    expect(await budi.send('/auth/update-user', { name: ana.name.toUpperCase() })).toMatchObject({ body: { code: 'NAME_TAKEN' } });
    expect((await ana.send('/auth/update-user', { name: ana.name.toUpperCase() })).status).toBe(200);
  });

  it('meminta, menerima, saling meminta, menolak, dan menghapus', async () => {
    const [ana, budi, caca] = [await person('Ana'), await person('Budi'), await person('Caca')];
    expect((await ana.act('add', budi.name.toLowerCase())).status).toBe(200);
    expect(await ana.list()).toEqual({ friends: [], incoming: [], outgoing: [budi.name], blocked: [] });
    expect(await budi.list()).toEqual({ friends: [], incoming: [ana.name], outgoing: [], blocked: [] });
    await ana.act('add', budi.name); // mengulang tidak menerima sendiri
    expect((await ana.list()).friends).toEqual([]);
    await budi.act('add', ana.name);
    expect(await ana.list()).toEqual({ friends: [{ name: budi.name, status: 'offline' }], incoming: [], outgoing: [], blocked: [] });
    await Promise.all([ana.act('add', caca.name), caca.act('add', ana.name)]);
    expect((await ana.list()).friends).toHaveLength(2);
    await budi.act('remove', ana.name);
    expect((await ana.list()).friends.map((f: { name: string }) => f.name)).toEqual([caca.name]);
    expect(JSON.stringify(await ana.list())).not.toMatch(/@|"id"/);
  });

  it('menolak nama yang tidak ada, diri sendiri, tamu, dan situs lain', async () => {
    const ana = await person('Ana');
    expect((await ana.act('add', 'Tidak Ada')).body.code).toBe('FRIEND_NOT_FOUND');
    expect((await ana.act('add', ana.name)).body.code).toBe('FRIEND_SELF');
    expect((await ana.send('/friends', { action: 'add', name: 'x' }, 'https://jahat.test')).status).toBe(403);
    expect((await fetch(`http://${url}/friends`)).status).toBe(401);
    const spy = ana.live('online', 'https://jahat.test');
    await vi.waitFor(() => expect(spy.got).toHaveBeenCalledWith({ type: 'guest' }));
  });

  it('status terlihat teman, dan ajakan hanya sampai ke teman yang sedang bebas', async () => {
    const [ana, budi, caca] = [await person('Ana'), await person('Budi'), await person('Caca')];
    await ana.act('add', budi.name);
    await budi.act('add', ana.name);
    const room = { code: 'abcd1234', mode: 'normal' };
    const anaLive = ana.live('online');
    expect((await ana.act('invite', budi.name, room)).body.code).toBe('FRIEND_AWAY');
    const menu = budi.live('online');
    const status = async () => (await ana.list()).friends[0].status;
    await vi.waitFor(() => expect(anaLive.got).toHaveBeenCalledWith({ type: 'friends' }));
    expect(await status()).toBe('online');
    expect((await ana.act('invite', budi.name, room)).status).toBe(200);
    await vi.waitFor(() => expect(menu.got).toHaveBeenCalledWith({ type: 'invite', from: ana.name, ...room }));
    expect((await ana.act('invite', budi.name, { code: '<b>', mode: 'normal' })).status).toBe(400);
    expect((await caca.act('invite', budi.name, room)).status).toBe(403);
    // Pindah ke halaman permainan: tidak pernah terlihat offline di antaranya.
    menu.close();
    const game = budi.live('playing');
    await vi.waitFor(async () => expect(await status()).toBe('playing'));
    expect((await ana.act('invite', budi.name, room)).body.code).toBe('FRIEND_AWAY');
    game.close();
    await vi.waitFor(async () => expect(await status()).toBe('offline'));
  });

  it('memblokir memutus pertemanan, menahan permintaan diam-diam, dan bisa dibuka lagi', async () => {
    const [ana, budi] = [await person('Ana'), await person('Budi')];
    await ana.act('add', budi.name);
    await budi.act('add', ana.name);
    expect((await ana.act('block', budi.name)).status).toBe(200);
    expect(await ana.list()).toEqual({ friends: [], incoming: [], outgoing: [], blocked: [budi.name] });
    expect(await budi.list()).toEqual({ friends: [], incoming: [], outgoing: [], blocked: [] });
    expect((await budi.act('add', ana.name)).status).toBe(200);
    expect((await ana.list()).incoming).toEqual([]);
    expect((await ana.act('add', budi.name)).body.code).toBe('FRIEND_BLOCKED');
    await budi.act('unblock', ana.name); // bukan pemilik blokirnya
    expect((await ana.list()).blocked).toEqual([budi.name]);
    await ana.act('unblock', budi.name);
    await budi.act('add', ana.name);
    expect((await ana.list()).incoming).toEqual([budi.name]);
  });

  it('laporan: hanya alasan yang dikenal, dan dibatasi per hari', async () => {
    const [ana, budi] = [await person('Ana'), await person('Budi')];
    expect((await ana.act('report', budi.name, { reason: '<b>' })).status).toBe(400);
    for (let i = 0; i < 10; i++) expect((await ana.act('report', budi.name, { reason: 'cheat', room: i ? 'rusak' : crypto.randomUUID() })).status).toBe(200);
    expect((await ana.act('report', budi.name, { reason: 'cheat' })).status).toBe(429);
  });

  it('putar ulang hanya untuk pemain permainan itu, setelah selesai', async () => {
    const [ana, budi, caca] = [await person('Ana'), await person('Budi'), await person('Caca')];
    const tokens = [crypto.randomUUID(), crypto.randomUUID()];
    const { id } = (await ana.send('/game', { action: 'create', color: 'b', token: tokens[0] })).body;
    await budi.send('/game', { action: 'join', id, token: tokens[1] });
    await budi.send('/game', { action: 'move', id, token: tokens[1], from: 'e2', to: 'e4' });
    expect((await ana.send(`/replay/${id}`)).status).toBe(404);
    await ana.send('/game', { action: 'resign', id, token: tokens[0] });
    expect((await ana.send(`/replay/${id}`)).body).toMatchObject({ color: 'b', moves: ['e4'], ended: { winner: 'w', by: 'resign' } });
    expect(JSON.stringify((await budi.send(`/replay/${id}`)).body)).not.toMatch(/hash|user/);
    expect((await caca.send(`/replay/${id}`)).status).toBe(404);
    expect((await ana.send('/replay/rusak')).status).toBe(404);
  });

  it('akun yang dihapus hilang dari daftar teman', async () => {
    const [ana, budi] = [await person('Ana'), await person('Budi')];
    await ana.act('add', budi.name);
    await budi.act('add', ana.name);
    await ana.send('/auth/delete-user', {});
    expect(await budi.list()).toEqual({ friends: [], incoming: [], outgoing: [], blocked: [] });
  });
});
