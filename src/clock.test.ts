import { describe, expect, it } from 'vitest';
import { memoryStore } from '../scripts/memory-store';
import { handle, type RoomState } from '../supabase/functions/game/logic';
import { clockFrom } from './clocks';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

/** Ruangan 3+2 dengan waktu yang diatur tes. */
async function room(clock: unknown = '3+2', extra: object = {}) {
  const store = memoryStore();
  const at = { now: 1_000_000, away: false };
  const call = async (token: string, action: string, more: object = {}) => {
    const r = await handle({ action, id, token, ...more }, store, { now: at.now, away: () => at.away });
    return { status: r.status, changed: r.changed, body: r.body as RoomState & { error?: string } };
  };
  let id = '';
  id = (await call(A, 'create', { color: 'w', clock, ...extra })).body.id;
  at.now += 500_000; // lama menunggu teman tidak memakan waktu
  await call(B, 'join');
  const move = (token: string, from: string, to: string) => call(token, 'move', { from, to, move: { kind: 'move', from, to } });
  return { at, call, move, store, id: () => id };
}

describe('jam catur', () => {
  it('berjalan sejak teman masuk, berpindah tiap langkah, dengan tambahan', async () => {
    const { at, call, move } = await room();
    at.now += 10_000;
    expect((await call(B, 'get')).body.clock).toEqual({ w: 170_000, b: 180_000, running: 'w' });
    expect((await move(A, 'e2', 'e4')).body.clock).toEqual({ w: 172_000, b: 180_000, running: 'b' });
    at.now += 30_000;
    expect((await move(B, 'e7', 'e5')).body.clock).toEqual({ w: 172_000, b: 152_000, running: 'w' });
    at.now += 5_000;
    expect((await move(A, 'e4', 'e5')).status).toBe(400); // langkah salah tidak menghentikan jam
    expect((await call(A, 'get')).body.clock!.w).toBe(167_000);
  });

  it('waktu habis: kalah, langkah terlambat ditolak, dan hasilnya tersimpan', async () => {
    const { at, call, move, store, id } = await room();
    await move(A, 'e2', 'e4');
    at.now += 179_999;
    expect((await call(A, 'get')).body.ended).toBeNull();
    at.now += 1;
    expect((await move(B, 'e7', 'e5')).status).toBe(409);
    const seen = await call(A, 'get');
    expect(seen.body).toMatchObject({ ended: { winner: 'w', by: 'time' }, moves: ['e4'], clock: { b: 0, running: null } });
    expect(await store.get(id())).toMatchObject({ winner: 'w', ended_by: 'time', turn_at: null });
    expect((await call(B, 'resign')).status).toBe(409);
  });

  it('mode Anime: jam juga dipakai, dan lawan kalah waktu', async () => {
    const { at, call, move } = await room('5+3', { mode: 'custom' });
    at.now += 20_000;
    expect((await move(A, 'e2', 'e3')).body.clock).toEqual({ w: 283_000, b: 300_000, running: 'b' });
    at.now += 300_000;
    expect(await call(A, 'get')).toMatchObject({ changed: true, body: { ended: { winner: 'w', by: 'time' } } });
  });

  it('skakmat dan menyerah menghentikan jam dan mencatat hasil', async () => {
    const mate = await room();
    for (const [t, f, to] of [[A, 'f2', 'f3'], [B, 'e7', 'e5'], [A, 'g2', 'g4'], [B, 'd8', 'h4']]) await mate.move(t, f, to);
    mate.at.now += 999_999;
    expect((await mate.call(A, 'get')).body).toMatchObject({ ended: { winner: 'b', by: 'mate' }, clock: { running: null } });
    const quit = await room();
    quit.at.now += 30_000;
    expect((await quit.call(B, 'resign')).body).toMatchObject({ resigned: 'b', ended: { winner: 'w', by: 'resign' }, clock: { w: 150_000, running: null } });
  });

  it('waktu habis tetapi lawan tinggal Raja: seri', async () => {
    const { at, call, store, id } = await room();
    const moves = 'a3 d5 c3 Bg4 Qc2 a5 Qxh7 f5 Qxg8 a4 Qxh8 f4 Qxg7 Na6 Qxf8+ Kd7 Qxf4 Bh5 Qxc7+ Ke8 Qxd8+ Kf7 Qxe7+ Kg8 Qxb7 Nc5 Qxa8+ Kh7 Qxd5 Bf3 Qxf3 Kh8 e4 Kh7 Nh3 Kg6 b4 Kh6 bxc5 Kg6 Qf5+ Kg7 Qf4 Kg8 Ng1 Kg7 Qb8 Kf6 Ke2 Kg6 g4 Kg5 Qh8 Kf4 Qg8 Ke5 Qd5+ Kf4 Qc4 Ke5 Qxa4 Kf6'.split(' ');
    const row = (await store.get(id()))!;
    await store.update(id(), row.version, { moves });
    at.now += 180_000; // giliran Putih, Hitam tinggal Raja
    expect((await call(B, 'get')).body.ended).toEqual({ winner: 'draw', by: 'time' });
  });

  it('kemenangan karena lawan pergi hanya kalau server melihatnya terputus', async () => {
    const { at, call } = await room('');
    expect((await call(A, 'claim')).status).toBe(409);
    at.away = true;
    const won = await call(A, 'claim');
    expect(won.body.ended).toEqual({ winner: 'w', by: 'left' });
    expect(won.body.clock).toBeUndefined();
    expect((await call(B, 'claim')).status).toBe(409);
  });

  it('pilihan jam asing dari pemain diabaikan', () => {
    for (const bad of ['99+99', '0+0', 5, null, {}]) expect(clockFrom(bad)).toBe('');
  });
});
