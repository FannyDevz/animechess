// Halaman admin: mencari pemain, menangani laporan, ban, dan mengganti nama. Siapa adminnya hanya ditentukan pengaturan server.
import type { Accounts } from './accounts.ts';
import { ADMIN_PAGE, BAN_DAYS } from '../src/admin-rules.ts';
import type { AdminList, AdminStore, AdminUser, ReportedUser } from './admin-types.ts';

const DAY = 86_400_000;
const MAX_NOTE = 200;

/** `kick` memutus sambungan pemain yang baru dibanned. */
export function createAdmin(store: AdminStore, accounts: Accounts, kick: (user: string) => void) {
  async function describe(people: Awaited<ReturnType<Accounts['search']>>['users']): Promise<AdminUser[]> {
    const [bans, reports, ratings] = await Promise.all([store.bans(), store.openReports(), store.ratingsOf(people.map((p) => p.id))]);
    return people.map((p) => ({ ...p, ban: bans.get(p.id) ?? null, reports: reports.filter((r) => r.target === p.id).length, ratings: ratings.get(p.id) ?? {} }));
  }
  return {
    async list(query: URLSearchParams): Promise<AdminList> {
      const page = Math.max(0, Math.floor(Number(query.get('page')) || 0));
      const only = query.get('banned') === '1' ? [...(await store.bans()).keys()] : null;
      const { users, total } = await accounts.search({ text: (query.get('q') ?? '').slice(0, 50), only, skip: page * ADMIN_PAGE, take: ADMIN_PAGE });
      return { users: await describe(users), total };
    },

    /** Dikelompokkan per pemain yang dilaporkan; yang paling sering dilaporkan di atas. */
    async reports(): Promise<ReportedUser[]> {
      const open = await store.openReports();
      const targets = [...new Set(open.map((r) => r.target))];
      const [{ users }, names] = await Promise.all([
        accounts.search({ text: '', only: targets, skip: 0, take: targets.length }),
        accounts.namesOf([...new Set(open.map((r) => r.reporter))]),
      ]);
      return (await describe(users))
        .map((user) => ({ user, reports: open.filter((r) => r.target === user.id).map(({ reporter, reason, game, at }) => ({ reporter: names.get(reporter) ?? null, reason, game, at })) }))
        .sort((a, b) => b.reports.length - a.reports.length);
    },

    async act(input: unknown): Promise<{ status: number; body: object }> {
      const { action, user, days, reason } = (input ?? {}) as Record<string, unknown>;
      const target = typeof user === 'string' ? (await accounts.search({ text: '', only: [user], skip: 0, take: 1 })).users[0] : undefined;
      if (!target) return { status: 404, body: { code: 'FRIEND_NOT_FOUND' } };
      if (action === 'ban') {
        if (target.admin) return { status: 403, body: { code: 'ADMIN_SAFE' } };
        if (!BAN_DAYS.includes(days as never) || typeof reason !== 'string') return { status: 400, body: { code: '' } };
        // Ban dicatat sebelum sesinya dihapus, supaya tidak ada celah untuk masuk lagi.
        await store.ban(target.id, { reason: reason.trim().slice(0, MAX_NOTE), until: days === null ? null : Date.now() + (days as number) * DAY });
        await accounts.signOutAll(target.id);
        kick(target.id);
        await store.closeReports(target.id);
      } else if (action === 'unban') await store.unban(target.id);
      else if (action === 'rename') await accounts.resetName(target.id);
      else if (action === 'dismiss') await store.closeReports(target.id);
      else return { status: 400, body: { code: '' } };
      return { status: 200, body: { ok: true } };
    },
  };
}
