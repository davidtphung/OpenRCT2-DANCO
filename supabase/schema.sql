-- Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
--
-- Powered Land Tycoon: Supabase schema for profiles, cloud saves and the leaderboard.
-- Run once in the Supabase SQL editor (or `supabase db push`). Safe to re-run.
--
-- Security model: every table has Row Level Security enabled. A player can only read and
-- write their own profile and saves. The leaderboard is readable by everyone (including
-- signed-out visitors) but a player can only insert rows for themselves, only for Fixed
-- Scenario runs, and can never update or delete a row.
--
-- NOT YET APPLIED TO A LIVE PROJECT from this repository: review before first use.

-- ---------------------------------------------------------------------------
-- profiles: one row per player (mirrors src/platform/profile.ts PlayerProfile)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  email        text not null default '',
  display_name text not null default '' check (char_length(display_name) <= 80),
  company_name text not null default '' check (char_length(company_name) <= 80),
  created_at   timestamptz not null default now(),
  last_save_id text,
  settings     jsonb not null default '{}'::jsonb,
  stats        jsonb not null default '{}'::jsonb,
  updated_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "profiles: insert own" on public.profiles;
create policy "profiles: insert own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- saves: one row per (player, save id). The envelope from src/platform/saves/schema.ts
-- is split into two jsonb columns so listing saves never downloads game states:
--   summary = the envelope without `state` (plus sizeBytes)
--   state   = the simulation state
-- rev and updated_at are copies of the envelope fields, kept as real columns for
-- inspection and indexing; the client treats the values inside `summary` as canonical.
-- ---------------------------------------------------------------------------
create table if not exists public.saves (
  user_id    uuid not null references auth.users (id) on delete cascade,
  id         text not null check (char_length(id) between 1 and 200),
  rev        integer not null check (rev >= 1),
  updated_at timestamptz not null,
  summary    jsonb not null,
  state      jsonb,
  primary key (user_id, id)
);

create index if not exists saves_user_updated_idx on public.saves (user_id, updated_at desc);

alter table public.saves enable row level security;

drop policy if exists "saves: read own" on public.saves;
create policy "saves: read own" on public.saves
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "saves: insert own" on public.saves;
create policy "saves: insert own" on public.saves
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "saves: update own" on public.saves;
create policy "saves: update own" on public.saves
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "saves: delete own" on public.saves;
create policy "saves: delete own" on public.saves
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- leaderboard: Fixed Scenario runs only. World-readable, insert-own-only, immutable.
-- Scores are reported by the client and are not verified by the server.
-- ---------------------------------------------------------------------------
create table if not exists public.leaderboard (
  id             text primary key check (char_length(id) between 1 and 100),
  scenario_id    text not null check (char_length(scenario_id) between 1 and 100),
  seed           text not null check (char_length(seed) between 1 and 200),
  mode           text not null default 'fixed' check (mode = 'fixed'),
  user_id        uuid not null references auth.users (id) on delete cascade,
  display_name   text not null check (char_length(display_name) between 1 and 40),
  vp             double precision not null,
  net_worth      double precision not null,
  days           double precision not null check (days >= 0),
  footprint_peak double precision not null check (footprint_peak >= 0),
  submitted_at   timestamptz not null default now()
);

create index if not exists leaderboard_rank_idx
  on public.leaderboard (scenario_id, vp desc, net_worth desc, days asc);

alter table public.leaderboard enable row level security;

drop policy if exists "leaderboard: read all" on public.leaderboard;
create policy "leaderboard: read all" on public.leaderboard
  for select to anon, authenticated
  using (true);

drop policy if exists "leaderboard: insert own fixed runs" on public.leaderboard;
create policy "leaderboard: insert own fixed runs" on public.leaderboard
  for insert to authenticated
  with check ((select auth.uid()) = user_id and mode = 'fixed');

-- No update or delete policies on leaderboard: with RLS enabled that means nobody but the
-- service role can change or remove a submitted run.

-- ---------------------------------------------------------------------------
-- Table privileges. RLS decides which ROWS a role may touch; these grants decide which
-- STATEMENTS it may run at all. Stated explicitly so the schema does not depend on the
-- project's default privileges.
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.saves, public.leaderboard from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.saves to authenticated;
grant select on public.leaderboard to anon, authenticated;
grant insert on public.leaderboard to authenticated;
