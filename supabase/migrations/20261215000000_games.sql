create table public.games (
  id uuid primary key default gen_random_uuid(),
  moves text[] not null default '{}',
  white_hash text,
  black_hash text,
  version integer not null default 0,
  created_at timestamptz not null default now()
);

-- Tanpa policy: browser tidak bisa membaca atau menulis tabel ini secara langsung.
-- Semua akses lewat Edge Function "game".
alter table public.games enable row level security;
revoke all on public.games from anon, authenticated;
grant select, insert, update on public.games to service_role;
