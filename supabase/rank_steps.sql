-- Two-track ranks (v1.43.0, see docs/ranks-and-mastery.md#ranks):
--   enlisted E-1..E-9 from the share of learning-path steps cleared (15 per place),
--   officers ENS..FADM from the share of places mastered.
-- Rank follows current progress both ways (no "highest reached").
-- Run after standings.sql and standings_medal_cap.sql. Safe to run twice.
-- No rows are deleted: existing rows only get their rank recomputed.
-- Thresholds must match RANKS in app/js/quiz/achievements.js and the step count
-- PATH_STEPS in app/js/quiz/learningPath.js (tests/unit/standings.test.js checks both).

alter table public.standings add column if not exists steps int check (steps >= 0);
-- Daily speed check for steps: steps at the start of the current UTC day (null until the app first sends steps).
alter table public.standings add column if not exists day_start_steps int;

-- Path steps per place.
create or replace function public.standings_path_steps() returns int
language sql immutable set search_path = '' as $$ select 15 $$;

-- Rank index 0 (SR, E-1) .. 19 (FADM). A share is reached at ceil(pct% x count).
create or replace function public.standings_rank_index(p_mastered int, p_steps int, p_total int) returns smallint
language sql immutable set search_path = '' as $$
  with officer as (
    select count(*)::int as n
    from unnest(array[5, 10, 15, 22, 30, 40, 50, 60, 70, 85, 100]::numeric[]) as t(pct)
    where p_mastered >= ceil(t.pct * p_total / 100.0)
  ), enlisted as (
    select count(*)::int as n
    from unnest(array[0, 0.25, 1, 2, 3.5, 5, 7, 9.5, 12]::numeric[]) as t(pct)
    where coalesce(p_steps, 0) >= ceil(t.pct * p_total * public.standings_path_steps() / 100.0)
  )
  select (case when officer.n > 0 then 8 + officer.n else enlisted.n - 1 end)::smallint
  from officer, enlisted
$$;

-- Path steps can rise at most this many percentage points (of all steps) per UTC day.
-- A heavy day of practice (300 answers) is under 6 points on a 382-place bank.
create or replace function public.standings_steps_daily_cap() returns numeric
language sql immutable set search_path = '' as $$ select 10::numeric $$;

create or replace function public.share_standing(
  p_device text, p_nickname text, p_mastered int, p_steps int, p_total int, p_gold int, p_silver int, p_bronze int)
returns json language plpgsql security definer set search_path = '' as $$
declare
  nick text := regexp_replace(btrim(coalesce(p_nickname, '')), '\s+', ' ', 'g');
  today date := (now() at time zone 'utc')::date;
  cap int := public.standings_medal_cap();
  per int := public.standings_path_steps();
  old public.standings%rowtype;
  pct numeric(5, 2);
  start_pct numeric(5, 2);
  start_steps int;
  v_steps int;
  new_rank smallint;
begin
  if coalesce(p_device, '') !~ '^[a-z0-9-]{8,40}$' then
    return json_build_object('ok', false, 'error', 'bad-device'); end if;
  if nick !~ '^[A-Za-z0-9][A-Za-z0-9 _.'']{1,19}$' then
    return json_build_object('ok', false, 'error', 'bad-nickname'); end if;
  if p_total is null or p_total not between 50 and 2000
     or p_mastered is null or p_mastered not between 0 and p_total then
    return json_build_object('ok', false, 'error', 'bad-mastery'); end if;
  -- A mastered place has cleared all its steps, so steps can't be below mastered x 15.
  if p_steps is not null and p_steps not between p_mastered * per and p_total * per then
    return json_build_object('ok', false, 'error', 'bad-mastery'); end if;
  if p_gold is null or p_silver is null or p_bronze is null
     or p_gold not between 0 and cap or p_silver not between 0 and cap or p_bronze not between 0 and cap then
    return json_build_object('ok', false, 'error', 'bad-medals'); end if;

  pct := round(p_mastered * 100.0 / p_total, 2);
  select * into old from public.standings where device = p_device for update;
  -- An app from before v1.43.0 sends no steps: keep what we had, or count only mastered places.
  v_steps := coalesce(p_steps, case when found then old.steps end, p_mastered * per);
  new_rank := public.standings_rank_index(p_mastered, v_steps, p_total);

  if not found then
    if (select count(*) from public.standings) >= 1000 then
      return json_build_object('ok', false, 'error', 'full'); end if;
    insert into public.standings (device, nickname, rank_index, mastered, steps, total, gold, silver, bronze, day, day_start_pct, day_start_steps)
    values (p_device, nick, new_rank, p_mastered, v_steps, p_total, p_gold, p_silver, p_bronze, today, pct, v_steps);
    insert into public.standings_events (device, kind, rank_index) values (p_device, 'joined', new_rank);
    return json_build_object('ok', true, 'rank_index', new_rank);
  end if;

  start_pct := case when old.day = today then old.day_start_pct
                    else round(old.mastered * 100.0 / old.total, 2) end;
  if pct > start_pct + public.standings_daily_cap() then
    return json_build_object('ok', false, 'error', 'too-fast'); end if;
  -- Rows from before v1.43.0 have no steps yet: their first post with steps is not speed-checked.
  start_steps := case when old.steps is null then v_steps
                      when old.day = today and old.day_start_steps is not null then old.day_start_steps
                      else old.steps end;
  if v_steps > start_steps + ceil(public.standings_steps_daily_cap() * p_total * per / 100.0) then
    return json_build_object('ok', false, 'error', 'too-fast'); end if;

  update public.standings set
    nickname = nick, rank_index = new_rank, mastered = p_mastered, steps = v_steps, total = p_total,
    gold = p_gold, silver = p_silver, bronze = p_bronze, updated_at = now(),
    day = today, day_start_pct = start_pct, day_start_steps = start_steps
  where device = p_device;

  if new_rank > old.rank_index then
    insert into public.standings_events (device, kind, rank_index) values (p_device, 'promotion', new_rank); end if;
  if p_gold > old.gold then
    insert into public.standings_events (device, kind, n) values (p_device, 'gold', p_gold - old.gold); end if;
  return json_build_object('ok', true, 'rank_index', new_rank);
end $$;

-- The 7-argument call from apps before v1.43.0 goes through the new rules.
create or replace function public.share_standing(
  p_device text, p_nickname text, p_mastered int, p_total int, p_gold int, p_silver int, p_bronze int)
returns json language sql security definer set search_path = '' as $$
  select public.share_standing(p_device, p_nickname, p_mastered, null::int, p_total, p_gold, p_silver, p_bronze)
$$;

-- Same board, with path steps breaking ties within a rank (most enlisted players have 0 mastered).
create or replace function public.standings_board()
returns table (nickname text, rank_index int, mastered int, total int, gold int, silver int, bronze int, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.nickname, b.rank_index, b.mastered, b.total, b.gold, b.silver, b.bronze, b.updated_at
  from (
    select distinct on (lower(s.nickname)) s.nickname, s.rank_index::int, s.mastered::int, s.total::int,
           s.gold::int, s.silver::int, s.bronze::int, s.updated_at, coalesce(s.steps, 0) * 1.0 / s.total as step_share
    from public.standings s
    where s.updated_at > now() - interval '60 days'
    order by lower(s.nickname), s.rank_index desc, s.mastered * 1.0 / s.total desc, coalesce(s.steps, 0) * 1.0 / s.total desc,
             s.gold desc, s.silver desc, s.bronze desc
  ) b
  order by b.rank_index desc, b.mastered * 1.0 / b.total desc, b.step_share desc, b.gold desc, b.silver desc, b.bronze desc, b.nickname
  limit 100
$$;

-- Recompute every row's rank under the new rule. Rows have no steps yet, so this counts
-- mastered places only (mastered x 15 steps); each app sends its real steps after its next round.
update public.standings set rank_index = public.standings_rank_index(mastered, coalesce(steps, mastered * public.standings_path_steps()), total);

revoke all on function public.standings_path_steps() from public, anon, authenticated;
revoke all on function public.standings_rank_index(int, int, int) from public, anon, authenticated;
revoke all on function public.standings_steps_daily_cap() from public, anon, authenticated;
revoke all on function public.share_standing(text, text, int, int, int, int, int, int) from public, anon, authenticated;
revoke all on function public.share_standing(text, text, int, int, int, int, int) from public, anon, authenticated;
revoke all on function public.standings_board() from public, anon, authenticated;
grant execute on function public.share_standing(text, text, int, int, int, int, int, int) to anon;
grant execute on function public.share_standing(text, text, int, int, int, int, int) to anon;
grant execute on function public.standings_board() to anon;
