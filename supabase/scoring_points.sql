-- Points scoring (v1.24.0): 5 difficulty levels worth 10-50 points, half points after a hint.
-- Applied after leaderboard.sql, sessions.sql and sessions_anonymous.sql. See docs/scoring.md.
-- Older create_session versions stay callable so cached app versions keep working (their sessions score 10 a question).

-- Leaderboard: scores are points out of the day's total (100-500) instead of a count out of 10.
alter table public.leaderboard_scores drop constraint leaderboard_scores_score_check;
alter table public.leaderboard_scores drop constraint leaderboard_scores_total_check;
alter table public.leaderboard_scores add constraint leaderboard_scores_score_check check (score between 0 and total);
alter table public.leaderboard_scores add constraint leaderboard_scores_total_check check (total between 10 and 500);

create or replace function public.post_daily_score(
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
  on conflict (day, device) do nothing;
  if not found then
    return json_build_object('ok', false, 'error', 'already-posted'); end if;
  return json_build_object('ok', true, 'week', public.leaderboard_iso_week(p_day));
end $$;

-- Group sessions: levels 1-5, and each question's points stored with the session.
alter table public.quiz_sessions drop constraint quiz_sessions_level_check;
alter table public.quiz_sessions add constraint quiz_sessions_level_check check (level between 1 and 5);
alter table public.quiz_sessions add column question_points smallint[]
  check (question_points is null or cardinality(question_points) = cardinality(question_ids));

create function public.create_session(p_title text, p_leader text, p_group text, p_mode text,
  p_minutes int, p_level int, p_ids text[], p_anonymous boolean, p_points int[])
returns json language plpgsql security definer set search_path = '' as $$
declare
  leader text := public.qs_clean_name(p_leader);
  grp text := public.qs_clean_name(p_group);
  title text := regexp_replace(btrim(coalesce(p_title, '')), '\s+', ' ', 'g');
  alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  new_code text;
  token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if leader is null then return json_build_object('ok', false, 'error', 'bad-name'); end if;
  if grp is null then return json_build_object('ok', false, 'error', 'bad-group'); end if;
  if title = '' or char_length(title) > 60 or title ~ '[[:cntrl:]]' then
    return json_build_object('ok', false, 'error', 'bad-title'); end if;
  if p_mode is null or p_mode not in ('map-click', 'multiple-choice', 'type-name') then
    return json_build_object('ok', false, 'error', 'bad-mode'); end if;
  if p_minutes is null or p_minutes not between 1 and 60 or p_level is null or p_level not between 1 and 5 then
    return json_build_object('ok', false, 'error', 'bad-settings'); end if;
  if p_ids is null or cardinality(p_ids) not between 5 and 50
     or exists (select 1 from unnest(p_ids) i where i !~ '^[a-z0-9-]{1,60}$')
     or (select count(distinct i) from unnest(p_ids) i) <> cardinality(p_ids) then
    return json_build_object('ok', false, 'error', 'bad-questions'); end if;
  -- One points value per question: 10 per difficulty level (see docs/scoring.md).
  if p_points is null or cardinality(p_points) <> cardinality(p_ids)
     or exists (select 1 from unnest(p_points) p where p is null or p not in (10, 20, 30, 40, 50)) then
    return json_build_object('ok', false, 'error', 'bad-questions'); end if;
  if (select count(*) from public.quiz_sessions where created_at > now() - interval '1 hour') >= 200 then
    return json_build_object('ok', false, 'error', 'full'); end if;

  perform public.qs_cleanup();

  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
      into new_code from generate_series(1, 5);
    exit when not exists (select 1 from public.quiz_sessions where code = new_code);
  end loop;

  insert into public.quiz_sessions (code, title, leader, group_name, group_key, mode, minutes, level, question_ids, leader_token_hash, anonymous, question_points)
  values (new_code, title, leader, grp, lower(grp), p_mode, p_minutes, p_level, p_ids, public.qs_hash(token), coalesce(p_anonymous, false), p_points::smallint[]);
  return json_build_object('ok', true, 'code', new_code, 'token', token);
end $$;

create or replace function public.submit_session_result(p_code text, p_name text, p_device text, p_answers jsonb, p_elapsed_ms int)
returns json language plpgsql security definer set search_path = '' as $$
declare
  s public.quiz_sessions;
  nm text;
  n int;
  earned int;
  possible int;
begin
  select * into s from public.quiz_sessions where code = upper(btrim(coalesce(p_code, '')));
  if not found then return json_build_object('ok', false, 'error', 'no-session'); end if;
  if not (s.created_at > now() - interval '12 hours'
          and (s.closed_at is null or s.closed_at > now() - interval '2 minutes')) then
    return json_build_object('ok', false, 'error', 'closed'); end if;
  -- Anonymous sessions never store a name, whatever the phone sends.
  nm := case when s.anonymous then 'Anonymous' else public.qs_clean_name(p_name) end;
  if nm is null then return json_build_object('ok', false, 'error', 'bad-name'); end if;
  if coalesce(p_device, '') !~ '^[a-z0-9-]{8,40}$' then return json_build_object('ok', false, 'error', 'bad-device'); end if;
  if p_elapsed_ms is null or p_elapsed_ms not between 0 and 3700000 then
    return json_build_object('ok', false, 'error', 'bad-answers'); end if;
  if jsonb_typeof(p_answers) is distinct from 'array' then return json_build_object('ok', false, 'error', 'bad-answers'); end if;
  n := jsonb_array_length(p_answers);
  if n > cardinality(s.question_ids)
     or exists (select 1 from jsonb_array_elements(p_answers) a
                where jsonb_typeof(a) <> 'object'
                   or not (a->>'id' = any (s.question_ids))
                   or jsonb_typeof(a->'ok') is distinct from 'boolean'
                   or (a ? 'hint' and jsonb_typeof(a->'hint') <> 'boolean')
                   or (select count(*) from jsonb_object_keys(a)) > 3)
     or (select count(distinct a->>'id') from jsonb_array_elements(p_answers) a) <> n then
    return json_build_object('ok', false, 'error', 'bad-answers'); end if;
  if (select count(*) from public.quiz_session_results where session_id = s.id) >= 300 then
    return json_build_object('ok', false, 'error', 'full'); end if;

  -- The score is worked out here from the answers, not taken from the phone: each right answer
  -- earns its question's points, half after a hint. Sessions made by older app versions have no
  -- points stored, so every question there is worth 10.
  select coalesce(sum(coalesce(s.question_points[array_position(s.question_ids, a->>'id')], 10)
           / (case when coalesce((a->>'hint')::boolean, false) then 2 else 1 end)), 0)
    into earned from jsonb_array_elements(p_answers) a where (a->>'ok')::boolean;
  possible := coalesce((select sum(p) from unnest(s.question_points) p), 10 * cardinality(s.question_ids));
  insert into public.quiz_session_results (session_id, name, device, score, total, elapsed_ms, answers)
  values (s.id, nm, p_device, earned, possible, p_elapsed_ms, p_answers)
  on conflict (session_id, device) do nothing;
  if not found then return json_build_object('ok', false, 'error', 'already-posted'); end if;
  return json_build_object('ok', true, 'score', earned, 'total', possible, 'group', public.qs_summary(s.id));
end $$;

revoke all on function public.create_session(text, text, text, text, int, int, text[], boolean, int[]) from public, anon, authenticated;
grant execute on function public.create_session(text, text, text, text, int, int, text[], boolean, int[]) to anon;
