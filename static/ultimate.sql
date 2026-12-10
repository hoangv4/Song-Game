-- Run this once in Supabase (SQL Editor > New query > paste > Run) to add "Ultimate Last One".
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
