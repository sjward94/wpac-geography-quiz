-- Hide the session leader's name (see docs/group-sessions.md). Run after partial_credit.sql.
-- open_sessions answers anyone who knows or guesses a group name, and its codes open get_session,
-- so neither may return the leader's Rank/Rate and last name. Only admin_sessions still does.
-- 'leader' stays as a fixed phrase because app versions before v1.55.0 print it.
-- Replaces two functions; no data or grants change.

create or replace function public.open_sessions(p_groups text[])
returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('code', s.code, 'title', s.title, 'leader', 'your leader',
      'group', s.group_name, 'minutes', s.minutes, 'questions', cardinality(s.question_ids), 'createdAt', s.created_at)
      order by s.created_at desc), '[]'::json)
  from (select * from public.quiz_sessions s
        where s.group_key = any (select lower(btrim(g)) from unnest(coalesce(p_groups, '{}')) g limit 10)
          and s.closed_at is null and s.created_at > now() - interval '3 hours'
        order by s.created_at desc limit 5) s
$$;

create or replace function public.get_session(p_code text)
returns json language sql stable security definer set search_path = '' as $$
  select coalesce((
    select json_build_object('ok', true, 'code', s.code, 'title', s.title, 'leader', 'your leader',
      'group', s.group_name, 'mode', s.mode, 'minutes', s.minutes, 'level', s.level,
      'ids', s.question_ids, 'open', public.qs_is_open(s), 'anonymous', s.anonymous, 'createdAt', s.created_at)
    from public.quiz_sessions s where s.code = upper(btrim(coalesce(p_code, '')))),
    json_build_object('ok', false, 'error', 'no-session'))
$$;
