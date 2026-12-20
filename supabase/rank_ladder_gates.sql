-- Spread-out ladder + Level gates (v1.46.0, see docs/ranks-and-mastery.md#ranks).
-- Stephen 12-20: "already being at E-8 after 5% is too fast", and the step from enlisted to
-- officer must be a clear shift. Rank = the score's rank, held at the cap of the Levels fully
-- mastered from Level 1 (level_gate 0-5):
--   0: up to PO1 (E-6) · 1: up to MCPO (E-9) · 2: up to LCDR (O-4) · 3: up to CAPT (O-6)
--   4: up to ADM (O-10) · 5: Fleet Admiral.
-- Run after rank_score.sql. Safe to run twice. No rows are deleted: ranks are recomputed.
-- Must match RANKS and GATE_CAPS in app/js/quiz/achievements.js (tests/unit/standings.test.js checks both).

alter table public.standings add column if not exists level_gate smallint check (level_gate between 0 and 5);

create or replace function public.standings_score_rank(p_journey int, p_max int) returns smallint
language sql immutable set search_path = '' as $$
  select (count(*) - 1)::smallint
  from unnest(array[0, 0.15, 1, 2, 3.5, 5.5, 8, 11, 15, 20, 25, 30, 36, 42, 50, 58, 66, 75, 87, 100]::numeric[]) as t(pct)
  where coalesce(p_journey, 0) >= ceil(t.pct * greatest(p_max, 1) / 100.0)
$$;

-- Highest rank index each level_gate allows.
create or replace function public.standings_gate_cap(p_gate int) returns smallint
language sql immutable set search_path = '' as $$
  select (array[5, 8, 12, 14, 18, 19]::smallint[])[least(greatest(coalesce(p_gate, 0), 0), 5) + 1]
$$;

create or replace function public.share_standing(
  p_device text, p_nickname text, p_mastered int, p_journey int, p_journey_max int, p_level_gate int, p_total int,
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
  v_gate int;
  new_rank smallint;
begin
  if coalesce(p_device, '') !~ '^[a-z0-9-]{8,40}$' then
    return json_build_object('ok', false, 'error', 'bad-device'); end if;
  if nick !~ '^[A-Za-z0-9][A-Za-z0-9 _.'']{1,19}$' then
    return json_build_object('ok', false, 'error', 'bad-nickname'); end if;
  if p_total is null or p_total not between 50 and 2000
     or p_mastered is null or p_mastered not between 0 and p_total then
    return json_build_object('ok', false, 'error', 'bad-mastery'); end if;
  if (p_journey is null) <> (p_journey_max is null)
     or p_journey_max not between p_total * per and p_total * per * 5
     or p_journey not between p_mastered * per and p_journey_max then
    return json_build_object('ok', false, 'error', 'bad-mastery'); end if;
  -- Gate 5 means every place mastered.
  if p_level_gate not between 0 and 5 or (p_level_gate = 5 and p_mastered < p_total) then
    return json_build_object('ok', false, 'error', 'bad-mastery'); end if;
  if p_gold is null or p_silver is null or p_bronze is null
     or p_gold not between 0 and cap or p_silver not between 0 and cap or p_bronze not between 0 and cap then
    return json_build_object('ok', false, 'error', 'bad-medals'); end if;

  pct := round(p_mastered * 100.0 / p_total, 2);
  select * into old from public.standings where device = p_device for update;
  if p_journey is not null then
    v_journey := p_journey; v_max := p_journey_max;
  elsif found and old.journey is not null and old.journey_max is not null then
    v_journey := least(old.journey, old.journey_max); v_max := old.journey_max;
  else
    v_journey := p_mastered * per * 3; v_max := p_total * per * 3;
  end if;
  -- Apps from before v1.46.0 send no gate: keep the last one, else 0 (5 if everything is mastered).
  v_gate := coalesce(p_level_gate, case when found then old.level_gate end, case when p_mastered = p_total then 5 else 0 end);
  new_rank := least(public.standings_score_rank(v_journey, v_max), public.standings_gate_cap(v_gate));

  if not found then
    if (select count(*) from public.standings) >= 1000 then
      return json_build_object('ok', false, 'error', 'full'); end if;
    insert into public.standings (device, nickname, rank_index, mastered, journey, journey_max, level_gate, total,
                                  gold, silver, bronze, day, day_start_pct, day_start_journey)
    values (p_device, nick, new_rank, p_mastered, v_journey, v_max, v_gate, p_total,
            p_gold, p_silver, p_bronze, today, pct, v_journey);
    insert into public.standings_events (device, kind, rank_index) values (p_device, 'joined', new_rank);
    return json_build_object('ok', true, 'rank_index', new_rank);
  end if;

  start_pct := case when old.day = today then old.day_start_pct
                    else round(old.mastered * 100.0 / old.total, 2) end;
  if pct > start_pct + public.standings_daily_cap() then
    return json_build_object('ok', false, 'error', 'too-fast'); end if;
  start_journey := case when old.journey is null or p_journey is null then v_journey
                        when old.day = today and old.day_start_journey is not null then old.day_start_journey
                        else old.journey end;
  if v_journey > start_journey + ceil(public.standings_score_daily_cap() * v_max / 100.0) then
    return json_build_object('ok', false, 'error', 'too-fast'); end if;

  update public.standings set
    nickname = nick, rank_index = new_rank, mastered = p_mastered, journey = v_journey, journey_max = v_max,
    level_gate = v_gate, total = p_total, gold = p_gold, silver = p_silver, bronze = p_bronze, updated_at = now(),
    day = today, day_start_pct = start_pct, day_start_journey = start_journey
  where device = p_device;

  if new_rank > old.rank_index then
    insert into public.standings_events (device, kind, rank_index) values (p_device, 'promotion', new_rank); end if;
  if p_gold > old.gold then
    insert into public.standings_events (device, kind, n) values (p_device, 'gold', p_gold - old.gold); end if;
  return json_build_object('ok', true, 'rank_index', new_rank);
end $$;

-- Calls from apps before v1.46.0 go through the new rules (v1.44.0 sent a score, v1.43.0 path steps, older apps neither).
create or replace function public.share_standing(
  p_device text, p_nickname text, p_mastered int, p_journey int, p_journey_max int, p_total int,
  p_gold int, p_silver int, p_bronze int)
returns json language sql security definer set search_path = '' as $$
  select public.share_standing(p_device, p_nickname, p_mastered, p_journey, p_journey_max, null::int, p_total, p_gold, p_silver, p_bronze)
$$;
create or replace function public.share_standing(
  p_device text, p_nickname text, p_mastered int, p_steps int, p_total int, p_gold int, p_silver int, p_bronze int)
returns json language sql security definer set search_path = '' as $$
  select public.share_standing(p_device, p_nickname, p_mastered, null::int, null::int, null::int, p_total, p_gold, p_silver, p_bronze)
$$;
create or replace function public.share_standing(
  p_device text, p_nickname text, p_mastered int, p_total int, p_gold int, p_silver int, p_bronze int)
returns json language sql security definer set search_path = '' as $$
  select public.share_standing(p_device, p_nickname, p_mastered, null::int, null::int, null::int, p_total, p_gold, p_silver, p_bronze)
$$;

-- Re-rank every row (Stephen: apply to current ranks). Rows without a gate yet count as gate 0
-- (5 if everything is mastered); each app sends its real gate after its next round.
update public.standings set rank_index = least(
  public.standings_score_rank(
    coalesce(journey, mastered * public.standings_journey_points() * 3),
    coalesce(journey_max, total * public.standings_journey_points() * 3)),
  public.standings_gate_cap(coalesce(level_gate, case when mastered = total then 5 else 0 end)));

revoke all on function public.standings_score_rank(int, int) from public, anon, authenticated;
revoke all on function public.standings_gate_cap(int) from public, anon, authenticated;
revoke all on function public.share_standing(text, text, int, int, int, int, int, int, int, int) from public, anon, authenticated;
revoke all on function public.share_standing(text, text, int, int, int, int, int, int, int) from public, anon, authenticated;
revoke all on function public.share_standing(text, text, int, int, int, int, int, int) from public, anon, authenticated;
revoke all on function public.share_standing(text, text, int, int, int, int, int) from public, anon, authenticated;
grant execute on function public.share_standing(text, text, int, int, int, int, int, int, int, int) to anon;
grant execute on function public.share_standing(text, text, int, int, int, int, int, int, int) to anon;
grant execute on function public.share_standing(text, text, int, int, int, int, int, int) to anon;
grant execute on function public.share_standing(text, text, int, int, int, int, int) to anon;
