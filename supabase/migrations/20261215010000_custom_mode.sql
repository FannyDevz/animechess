alter table public.games
  add column mode text not null default 'normal' check (mode in ('normal', 'custom')),
  add column white_hero text,
  add column black_hero text;
