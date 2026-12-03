-- Syðra-Pally: hver dagur opnar fyrir tipp 24 klst fyrir fyrstu lotu dagsins
-- (föstudagurinn 11. des. og langtímaspáin eru opin strax).
-- Tipp lokast og birtast öllum 1 klst fyrir hverja lotu, eins og áður.

alter table public.sessions add column if not exists opens_at timestamptz;

update public.sessions s
set opens_at = (select min(s2.starts_at) from public.sessions s2
                where (s2.starts_at at time zone 'UTC')::date = (s.starts_at at time zone 'UTC')::date)
               - interval '24 hours';

-- Föstudagurinn 11. des. opinn strax
update public.sessions set opens_at = '2026-12-01 00:00+00'
where (starts_at at time zone 'UTC')::date = date '2026-12-11';

-- Er opið fyrir tipp á leikinn? (dagurinn opnaður, leikmenn komnir, ekki innan við 1 klst í lotu)
create or replace function public.match_open(mid text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(s.opens_at, '-infinity') <= now()
                      and s.starts_at - interval '1 hour' > now()
                      and m.player_a is not null and m.player_b is not null
                   from matches m join sessions s on s.id = m.session_id
                   where m.id = mid), false)
$$;

create or replace function public.session_open(sid text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(opens_at, '-infinity') <= now()
                      and starts_at - interval '1 hour' > now()
                   from sessions where id = sid), false)
$$;

drop policy if exists "nýtt 180 tipp"    on public.tips_180;
drop policy if exists "breyta 180 tippi" on public.tips_180;
drop policy if exists "eyða 180 tippi"   on public.tips_180;
create policy "nýtt 180 tipp" on public.tips_180 for insert
  with check (user_id = auth.uid() and session_open(session_id));
create policy "breyta 180 tippi" on public.tips_180 for update
  using (user_id = auth.uid() and session_open(session_id))
  with check (user_id = auth.uid() and session_open(session_id));
create policy "eyða 180 tippi" on public.tips_180 for delete
  using (user_id = auth.uid() and session_open(session_id));
