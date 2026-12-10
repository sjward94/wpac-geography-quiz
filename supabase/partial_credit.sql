-- Partial credit for close map taps (v1.25.0). Applied after scoring_points.sql. See docs/scoring.md.
-- Answers may carry "close": true; the server gives half points for them (a quarter if hinted).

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
                   or (a ? 'close' and jsonb_typeof(a->'close') <> 'boolean')
                   or (select count(*) from jsonb_object_keys(a)) > 4)
     or (select count(distinct a->>'id') from jsonb_array_elements(p_answers) a) <> n then
    return json_build_object('ok', false, 'error', 'bad-answers'); end if;
  if (select count(*) from public.quiz_session_results where session_id = s.id) >= 300 then
    return json_build_object('ok', false, 'error', 'full'); end if;

  -- The score is worked out here from the answers, not taken from the phone (same rule as
  -- awardFor in app/js/quiz/scoring.js): a right answer earns its question's points, half after a
  -- hint; a close map tap earns half, a quarter after a hint, rounded down to a multiple of 5 but
  -- at least 5. Sessions made by older app versions have no points stored: 10 per question.
  select coalesce(sum(case when q.share = 1 then q.pts else greatest(5, floor(q.pts * q.share / 5) * 5) end), 0)
    into earned
    from jsonb_array_elements(p_answers) a
    cross join lateral (select
      coalesce(s.question_points[array_position(s.question_ids, a->>'id')], 10) as pts,
      (case when (a->>'ok')::boolean then 1.0 else 0.5 end)
        * (case when coalesce((a->>'hint')::boolean, false) then 0.5 else 1.0 end) as share) q
    where (a->>'ok')::boolean or coalesce((a->>'close')::boolean, false);
  possible := coalesce((select sum(p) from unnest(s.question_points) p), 10 * cardinality(s.question_ids));
  insert into public.quiz_session_results (session_id, name, device, score, total, elapsed_ms, answers)
  values (s.id, nm, p_device, earned, possible, p_elapsed_ms, p_answers)
  on conflict (session_id, device) do nothing;
  if not found then return json_build_object('ok', false, 'error', 'already-posted'); end if;
  return json_build_object('ok', true, 'score', earned, 'total', possible, 'group', public.qs_summary(s.id));
end $$;
