import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { memoryStore } from '../scripts/memory-store.ts';
import { createAccounts } from './accounts.ts';
import { createGameServer } from './app.ts';
import { pgStore } from './store.ts';

const GAME = 'https://game.test';
const database = process.env.TEST_DATABASE_URL;
let ip = 0;

describe.each([['memori', undefined], ...(database ? [['PostgreSQL', database] as const] : [])])('admin (%s)', (_name, db) => {
  let server: ReturnType<typeof createGameServer>;
  let accounts: Awaited<ReturnType<typeof createAccounts>>;
  let store: ReturnType<typeof memoryStore> | Awaited<ReturnType<typeof pgStore>>;
  let url: string;
  const codes = new Map<string, string>();
  const stamp = Date.now().toString(36).slice(-6);
  const BOSS = `Bos-${stamp}@contoh.test`;

  beforeAll(async () => {
    store = db ? await pgStore(db) : memoryStore();
    accounts = await createAccounts({ ladder: store, admins: [` ${BOSS} `], url: 'https://api.test', origins: [GAME], secret: 'rahasia-uji-yang-cukup-panjang-123', database: db, sendCode: async (email, code) => void codes.set(email, code) });
    server = createGameServer(store, { accounts });
    await new Promise<void>((ok) => server.http.listen(0, '127.0.0.1', ok));
    url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await new Promise((ok) => server.http.close(ok));
    await accounts.close();
    await (store as { close?(): Promise<void> }).close?.();
  });

  async function person(mail: string, name?: string) {
    let cookie = '';
    const email = mail.toLowerCase();
    const from = `198.51.100.${++ip}`;
    const send = async (path: string, body?: object, origin = GAME) => {
      const res = await fetch(url + path, { method: body ? 'POST' : 'GET', headers: { origin, cookie, 'x-forwarded-for': from, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
      for (const c of res.headers.getSetCookie()) cookie = c.split(';')[0];
      return { status: res.status, body: await res.json().catch(() => null) };
    };
    const signIn = async () => {
      await send('/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
      return send('/auth/sign-in/email-otp', { email, otp: codes.get(email) });
    };
    await signIn();
    if (name) await send('/auth/update-user', { name });
    const id = name ? (await accounts.findByName(name))! : '';
    return { send, signIn, id, name: name ?? '' };
  }
  const player = (who: string) => person(`${who}-${stamp}-${ip}@contoh.test`, `${who} ${stamp}${ip}`);

  it('hanya admin yang boleh membuka dan memerintah, dan hanya dari alamat game', async () => {
    const [boss, ana] = [await person(BOSS), await player('Ana')];
    for (const path of ['/admin', '/admin/reports']) {
      expect((await fetch(url + path)).status).toBe(401);
      expect((await ana.send(path)).status).toBe(403);
      expect((await boss.send(path)).status).toBe(200);
      expect((await boss.send(path, undefined, 'https://jahat.test')).status).toBe(403);
    }
    const ban = { action: 'ban', user: ana.id, days: 7, reason: '' };
    expect((await ana.send('/admin', ban)).status).toBe(403);
    expect((await boss.send('/admin', ban, 'https://jahat.test')).status).toBe(403);
    expect((await store.bans()).has(ana.id)).toBe(false);
  });

  it('ban mengeluarkan, menolak login, menyembunyikan dari peringkat, lalu bisa dibuka', async () => {
    const [boss, ana] = [await person(BOSS), await player('Ana')];
    await store.startFrom({ id: ana.id, name: ana.name }, 1_000_000 + ip + Date.now() % 1e6, 1999);
    expect((await boss.send('/admin', { action: 'ban', user: ana.id, days: 7, reason: ' curang ' })).status).toBe(200);
    expect((await ana.send('/friends')).status).toBe(401);
    expect(await ana.signIn()).toMatchObject({ status: 403, body: { code: 'BANNED' } });
    expect((await ana.send('/friends')).status).toBe(401);
    const { users, total } = (await boss.send(`/admin?banned=1&q=${encodeURIComponent(ana.name.toUpperCase())}`)).body;
    expect(total).toBe(1);
    expect(users[0]).toMatchObject({ name: ana.name, ban: { reason: 'curang' }, ratings: { normal: 1999 } });
    expect(users[0].ban.until - Date.now()).toBeGreaterThan(6.9 * 86_400_000);
    expect(JSON.stringify(users)).not.toContain('@');
    await boss.send('/admin', { action: 'unban', user: ana.id });
    expect((await ana.signIn()).status).toBe(200);
  });

  it('ban yang waktunya habis tidak berlaku lagi', async () => {
    const ana = await player('Ana');
    await store.ban(ana.id, { reason: '', until: Date.now() - 1000 });
    expect((await ana.signIn()).status).toBe(200);
    await store.ban(ana.id, { reason: '', until: null });
    expect((await ana.signIn()).status).toBe(403);
  });

  it('admin tidak bisa dibanned; perintah rusak ditolak', async () => {
    const boss = await person(BOSS);
    const self = (await accounts.search({ text: '', only: null, skip: 0, take: 1000 })).users.find((u) => u.admin)!;
    expect(await boss.send('/admin', { action: 'ban', user: self.id, days: null, reason: '' })).toMatchObject({ status: 403, body: { code: 'ADMIN_SAFE' } });
    const ana = await player('Ana');
    for (const bad of [{ days: 3, reason: '' }, { days: 7 }, { days: '7', reason: '' }]) expect((await boss.send('/admin', { action: 'ban', user: ana.id, ...bad })).status).toBe(400);
    expect((await boss.send('/admin', { action: 'ban', user: 'tidak-ada', days: 7, reason: '' })).status).toBe(404);
    expect((await store.bans()).has(ana.id)).toBe(false);
  });

  it('laporan dikelompokkan, bisa diabaikan, dan nama bisa direset', async () => {
    const [boss, ana, budi, caca] = [await person(BOSS), await player('Ana'), await player('Budi'), await player('Caca')];
    await ana.send('/friends', { action: 'report', name: budi.name, reason: 'name' });
    await caca.send('/friends', { action: 'report', name: budi.name, reason: 'cheat' });
    const of = async () => ((await boss.send('/admin/reports')).body as { user: { id: string }; reports: object[] }[]).find((r) => r.user.id === budi.id);
    expect((await of())!.reports).toEqual(expect.arrayContaining([expect.objectContaining({ reporter: ana.name, reason: 'name' }), expect.objectContaining({ reporter: caca.name, reason: 'cheat' })]));
    await boss.send('/admin', { action: 'rename', user: budi.id });
    expect(await accounts.findByName(budi.name)).toBe(null);
    expect((await accounts.namesOf([budi.id])).get(budi.id)).toMatch(/^Player \d{6}$/);
    await boss.send('/admin', { action: 'dismiss', user: budi.id });
    expect(await of()).toBeUndefined();
  });
});
