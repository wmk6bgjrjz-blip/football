-- Shared leaderboard for the arcade site.
-- Run this once in Supabase: SQL Editor → New query → paste → Run.
-- New games need no changes here: any game id made of a-z, 0-9 and - works.

create table if not exists public.scores (
  id          bigint generated always as identity primary key,
  game        text        not null check (game ~ '^[a-z0-9-]{1,32}$'),
  name        text        not null check (char_length(name) between 1 and 16
                                          and name = btrim(name)
                                          and name !~ '[<>[:cntrl:]]'),
  score       integer     not null check (score between 0 and 999999),
  created_at  timestamptz not null default now()
);

create index if not exists scores_game_idx on public.scores (game);

-- Row Level Security: visitors may read scores and add new ones,
-- but nobody can edit or delete scores from the website.
alter table public.scores enable row level security;

drop policy if exists "Anyone can read scores" on public.scores;
create policy "Anyone can read scores"
  on public.scores for select
  to anon, authenticated
  using (true);

drop policy if exists "Anyone can add a score" on public.scores;
create policy "Anyone can add a score"
  on public.scores for insert
  to anon, authenticated
  with check (true);

-- One row per player per game with their best score.
-- best_low is for games where lower wins (Quick Draw), best_high for the rest.
create or replace view public.leaderboard
  with (security_invoker = true) as
select
  game,
  min(name)  as name,
  min(score) as best_low,
  max(score) as best_high,
  count(*)   as plays
from public.scores
group by game, lower(name);

grant select, insert on public.scores to anon, authenticated;
grant select on public.leaderboard to anon, authenticated;
