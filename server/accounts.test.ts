import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { memoryStore } from '../scripts/memory-store.ts';
import { cleanName, createAccounts } from './accounts.ts';
import { createGameServer } from './app.ts';
import { limiter } from './limit.ts';

const GAME = 'https://game.test';
const database = process.env.TEST_DATABASE_URL;
let ip = 0; // satu hitungan untuk semua tes: pustakanya menyimpan batas per IP untuk seluruh proses

it('nama tampil: dirapikan, yang aneh ditolak', () => {
  expect(cleanName('  Budi   Jago ')).toBe('Budi Jago');
  for (const bad of ['ab', 'a'.repeat(21), '<b>hai</b>', '   ', '_budi', 'a\u202Eb c', 7, null]) expect(cleanName(bad)).toBeNull();
});

it('pembatas: terpisah per kunci dan terbuka lagi setelah waktunya', async () => {
  const may = limiter(2, 40);
  expect([may('a'), may('a'), may('a'), may('b')]).toEqual([true, true, false, true]);
  await new Promise((ok) => setTimeout(ok, 50));
  expect(may('a')).toBe(true);
});

describe.each([['memori', undefined], ...(database ? [['PostgreSQL', database] as const] : [])])('akun (%s)', (_name, db) => {
  let server: ReturnType<typeof createGameServer>;
  let accounts: Awaited<ReturnType<typeof createAccounts>>;
  let url: string;
  const mails = new Map<string, string>();
  const stamp = Date.now();
  const mail = (who: string) => `${who}-${stamp}@contoh.test`;

  /** Satu browser dengan cookie dan alamat IP sendiri. */
  function browser(origin = GAME) {
    let cookie = '';
    const from = `203.0.113.${++ip}`;
    return async (path: string, body?: object, as = origin) => {
      const res = await fetch(`${url}/auth${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { origin: as, cookie, 'x-forwarded-for': from, ...(body && { 'content-type': 'application/json' }) },
        body: body && JSON.stringify(body),
      });
      for (const c of res.headers.getSetCookie()) cookie = c.split(';')[0];
      return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
    };
  }
  async function signIn(email: string) {
    const go = browser();
    expect((await go('/email-otp/send-verification-otp', { email, type: 'sign-in' })).status).toBe(200);
    expect((await go('/sign-in/email-otp', { email, otp: mails.get(email) })).status).toBe(200);
    return go;
  }

  beforeAll(async () => {
    const store = memoryStore();
    accounts = await createAccounts({
      ladder: store,
      url: 'https://api.test', origins: [GAME], secret: 'rahasia-uji-yang-cukup-panjang-123', database: db,
      google: { clientId: 'id-uji', clientSecret: 'rahasia-uji' },
      sendCode: async (email, code) => {
        if (email.startsWith('gagal')) throw new Error('SMTP mati');
        mails.set(email, code);
      },
    });
    server = createGameServer(store, { accounts, limits: { calls: 5, creates: 2, sockets: 9 } });
    await new Promise<void>((ok) => server.http.listen(0, '127.0.0.1', ok));
    url = `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await new Promise((ok) => server.http.close(ok));
    await accounts.close();
  });

  it('masuk, ganti nama, keluar, masuk lagi ke akun yang sama, lalu hapus', async () => {
    const go = await signIn(mail('ana'));
    const first = (await go('/get-session')).body.user;
    expect(first).toMatchObject({ email: mail('ana'), name: expect.stringMatching(/^Player \d{6}$/) });
    expect((await go('/update-user', { name: ' Ana  Jago ', image: 'https://jahat.test/x.png' })).status).toBe(200);
    expect((await go('/update-user', { name: '<img>' })).body.code).toBe('INVALID_NAME');
    expect((await go('/get-session')).body.user).toMatchObject({ name: 'Ana Jago', image: null });
    await go('/sign-out', {});
    expect((await go('/get-session')).body).toBeNull();
    const again = await signIn(mail('ana'));
    expect((await again('/get-session')).body.user).toMatchObject({ id: first.id, name: 'Ana Jago' });
    expect((await again('/delete-user', {})).status).toBe(200);
    expect((await again('/get-session')).body).toBeNull();
    const fresh = await signIn(mail('ana'));
    expect((await fresh('/get-session')).body.user.id).not.toBe(first.id);
  });

  it('kode salah ditolak dan hangus setelah beberapa kali; kode tidak bisa dipakai dua kali', async () => {
    const email = mail('budi');
    const go = browser();
    await go('/email-otp/send-verification-otp', { email, type: 'sign-in' });
    const wrong = mails.get(email) === '000000' ? '111111' : '000000';
    for (let i = 0; i < 3; i++) expect((await browser()('/sign-in/email-otp', { email, otp: wrong })).body.code).toBe('INVALID_OTP');
    expect((await browser()('/sign-in/email-otp', { email, otp: mails.get(email) })).status).toBe(403);
    await signIn(mail('caca'));
    expect((await browser()('/sign-in/email-otp', { email: mail('caca'), otp: mails.get(mail('caca')) })).status).toBe(400);
  });

  it('email yang gagal terkirim dilaporkan, dan satu alamat tidak bisa dibanjiri', async () => {
    expect((await browser()('/email-otp/send-verification-otp', { email: mail('gagal'), type: 'sign-in' })).status).toBeGreaterThanOrEqual(400);
    const ask = () => browser()('/email-otp/send-verification-otp', { email: mail('dedi'), type: 'sign-in' }).then((r) => r.status);
    const seen = [];
    for (let i = 0; i < 6; i++) seen.push(await ask());
    expect(seen).toEqual([200, 200, 200, 200, 200, 429]);
  });

  it('situs lain tidak bisa memakai akun pemain', async () => {
    const evil = browser('https://jahat.test');
    expect((await evil('/get-session')).headers.get('access-control-allow-origin')).toBeNull();
    const victim = await signIn(mail('eka'));
    expect((await victim('/update-user', { name: 'Dibajak' }, 'https://jahat.test')).status).toBe(403);
    expect((await victim('/get-session')).body.user.name).toMatch(/^Player/);
    const go = browser();
    expect((await go('/get-session')).headers.get('access-control-allow-origin')).toBe(GAME);
    expect((await go('/sign-in/social', { provider: 'google', callbackURL: 'https://jahat.test' })).status).toBe(403);
    const google = new URL((await go('/sign-in/social', { provider: 'google', callbackURL: `${GAME}/#mode` })).body.url);
    expect([google.hostname, google.searchParams.get('redirect_uri')]).toEqual(['accounts.google.com', 'https://api.test/auth/callback/google']);
  });

  it('permainan peringkat lewat akun: nama terlihat lawan, hapus akun menghapusnya', async () => {
    const [ana, budi] = [await signIn(mail('ana2')), await signIn(mail('budi2'))];
    await ana('/update-user', { name: 'Ana Dua' });
    const game = async (go: typeof ana, body: object, origin = GAME) => {
      const res = await go('/../game', body, origin);
      return res.body;
    };
    const [a, b] = [crypto.randomUUID(), crypto.randomUUID()];
    const { id } = await game(ana, { action: 'create', color: 'w', clock: '5+3', rated: true, token: a });
    const joined = await game(budi, { action: 'join', id, token: b });
    expect(joined).toMatchObject({ rated: true, players: { w: { name: 'Ana Dua', rating: 1200 } } });
    expect(JSON.stringify(joined)).not.toContain('@'); // email dan id akun tidak pernah ikut
    await game(ana, { action: 'move', id, token: a, from: 'e2', to: 'e4' });
    await game(budi, { action: 'move', id, token: b, from: 'e7', to: 'e5' });
    await game(budi, { action: 'resign', id, token: b });
    const board = (await budi('/../ladder/normal')).body;
    expect(board).toMatchObject({ top: [{ name: 'Ana Dua', rating: 1220 }, {}], me: { rating: 1180, rank: 2 } });
    expect((await ana('/../ladder/normal', undefined, 'https://jahat.test')).headers.get('access-control-allow-credentials')).toBeNull();
    await ana('/delete-user', {});
    expect(JSON.stringify((await budi('/../ladder/normal')).body)).not.toContain('Ana Dua');
  });

  it('batas permintaan: per alamat asli, walau isian depannya dipalsukan', async () => {
    const create = (from: string) =>
      fetch(`${url}/game`, { method: 'POST', headers: { 'x-forwarded-for': from }, body: JSON.stringify({ action: 'create', color: 'w', token: crypto.randomUUID() }) }).then((r) => r.status);
    expect([await create('1.1.1.1, 9.9.9.9'), await create('2.2.2.2, 9.9.9.9'), await create('3.3.3.3, 9.9.9.9'), await create('8.8.8.8')]).toEqual([200, 200, 429, 200]);
  });
});
