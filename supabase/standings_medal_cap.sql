-- Raises the medal cap on the rank & medal standings from 25 to 60 per tier
-- (v1.32.0 adds 3 lifetime points medal families, so there are 28; 60 leaves room).
-- Run after standings.sql. Safe to run twice. No data is deleted.
-- Must match MEDAL_TIER_MAX in app/js/quiz/medals.js (a test checks this).

create or replace function public.standings_medal_cap() returns int
language sql immutable set search_path = '' as $$ select 60 $$;
revoke all on function public.standings_medal_cap() from public, anon, authenticated;

alter table public.standings drop constraint if exists standings_gold_check;
alter table public.standings drop constraint if exists standings_silver_check;
alter table public.standings drop constraint if exists standings_bronze_check;
alter table public.standings add constraint standings_gold_check check (gold between 0 and 60);
alter table public.standings add constraint standings_silver_check check (silver between 0 and 60);
alter table public.standings add constraint standings_bronze_check check (bronze between 0 and 60);

alter table public.standings_events drop constraint if exists standings_events_n_check;
alter table public.standings_events add constraint standings_events_n_check check (n between 1 and 60);

-- Same as standings.sql except the medal check uses standings_medal_cap().
create or replace function public.share_standing(
  p_device text, p_nickname text, p_mastered int, p_total int, p_gold int, p_silver int, p_bronze int)
returns json language plpgsql security definer set search_path = '' as $$
declare
  nick text := regexp_replace(btrim(coalesce(p_nickname, '')), '\s+', ' ', 'g');
  today date := (now() at time zone 'utc')::date;
  cap int := public.standings_medal_cap();
  old public.standings%rowtype;
  pct numeric(5, 2);
  start_pct numeric(5, 2);
  new_rank smallint;
begin
  if coalesce(p_device, '') !~ '^[a-z0-9-]{8,40}$' then
    return json_build_object('ok', false, 'error', 'bad-device'); end if;
  if nick !~ '^[A-Za-z0-9][A-Za-z0-9 _.'']{1,19}$' then
    return json_build_object('ok', false, 'error', 'bad-nickname'); end if;
  if p_total is null or p_total not between 50 and 2000
     or p_mastered is null or p_mastered not between 0 and p_total then
    return json_build_object('ok', false, 'error', 'bad-mastery'); end if;
  if p_gold is null or p_silver is null or p_bronze is null
     or p_gold not between 0 and cap or p_silver not between 0 and cap or p_bronze not between 0 and cap then
    return json_build_object('ok', false, 'error', 'bad-medals'); end if;

  pct := round(p_mastered * 100.0 / p_total, 2);
  new_rank := public.standings_rank_index(p_mastered, p_total);
  select * into old from public.standings where device = p_device for update;

  if not found then
    if (select count(*) from public.standings) >= 1000 then
      return json_build_object('ok', false, 'error', 'full'); end if;
    insert into public.standings (device, nickname, rank_index, mastered, total, gold, silver, bronze, day, day_start_pct)
    values (p_device, nick, new_rank, p_mastered, p_total, p_gold, p_silver, p_bronze, today, pct);
    insert into public.standings_events (device, kind, rank_index) values (p_device, 'joined', new_rank);
    return json_build_object('ok', true, 'rank_index', new_rank);
  end if;

  start_pct := case when old.day = today then old.day_start_pct
                    else round(old.mastered * 100.0 / old.total, 2) end;
  if pct > start_pct + public.standings_daily_cap() then
    return json_build_object('ok', false, 'error', 'too-fast'); end if;

  update public.standings set
    nickname = nick, rank_index = new_rank, mastered = p_mastered, total = p_total,
    gold = p_gold, silver = p_silver, bronze = p_bronze, updated_at = now(),
    day = today, day_start_pct = start_pct
  where device = p_device;

  if new_rank > old.rank_index then
    insert into public.standings_events (device, kind, rank_index) values (p_device, 'promotion', new_rank); end if;
  if p_gold > old.gold then
    insert into public.standings_events (device, kind, n) values (p_device, 'gold', p_gold - old.gold); end if;
  return json_build_object('ok', true, 'rank_index', new_rank);
end $$;

revoke all on function public.share_standing(text, text, int, int, int, int, int) from public, anon, authenticated;
grant execute on function public.share_standing(text, text, int, int, int, int, int) to anon;
