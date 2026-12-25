-- Satu baris yang ditulis ulang tiap hari supaya proyek gratis Supabase tidak dijeda karena sepi.
create table public.keepalive (
  id boolean primary key default true check (id),
  pinged_at timestamptz not null default now()
);
alter table public.keepalive enable row level security;

-- Boleh dipanggil siapa saja dengan kunci publik: hanya memperbarui waktu pada satu baris itu.
create function public.keepalive() returns timestamptz
language sql security definer set search_path = ''
as $$
  insert into public.keepalive (id, pinged_at) values (true, now())
  on conflict (id) do update set pinged_at = excluded.pinged_at
  returning pinged_at;
$$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon;
