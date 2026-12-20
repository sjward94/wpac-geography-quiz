-- Spreads out the rank ladder (v1.45.0, Stephen 12-20: "already being at E-8 after 5% is too fast").
-- Run after rank_score.sql. Safe to run twice. No rows are deleted: ranks are recomputed.
-- Must match RANKS in app/js/quiz/achievements.js (tests/unit/standings.test.js checks this).

create or replace function public.standings_score_rank(p_journey int, p_max int) returns smallint
language sql immutable set search_path = '' as $$
  select (count(*) - 1)::smallint
  from unnest(array[0, 0.15, 1, 2, 3.5, 5.5, 8, 11, 15, 20, 25, 30, 36, 42, 50, 58, 66, 75, 87, 100]::numeric[]) as t(pct)
  where coalesce(p_journey, 0) >= ceil(t.pct * greatest(p_max, 1) / 100.0)
$$;
revoke all on function public.standings_score_rank(int, int) from public, anon, authenticated;

-- Re-rank every row on the new ladder (rows still without a score use the rank_score.sql estimate).
update public.standings set rank_index = public.standings_score_rank(
  coalesce(journey, mastered * public.standings_journey_points() * 3),
  coalesce(journey_max, total * public.standings_journey_points() * 3));
