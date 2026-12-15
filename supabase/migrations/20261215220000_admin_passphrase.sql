-- Copyright (c) 2026 David T Phung (NLT143 RESEARCH). All rights reserved.
-- Second factor for the admin dashboard: besides signing in with an email listed in public.admins,
-- an admin must enter their own passphrase. Only a bcrypt hash of each passphrase is stored, in a
-- table no client can read. A correct passphrase unlocks the dashboard for 8 hours; five wrong tries
-- lock the account out for 15 minutes. Admin emails and passphrase hashes are managed in the
-- database (SQL editor), never in this repository.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.admin_secrets (
  email text primary key,
  pass_hash text not null,
  updated_at timestamptz not null default now()
);
alter table public.admin_secrets enable row level security;

create table if not exists public.admin_sessions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  until timestamptz not null
);
alter table public.admin_sessions enable row level security;

create table if not exists public.admin_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  at timestamptz not null default now(),
  ok boolean not null
);
create index if not exists admin_attempts_user_idx on public.admin_attempts (user_id, at);
alter table public.admin_attempts enable row level security;
-- No policies on these three tables: only the functions below (security definer) touch them.

create or replace function public.admin_email_ok() returns boolean
  language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.admins a where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- Dashboard reads need the listed email AND an unlocked session.
create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path = public
as $$
  select public.admin_email_ok()
     and exists (select 1 from public.admin_sessions s where s.user_id = auth.uid() and s.until > now());
$$;

create or replace function public.admin_status() returns jsonb
  language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'admin', public.admin_email_ok(),
    'unlocked', public.is_admin(),
    'hasPassphrase', exists (select 1 from public.admin_secrets x where x.email = lower(coalesce(auth.jwt() ->> 'email', '')))
  );
$$;

create or replace function public.admin_unlock(passphrase text) returns boolean
  language plpgsql volatile security definer set search_path = public, extensions
as $$
declare
  e text := lower(coalesce(auth.jwt() ->> 'email', ''));
  h text;
  fails int;
begin
  if auth.uid() is null or not public.admin_email_ok() then
    return false;
  end if;
  select count(*) into fails from public.admin_attempts
    where user_id = auth.uid() and not ok and at > now() - interval '15 minutes';
  if fails >= 5 then
    raise exception 'Too many wrong passphrases. Try again in 15 minutes.';
  end if;
  select pass_hash into h from public.admin_secrets where email = e;
  if h is null or passphrase is null or extensions.crypt(passphrase, h) <> h then
    insert into public.admin_attempts (user_id, ok) values (auth.uid(), false);
    return false;
  end if;
  insert into public.admin_attempts (user_id, ok) values (auth.uid(), true);
  insert into public.admin_sessions (user_id, until) values (auth.uid(), now() + interval '8 hours')
    on conflict (user_id) do update set until = excluded.until;
  return true;
end;
$$;

create or replace function public.admin_lock() returns void
  language sql volatile security definer set search_path = public
as $$
  delete from public.admin_sessions where user_id = auth.uid();
$$;

revoke all on function public.admin_email_ok() from public;
revoke all on function public.admin_status() from public;
revoke all on function public.admin_unlock(text) from public;
revoke all on function public.admin_lock() from public;
grant execute on function public.admin_email_ok() to authenticated;
grant execute on function public.admin_status() to authenticated;
grant execute on function public.admin_unlock(text) to authenticated;
grant execute on function public.admin_lock() to authenticated;

-- Set or change an admin's passphrase (SQL editor, not committed). Store only a bcrypt hash:
--   insert into public.admin_secrets (email, pass_hash)
--   values (lower('admin@example.com'), extensions.crypt('the passphrase', extensions.gen_salt('bf', 12)))
--   on conflict (email) do update set pass_hash = excluded.pass_hash, updated_at = now();
