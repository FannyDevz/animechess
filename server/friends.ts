// Teman: permintaan, status online, dan ajakan main. Pemain saling dikenal lewat nama tampil, yang unik; id akun tidak pernah dikirim.
import type { WebSocket } from 'ws';
import { UUID, type Player } from '../supabase/functions/game/logic.ts';
import type { Accounts } from './accounts.ts';
import { REASONS, type FriendList, type FriendStore, type Link, type Reason, type Status } from './friend-types.ts';
import { limiter } from './limit.ts';

export const MAX_LINKS = 200;
/** Pindah halaman memutus sambungan sebentar; baru dianggap offline setelah selama ini. */
const GRACE_MS = 5000;

interface Reply { status: number; body: object }
const fail = (status: number, code: string): Reply => ({ status, body: { code } });

export function createFriends(store: FriendStore, accounts: Accounts, graceMs = GRACE_MS) {
  const live = new Map<string, { sockets: Map<WebSocket, Status>; status: Status }>();
  const mayAsk = limiter(30, 3_600_000);
  const mayInvite = limiter(30, 600_000);
  const mayReport = limiter(10, 86_400_000);

  const tell = (user: string, msg: object, only?: Status) => {
    let sent = false;
    for (const [ws, status] of live.get(user)?.sockets ?? []) {
      if (only && status !== only) continue;
      ws.send(JSON.stringify(msg));
      sent = true;
    }
    return sent;
  };
  const tellFriends = (user: string) =>
    store.links(user).then((list) => list.forEach(({ id, link }) => link === 'friend' && tell(id, { type: 'friends' })), (e) => console.error(e));

  function refresh(user: string) {
    const entry = live.get(user);
    if (!entry) return;
    const open = [...entry.sockets.values()];
    const status: Status = open.includes('playing') ? 'playing' : open.length ? 'online' : 'offline';
    if (status === 'offline') live.delete(user);
    if (status === entry.status) return;
    entry.status = status;
    void tellFriends(user);
  }

  return {
    connect(ws: WebSocket, user: string, status: Status) {
      const entry = live.get(user) ?? { sockets: new Map<WebSocket, Status>(), status: 'offline' as Status };
      live.set(user, entry);
      entry.sockets.set(ws, status);
      refresh(user);
      ws.on('close', () => {
        entry.sockets.delete(ws);
        setTimeout(() => live.get(user) === entry && refresh(user), graceMs).unref();
      });
    },

    /** Memutus semua sambungan pemain ini. */
    kick(user: string) {
      for (const ws of live.get(user)?.sockets.keys() ?? []) ws.close();
    },

    async list(me: Player): Promise<FriendList> {
      const [links, blocks] = await Promise.all([store.links(me.id), store.blocksOf(me.id)]);
      const blocked = blocks.filter((b) => b.mine);
      const names = await accounts.namesOf([...links, ...blocked].map((l) => l.id));
      const of = (link: Link) => links.filter((l) => l.link === link && names.has(l.id)).map(({ id }) => ({ id, name: names.get(id)! })).sort((a, b) => a.name.localeCompare(b.name));
      return {
        friends: of('friend').map(({ id, name }) => ({ name, status: live.get(id)?.status ?? 'offline' })),
        incoming: of('incoming').map((p) => p.name),
        outgoing: of('outgoing').map((p) => p.name),
        blocked: blocked.flatMap(({ id }) => names.get(id) ?? []).sort((a, b) => a.localeCompare(b)),
      };
    },

    async act(input: unknown, me: Player): Promise<Reply> {
      const { action, name, code, mode, reason, room } = (input ?? {}) as Record<string, unknown>;
      if (action === 'add' && !mayAsk(me.id)) return fail(429, '');
      const other = typeof name === 'string' ? await accounts.findByName(name) : null;
      if (!other) return fail(404, 'FRIEND_NOT_FOUND');
      if (other === me.id) return fail(400, 'FRIEND_SELF');
      if (action === 'report') {
        if (!REASONS.includes(reason as Reason)) return fail(400, '');
        if (!mayReport(me.id)) return fail(429, '');
        await store.report({ reporter: me.id, target: other, reason: reason as Reason, game: typeof room === 'string' && UUID.test(room) ? room : null });
        return { status: 200, body: { ok: true } };
      }
      const [links, blocks] = await Promise.all([store.links(me.id), store.blocksOf(me.id)]);
      const link = links.find((l) => l.id === other)?.link;

      if (action === 'add') {
        const wall = blocks.filter((b) => b.id === other);
        if (wall.some((b) => b.mine)) return fail(409, 'FRIEND_BLOCKED');
        if (wall.length) return { status: 200, body: { ok: true } }; // yang diblokir tidak diberi tahu
        if (link === 'friend' || link === 'outgoing') return { status: 200, body: { ok: true } };
        // Batas berlaku untuk kedua pihak, supaya orang lain tidak bisa membanjiri satu pemain.
        if (!link && (links.length >= MAX_LINKS || (await store.links(other)).length >= MAX_LINKS)) return fail(409, 'FRIEND_FULL');
        await store.befriend(me.id, other);
      } else if (action === 'block') {
        if (blocks.filter((b) => b.mine).length >= MAX_LINKS) return fail(409, 'FRIEND_FULL');
        await store.block(me.id, other);
        await store.unfriend(me.id, other);
      } else if (action === 'unblock') {
        await store.unblock(me.id, other);
      } else if (action === 'remove') {
        await store.unfriend(me.id, other);
      } else if (action === 'invite') {
        if (link !== 'friend') return fail(403, 'FRIEND_NOT_FOUND');
        if (typeof code !== 'string' || !/^[a-z0-9]{6,12}$/.test(code) || (mode !== 'normal' && mode !== 'custom')) return fail(400, '');
        if (!mayInvite(me.id)) return fail(429, '');
        return tell(other, { type: 'invite', from: me.name, code, mode }, 'online') ? { status: 200, body: { ok: true } } : fail(409, 'FRIEND_AWAY');
      } else return fail(400, '');
      tell(me.id, { type: 'friends' });
      tell(other, { type: 'friends' });
      return { status: 200, body: { ok: true } };
    },
  };
}
