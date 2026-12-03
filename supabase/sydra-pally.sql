-- =====================================================================
--  Syðra-Pally – tippleikur fyrir HM í pílu 2026/27
--  Keyrðu þessa skrá EINU SINNI í Supabase: SQL Editor → New query → Run
-- =====================================================================

-- ---------- Töflur ----------------------------------------------------

-- Þátttakendur (búnir til sjálfkrafa við nýskráningu)
create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  nick       text not null check (char_length(nick) between 1 and 30),
  created_at timestamptz not null default now()
);

-- Umsjónarmenn (þú). Sjá neðst í skránni hvernig þú bætir þér við.
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- Lotur (36 talsins). Fjöldi 180 og tölfræðimoli skráð eftir á.
create table public.sessions (
  id         text primary key,
  starts_at  timestamptz not null,
  total_180  int check (total_180 >= 0),
  note       text
);

-- Leikir. Leikmenn í 2. umferð og síðar eru settir inn þegar ljóst er hverjir mætast.
-- round: 1–4 = umferðir, 5 = 8 manna úrslit, 6 = undanúrslit, 7 = úrslitaleikur
-- winner: 'a' eða 'b'.  score: frá sjónarhóli sigurvegarans, t.d. '3-1'
create table public.matches (
  id         text primary key,
  session_id text not null references public.sessions(id),
  slot       int  not null,
  round      int  not null check (round between 1 and 7),
  player_a   text,
  player_b   text,
  seed_a     int,
  seed_b     int,
  winner     text check (winner in ('a','b')),
  score      text check (score ~ '^[3-7]-[0-6]$')
);

-- Lokaúrslit mótsins (ein röð)
create table public.tournament_result (
  id          int primary key default 1 check (id = 1),
  champion    text,
  runner_up   text,
  total_180   int,
  nine_darter boolean,
  long_note   text
);

-- Tipp: sigurvegari + úrslit í settum
create table public.tips_match (
  user_id  uuid not null references auth.users(id) on delete cascade default auth.uid(),
  match_id text not null references public.matches(id),
  pick     text not null check (pick in ('a','b')),
  score    text check (score ~ '^[3-7]-[0-6]$'),
  primary key (user_id, match_id)
);

-- Tipp: fjöldi 180 í lotu
create table public.tips_180 (
  user_id    uuid not null references auth.users(id) on delete cascade default auth.uid(),
  session_id text not null references public.sessions(id),
  guess      int  not null check (guess between 0 and 500),
  primary key (user_id, session_id)
);

-- Langtímaspá
create table public.tips_long (
  user_id     uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  champion    text,
  runner_up   text,
  total_180   int check (total_180 between 0 and 5000),
  nine_darter boolean
);

-- ---------- Hjálparföll -----------------------------------------------

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid())
$$;

-- Lokast tippið? (1 klst fyrir lotu – þá verða tipp annarra sýnileg)
create or replace function public.match_started(mid text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select s.starts_at - interval '1 hour' <= now()
                   from matches m join sessions s on s.id = m.session_id
                   where m.id = mid), true)
$$;

-- Er hægt að tippa á leikinn? (leikmenn komnir og lota ekki hafin)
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

-- Langtímaspá lokast 1 klst fyrir fyrstu lotu
create or replace function public.long_locked() returns boolean
language sql stable security definer set search_path = public as $$
  select now() >= (select min(starts_at) - interval '1 hour' from sessions)
$$;

-- Prófíll búinn til sjálfkrafa við nýskráningu (nafnið kemur úr skráningarforminu)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nick)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data->>'nick'), ''), 'Þátttakandi'), 30));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Aðgangsreglur (Row Level Security) ------------------------

alter table public.profiles          enable row level security;
alter table public.admins            enable row level security;  -- engar reglur = enginn aðgangur utan frá
alter table public.sessions          enable row level security;
alter table public.matches           enable row level security;
alter table public.tournament_result enable row level security;
alter table public.tips_match        enable row level security;
alter table public.tips_180          enable row level security;
alter table public.tips_long         enable row level security;

-- Allir mega lesa nöfn, dagskrá og úrslit
create policy "lesa nöfn"      on public.profiles          for select using (true);
create policy "lesa lotur"     on public.sessions          for select using (true);
create policy "lesa leiki"     on public.matches           for select using (true);
create policy "lesa lokaúrslit" on public.tournament_result for select using (true);

-- Hver breytir eigin nafni
create policy "breyta eigin nafni" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- Bara umsjónarmaður skráir leiki og úrslit
create policy "admin lotur"      on public.sessions          for update using (is_admin()) with check (is_admin());
create policy "admin leikir"     on public.matches           for update using (is_admin()) with check (is_admin());
create policy "admin lokaúrslit" on public.tournament_result for update using (is_admin()) with check (is_admin());

-- Tipp á leiki: sérð þín eigin alltaf, annarra eftir að lotan hefst.
-- Aðeins hægt að tippa/breyta á meðan lotan er ekki hafin.
create policy "lesa leikjatipp" on public.tips_match for select
  using (user_id = auth.uid() or match_started(match_id));
create policy "nýtt leikjatipp" on public.tips_match for insert
  with check (user_id = auth.uid() and match_open(match_id));
create policy "breyta leikjatippi" on public.tips_match for update
  using (user_id = auth.uid() and match_open(match_id))
  with check (user_id = auth.uid() and match_open(match_id));
create policy "eyða leikjatippi" on public.tips_match for delete
  using (user_id = auth.uid() and match_open(match_id));

-- Tipp á 180 í lotu: sömu reglur
create policy "lesa 180 tipp" on public.tips_180 for select
  using (user_id = auth.uid() or session_started(session_id));
create policy "nýtt 180 tipp" on public.tips_180 for insert
  with check (user_id = auth.uid() and not session_started(session_id));
create policy "breyta 180 tippi" on public.tips_180 for update
  using (user_id = auth.uid() and not session_started(session_id))
  with check (user_id = auth.uid() and not session_started(session_id));
create policy "eyða 180 tippi" on public.tips_180 for delete
  using (user_id = auth.uid() and not session_started(session_id));

-- Langtímaspá: lokast við fyrsta kast 11. des.
create policy "lesa langtímaspá" on public.tips_long for select
  using (user_id = auth.uid() or long_locked());
create policy "ný langtímaspá" on public.tips_long for insert
  with check (user_id = auth.uid() and not long_locked());
create policy "breyta langtímaspá" on public.tips_long for update
  using (user_id = auth.uid() and not long_locked())
  with check (user_id = auth.uid() and not long_locked());

-- ---------- Stigatafla ------------------------------------------------
-- Réttur sigurvegari 1 · rétt sett +2 · 180 í lotu: næstur 3, næsti 1
-- Langtíma: meistari 10 · hinn úrslitaleikmaðurinn 5 · næst heildar-180 5 · níu pílu já/nei 3
-- (Sýnin les öll tipp til að reikna stig en skilar aðeins stigum, ekki tippum.)

create or replace view public.leaderboard as
with m as (
  select t.user_id,
         count(*) filter (where t.pick = r.winner)                     as hits,
         count(*) filter (where t.pick = r.winner and t.score = r.score) as exact
  from tips_match t join matches r on r.id = t.match_id
  where r.winner is not null
  group by t.user_id
), g as (
  select t.user_id,
         dense_rank() over (partition by t.session_id order by abs(t.guess - s.total_180)) as rk
  from tips_180 t join sessions s on s.id = t.session_id
  where s.total_180 is not null
), c as (
  select user_id, sum(case rk when 1 then 3 when 2 then 1 else 0 end) as pts
  from g group by user_id
), lg as (
  select t.user_id, dense_rank() over (order by abs(t.total_180 - tr.total_180)) as rk
  from tips_long t cross join tournament_result tr
  where tr.total_180 is not null and t.total_180 is not null
), l as (
  select t.user_id,
         (case when tr.champion  is not null and t.champion  = tr.champion  then 10 else 0 end)
       + (case when tr.runner_up is not null and t.runner_up = tr.runner_up then 5  else 0 end)
       + (case when tr.nine_darter is not null and t.nine_darter = tr.nine_darter then 3 else 0 end)
       + (case when lg.rk = 1 then 5 else 0 end) as pts
  from tips_long t cross join tournament_result tr
  left join lg on lg.user_id = t.user_id
)
select p.id as user_id,
       p.nick,
       coalesce(m.hits,0)                          as hits,
       coalesce(m.exact,0)                         as exact,
       coalesce(m.hits,0) + 2*coalesce(m.exact,0) as match_pts,
       coalesce(c.pts,0)                           as pts_180,
       coalesce(l.pts,0)                           as long_pts,
       coalesce(m.hits,0) + 2*coalesce(m.exact,0) + coalesce(c.pts,0) + coalesce(l.pts,0) as total
from profiles p
left join m on m.user_id = p.id
left join c on c.user_id = p.id
left join l on l.user_id = p.id;

-- ---------- Heimildir fyrir vefsíðuna ---------------------------------

grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.sessions, public.matches, public.tournament_result, public.leaderboard to anon, authenticated;
grant update (nick) on public.profiles to authenticated;
grant update on public.sessions, public.matches, public.tournament_result to authenticated;
grant select, insert, update, delete on public.tips_match, public.tips_180 to authenticated;
grant select, insert, update on public.tips_long to authenticated;

-- ---------- Dagskrá (frá PDC) -----------------------------------------
-- Tímar eru GMT = íslenskur tími

insert into public.sessions (id, starts_at) values
  ('s01','2026-12-11 19:00:00+00'),
  ('s02','2026-12-12 12:30:00+00'),
  ('s03','2026-12-12 19:00:00+00'),
  ('s04','2026-12-13 12:30:00+00'),
  ('s05','2026-12-13 19:00:00+00'),
  ('s06','2026-12-14 19:00:00+00'),
  ('s07','2026-12-15 12:30:00+00'),
  ('s08','2026-12-15 19:00:00+00'),
  ('s09','2026-12-16 12:30:00+00'),
  ('s10','2026-12-16 19:00:00+00'),
  ('s11','2026-12-17 12:30:00+00'),
  ('s12','2026-12-17 19:00:00+00'),
  ('s13','2026-12-18 12:30:00+00'),
  ('s14','2026-12-18 19:00:00+00'),
  ('s15','2026-12-19 12:30:00+00'),
  ('s16','2026-12-19 19:00:00+00'),
  ('s17','2026-12-20 12:30:00+00'),
  ('s18','2026-12-20 19:00:00+00'),
  ('s19','2026-12-21 12:30:00+00'),
  ('s20','2026-12-21 19:00:00+00'),
  ('s21','2026-12-22 12:30:00+00'),
  ('s22','2026-12-22 19:00:00+00'),
  ('s23','2026-12-23 12:30:00+00'),
  ('s24','2026-12-23 19:00:00+00'),
  ('s25','2026-12-27 12:30:00+00'),
  ('s26','2026-12-27 19:00:00+00'),
  ('s27','2026-12-28 12:30:00+00'),
  ('s28','2026-12-28 19:00:00+00'),
  ('s29','2026-12-29 12:30:00+00'),
  ('s30','2026-12-29 19:00:00+00'),
  ('s31','2026-12-30 12:30:00+00'),
  ('s32','2026-12-30 19:00:00+00'),
  ('s33','2027-01-01 12:30:00+00'),
  ('s34','2027-01-01 19:00:00+00'),
  ('s35','2027-01-02 19:30:00+00'),
  ('s36','2027-01-03 20:00:00+00');

insert into public.matches (id, session_id, slot, round, player_a, player_b, seed_a, seed_b) values
  ('s01m0','s01',0,1,'Joe Cullen','Tommy Morris',32,null),
  ('s01m1','s01',1,1,'Max Hopp','Greg Ritchie',null,null),
  ('s01m2','s01',2,1,'Luke Littler','Christian Kist',1,null),
  ('s01m3','s01',3,1,'Jeffrey de Graaf','David Fidler',null,null),
  ('s02m0','s02',0,1,'Scott Williams','Jeffrey de Zwaan',null,null),
  ('s02m1','s02',1,1,'Cameron Menzies','Jack Drayton',25,null),
  ('s02m2','s02',2,1,'Callan Rydz','Kaya Baysal',null,null),
  ('s02m3','s02',3,1,'Wessel Nijman','Jamai van den Herik',11,null),
  ('s03m0','s03',0,1,'Maik Kuivenhoven','Adam Sevada',null,null),
  ('s03m1','s03',1,1,'Niels Zonneveld','Gary Mawson',26,null),
  ('s03m2','s03',2,1,'James Wade','Beau Greaves',8,null),
  ('s03m3','s03',3,1,'Gabriel Clemens','Mal Cuming',null,null),
  ('s04m0','s04',0,1,'Ian White','Kam Weng Cheng',null,null),
  ('s04m1','s04',1,1,'Connor Scutt','Carl Wilson',null,null),
  ('s04m2','s04',2,1,'Andrew Gilding','Lok Yin Lee',28,null),
  ('s04m3','s04',3,1,'Chris Dobey','Cor Dekker',16,null),
  ('s05m0','s05',0,1,'Madars Razma','Paolo Nebrida',null,null),
  ('s05m1','s05',1,1,'Lukas Wenig','Vicky Pruim',null,null),
  ('s05m2','s05',2,1,'Gian van Veen','Fred Krueger',2,null),
  ('s05m3','s05',3,1,'Gary Anderson','Jurjen van der Velde',18,null),
  ('s06m0','s06',0,1,'Kim Huybrechts','Haruki Muramatsu',null,null),
  ('s06m1','s06',1,1,'Rob Cross','Derek Coulson',24,null),
  ('s06m2','s06',2,1,'Ross Smith','Rusty-Jake Rodriguez',7,null),
  ('s06m3','s06',3,1,'Michael Smith','Brody Klinge',null,null),
  ('s07m0','s07',0,1,'Justin Hood','Daniel Larsson',null,null),
  ('s07m1','s07',1,1,'Daryl Gurney','Andras Borbely',31,null),
  ('s07m2','s07',2,1,'Alan Soutar','Alexander Merkx',null,null),
  ('s07m3','s07',3,1,'Ryan Searle','Tom Sykes',14,null),
  ('s08m0','s08',0,1,'Cristo Reyes','Archie Self',null,null),
  ('s08m1','s08',1,1,'James Hurrell','Charlie Manby',null,null),
  ('s08m2','s08',2,1,'Jonny Clayton','Joe Hunt',5,null),
  ('s08m3','s08',3,1,'Damon Heta','Anton Ostlund',22,null),
  ('s09m0','s09',0,1,'Sebastian Bialecki','Christian Perez',null,null),
  ('s09m1','s09',1,1,'Rob Owen','David Cameron',null,null),
  ('s09m2','s09',2,1,'Kevin Doets','Dawid Herberg',17,null),
  ('s09m3','s09',3,1,'Josh Rock','Adam Gawlas',13,null),
  ('s10m0','s10',0,1,'Karel Sedlacek','David Munyua',null,null),
  ('s10m1','s10',1,1,'Raymond van Barneveld','Gemma Hayter',null,null),
  ('s10m2','s10',2,1,'Luke Humphries','Owen Bates',4,null),
  ('s10m3','s10',3,1,'Niko Springer','Tom Bissell',30,null),
  ('s11m0','s11',0,1,'Mensur Suljovic','Stef Kosters',null,null),
  ('s11m1','s11',1,1,'Ritchie Edhouse','Darius Labanauskas',null,null),
  ('s11m2','s11',2,1,'Dirk van Duijvenbode','Rudie van Staden',23,null),
  ('s11m3','s11',3,1,'Stephen Bunting','Motomu Sakai',10,null),
  ('s12m0','s12',0,1,'Bradley Brooks','Paul Krohne',null,null),
  ('s12m1','s12',1,1,'Jermaine Wattimena','Jesus Salate',20,null),
  ('s12m2','s12',2,1,'Gerwyn Price','Raymond Smith',3,null),
  ('s12m3','s12',3,1,'Ricky Evans','Darryl Pilgrim',null,null),
  ('s13m0','s13',0,1,'Brendan Dolan','Ryuta Arihara',null,null),
  ('s13m1','s13',1,1,'Ryan Joyce','Leon Weber',27,null),
  ('s13m2','s13',2,1,'Peter Wright','Henry Coates',null,null),
  ('s13m3','s13',3,1,'Martin Schindler','Mario Vandenbogaerde',12,null),
  ('s14m0','s14',0,1,'Mickey Mansell','Cam Crabtree',null,null),
  ('s14m1','s14',1,1,'Keane Barry','Fallon Sherrock',null,null),
  ('s14m2','s14',2,1,'Michael van Gerwen','Jose Marques',6,null),
  ('s14m3','s14',3,1,'William O''Connor','Lihao Wen',29,null),
  ('s15m0','s15',0,1,'Richard Veenstra','Man Lok Leung',null,null),
  ('s15m1','s15',1,1,'Dave Chisnall','Lisa Ashton',null,null),
  ('s15m2','s15',2,1,'Krzysztof Ratajski','Jim Long',21,null),
  ('s15m3','s15',3,1,'Danny Noppert','Brayden Hall',15,null),
  ('s16m0','s16',0,1,'Mike De Decker','Nitin Kumar',null,null),
  ('s16m1','s16',1,1,'Ricardo Pietreczko','Daniel Klose',null,null),
  ('s16m2','s16',2,1,'Nathan Aspinall','Jimmy van Schie',9,null),
  ('s16m3','s16',3,1,'Luke Woodhouse','Ben Robb',19,null),
  ('s17m0','s17',0,2,null,null,null,null),
  ('s17m1','s17',1,2,null,null,null,null),
  ('s17m2','s17',2,2,null,null,null,null),
  ('s17m3','s17',3,2,null,null,null,null),
  ('s18m0','s18',0,2,null,null,null,null),
  ('s18m1','s18',1,2,null,null,null,null),
  ('s18m2','s18',2,2,null,null,null,null),
  ('s18m3','s18',3,2,null,null,null,null),
  ('s19m0','s19',0,2,null,null,null,null),
  ('s19m1','s19',1,2,null,null,null,null),
  ('s19m2','s19',2,2,null,null,null,null),
  ('s19m3','s19',3,2,null,null,null,null),
  ('s20m0','s20',0,2,null,null,null,null),
  ('s20m1','s20',1,2,null,null,null,null),
  ('s20m2','s20',2,2,null,null,null,null),
  ('s20m3','s20',3,2,null,null,null,null),
  ('s21m0','s21',0,2,null,null,null,null),
  ('s21m1','s21',1,2,null,null,null,null),
  ('s21m2','s21',2,2,null,null,null,null),
  ('s21m3','s21',3,2,null,null,null,null),
  ('s22m0','s22',0,2,null,null,null,null),
  ('s22m1','s22',1,2,null,null,null,null),
  ('s22m2','s22',2,2,null,null,null,null),
  ('s22m3','s22',3,2,null,null,null,null),
  ('s23m0','s23',0,2,null,null,null,null),
  ('s23m1','s23',1,2,null,null,null,null),
  ('s23m2','s23',2,2,null,null,null,null),
  ('s23m3','s23',3,2,null,null,null,null),
  ('s24m0','s24',0,2,null,null,null,null),
  ('s24m1','s24',1,2,null,null,null,null),
  ('s24m2','s24',2,2,null,null,null,null),
  ('s24m3','s24',3,2,null,null,null,null),
  ('s25m0','s25',0,3,null,null,null,null),
  ('s25m1','s25',1,3,null,null,null,null),
  ('s25m2','s25',2,3,null,null,null,null),
  ('s26m0','s26',0,3,null,null,null,null),
  ('s26m1','s26',1,3,null,null,null,null),
  ('s26m2','s26',2,3,null,null,null,null),
  ('s27m0','s27',0,3,null,null,null,null),
  ('s27m1','s27',1,3,null,null,null,null),
  ('s27m2','s27',2,3,null,null,null,null),
  ('s28m0','s28',0,3,null,null,null,null),
  ('s28m1','s28',1,3,null,null,null,null),
  ('s28m2','s28',2,3,null,null,null,null),
  ('s29m0','s29',0,3,null,null,null,null),
  ('s29m1','s29',1,3,null,null,null,null),
  ('s29m2','s29',2,3,null,null,null,null),
  ('s30m0','s30',0,3,null,null,null,null),
  ('s30m1','s30',1,4,null,null,null,null),
  ('s30m2','s30',2,4,null,null,null,null),
  ('s31m0','s31',0,4,null,null,null,null),
  ('s31m1','s31',1,4,null,null,null,null),
  ('s31m2','s31',2,4,null,null,null,null),
  ('s32m0','s32',0,4,null,null,null,null),
  ('s32m1','s32',1,4,null,null,null,null),
  ('s32m2','s32',2,4,null,null,null,null),
  ('s33m0','s33',0,5,null,null,null,null),
  ('s33m1','s33',1,5,null,null,null,null),
  ('s34m0','s34',0,5,null,null,null,null),
  ('s34m1','s34',1,5,null,null,null,null),
  ('s35m0','s35',0,6,null,null,null,null),
  ('s35m1','s35',1,6,null,null,null,null),
  ('s36m0','s36',0,7,null,null,null,null);

insert into public.tournament_result (id) values (1);

-- =====================================================================
--  SÍÐASTA SKREF – gera þig að umsjónarmanni
--  1) Búðu þér til aðgang (á síðunni þegar hún er komin upp, eða í
--     Supabase: Authentication → Users → Add user).
--  2) Settu netfangið þitt inn hér að neðan, taktu "--" framan af og keyrðu
--     bara þessa einu línu:
--
-- insert into public.admins (user_id) select id from auth.users where email = 'thitt@netfang.is';
-- =====================================================================
