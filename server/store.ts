import pg from 'pg';
import type { Mode, Row, Store } from '../supabase/functions/game/logic.ts';
import type { AdminStore, OpenReport, Ratings } from './admin-types.ts';
import type { FriendStore, Link } from './friend-types.ts';
import { eloDelta, START_RATING, TOP, type Ladder } from './ladder.ts';

const SCHEMA = `
create table if not exists games (
  id uuid primary key default gen_random_uuid(),
  mode text not null default 'normal' check (mode in ('normal', 'custom')),
  variant text not null default 'free' check (variant in ('basic', 'role', 'free')),
  moves text[] not null default '{}',
  white_hash text,
  black_hash text,
  white_hero text,
  black_hero text,
  white_lineup jsonb,
  black_lineup jsonb,
  resigned text check (resigned in ('w', 'b')),
  version integer not null default 0,
  created_at timestamptz not null default now()
);
alter table games
  add column if not exists clock text,
  add column if not exists white_ms integer,
  add column if not exists black_ms integer,
  add column if not exists turn text check (turn in ('w', 'b')),
  add column if not exists turn_at double precision,
  add column if not exists winner text check (winner in ('w', 'b', 'draw')),
  add column if not exists ended_by text check (ended_by in ('mate', 'draw', 'resign', 'time', 'left')),
  add column if not exists white_user text,
  add column if not exists black_user text,
  add column if not exists white_name text,
  add column if not exists black_name text,
  add column if not exists white_elo integer,
  add column if not exists black_elo integer,
  add column if not exists rated boolean not null default false,
  add column if not exists white_delta integer,
  add column if not exists black_delta integer,
  add column if not exists draw_offer text check (draw_offer in ('w', 'b')),
  add column if not exists draw_ply integer,
  add column if not exists rematch text check (rematch in ('w', 'b')),
  add column if not exists next_id uuid;
create index if not exists games_white_user on games (white_user, created_at) where white_user is not null;
create index if not exists games_black_user on games (black_user, created_at) where black_user is not null;
create index if not exists games_running on games (turn_at) where turn_at is not null;
create index if not exists games_unsettled on games (id) where rated and winner is not null and white_delta is null;
create table if not exists ratings (
  user_id text not null,
  mode text not null check (mode in ('normal', 'custom')),
  name text not null,
  rating integer not null default ${START_RATING},
  games integer not null default 0,
  wins integer not null default 0,
  losses integer not null default 0,
  primary key (user_id, mode)
);
create table if not exists chesscom (
  player_id bigint primary key,
  user_id text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists friends (
  asker text not null,
  target text not null,
  accepted boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (asker, target)
);
create unique index if not exists friends_pair on friends (least(asker, target), greatest(asker, target));
create index if not exists friends_target on friends (target);
create table if not exists blocks (
  owner text not null,
  target text not null,
  created_at timestamptz not null default now(),
  primary key (owner, target)
);
create index if not exists blocks_target on blocks (target);
create table if not exists reports (
  id bigint generated always as identity primary key,
  reporter text not null,
  target text not null,
  reason text not null,
  game_id uuid,
  created_at timestamptz not null default now()
);
alter table reports add column if not exists closed boolean not null default false;
create index if not exists reports_open on reports (target) where not closed;
create table if not exists bans (
  user_id text primary key,
  reason text not null,
  until timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ratings_top on ratings (mode, rating desc)`;

const COLUMNS = 'id, mode, moves, white_hash, black_hash, white_hero, black_hero, white_lineup, black_lineup, variant, resigned, version, clock, white_ms, black_ms, turn, turn_at, winner, ended_by, ' +
  'white_user, black_user, white_name, black_name, white_elo, black_elo, rated, white_delta, black_delta, draw_offer, draw_ply, rematch, next_id';

/** Ban yang masih berlaku. */
const ACTIVE = '(until is null or until > now())';
const NOT_BANNED = `not exists (select 1 from bans where user_id = r.user_id and ${ACTIVE})`;

export async function pgStore(connectionString: string): Promise<Store & Ladder & FriendStore & AdminStore & { close(): Promise<void> }> {
  const db = new pg.Pool({ connectionString, max: 5, connectionTimeoutMillis: 5000 });
  db.on('error', (e) => console.error(e));
  await db.query(SCHEMA);
  const one = async (sql: string, values: unknown[]) => ((await db.query(sql, values)).rows[0] as Row | undefined) ?? null;
  // Nama kolom berasal dari logic.ts, bukan dari pemain; nilainya selalu lewat parameter.
  return {
    async create(room) {
      const keys = Object.keys(room);
      const row = await one(
        `insert into games (${keys.join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')}) returning ${COLUMNS}`,
        Object.values(room),
      );
      return row!;
    },
    get: (id) => one(`select ${COLUMNS} from games where id = $1`, [id]),
    update: (id, version, patch) =>
      one(
        `update games set ${Object.keys(patch).map((key, i) => `${key} = $${i + 3}`).join(', ')} where id = $1 and version = $2 returning ${COLUMNS}`,
        [id, version, ...Object.values(patch)],
      ),
    async ratingOf(user, mode) {
      const { rows } = await db.query('select rating from ratings where user_id = $1 and mode = $2', [user, mode]);
      return rows[0]?.rating ?? START_RATING;
    },
    async pairGames(a, b) {
      const { rows } = await db.query(
        `select count(*)::int as n from games where rated and created_at > now() - interval '24 hours'
         and ((white_user = $1 and black_user = $2) or (white_user = $2 and black_user = $1))`, [a, b]);
      return rows[0].n;
    },
    async settle(id) {
      const tx = await db.connect();
      try {
        await tx.query('begin');
        const game = (await tx.query(`select ${COLUMNS} from games where id = $1 and rated and winner is not null and white_delta is null for update`, [id])).rows[0] as Row | undefined;
        if (!game?.white_user || !game.black_user) {
          await tx.query('rollback');
          return null;
        }
        let delta = { w: 0, b: 0 };
        // Ditinggalkan sebelum kedua pemain melangkah: tidak dihitung.
        if (game.moves.length >= 2) {
          const seats = [{ id: game.white_user, name: game.white_name }, { id: game.black_user, name: game.black_name }].sort((a, b) => (a.id < b.id ? -1 : 1)); // urutan tetap, supaya dua permainan tidak saling menunggu
          for (const seat of seats) await tx.query('insert into ratings (user_id, mode, name) values ($1, $2, $3) on conflict do nothing', [seat.id, game.mode, seat.name]);
          const { rows } = await tx.query('select user_id, rating, games from ratings where mode = $1 and user_id = any($2) order by user_id for update', [game.mode, seats.map((s) => s.id)]);
          const of = (user: string) => rows.find((r) => r.user_id === user) as { rating: number; games: number };
          const [white, black] = [of(game.white_user), of(game.black_user)];
          const score = game.winner === 'draw' ? 0.5 : game.winner === 'w' ? 1 : 0;
          delta = { w: eloDelta(white.rating, black.rating, score, white.games), b: eloDelta(black.rating, white.rating, 1 - score, black.games) };
          for (const [user, change, points] of [[game.white_user, delta.w, score], [game.black_user, delta.b, 1 - score]] as const) {
            await tx.query('update ratings set rating = rating + $3, games = games + 1, wins = wins + $4, losses = losses + $5 where user_id = $1 and mode = $2',
              [user, game.mode, change, Number(points === 1), Number(points === 0)]);
          }
        }
        const { rows } = await tx.query(`update games set white_delta = $2, black_delta = $3, version = version + 1 where id = $1 returning ${COLUMNS}`, [id, delta.w, delta.b]);
        await tx.query('commit');
        return rows[0] as Row;
      } catch (e) {
        await tx.query('rollback').catch(() => {});
        throw e;
      } finally {
        tx.release();
      }
    },
    async standings(mode, user) {
      const top = db.query(`select name, rating, games from ratings r where mode = $1 and games > 0 and ${NOT_BANNED} order by rating desc, games desc, user_id limit $2`, [mode, TOP]);
      if (!user) return { top: (await top).rows, me: null, recent: [] };
      const me = db.query(
        `select name, rating, games, wins, losses, (select count(*)::int + 1 from ratings r where r.mode = m.mode and r.games > 0 and r.rating > m.rating and ${NOT_BANNED}) as rank
         from ratings m where user_id = $1 and mode = $2`, [user, mode]);
      const recent = db.query(
        `select id, case when white_user = $1 then black_name else white_name end as rival,
           case when winner = 'draw' then 'draw' when (winner = 'w') = (white_user = $1) then 'win' else 'loss' end as result,
           ended_by as by, case when white_user = $1 then white_delta else black_delta end as delta, (extract(epoch from created_at) * 1000)::float8 as at
         from games where (white_user = $1 or black_user = $1) and mode = $2 and winner is not null order by created_at desc limit 100`, [user, mode]);
      return { top: (await top).rows, me: (await me).rows[0] ?? null, recent: (await recent).rows };
    },
    async startFrom({ id, name }, chesscomId, rating) {
      const tx = await db.connect();
      try {
        await tx.query('begin');
        const link = await tx.query('insert into chesscom (player_id, user_id) values ($1, $2) on conflict do nothing', [chesscomId, id]);
        const row = link.rowCount && (await tx.query("insert into ratings (user_id, mode, name, rating) values ($1, 'normal', $2, $3) on conflict do nothing", [id, name, rating]));
        await tx.query(row && row.rowCount ? 'commit' : 'rollback');
        return !link.rowCount ? 'taken' : row && row.rowCount ? 'ok' : 'late';
      } catch (e) {
        await tx.query('rollback').catch(() => {});
        throw e;
      } finally {
        tx.release();
      }
    },
    async links(user) {
      const { rows } = await db.query(
        `select case when asker = $1 then target else asker end as id, case when accepted then 'friend' when asker = $1 then 'outgoing' else 'incoming' end as link
         from friends where asker = $1 or target = $1`, [user]);
      return rows as { id: string; link: Link }[];
    },
    async befriend(from, to) {
      const accept = () => db.query('update friends set accepted = true where asker = $1 and target = $2', [to, from]);
      if ((await accept()).rowCount) return;
      // Keduanya meminta bersamaan: yang kalah cepat menerima permintaan yang menang.
      if (!(await db.query('insert into friends (asker, target) values ($1, $2) on conflict do nothing', [from, to])).rowCount) await accept();
    },
    async unfriend(a, b) {
      await db.query('delete from friends where (asker = $1 and target = $2) or (asker = $2 and target = $1)', [a, b]);
    },
    async blocksOf(user) {
      const { rows } = await db.query('select case when owner = $1 then target else owner end as id, owner = $1 as mine from blocks where owner = $1 or target = $1', [user]);
      return rows as { id: string; mine: boolean }[];
    },
    async block(owner, target) {
      await db.query('insert into blocks (owner, target) values ($1, $2) on conflict do nothing', [owner, target]);
    },
    async unblock(owner, target) {
      await db.query('delete from blocks where owner = $1 and target = $2', [owner, target]);
    },
    async report({ reporter, target, reason, game }) {
      await db.query('insert into reports (reporter, target, reason, game_id) values ($1, $2, $3, $4)', [reporter, target, reason, game]);
    },
    async bans(user) {
      const { rows } = await db.query(`select user_id, reason, (extract(epoch from until) * 1000)::float8 as until from bans where ${ACTIVE} and ($1::text is null or user_id = $1)`, [user ?? null]);
      return new Map(rows.map((r) => [r.user_id, { reason: r.reason, until: r.until }]));
    },
    async ban(user, { reason, until }) {
      await db.query('insert into bans (user_id, reason, until) values ($1, $2, to_timestamp($3::float8 / 1000)) on conflict (user_id) do update set reason = excluded.reason, until = excluded.until, created_at = now()', [user, reason, until]);
    },
    async unban(user) {
      await db.query('delete from bans where user_id = $1', [user]);
    },
    async openReports() {
      // shortcut: 500 laporan terbaru; tambah halaman kalau yang menunggu lebih banyak dari itu.
      const { rows } = await db.query(`select target, reporter, reason, g.id, g.mode, (extract(epoch from r.created_at) * 1000)::float8 as at
         from reports r left join games g on g.id = r.game_id and g.winner is not null where not closed order by r.created_at desc limit 500`);
      return rows.map(({ id, mode, ...r }): OpenReport => ({ ...r, game: id && { id, mode } }));
    },
    async closeReports(target) {
      await db.query('update reports set closed = true where target = $1 and not closed', [target]);
    },
    async ratingsOf(users) {
      const { rows } = await db.query('select user_id, mode, rating from ratings where user_id = any($1)', [users]);
      const all = new Map<string, Ratings>();
      for (const r of rows) all.set(r.user_id, { ...all.get(r.user_id), [r.mode]: r.rating });
      return all;
    },
    async rename(user, name) {
      await db.query('update ratings set name = $2 where user_id = $1', [user, name]);
    },
    async forget(user) {
      // Permainan yang belum selesai berhenti dihitung untuk peringkat.
      await db.query('update games set rated = rated and white_delta is not null, white_user = null, white_name = null where white_user = $1', [user]);
      await db.query('update games set rated = rated and white_delta is not null, black_user = null, black_name = null where black_user = $1', [user]);
      await db.query('delete from ratings where user_id = $1', [user]);
      await db.query('delete from chesscom where user_id = $1', [user]);
      await db.query('delete from friends where asker = $1 or target = $1', [user]);
      await db.query('delete from blocks where owner = $1 or target = $1', [user]);
      await db.query('delete from bans where user_id = $1', [user]);
      await db.query('delete from reports where reporter = $1 or target = $1', [user]);
    },
    async overdue(now) {
      const { rows } = await db.query(
        `select id from games where turn_at is not null and winner is null and $1::float8 - turn_at >= (case turn when 'w' then white_ms else black_ms end)
         union select id from games where rated and winner is not null and white_delta is null limit 200`, [now]);
      return rows.map((r) => r.id);
    },
    close: () => db.end(),
  };
}
