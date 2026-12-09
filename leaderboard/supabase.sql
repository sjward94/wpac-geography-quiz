-- Unit leaderboard schema for Supabase (see docs/leaderboard.md).
-- The table is locked: RLS on, no policies, no grants. Browsers can only call
-- the two SECURITY DEFINER functions below with the publishable key.

create table public.leaderboard_scores (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  day date not null,
  week text not null,
  nickname text not null check (nickname ~ '^[A-Za-z0-9][A-Za-z0-9 _.'']{1,19}$'),
  score smallint not null check (score between 0 and 10),
  total smallint not null check (total = 10),
  marks text not null default '' check (char_length(marks) <= 20),
  device text not null check (device ~ '^[a-z0-9-]{8,40}$'),
  unique (day, device)
);
create index leaderboard_scores_week on public.leaderboard_scores (week);
alter table public.leaderboard_scores enable row level security;
revoke all on public.leaderboard_scores from anon, authenticated;

create function public.leaderboard_iso_week(d date) returns text
language sql immutable set search_path = '' as $$
  select to_char(d, 'IYYY-"W"IW')
$$;

create function public.post_daily_score(
  p_day date, p_nickname text, p_score int, p_total int, p_marks text, p_device text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  nick text := regexp_replace(btrim(coalesce(p_nickname, '')), '\s+', ' ', 'g');
  today date := (now() at time zone 'utc')::date;
begin
  if p_day is null or abs(p_day - today) > 1 then
    return json_build_object('ok', false, 'error', 'bad-day'); end if;
  if nick !~ '^[A-Za-z0-9][A-Za-z0-9 _.'']{1,19}$' then
    return json_build_object('ok', false, 'error', 'bad-nickname'); end if;
  if p_total is distinct from 10 or p_score is null or p_score < 0 or p_score > 10 then
    return json_build_object('ok', false, 'error', 'bad-score'); end if;
  if coalesce(p_device, '') !~ '^[a-z0-9-]{8,40}$' then
    return json_build_object('ok', false, 'error', 'bad-device'); end if;
  if coalesce(p_marks, '') !~ '^[🟩🟨🟥]{0,20}$' then
    return json_build_object('ok', false, 'error', 'bad-marks'); end if;
  if (select count(*) from public.leaderboard_scores where day = p_day) >= 500 then
    return json_build_object('ok', false, 'error', 'full'); end if;
  insert into public.leaderboard_scores (day, week, nickname, score, total, marks, device)
  values (p_day, public.leaderboard_iso_week(p_day), nick, p_score, p_total,
          coalesce(p_marks, ''), p_device)
  on conflict (day, device) do nothing;
  if not found then
    return json_build_object('ok', false, 'error', 'already-posted'); end if;
  return json_build_object('ok', true, 'week', public.leaderboard_iso_week(p_day));
end $$;

create function public.weekly_leaderboard(p_week text default null)
returns table (nickname text, points int, days int, perfect int)
language sql stable security definer set search_path = '' as $$
  select min(s.nickname), sum(s.score)::int, count(*)::int,
         (count(*) filter (where s.score >= s.total))::int
  from public.leaderboard_scores s
  where s.week = coalesce(p_week, public.leaderboard_iso_week((now() at time zone 'utc')::date))
  group by lower(s.nickname)
  order by 2 desc, 3 asc, 1 asc
  limit 50
$$;

revoke all on function public.post_daily_score(date, text, int, int, text, text) from public, anon, authenticated;
revoke all on function public.weekly_leaderboard(text) from public, anon, authenticated;
revoke all on function public.leaderboard_iso_week(date) from public, anon, authenticated;
grant execute on function public.post_daily_score(date, text, int, int, text, text) to anon;
grant execute on function public.weekly_leaderboard(text) to anon;
