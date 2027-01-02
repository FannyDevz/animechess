import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { memoryStore } from '../scripts/memory-store.ts';
import { importRating, MAX_IMPORT } from './chesscom.ts';
import type { Ladder } from './ladder.ts';
import { pgStore } from './store.ts';

const database = process.env.TEST_DATABASE_URL;
const stores: [string, () => Promise<Ladder & { close?(): Promise<void> }>][] = [['memori', async () => memoryStore()]];
if (database) stores.push(['PostgreSQL', () => pgStore(database)]);

describe.each(stores)('impor chess.com (%s)', (_name, open) => {
  let store: Awaited<ReturnType<typeof open>>;
  let site: { status?: number; profile: Record<string, unknown>; rapid?: object };
  let asked: string[];
  beforeAll(async () => void (store = await open()));
  afterAll(() => store.close?.());
  beforeEach(() => {
    asked = [];
    site = { profile: { player_id: Math.floor(Math.random() * 1e12), status: 'premium', location: 'Bandung' }, rapid: { last: { rating: 1650 }, record: { win: 9, loss: 5, draw: 1 } } };
  });
  const get = (async (url: string) => {
    asked.push(url);
    return new Response(JSON.stringify(url.endsWith('/stats') ? { chess_rapid: site.rapid } : site.profile), { status: site.status ?? 200 });
  }) as unknown as typeof fetch;
  const person = (name: string) => ({ id: `${name}-${crypto.randomUUID()}`, name });
  // Tanda tangan tiruan: berbeda untuk tiap akun.
  const sign = (text: string) => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261).toString(16).padStart(8, '0');
  const ask = async (who: ReturnType<typeof person>, more: object = {}) => {
    const { status, body } = await importRating({ username: 'Budi', ...more }, who, store, sign, get);
    return { status, ...(body as { code?: string; proof?: string; rating?: number; done?: boolean }) };
  };
  const confirm = { confirm: true };

  it('kode di profil membuktikan pemiliknya, lalu nilainya terpasang', async () => {
    const ana = person('Ana');
    const first = await ask(ana);
    expect(first).toMatchObject({ status: 200, rating: 1650, done: false });
    expect(await ask(ana, confirm)).toMatchObject({ status: 403, code: 'CHESSCOM_NO_CODE' });
    expect((await store.standings('normal', ana.id)).me).toBeNull();
    site.profile.location = `Bandung ${first.proof!.toLowerCase()}`;
    expect(await ask(ana, confirm)).toMatchObject({ status: 200, rating: 1650, done: true });
    const board = await store.standings('normal', ana.id);
    expect(board.me).toMatchObject({ rating: 1650, games: 0 });
    expect(board.top.some((p) => p.name === 'Ana' && p.rating === 1650)).toBe(false); // belum bermain: belum masuk daftar
    expect((await store.standings('custom', ana.id)).me).toBeNull();
    expect(await ask(ana, confirm)).toMatchObject({ code: 'CHESSCOM_LATE' });
  });

  it('kode milik orang lain tidak berlaku, dan satu akun chess.com untuk satu pemain', async () => {
    const [ana, budi] = [person('Ana'), person('Budi')];
    site.profile.location = (await ask(ana)).proof;
    expect(await ask(budi, confirm)).toMatchObject({ code: 'CHESSCOM_NO_CODE' });
    await ask(ana, confirm);
    site.profile.location = (await ask(budi)).proof;
    expect(await ask(budi, confirm)).toMatchObject({ code: 'CHESSCOM_TAKEN' });
    expect((await store.standings('normal', budi.id)).me).toBeNull();
    await store.forget(ana.id); // akun dihapus: kaitannya ikut hilang
    expect(await ask(budi, confirm)).toMatchObject({ done: true });
  });

  it('dua permintaan bersamaan hanya memasang satu kali', async () => {
    const ana = person('Ana');
    site.profile.location = (await ask(ana)).proof;
    const both = await Promise.all([ask(ana, confirm), ask(ana, confirm)]);
    expect(both.filter((r) => r.done)).toHaveLength(1);
  });

  it('nilai dibatasi; akun tertutup, tanpa cukup permainan, dan nama aneh ditolak', async () => {
    const ana = person('Ana');
    site.rapid = { last: { rating: 2900 }, record: { win: 99, loss: 0, draw: 0 } };
    expect((await ask(ana)).rating).toBe(MAX_IMPORT);
    site.rapid = { last: { rating: 2900 }, record: { win: 9, loss: 0, draw: 0 } };
    expect((await ask(ana)).code).toBe('CHESSCOM_FEW_GAMES');
    site.rapid = undefined;
    expect((await ask(ana)).code).toBe('CHESSCOM_FEW_GAMES');
    site.profile.status = 'closed:fair_play_violations';
    expect((await ask(ana)).code).toBe('CHESSCOM_NOT_FOUND');
    asked = [];
    for (const username of ['../titled', 'a b', 'x', '', 7, 'a'.repeat(26)]) expect((await ask(ana, { username })).code).toBe('CHESSCOM_NOT_FOUND');
    expect(asked).toEqual([]);
  });

  it('chess.com tidak ada, sibuk, atau mati', async () => {
    const ana = person('Ana');
    site.status = 404;
    expect((await ask(ana)).code).toBe('CHESSCOM_NOT_FOUND');
    site.status = 429;
    expect((await ask(ana)).code).toBe('CHESSCOM_DOWN');
  });
});
