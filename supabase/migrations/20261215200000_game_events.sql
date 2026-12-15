-- Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
-- Anonymous gameplay events for the private metrics dashboard (#admin). Players may add their own
-- events; nobody can read them except accounts listed in public.admins (managed in the database, not
-- in this repository). Events carry no names or emails: only the auth user id, a session id, the event
-- name and small numeric/string properties.

create table if not exists public.game_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id text not null check (char_length(session_id) <= 40),
  event text not null check (char_length(event) <= 40),
  props jsonb not null default '{}'::jsonb check (pg_column_size(props) <= 4000),
  app_version text check (char_length(app_version) <= 40)
);
create index if not exists game_events_created_idx on public.game_events (created_at);
create index if not exists game_events_event_idx on public.game_events (event, created_at);

alter table public.game_events enable row level security;

drop policy if exists "events: insert own" on public.game_events;
create policy "events: insert own" on public.game_events
  for insert to authenticated
  with check (user_id = auth.uid());

-- Admins: emails allowed to read the dashboard. No policies, so no client can read or change it.
create table if not exists public.admins (
  email text primary key
);
alter table public.admins enable row level security;

create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.admins a where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "events: admins read" on public.game_events;
create policy "events: admins read" on public.game_events
  for select to authenticated
  using (public.is_admin());

-- Add an admin (run in the SQL editor, not committed):
--   insert into public.admins (email) values ('you@example.com') on conflict do nothing;
