-- One score per nickname per day, and yesterday's score can still be posted (v1.59.0).
-- Applied after scoring_points.sql. See docs/leaderboard.md.
-- Before this, the same nickname on two phones counted twice for one day.

create unique index leaderboard_scores_day_nickname on public.leaderboard_scores (day, lower(nickname));

create or replace function public.post_daily_score(
  p_day date, p_nickname text, p_score int, p_total int, p_marks text, p_device text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  nick text := regexp_replace(btrim(coalesce(p_nickname, '')), '\s+', ' ', 'g');
  today date := (now() at time zone 'utc')::date;
begin
  -- Yesterday's score can still go up. "Yesterday" on a US evening is two days back in UTC.
  if p_day is null or p_day < today - 2 or p_day > today + 1 then
    return json_build_object('ok', false, 'error', 'bad-day'); end if;
  if nick !~ '^[A-Za-z0-9][A-Za-z0-9 _.'']{1,19}$' then
    return json_build_object('ok', false, 'error', 'bad-nickname'); end if;
  -- Points: 10 questions at 10-50 points each; a hint halves a question's points, so scores step by 5.
  -- Older app versions sent a count out of 10 (total 10); those are refused so the week's sums stay comparable.
  if p_total is null or p_total not between 100 and 500 or p_total % 10 <> 0
     or p_score is null or p_score < 0 or p_score > p_total or p_score % 5 <> 0 then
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
  on conflict do nothing;
  if not found then
    return json_build_object('ok', false, 'error',
      case when exists (select 1 from public.leaderboard_scores where day = p_day and device = p_device)
        then 'already-posted' else 'nickname-used' end); end if;
  return json_build_object('ok', true, 'week', public.leaderboard_iso_week(p_day));
end $$;
