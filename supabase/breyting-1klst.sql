-- Syðra-Pally: tipp lokast og verða sýnileg öllum 1 klst áður en lota hefst
-- Keyrðu einu sinni í Supabase: SQL Editor → New query → Run

create or replace function public.match_started(mid text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select s.starts_at - interval '1 hour' <= now()
                   from matches m join sessions s on s.id = m.session_id
                   where m.id = mid), true)
$$;

create or replace function public.match_open(mid text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select s.starts_at - interval '1 hour' > now() and m.player_a is not null and m.player_b is not null
                   from matches m join sessions s on s.id = m.session_id
                   where m.id = mid), false)
$$;

create or replace function public.session_started(sid text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select starts_at - interval '1 hour' <= now() from sessions where id = sid), true)
$$;

create or replace function public.long_locked() returns boolean
language sql stable security definer set search_path = public as $$
  select now() >= (select min(starts_at) - interval '1 hour' from sessions)
$$;
