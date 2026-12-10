-- Run this whole file once in Supabase (SQL Editor → New query → paste → Run). Safe to run again.
-- Part 1: "Ultimate Last One" champions (same as ultimate.sql; skipped automatically if you already have it)
create table if not exists public.ultimate (
  voter    text primary key,                -- random id made by each browser
  song_id  text not null,                   -- the song they kept to the end (their latest run)
  year     int  not null,
  name     text default '',
  runs     int  not null default 1,         -- how many times they finished it
  at       timestamptz not null default now()
);
alter table public.ultimate enable row level security;

create or replace function public.cast_ultimate(p_voter text, p_song text, p_year int, p_name text default '')
returns table (song_id text, n bigint, runs bigint)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if p_voter !~ '^[A-Za-z0-9_-]{8,64}$' or length(p_song) > 120 or p_year not between 10000 and 12100 then
    raise exception 'bad result';
  end if;
  insert into ultimate as u (voter, song_id, year, name, runs, at)
  values (p_voter, p_song, p_year, left(coalesce(p_name, ''), 30), 1, now())
  on conflict (voter) do update set song_id = excluded.song_id, year = excluded.year, name = excluded.name, runs = u.runs + 1, at = now();
  return query select u.song_id, count(*), sum(u.runs)::bigint from ultimate u group by u.song_id;
end $$;

create or replace function public.ultimate_counts()
returns table (song_id text, n bigint, runs bigint)
language sql stable security definer set search_path = public as $$
  select u.song_id, count(*), sum(u.runs)::bigint from ultimate u group by u.song_id;
$$;

revoke all on public.ultimate from anon, authenticated;
grant execute on function public.cast_ultimate(text, text, int, text), public.ultimate_counts() to anon;

-- Part 2: "Who you match with"
-- Compares your "Save one song" picks with every other player's and returns the 5 players who saved
-- the same song in the most years. Only names and song ids come back, never other players' ids.
create or replace function public.ultimate_matches(p_voter text)
returns table(name text, same int, common int, songs text[], champ text)
language sql security definer set search_path = public stable as $$
  select (array_agg(o.name order by o.at desc))[1] as name,
         (count(*) filter (where o.song_id = m.song_id))::int as same,
         count(*)::int as common,
         array_agg(o.song_id order by o.year) filter (where o.song_id = m.song_id) as songs,
         (select u.song_id from ultimate u where u.voter = o.voter) as champ
  from votes m
  join votes o on o.year = m.year and o.voter <> m.voter
  where m.voter = p_voter
  group by o.voter
  having count(*) filter (where o.song_id = m.song_id) > 0
  order by same desc, common asc
  limit 5;
$$;
revoke all on function public.ultimate_matches(text) from public, anon, authenticated;
grant execute on function public.ultimate_matches(text) to anon;

-- Part 3: a name typed at the end of Ultimate Last One is added to that player's earlier picks too
create or replace function public.set_name(p_voter text, p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_voter !~ '^[A-Za-z0-9_-]{8,64}$' then raise exception 'bad player id'; end if;
  update votes set name = left(coalesce(p_name, ''), 30) where voter = p_voter;
  update ultimate set name = left(coalesce(p_name, ''), 30) where voter = p_voter;
end $$;
revoke all on function public.set_name(text, text) from public, anon, authenticated;
grant execute on function public.set_name(text, text) to anon;
