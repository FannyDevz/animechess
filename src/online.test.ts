import { describe, expect, it } from 'vitest';
import { handle, type Row } from '../supabase/functions/game/logic';
import { memoryStore } from '../scripts/memory-store';
import { pickSeat } from './online';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';

it('kursi lobi: tamu pertama bertahan sampai ia pergi', () => {
  expect(pickSeat(null, [])).toBeNull();
  expect(pickSeat(null, ['a', 'b'])).toBe('a');
  expect(pickSeat('b', ['a', 'b'])).toBe('b');
  expect(pickSeat('b', ['a'])).toBe('a');
});

async function room() {
  const store = memoryStore();
  const created = await handle({ action: 'create', color: 'w', token: A }, store);
  if (created.status !== 200) throw new Error('gagal');
  const id = created.body.id;
  const send = (token: string, action: string, extra: object = {}) => handle({ action, id, token, ...extra }, store);
  return { store, id, send };
}

describe('ruangan online', () => {
  it('kursi kedua untuk teman, orang ketiga ditolak, gabung ulang aman', async () => {
    const { send } = await room();
    expect((await send(B, 'join')).body).toMatchObject({ color: 'b', opponentJoined: true });
    expect((await send(B, 'join')).body).toMatchObject({ color: 'b' });
    expect((await send(C, 'join')).status).toBe(403);
    expect((await send(C, 'get')).status).toBe(403);
    expect((await send(C, 'move', { from: 'e2', to: 'e4' })).status).toBe(403);
  });

  it('server menolak jalan sebelum teman masuk, di luar giliran, dan tidak sah', async () => {
    const { send } = await room();
    expect((await send(A, 'move', { from: 'e2', to: 'e4' })).status).toBe(409);
    await send(B, 'join');
    expect((await send(B, 'move', { from: 'e7', to: 'e5' })).status).toBe(409);
    expect((await send(A, 'move', { from: 'e2', to: 'e5' })).status).toBe(400);
    expect((await send(A, 'move', { from: 'e2', to: 'e4' })).body).toMatchObject({ moves: ['e4'] });
  });

  it('dua langkah bersamaan: hanya satu yang tersimpan', async () => {
    const { store, id, send } = await room();
    await send(B, 'join');
    const results = await Promise.all([
      send(A, 'move', { from: 'e2', to: 'e4' }),
      send(A, 'move', { from: 'd2', to: 'd4' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(((await store.get(id)) as Row).moves).toHaveLength(1);
  });

  it('tidak bisa jalan setelah skakmat', async () => {
    const { send } = await room();
    await send(B, 'join');
    const moves = [[A, 'f2', 'f3'], [B, 'e7', 'e5'], [A, 'g2', 'g4'], [B, 'd8', 'h4']];
    for (const [token, from, to] of moves) expect((await send(token, 'move', { from, to })).status).toBe(200);
    expect((await send(A, 'move', { from: 'a2', to: 'a3' })).status).toBe(409);
  });

  it('menolak token atau id yang bentuknya salah', async () => {
    const store = memoryStore();
    expect((await handle({ action: 'create', token: 'x' }, store)).status).toBe(400);
    expect((await handle({ action: 'get', id: 'x', token: A }, store)).status).toBe(404);
  });
});

describe('ruangan online Custom', () => {
  async function custom() {
    const store = memoryStore();
    const created = await handle({ action: 'create', mode: 'custom', color: 'w', token: A, heroes: { w: 'waktu', b: 'waktu' } }, store);
    if (created.status !== 200) throw new Error('gagal');
    const id = created.body.id;
    const send = (token: string, action: string, extra: object = {}) => handle({ action, id, token, ...extra }, store);
    await send(B, 'join', { heroes: { w: 'penyihir', b: 'bangkit' } });
    return send;
  }

  it('tiap pemain membawa Ratunya sendiri', async () => {
    const send = await custom();
    expect((await send(A, 'get')).body).toMatchObject({ mode: 'custom', heroes: { w: 'waktu', b: 'bangkit' } });
  });

  it('memeriksa aksi di server', async () => {
    const send = await custom();
    const act = (token: string, move: object) => send(token, 'move', { move });
    expect((await act(B, { kind: 'move', from: 'e7', to: 'e6' })).status).toBe(409);
    expect((await act(A, { kind: 'move', from: 'e2', to: 'e5' })).status).toBe(400);
    expect((await act(A, { kind: 'skill', from: 'h1', targets: ['e2'] })).status).toBe(400); // energi belum cukup
    expect((await act(A, { kind: 'bebas' })).status).toBe(400);
    expect((await act(A, { to: 'e3', from: 'e2', kind: 'move' })).status).toBe(200);
    expect((await act(B, { kind: 'move', from: 'e7', to: 'e6' })).body).toMatchObject({
      moves: ['{"kind":"move","from":"e2","to":"e3"}', '{"kind":"move","from":"e7","to":"e6"}'],
    });
  });

  it('menyerah: dicatat, lawan menang, tidak bisa jalan lagi, hanya pemain yang boleh', async () => {
    const { send } = await room();
    expect((await send(A, 'resign')).status).toBe(409); // teman belum masuk
    await send(B, 'join');
    expect((await send(C, 'resign')).status).toBe(403);
    expect((await send(B, 'resign')).body).toMatchObject({ resigned: 'b', color: 'b' });
    expect((await send(A, 'get')).body).toMatchObject({ resigned: 'b' });
    expect((await send(A, 'move', { from: 'e2', to: 'e4' })).status).toBe(409);
    expect((await send(A, 'resign')).status).toBe(409);
  });
});

describe('susunan karakter di ruangan Custom', () => {
  it('tiap pemain membawa susunannya; pilihan tak dikenal diganti bawaan', async () => {
    const store = memoryStore();
    const lineup = { p: Array(8).fill('usopp'), n: ['hisoka', 'x'], b: ['rukia', 'rukia'], r: ['guy', 'guy'], q: 'makima', k: 'rimuru' };
    const created = await handle({ action: 'create', color: 'w', mode: 'custom', token: A, lineup }, store);
    if (created.status !== 200) throw new Error('gagal');
    const id = created.body.id;
    const joined = await handle({ action: 'join', id, token: B, lineup: { ...lineup, q: 'sukuna' } }, store);
    if (joined.status !== 200) throw new Error('gagal');
    expect(joined.body.lineups?.w.p[0]).toBe('usopp');
    expect(joined.body.lineups?.w.n).toEqual(['hisoka', 'levi']);
    expect(joined.body.lineups?.b.q).toBe('sukuna');
    // Kemampuan ketuk Usopp berjalan di server.
    const moved = await handle({ action: 'move', id, token: A, move: { kind: 'move', from: 'e2', to: 'e2' } }, store);
    expect(moved.status).toBe(200);
  });
  it('varian catur biasa dipakai server: jurus ditolak', async () => {
    const store = memoryStore();
    const created = await handle({ action: 'create', color: 'w', mode: 'custom', variant: 'basic', token: A, lineup: { p: Array(8).fill('usopp') } }, store);
    if (created.status !== 200) throw new Error('gagal');
    const id = created.body.id;
    await handle({ action: 'join', id, token: B }, store);
    expect(created.body.variant).toBe('basic');
    const tapped = await handle({ action: 'move', id, token: A, move: { kind: 'move', from: 'e2', to: 'e2' } }, store);
    expect(tapped.status).toBe(400);
  });
});
