create table public.games (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pgn text not null check (length(pgn) <= 200000),
  source_url text,
  white text not null,
  black text not null,
  result text not null,
  played_at date,
  analysis jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, source_url)
);

create table public.move_comments (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  fen_before text not null,
  move_uci text not null,
  comment text not null,
  model text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, fen_before, move_uci)
);

alter table public.games enable row level security;
alter table public.move_comments enable row level security;

revoke all on public.games, public.move_comments from anon, authenticated;
grant select, insert, update, delete on public.games, public.move_comments to authenticated;

create policy "own games" on public.games for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own comments" on public.move_comments for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
