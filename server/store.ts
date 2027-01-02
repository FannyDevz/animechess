import pg from 'pg';
import type { Row, Store } from '../supabase/functions/game/logic.ts';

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
)`;
const COLUMNS = 'id, mode, moves, white_hash, black_hash, white_hero, black_hero, white_lineup, black_lineup, variant, resigned, version';

export async function pgStore(connectionString: string): Promise<Store & { close(): Promise<void> }> {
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
    close: () => db.end(),
  };
}
