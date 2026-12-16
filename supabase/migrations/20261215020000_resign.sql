-- Pemain yang menyerah (w atau b); null selama permainan berjalan.
alter table public.games
  add column resigned text check (resigned in ('w', 'b'));
