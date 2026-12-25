-- Susunan karakter tiap bidak per pemain; null di ruangan lama (memakai jurus bawaan).
alter table public.games
  add column white_lineup jsonb,
  add column black_lineup jsonb,
  add column variant text not null default 'free' check (variant in ('basic', 'role', 'free'));
