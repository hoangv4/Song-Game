-- Run this once in Supabase: SQL Editor -> New query -> paste everything -> Run.
-- It makes two tables (votes and ranks) and the four functions the game calls.
-- The tables are locked (row level security with no policies): players can only go through the functions,
-- so nobody can read names, delete votes or change other people's picks from the browser.

create table if not exists public.votes (
  year     int  not null,                 -- 10000 + year, like songs.js ("Save one song" uses the song-mode years)
  voter    text not null,                 -- random id made by each browser
  song_id  text not null,
  name     text not null default '',      -- optional name from the game's settings
  shown    text[],                        -- the 10 songs that were on screen
  at       timestamptz not null default now(),
  primary key (year, voter)               -- one vote per browser per year; voting again replaces it
);

create table if not exists public.ranks (
  id       bigint generated always as identity primary key,
  year     int  not null,
  voter    text not null,
  name     text not null default '',
  score    int  not null,
  ranking  text[] not null,               -- song ids from #1 to #10 as the player ranked them
  at       timestamptz not null default now()
);

alter table public.votes enable row level security;
alter table public.ranks enable row level security;

-- save (or change) a pick, and return the new counts for that year
create or replace function public.cast_vote(p_year int, p_voter text, p_song text, p_name text default '', p_shown text[] default null)
returns table (year int, song_id text, n bigint)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if p_voter !~ '^[A-Za-z0-9_-]{8,64}$' or length(p_song) > 120 or p_year not between 10000 and 12100 then
    raise exception 'bad vote';
  end if;
  insert into votes as v (year, voter, song_id, name, shown, at)
  values (p_year, p_voter, p_song, left(coalesce(p_name, ''), 30), p_shown[1:10], now())
  on conflict (year, voter) do update set song_id = excluded.song_id, name = excluded.name, shown = excluded.shown, at = now();
  return query select v.year, v.song_id, count(*) from votes v where v.year = p_year group by v.year, v.song_id;
end $$;

-- counts for one year, or every year when p_year is null
create or replace function public.vote_counts(p_year int default null)
returns table (year int, song_id text, n bigint)
language sql stable security definer set search_path = public as $$
  select v.year, v.song_id, count(*) from votes v where p_year is null or v.year = p_year group by v.year, v.song_id;
$$;

-- save a ranking and return everyone's averages for that year
create or replace function public.save_rank(p_year int, p_voter text, p_name text, p_score int, p_order text[])
returns json
language plpgsql security definer set search_path = public as $$
declare out json;
begin
  if p_voter !~ '^[A-Za-z0-9_-]{8,64}$' or p_score not between -100 and 100 or array_length(p_order, 1) > 10 then
    raise exception 'bad ranking';
  end if;
  insert into ranks (year, voter, name, score, ranking) values (p_year, p_voter, left(coalesce(p_name, ''), 30), p_score, p_order);
  select json_build_object(
    'plays', (select count(*) from ranks where year = p_year),
    'avg_score', (select avg(score) from ranks where year = p_year),
    'avg_guess', (select json_object_agg(song, g) from (
        select s.song, avg(s.pos) as g from ranks r, unnest(r.ranking) with ordinality as s(song, pos) where r.year = p_year group by s.song) t)
  ) into out;
  return out;
end $$;

revoke all on public.votes, public.ranks from anon, authenticated;
grant execute on function public.cast_vote(int, text, text, text, text[]), public.vote_counts(int), public.save_rank(int, text, text, int, text[]) to anon;

-- ---------- "Ultimate Last One" (added later: if you already ran this file once, run only this part) ----------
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
