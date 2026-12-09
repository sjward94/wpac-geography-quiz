-- Anonymous sessions: the leader can choose not to collect names (see docs/group-sessions.md).
-- Applied after sessions.sql. The old 7-argument create_session stays callable so older app versions keep working.

alter table public.quiz_sessions add column anonymous boolean not null default false;

create function public.create_session(p_title text, p_leader text, p_group text, p_mode text,
  p_minutes int, p_level int, p_ids text[], p_anonymous boolean)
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
  if p_minutes is null or p_minutes not between 1 and 60 or p_level is null or p_level not between 1 and 3 then
    return json_build_object('ok', false, 'error', 'bad-settings'); end if;
  if p_ids is null or cardinality(p_ids) not between 5 and 50
     or exists (select 1 from unnest(p_ids) i where i !~ '^[a-z0-9-]{1,60}$')
     or (select count(distinct i) from unnest(p_ids) i) <> cardinality(p_ids) then
    return json_build_object('ok', false, 'error', 'bad-questions'); end if;
  if (select count(*) from public.quiz_sessions where created_at > now() - interval '1 hour') >= 200 then
    return json_build_object('ok', false, 'error', 'full'); end if;

  perform public.qs_cleanup();

  loop
    select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
      into new_code from generate_series(1, 5);
    exit when not exists (select 1 from public.quiz_sessions where code = new_code);
  end loop;

  insert into public.quiz_sessions (code, title, leader, group_name, group_key, mode, minutes, level, question_ids, leader_token_hash, anonymous)
  values (new_code, title, leader, grp, lower(grp), p_mode, p_minutes, p_level, p_ids, public.qs_hash(token), coalesce(p_anonymous, false));
  return json_build_object('ok', true, 'code', new_code, 'token', token);
end $$;

create or replace function public.get_session(p_code text)
returns json language sql stable security definer set search_path = '' as $$
  select coalesce((
    select json_build_object('ok', true, 'code', s.code, 'title', s.title, 'leader', s.leader,
      'group', s.group_name, 'mode', s.mode, 'minutes', s.minutes, 'level', s.level,
      'ids', s.question_ids, 'open', public.qs_is_open(s), 'anonymous', s.anonymous, 'createdAt', s.created_at)
    from public.quiz_sessions s where s.code = upper(btrim(coalesce(p_code, '')))),
    json_build_object('ok', false, 'error', 'no-session'))
$$;

create or replace function public.submit_session_result(p_code text, p_name text, p_device text, p_answers jsonb, p_elapsed_ms int)
returns json language plpgsql security definer set search_path = '' as $$
declare
  s public.quiz_sessions;
  nm text;
  n int;
  correct int;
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

  -- The score is worked out here from the answers, not taken from the phone.
  select count(*) into correct from jsonb_array_elements(p_answers) a where (a->>'ok')::boolean;
  insert into public.quiz_session_results (session_id, name, device, score, total, elapsed_ms, answers)
  values (s.id, nm, p_device, correct, cardinality(s.question_ids), p_elapsed_ms, p_answers)
  on conflict (session_id, device) do nothing;
  if not found then return json_build_object('ok', false, 'error', 'already-posted'); end if;
  return json_build_object('ok', true, 'score', correct, 'total', cardinality(s.question_ids), 'group', public.qs_summary(s.id));
end $$;

create or replace function public.session_results(p_code text, p_token text)
returns json language plpgsql stable security definer set search_path = '' as $$
declare s public.quiz_sessions;
begin
  select * into s from public.quiz_sessions where code = upper(btrim(coalesce(p_code, '')));
  if not found then return json_build_object('ok', false, 'error', 'no-session'); end if;
  if not public.qs_can_read(s, p_token) then return json_build_object('ok', false, 'error', 'not-leader'); end if;
  return json_build_object('ok', true, 'open', public.qs_is_open(s), 'anonymous', s.anonymous, 'results', coalesce((
    select json_agg(json_build_object('name', r.name, 'score', r.score, 'total', r.total,
      'elapsedMs', r.elapsed_ms, 'answers', r.answers, 'at', r.created_at) order by r.score desc, r.elapsed_ms)
    from public.quiz_session_results r where r.session_id = s.id), '[]'::json));
end $$;

revoke all on function public.create_session(text, text, text, text, int, int, text[], boolean) from public, anon, authenticated;
grant execute on function public.create_session(text, text, text, text, int, int, text[], boolean) to anon;
