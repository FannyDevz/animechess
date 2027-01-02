import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Store } from '../supabase/functions/game/logic.ts';
import { memoryStore } from '../scripts/memory-store.ts';
import { createOnline, type Away, type LobbyPeers } from '../src/online.ts';
import { createGameServer } from './app.ts';
import { pgStore } from './store.ts';

// Dengan TEST_DATABASE_URL, tes yang sama dijalankan juga terhadap PostgreSQL.
const database = process.env.TEST_DATABASE_URL;
const stores: [string, () => Promise<Store>][] = [['memori', async () => memoryStore()]];
if (database) stores.push(['PostgreSQL', () => pgStore(database)]);

/** Dua browser: masing-masing punya penyimpanan sendiri. */
function browser() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}
const noPeers: LobbyPeers = { host: false, guest: false, full: false };

describe.each(stores)('server online (%s)', (_name, open) => {
  let server: ReturnType<typeof createGameServer>;
  let store: Store;
  let online: ReturnType<typeof createOnline>;
  let url: string;
  const ana = browser();
  const budi = browser();
  const as = (who: ReturnType<typeof browser>) => vi.stubGlobal('localStorage', who);

  beforeAll(async () => {
    store = await open();
    server = createGameServer(store, { beatMs: 100, awayMs: 300 });
    await new Promise<void>((ok) => server.http.listen(0, '127.0.0.1', ok));
    url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
    online = createOnline(url);
  });
  beforeEach(() => {
    as(ana);
    vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} });
  });
  afterAll(async () => {
    server.wss.clients.forEach((c) => c.terminate());
    await new Promise((ok) => server.http.close(ok));
    await (store as { close?(): Promise<void> }).close?.();
  });

  it('Normal: langkah lawan langsung dikabarkan, giliran dan kursi diperiksa', async () => {
    const room = await online.create('w');
    as(budi);
    expect(await online.join(room.id)).toMatchObject({ color: 'b', opponentJoined: true });
    const news = vi.fn();
    const stop = online.watch(room.id, news, () => false);
    await vi.waitFor(() => expect(news).toHaveBeenCalledTimes(1)); // sekali saat tersambung
    await expect(online.move(room.id, { from: 'e7', to: 'e5' })).rejects.toThrow();
    as(ana);
    await online.move(room.id, { from: 'e2', to: 'e4' });
    await vi.waitFor(() => expect(news).toHaveBeenCalledTimes(2));
    as(budi);
    expect((await online.get(room.id)).moves).toEqual(['e4']);
    expect((await online.resign(room.id)).resigned).toBe('b');
    stop();
    as(browser());
    await expect(online.join(room.id)).rejects.toThrow();
  });

  it('Anime: susunan, varian, dan aksi tersimpan utuh', async () => {
    const room = await online.create('w', 'custom');
    as(budi);
    const joined = await online.join(room.id);
    as(ana);
    const moved = await online.moveCustom(room.id, { kind: 'move', from: 'e2', to: 'e3' });
    expect(moved.moves).toEqual(['{"kind":"move","from":"e2","to":"e3"}']);
    expect(await online.get(room.id)).toMatchObject({ mode: 'custom', lineups: joined.lineups, variant: room.variant, version: 2 });
  });

  it('dua langkah bersamaan: hanya satu tersimpan', async () => {
    const room = await online.create('w');
    as(budi);
    await online.join(room.id);
    as(ana);
    const both = await Promise.allSettled([online.move(room.id, { from: 'e2', to: 'e4' }), online.move(room.id, { from: 'd2', to: 'd4' })]);
    expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('lobi: tamu terlihat, siap, tamu ketiga ditolak, mulai, lalu pergi', async () => {
    const seen = { host: noPeers, guest: noPeers, third: noPeers };
    const begun = vi.fn();
    const join = (who: keyof typeof seen, role: 'host' | 'guest') =>
      online.lobby('abcd1234', role, role === 'host' ? { color: 'w' } : { ready: '' }, { onPeers: (p) => (seen[who] = p), onStart: begun });
    const host = join('host', 'host');
    const guest = join('guest', 'guest');
    await vi.waitFor(() => expect(seen).toMatchObject({ host: { guest: true }, guest: { host: true, full: false, settings: { color: 'w' } } }));
    const third = join('third', 'guest');
    await vi.waitFor(() => expect(seen.third.full).toBe(true));
    guest.announce({ ready: 'setuju' });
    await vi.waitFor(() => expect(seen.host.ready).toBe('setuju'));
    third.leave();
    const msg = { room: 'r', mode: 'normal', hostColor: 'w', bans: [] } as const;
    await host.start({ ...msg, bans: [] });
    await vi.waitFor(() => expect(begun).toHaveBeenCalledExactlyOnceWith(msg));
    guest.leave();
    await vi.waitFor(() => expect(seen.host.guest).toBe(false));
    host.leave();
  });

  it('menyambung lagi sendiri setelah putus, dan tetap hidup lewat beberapa sinyal', async () => {
    const room = await online.create('w');
    const news = vi.fn();
    const stop = online.watch(room.id, news, () => false);
    await vi.waitFor(() => expect(news).toHaveBeenCalledTimes(1));
    await new Promise((ok) => setTimeout(ok, 450));
    expect(news).toHaveBeenCalledTimes(1); // empat sinyal lewat tanpa putus
    server.wss.clients.forEach((c) => c.terminate());
    await vi.waitFor(() => expect(news).toHaveBeenCalledTimes(2), 3000);
    stop();
  });

  it('lawan terputus: dikabarkan, kembali dihitung ulang, lalu kemenangan bisa diambil', async () => {
    localStorage.setItem('setup', JSON.stringify({ clock: '3+2' }));
    const room = await online.create('w');
    let seen: Away | undefined;
    const stopAna = online.watch(room.id, () => {}, () => false, { away: (msg) => (seen = msg) });
    await vi.waitFor(() => expect(seen).toMatchObject({ w: null, b: expect.any(Number), limit: 300 }));
    await new Promise((ok) => setTimeout(ok, 350)); // menunggu teman tidak dihitung
    const watchAsBudi = () => {
      as(budi);
      const stop = online.watch(room.id, () => {}, () => false);
      return async () => {
        await vi.waitFor(() => expect(seen!.b).toBeNull());
        stop();
        await vi.waitFor(() => expect(seen!.b).not.toBeNull());
      };
    };
    as(budi);
    expect((await online.join(room.id)).clock).toMatchObject({ running: 'w', b: 180_000 });
    as(ana);
    await expect(online.claim(room.id)).rejects.toThrow();
    await watchAsBudi()();
    as(ana);
    await expect(online.claim(room.id)).rejects.toThrow();
    await new Promise((ok) => setTimeout(ok, 320));
    expect((await online.claim(room.id)).ended).toEqual({ winner: 'w', by: 'left' });
    stopAna();
  });

  it('emote: sampai ke lawan saja, dibatasi, dan penonton tidak bisa mengirim', async () => {
    const room = await online.create('w');
    const got = { ana: vi.fn(), budi: vi.fn() };
    let ready: Away | undefined;
    const sit = (who: 'ana' | 'budi') => online.watch(room.id, () => {}, () => false, { emote: got[who], away: (msg) => (ready = msg) });
    const anaLine = sit('ana');
    await vi.waitFor(() => expect(ready).toMatchObject({ w: null }));
    as(budi);
    await online.join(room.id);
    const budiLine = sit('budi');
    await vi.waitFor(() => expect(ready).toMatchObject({ w: null, b: null }));
    as(browser());
    const guest = online.watch(room.id, () => {}, () => false);
    await new Promise((ok) => setTimeout(ok, 100));
    guest.emote(1);
    anaLine.emote(2);
    anaLine.emote(3); // terlalu cepat
    await vi.waitFor(() => expect(got.budi).toHaveBeenCalled());
    await new Promise((ok) => setTimeout(ok, 100));
    expect(got.budi.mock.calls).toEqual([['w', 2]]);
    expect(got.ana).not.toHaveBeenCalled();
    for (const stop of [anaLine, budiLine, guest]) stop();
  });

  it('masukan rusak, terlalu besar, atau alamat salah ditolak dengan rapi', async () => {
    const post = (path: string, body: string) => fetch(url + path, { method: 'POST', body }).then((r) => r.status);
    expect(await post('/game', '{rusak')).toBe(400);
    expect(await post('/game', JSON.stringify({ x: 'a'.repeat(20_000) }))).toBe(400);
    expect(await post('/lain', '{}')).toBe(404);
  });
});
