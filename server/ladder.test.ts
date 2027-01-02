import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { memoryStore } from '../scripts/memory-store.ts';
import { closeOverdue, handle, MAX_PAIR_GAMES, type Player, type RoomState, type Store } from '../supabase/functions/game/logic.ts';
import { eloDelta, type Ladder } from './ladder.ts';
import { pgStore } from './store.ts';

it('Elo: seimbang, unggulan, 20 permainan pertama, dan batas bawah', () => {
  expect([eloDelta(1200, 1200, 1, 0), eloDelta(1200, 1200, 0, 0), eloDelta(1200, 1200, 0.5, 0)]).toEqual([20, -20, 0]);
  expect(eloDelta(1200, 1200, 1, 20)).toBe(10);
  expect([eloDelta(1600, 1200, 1, 50), eloDelta(1200, 1600, 1, 50)]).toEqual([2, 18]);
  expect(eloDelta(105, 100, 0, 0)).toBe(-5);
});

const database = process.env.TEST_DATABASE_URL;
const stores: [string, () => Promise<Store & Ladder & { close?(): Promise<void> }>][] = [['memori', async () => memoryStore()]];
if (database) stores.push(['PostgreSQL', () => pgStore(database)]);

describe.each(stores)('peringkat (%s)', (_name, open) => {
  let store: Awaited<ReturnType<typeof open>>;
  beforeAll(async () => void (store = await open()));
  afterAll(() => store.close?.());

  const person = (name: string): Player => ({ id: `${name}-${crypto.randomUUID()}`, name });
  /** Ruangan berisi dua orang; `go` mengirim perintah sebagai salah satunya. */
  async function play(w: Player | null, b: Player | null, setup: object = {}) {
    const tokens = { w: crypto.randomUUID(), b: crypto.randomUUID() };
    const at = { now: Date.now() };
    const send = async (seat: 'w' | 'b', body: object) => {
      const r = await handle({ token: tokens[seat], ...body }, store, { now: at.now, away: () => false, user: seat === 'w' ? w : b });
      return r.body as RoomState;
    };
    const { id } = await send('w', { action: 'create', color: 'w', clock: '3+2', rated: true, ...setup });
    const joined = await send('b', { action: 'join', id });
    const go = (seat: 'w' | 'b', action: string, more: object = {}) => send(seat, { action, id, ...more });
    const open2 = async () => {
      await go('w', 'move', { from: 'e2', to: 'e4', move: { kind: 'move', from: 'e2', to: 'e3' } });
      await go('b', 'move', { from: 'e7', to: 'e5', move: { kind: 'move', from: 'e7', to: 'e6' } });
    };
    return { id, joined, go, open: open2, at };
  }

  it('menang menambah nilai, kalah mengurangi, tepat satu kali, dan tiap mode terpisah', async () => {
    const [ana, budi] = [person('Ana'), person('Budi')];
    const game = await play(ana, budi);
    expect(game.joined).toMatchObject({ rated: true, players: { w: { name: 'Ana', rating: 1200, delta: null }, b: { name: 'Budi' } } });
    await game.open();
    const over = await game.go('b', 'resign');
    expect(over.players).toMatchObject({ w: { delta: 20 }, b: { delta: -20 } });
    expect((await game.go('w', 'get')).version).toBe(over.version);
    expect(await Promise.all([store.settle!(game.id), store.settle!(game.id)])).toEqual([null, null]);
    expect((await store.standings('normal', ana.id)).me).toMatchObject({ rating: 1220, games: 1, wins: 1, losses: 0 });
    expect((await store.standings('normal', budi.id)).recent).toMatchObject([{ rival: 'Ana', result: 'loss', by: 'resign', delta: -20 }]);
    expect((await store.standings('custom', ana.id)).me).toBeNull();
    const anime = await play(budi, ana, { mode: 'custom' });
    await anime.open();
    await anime.go('b', 'resign');
    expect([await store.ratingOf!(budi.id, 'custom'), await store.ratingOf!(budi.id, 'normal')]).toEqual([1220, 1180]);
  });

  it('tanding ulang tetap berperingkat, memakai nilai terbaru, sampai batas harian', async () => {
    const [ana, budi] = [person('Ana'), person('Budi')];
    const first = await play(ana, budi);
    await first.open();
    await first.go('b', 'resign');
    await first.go('w', 'rematch');
    const { next } = await first.go('b', 'rematch');
    const row = (await store.get(next!))!;
    expect(row).toMatchObject({ rated: true, clock: '3+2', white_ms: 180_000, turn: 'w', white_user: budi.id, white_elo: 1180, black_user: ana.id, black_elo: 1220 });
    for (let i = 0; i < MAX_PAIR_GAMES - 2; i++) await play(ana, budi);
    const last = await play(ana, budi);
    await last.go('b', 'resign');
    await last.go('b', 'rematch');
    expect(await store.get((await last.go('w', 'rematch')).next!)).toMatchObject({ rated: false });
  });

  it('tidak dihitung: tamu, lawan diri sendiri, tanpa jam, varian catur biasa, belum melangkah', async () => {
    const [ana, budi] = [person('Ana'), person('Budi')];
    expect((await play(ana, null)).joined.rated).toBe(false);
    expect((await play(null, budi)).joined.rated).toBe(false);
    expect((await play(ana, ana)).joined.rated).toBe(false);
    expect((await play(ana, budi, { clock: '' })).joined.rated).toBe(false);
    expect((await play(ana, budi, { mode: 'custom', variant: 'basic' })).joined.rated).toBe(false);
    expect((await play(ana, budi, { rated: 'ya' })).joined.rated).toBe(false);
    const early = await play(ana, budi);
    await early.go('w', 'move', { from: 'e2', to: 'e4' });
    expect((await early.go('b', 'resign')).players).toMatchObject({ w: { delta: 0 }, b: { delta: 0 } });
    expect((await store.standings('normal', ana.id)).me).toBeNull();
  });

  it(`orang yang sama paling banyak ${MAX_PAIR_GAMES} permainan peringkat sehari`, async () => {
    const [ana, budi] = [person('Ana'), person('Budi')];
    const rated = [];
    for (let i = 0; i <= MAX_PAIR_GAMES; i++) rated.push((await (i % 2 ? play(ana, budi) : play(budi, ana))).joined.rated);
    expect(rated).toEqual([...Array(MAX_PAIR_GAMES).fill(true), false]);
    expect((await play(ana, person('Caca'))).joined.rated).toBe(true);
  });

  it('dua permainan selesai bersamaan: kedua perubahan tersimpan', async () => {
    const [ana, budi, caca] = [person('Ana'), person('Budi'), person('Caca')];
    const games = [await play(ana, budi), await play(caca, ana), await play(budi, caca)];
    for (const g of games) await g.open();
    await Promise.all(games.map((g) => g.go('b', 'resign')));
    const all = await Promise.all([ana, budi, caca].map(async (p) => (await store.standings('normal', p.id)).me!));
    expect(all.map((m) => m.games)).toEqual([2, 2, 2]);
    expect(all.reduce((n, m) => n + m.wins, 0)).toBe(3);
  });

  it('ditinggal kedua pemain: server menutup dan menghitungnya sendiri', async () => {
    const [ana, budi] = [person('Ana'), person('Budi')];
    const game = await play(ana, budi);
    await game.open();
    expect(await store.overdue(game.at.now)).not.toContain(game.id);
    const later = game.at.now + 200_000;
    expect(await store.overdue(later)).toContain(game.id);
    expect(await closeOverdue(game.id, store, later)).toBe(true);
    expect(await store.overdue(later)).not.toContain(game.id);
    expect(await closeOverdue(game.id, store, later)).toBe(false);
    expect(await store.get(game.id)).toMatchObject({ winner: 'b', ended_by: 'time', white_delta: -20 });
  });

  it('server mati sebelum menghitung: dihitung pada pemeriksaan berikutnya', async () => {
    const [ana, budi] = [person('Ana'), person('Budi')];
    const game = await play(ana, budi);
    await game.open();
    const row = (await store.get(game.id))!;
    await store.update(game.id, row.version, { winner: 'w', ended_by: 'resign', turn_at: null, version: row.version + 1 });
    expect(await store.overdue(game.at.now)).toContain(game.id);
    await closeOverdue(game.id, store, game.at.now);
    expect(await store.ratingOf!(ana.id, 'normal')).toBe(1220);
  });

  it('ganti nama ikut di papan; akun dihapus tidak meninggalkan nama', async () => {
    const [ana, budi] = [person('Ana'), person('Budi')];
    const done = await play(ana, budi);
    await done.open();
    await done.go('b', 'resign');
    const running = await play(ana, budi);
    await running.open();
    await store.rename(ana.id, 'Ana Baru');
    expect((await store.standings('normal', ana.id)).me!.name).toBe('Ana Baru');
    await store.forget(ana.id);
    expect(await store.standings('normal', ana.id)).toMatchObject({ me: null, recent: [] });
    expect((await store.standings('normal', budi.id)).recent[0].rival).toBeNull();
    expect((await running.go('b', 'resign')).rated).toBe(false);
    expect(await store.ratingOf!(budi.id, 'normal')).toBe(1180);
  });
});
