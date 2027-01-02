import type { AdminStore, Ban, Ratings } from '../server/admin-types.ts';
import type { FriendStore, Report } from '../server/friend-types.ts';
import { eloDelta, START_RATING, TOP, type Ladder } from '../server/ladder.ts';
import type { Mode, Row, Store } from '../supabase/functions/game/logic.ts';

interface Rating { user: string; mode: Mode; name: string; rating: number; games: number; wins: number; losses: number }

/** Pengganti database untuk tes dan uji lokal; perilakunya harus sama dengan server/store.ts. */
export function memoryStore(): Required<Store> & Ladder & FriendStore & AdminStore {
  const rows = new Map<string, Row & { at: number }>();
  const ratings: Rating[] = [];
  let friends: { asker: string; target: string; accepted: boolean }[] = [];
  let blocks: { owner: string; target: string }[] = [];
  let reports: (Report & { at: number; closed: boolean })[] = [];
  const bans = new Map<string, Ban>();
  const banned = (user: string) => bans.has(user) && (bans.get(user)!.until ?? Infinity) > Date.now();
  const chesscom = new Map<number, string>(); // akun chess.com → pemain
  const find = (user: string, mode: Mode) => ratings.find((r) => r.user === user && r.mode === mode);
  const copy = (row: Row & { at: number }): Row => {
    const { at: _, ...rest } = structuredClone(row);
    return rest;
  };
  return {
    async create(room) {
      const row = { id: crypto.randomUUID(), moves: [], resigned: null, version: 0, at: Date.now(), ...room };
      rows.set(row.id, row);
      return copy(row);
    },
    async get(id) {
      const row = rows.get(id);
      return row ? copy(row) : null;
    },
    async update(id, version, patch) {
      const row = rows.get(id);
      if (!row || row.version !== version) return null;
      Object.assign(row, patch);
      return copy(row);
    },
    ratingOf: async (user, mode) => find(user, mode)?.rating ?? START_RATING,
    pairGames: async (a, b) =>
      [...rows.values()].filter((g) => g.rated && g.at > Date.now() - 86_400_000 && ((g.white_user === a && g.black_user === b) || (g.white_user === b && g.black_user === a))).length,
    async settle(id) {
      const game = rows.get(id);
      if (!game?.rated || !game.winner || game.white_delta != null || !game.white_user || !game.black_user) return null;
      let delta = { w: 0, b: 0 };
      if (game.moves.length >= 2) {
        const of = (user: string, name: string) => {
          const found = find(user, game.mode) ?? { user, mode: game.mode, name, rating: START_RATING, games: 0, wins: 0, losses: 0 };
          if (!ratings.includes(found)) ratings.push(found);
          return found;
        };
        const white = of(game.white_user, game.white_name!);
        const black = of(game.black_user, game.black_name!);
        const score = game.winner === 'draw' ? 0.5 : game.winner === 'w' ? 1 : 0;
        delta = { w: eloDelta(white.rating, black.rating, score, white.games), b: eloDelta(black.rating, white.rating, 1 - score, black.games) };
        for (const [who, change, points] of [[white, delta.w, score], [black, delta.b, 1 - score]] as const) {
          who.rating += change;
          who.games++;
          who.wins += Number(points === 1);
          who.losses += Number(points === 0);
        }
      }
      Object.assign(game, { white_delta: delta.w, black_delta: delta.b, version: game.version + 1 });
      return copy(game);
    },
    async standings(mode, user) {
      const list = ratings.filter((r) => r.mode === mode && r.games > 0 && !banned(r.user)).sort((a, b) => b.rating - a.rating || b.games - a.games || (a.user < b.user ? -1 : 1));
      const mine = ratings.find((r) => r.mode === mode && r.user === user);
      return {
        top: list.slice(0, TOP).map(({ name, rating, games }) => ({ name, rating, games })),
        me: mine ? { name: mine.name, rating: mine.rating, games: mine.games, wins: mine.wins, losses: mine.losses, rank: list.filter((r) => r.rating > mine.rating).length + 1 } : null,
        recent: [...rows.values()].filter((g) => user && g.mode === mode && g.winner && (g.white_user === user || g.black_user === user)).sort((a, b) => b.at - a.at).slice(0, 100).map((g) => {
          const white = g.white_user === user;
          return { id: g.id, rival: (white ? g.black_name : g.white_name) ?? null, result: g.winner === 'draw' ? 'draw' : (g.winner === 'w') === white ? 'win' : 'loss', by: g.ended_by!, delta: (white ? g.white_delta : g.black_delta) ?? null, at: g.at };
        }),
      };
    },
    async startFrom({ id, name }, chesscomId, rating) {
      if (chesscom.has(chesscomId) || [...chesscom.values()].includes(id)) return 'taken';
      if (find(id, 'normal')) return 'late';
      chesscom.set(chesscomId, id);
      ratings.push({ user: id, mode: 'normal', name, rating, games: 0, wins: 0, losses: 0 });
      return 'ok';
    },
    links: async (user) =>
      friends.filter((f) => f.asker === user || f.target === user).map((f) => ({
        id: f.asker === user ? f.target : f.asker,
        link: f.accepted ? 'friend' : f.asker === user ? 'outgoing' : 'incoming',
      })),
    async befriend(from, to) {
      const theirs = friends.find((f) => f.asker === to && f.target === from);
      if (theirs) theirs.accepted = true;
      else if (!friends.some((f) => f.asker === from && f.target === to)) friends.push({ asker: from, target: to, accepted: false });
    },
    async unfriend(a, b) {
      friends = friends.filter((f) => !(f.asker === a && f.target === b) && !(f.asker === b && f.target === a));
    },
    blocksOf: async (user) =>
      blocks.filter((b) => b.owner === user || b.target === user).map((b) => ({ id: b.owner === user ? b.target : b.owner, mine: b.owner === user })),
    async block(owner, target) {
      if (!blocks.some((b) => b.owner === owner && b.target === target)) blocks.push({ owner, target });
    },
    async unblock(owner, target) {
      blocks = blocks.filter((b) => b.owner !== owner || b.target !== target);
    },
    async report(report) {
      reports.unshift({ ...report, at: Date.now(), closed: false });
    },
    bans: async (user) => new Map([...bans].filter(([id]) => banned(id) && (!user || id === user))),
    async ban(user, ban) {
      bans.set(user, ban);
    },
    async unban(user) {
      bans.delete(user);
    },
    openReports: async () =>
      reports.filter((r) => !r.closed).map(({ closed: _, ...r }) => {
        const game = r.game ? rows.get(r.game) : undefined;
        return { ...r, game: game?.winner ? { id: game.id, mode: game.mode } : null };
      }),
    async closeReports(target) {
      for (const r of reports) if (r.target === target) r.closed = true;
    },
    async ratingsOf(users) {
      const all = new Map<string, Ratings>();
      for (const r of ratings) if (users.includes(r.user)) all.set(r.user, { ...all.get(r.user), [r.mode]: r.rating });
      return all;
    },
    async rename(user, name) {
      for (const r of ratings) if (r.user === user) r.name = name;
    },
    async forget(user) {
      friends = friends.filter((f) => f.asker !== user && f.target !== user);
      blocks = blocks.filter((b) => b.owner !== user && b.target !== user);
      reports = reports.filter((r) => r.reporter !== user && r.target !== user);
      bans.delete(user);
      for (const [id, owner] of chesscom) if (owner === user) chesscom.delete(id);
      for (const g of rows.values()) {
        if (g.white_user !== user && g.black_user !== user) continue;
        g.rated = !!g.rated && g.white_delta != null;
        Object.assign(g, g.white_user === user ? { white_user: null, white_name: null } : { black_user: null, black_name: null });
      }
      for (let i = ratings.length; i--; ) if (ratings[i].user === user) ratings.splice(i, 1);
    },
    overdue: async (now) =>
      [...rows.values()].filter((g) => (g.turn_at && !g.winner && now - g.turn_at >= (g.turn === 'w' ? g.white_ms : g.black_ms)!) || (g.rated && g.winner && g.white_delta == null)).map((g) => g.id),
  };
}
