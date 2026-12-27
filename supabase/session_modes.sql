-- Mixed quizzes: a session can ask each question its own way (Name it, Find it or Type it).
-- See docs/group-sessions.md. Run after typed_spelling.sql and hide_leader.sql.
-- Adds one empty column and one new version of create_session, and get_session now also returns
-- "modes". Existing sessions and results aren't touched, and older app versions keep working: they
-- ignore "modes" and use the session's single mode for every question.

alter table public.quiz_sessions add column question_modes text[]
  check (question_modes is null or (cardinality(question_modes) = cardinality(question_ids)
    and question_modes <@ array['map-click', 'multiple-choice', 'type-name']));

-- Same as the 9-argument version, which does every other check, plus one mode per question.
create function public.create_session(p_title text, p_leader text, p_group text, p_mode text,
  p_minutes int, p_level int, p_ids text[], p_anonymous boolean, p_points int[], p_modes text[])
returns json language plpgsql security definer set search_path = '' as $$
declare res json;
begin
  if p_modes is null or cardinality(p_modes) is distinct from cardinality(p_ids)
     or array_position(p_modes, null) is not null
     or not p_modes <@ array['map-click', 'multiple-choice', 'type-name'] then
    return json_build_object('ok', false, 'error', 'bad-questions'); end if;
  res := public.create_session(p_title, p_leader, p_group, p_mode, p_minutes, p_level, p_ids, p_anonymous, p_points);
  if (res->>'ok')::boolean then
    update public.quiz_sessions set question_modes = p_modes where code = res->>'code';
  end if;
  return res;
end $$;

revoke all on function public.create_session(text, text, text, text, int, int, text[], boolean, int[], text[]) from public, anon, authenticated;
grant execute on function public.create_session(text, text, text, text, int, int, text[], boolean, int[], text[]) to anon;

create or replace function public.get_session(p_code text)
returns json language sql stable security definer set search_path = '' as $$
  select coalesce((
    select json_build_object('ok', true, 'code', s.code, 'title', s.title, 'leader', 'your leader',
      'group', s.group_name, 'mode', s.mode, 'modes', s.question_modes, 'minutes', s.minutes, 'level', s.level,
      'ids', s.question_ids, 'open', public.qs_is_open(s), 'anonymous', s.anonymous, 'createdAt', s.created_at)
    from public.quiz_sessions s where s.code = upper(btrim(coalesce(p_code, '')))),
    json_build_object('ok', false, 'error', 'no-session'))
$$;
