-- Ranks by weighted mastery score (v1.44.0, see docs/ranks-and-mastery.md#ranks).
-- Each place earns journey points for the learning-path steps it has cleared (83 when
-- mastered), times its Level (1-5). Score = journey / journey_max. One ladder for all ranks.
-- Replaces the two-track rule from rank_steps.sql. Run after it. Safe to run twice.
-- No rows are deleted: existing rows only get their rank recomputed.
-- Thresholds must match RANKS in app/js/quiz/achievements.js and the 83 points per place
-- JOURNEY_POINTS in app/js/quiz/learningPath.js (tests/unit/standings.test.js checks both).

alter table public.standings add column if not exists journey int check (journey >= 0);
alter table public.standings add column if not exists journey_max int check (journey_max >= 0);
-- Daily speed check: journey points at the start of the current UTC day.
alter table public.standings add column if not exists day_start_journey int;

-- Journey points for one mastered place.
create or replace function public.standings_journey_points() returns int
language sql immutable set search_path = '' as $$ select 83 $$;

-- Rank index 0 (SR, E-1) .. 19 (FADM). A rank is reached at ceil(pct% x journey_max).
create or replace function public.standings_score_rank(p_journey int, p_max int) returns smallint
language sql immutable set search_path = '' as $$
  select (count(*) - 1)::smallint
  from unnest(array[0, 0.05, 0.2, 0.45, 0.75, 1.25, 3.5, 5, 7.5, 10, 13, 17, 21, 25, 32, 40, 50, 62, 80, 100]::numeric[]) as t(pct)
  where coalesce(p_journey, 0) >= ceil(t.pct * greatest(p_max, 1) / 100.0)
$$;

-- The score can rise at most this many percentage points per UTC day.
-- A model of 40 answers a day rises under 0.5 points a day.
create or replace function public.standings_score_daily_cap() returns numeric
language sql immutable set search_path = '' as $$ select 5::numeric $$;

create or replace function public.share_standing(
  p_device text, p_nickname text, p_mastered int, p_journey int, p_journey_max int, p_total int,
  p_gold int, p_silver int, p_bronze int)
returns json language plpgsql security definer set search_path = '' as $$
declare
  nick text := regexp_replace(btrim(coalesce(p_nickname, '')), '\s+', ' ', 'g');
  today date := (now() at time zone 'utc')::date;
  cap int := public.standings_medal_cap();
  per int := public.standings_journey_points();
  old public.standings%rowtype;
  pct numeric(5, 2);
  start_pct numeric(5, 2);
  start_journey int;
  v_journey int;
  v_max int;
  new_rank smallint;
begin
  if coalesce(p_device, '') !~ '^[a-z0-9-]{8,40}$' then
    return json_build_object('ok', false, 'error', 'bad-device'); end if;
  if nick !~ '^[A-Za-z0-9][A-Za-z0-9 _.'']{1,19}$' then
    return json_build_object('ok', false, 'error', 'bad-nickname'); end if;
  if p_total is null or p_total not between 50 and 2000
     or p_mastered is null or p_mastered not between 0 and p_total then
    return json_build_object('ok', false, 'error', 'bad-mastery'); end if;
  -- Levels are 1-5, so the most possible is 83 to 415 points a place, and a mastered place has at least 83.
  if (p_journey is null) <> (p_journey_max is null)
     or p_journey_max not between p_total * per and p_total * per * 5
     or p_journey not between p_mastered * per and p_journey_max then
    return json_build_object('ok', false, 'error', 'bad-mastery'); end if;
  if p_gold is null or p_silver is null or p_bronze is null
     or p_gold not between 0 and cap or p_silver not between 0 and cap or p_bronze not between 0 and cap then
    return json_build_object('ok', false, 'error', 'bad-medals'); end if;

  pct := round(p_mastered * 100.0 / p_total, 2);
  select * into old from public.standings where device = p_device for update;
  -- An app from before v1.44.0 sends no score: keep the last one, or estimate it from places mastered (Level 3).
  if p_journey is not null then
    v_journey := p_journey; v_max := p_journey_max;
  elsif found and old.journey is not null and old.journey_max is not null then
    v_journey := least(old.journey, old.journey_max); v_max := old.journey_max;
  else
    v_journey := p_mastered * per * 3; v_max := p_total * per * 3;
  end if;
  new_rank := public.standings_score_rank(v_journey, v_max);

  if not found then
    if (select count(*) from public.standings) >= 1000 then
      return json_build_object('ok', false, 'error', 'full'); end if;
    insert into public.standings (device, nickname, rank_index, mastered, journey, journey_max, total, gold, silver, bronze,
                                  day, day_start_pct, day_start_journey)
    values (p_device, nick, new_rank, p_mastered, v_journey, v_max, p_total, p_gold, p_silver, p_bronze, today, pct, v_journey);
    insert into public.standings_events (device, kind, rank_index) values (p_device, 'joined', new_rank);
    return json_build_object('ok', true, 'rank_index', new_rank);
  end if;

  start_pct := case when old.day = today then old.day_start_pct
                    else round(old.mastered * 100.0 / old.total, 2) end;
  if pct > start_pct + public.standings_daily_cap() then
    return json_build_object('ok', false, 'error', 'too-fast'); end if;
  -- Rows without a score yet: their first post with one is not speed-checked.
  start_journey := case when old.journey is null or p_journey is null then v_journey
                        when old.day = today and old.day_start_journey is not null then old.day_start_journey
                        else old.journey end;
  if v_journey > start_journey + ceil(public.standings_score_daily_cap() * v_max / 100.0) then
    return json_build_object('ok', false, 'error', 'too-fast'); end if;

  update public.standings set
    nickname = nick, rank_index = new_rank, mastered = p_mastered, journey = v_journey, journey_max = v_max, total = p_total,
    gold = p_gold, silver = p_silver, bronze = p_bronze, updated_at = now(),
    day = today, day_start_pct = start_pct, day_start_journey = start_journey
  where device = p_device;

  if new_rank > old.rank_index then
    insert into public.standings_events (device, kind, rank_index) values (p_device, 'promotion', new_rank); end if;
  if p_gold > old.gold then
    insert into public.standings_events (device, kind, n) values (p_device, 'gold', p_gold - old.gold); end if;
  return json_build_object('ok', true, 'rank_index', new_rank);
end $$;

-- Calls from apps before v1.44.0 (v1.43.0 sent path steps; older apps sent neither) go through the new rules.
create or replace function public.share_standing(
  p_device text, p_nickname text, p_mastered int, p_steps int, p_total int, p_gold int, p_silver int, p_bronze int)
returns json language sql security definer set search_path = '' as $$
  select public.share_standing(p_device, p_nickname, p_mastered, null::int, null::int, p_total, p_gold, p_silver, p_bronze)
$$;
create or replace function public.share_standing(
  p_device text, p_nickname text, p_mastered int, p_total int, p_gold int, p_silver int, p_bronze int)
returns json language sql security definer set search_path = '' as $$
  select public.share_standing(p_device, p_nickname, p_mastered, null::int, null::int, p_total, p_gold, p_silver, p_bronze)
$$;

-- Same board, with the mastery score breaking ties within a rank.
create or replace function public.standings_board()
returns table (nickname text, rank_index int, mastered int, total int, gold int, silver int, bronze int, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.nickname, b.rank_index, b.mastered, b.total, b.gold, b.silver, b.bronze, b.updated_at
  from (
    select distinct on (lower(s.nickname)) s.nickname, s.rank_index::int, s.mastered::int, s.total::int,
           s.gold::int, s.silver::int, s.bronze::int, s.updated_at,
           coalesce(s.journey, 0) * 1.0 / greatest(coalesce(s.journey_max, 1), 1) as score
    from public.standings s
    where s.updated_at > now() - interval '60 days'
    order by lower(s.nickname), s.rank_index desc, coalesce(s.journey, 0) * 1.0 / greatest(coalesce(s.journey_max, 1), 1) desc,
             s.mastered * 1.0 / s.total desc, s.gold desc, s.silver desc, s.bronze desc
  ) b
  order by b.rank_index desc, b.score desc, b.mastered * 1.0 / b.total desc, b.gold desc, b.silver desc, b.bronze desc, b.nickname
  limit 100
$$;

-- Re-rank every row under the new rule (Stephen: apply to current ranks). Rows have no score yet,
-- so this estimates it from places mastered; each app sends its real score after its next round.
update public.standings set rank_index = public.standings_score_rank(
  coalesce(journey, mastered * public.standings_journey_points() * 3),
  coalesce(journey_max, total * public.standings_journey_points() * 3));

revoke all on function public.standings_journey_points() from public, anon, authenticated;
revoke all on function public.standings_score_rank(int, int) from public, anon, authenticated;
revoke all on function public.standings_score_daily_cap() from public, anon, authenticated;
revoke all on function public.share_standing(text, text, int, int, int, int, int, int, int) from public, anon, authenticated;
revoke all on function public.share_standing(text, text, int, int, int, int, int, int) from public, anon, authenticated;
revoke all on function public.share_standing(text, text, int, int, int, int, int) from public, anon, authenticated;
revoke all on function public.standings_board() from public, anon, authenticated;
grant execute on function public.share_standing(text, text, int, int, int, int, int, int, int) to anon;
grant execute on function public.share_standing(text, text, int, int, int, int, int, int) to anon;
grant execute on function public.share_standing(text, text, int, int, int, int, int) to anon;
grant execute on function public.standings_board() to anon;
