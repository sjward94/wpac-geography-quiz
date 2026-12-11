-- Rank & medal standings (see docs/standings.md). Opt-in: a phone only appears
-- after its player taps "Share my rank & medals". Same lock-down as the weekly
-- leaderboard: RLS on, no policies, no table grants. anon may only call the
-- checked functions below with the publishable key.
-- Deletes (remove me, 60-day clean-up) are in supabase/standings_delete.sql.

create table public.standings (
  device text primary key check (device ~ '^[a-z0-9-]{8,40}$'),
  nickname text not null check (nickname ~ '^[A-Za-z0-9][A-Za-z0-9 _.'']{1,19}$'),
  rank_index smallint not null check (rank_index between 0 and 19),
  mastered smallint not null check (mastered >= 0),
  total smallint not null check (total between 50 and 2000 and mastered <= total),
  gold smallint not null check (gold between 0 and 25),
  silver smallint not null check (silver between 0 and 25),
  bronze smallint not null check (bronze between 0 and 25),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Daily speed check: mastery % at the start of the current UTC day.
  day date not null,
  day_start_pct numeric(5, 2) not null
);
create index standings_updated on public.standings (updated_at);

create table public.standings_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  device text not null references public.standings (device) on delete cascade,
  kind text not null check (kind in ('joined', 'promotion', 'gold')),
  rank_index smallint check (rank_index between 0 and 19),
  n smallint not null default 1 check (n between 1 and 25)
);
create index standings_events_created on public.standings_events (created_at);
create index standings_events_device on public.standings_events (device);

alter table public.standings enable row level security;
alter table public.standings_events enable row level security;
revoke all on public.standings from anon, authenticated;
revoke all on public.standings_events from anon, authenticated;

-- Rank ladder thresholds (% mastered), index 0 = SR (E-1) .. 19 = FADM.
-- Must match RANKS in app/js/quiz/achievements.js (a test checks this).
create function public.standings_rank_index(p_mastered int, p_total int) returns smallint
language sql immutable set search_path = '' as $$
  select (count(*) - 1)::smallint
  from unnest(array[0, 1, 2, 3, 4, 6, 8, 10, 12, 15, 18, 23, 30, 38, 48, 57, 66, 75, 85, 100]) as t(pct)
  where p_mastered * 100.0 / greatest(p_total, 1) >= t.pct
$$;

-- Mastery can rise at most this many percentage points per UTC day.
create function public.standings_daily_cap() returns numeric
language sql immutable set search_path = '' as $$ select 25::numeric $$;

create function public.share_standing(
  p_device text, p_nickname text, p_mastered int, p_total int, p_gold int, p_silver int, p_bronze int)
returns json language plpgsql security definer set search_path = '' as $$
declare
  nick text := regexp_replace(btrim(coalesce(p_nickname, '')), '\s+', ' ', 'g');
  today date := (now() at time zone 'utc')::date;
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
     or p_gold not between 0 and 25 or p_silver not between 0 and 25 or p_bronze not between 0 and 25 then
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

-- Everyone active in the last 60 days, best first. One row per nickname
-- (a player on phone and laptop shows once, at their best). No device ids.
create function public.standings_board()
returns table (nickname text, rank_index int, mastered int, total int, gold int, silver int, bronze int, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.nickname, b.rank_index, b.mastered, b.total, b.gold, b.silver, b.bronze, b.updated_at
  from (
    select distinct on (lower(s.nickname)) s.nickname, s.rank_index::int, s.mastered::int, s.total::int,
           s.gold::int, s.silver::int, s.bronze::int, s.updated_at
    from public.standings s
    where s.updated_at > now() - interval '60 days'
    order by lower(s.nickname), s.rank_index desc, s.mastered * 1.0 / s.total desc, s.gold desc, s.silver desc, s.bronze desc
  ) b
  order by b.rank_index desc, b.mastered * 1.0 / b.total desc, b.gold desc, b.silver desc, b.bronze desc, b.nickname
  limit 100
$$;

-- Recent promotions, gold medals and new joiners (last 14 days, newest first).
create function public.standings_feed()
returns table (nickname text, kind text, rank_index int, n int, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.nickname, e.kind, e.rank_index::int, e.n::int, e.created_at
  from public.standings_events e
  join public.standings s on s.device = e.device
  where e.created_at > now() - interval '14 days' and s.updated_at > now() - interval '60 days'
  order by e.created_at desc
  limit 20
$$;

revoke all on function public.standings_rank_index(int, int) from public, anon, authenticated;
revoke all on function public.standings_daily_cap() from public, anon, authenticated;
revoke all on function public.share_standing(text, text, int, int, int, int, int) from public, anon, authenticated;
revoke all on function public.standings_board() from public, anon, authenticated;
revoke all on function public.standings_feed() from public, anon, authenticated;
grant execute on function public.share_standing(text, text, int, int, int, int, int) to anon;
grant execute on function public.standings_board() to anon;
grant execute on function public.standings_feed() to anon;
