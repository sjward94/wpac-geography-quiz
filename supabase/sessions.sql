-- Group quiz sessions (see docs/group-sessions.md).
-- Same lock-down as the leaderboard: RLS on, no policies, no table grants.
-- Browsers only call the SECURITY DEFINER functions below with the publishable key.
-- Leaders get a random token when they create a session; only its SHA-256 is stored.
-- The app owner's admin key (hash in session_admins) can read every session.

create table public.quiz_sessions (
  id bigint generated always as identity primary key,
  code text not null unique check (code ~ '^[A-Z2-9]{5}$'),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  title text not null check (char_length(title) between 1 and 60),
  leader text not null,
  group_name text not null,
  group_key text not null,
  mode text not null check (mode in ('map-click', 'multiple-choice', 'type-name')),
  minutes smallint not null check (minutes between 1 and 60),
  level smallint not null check (level between 1 and 3),
  question_ids text[] not null check (cardinality(question_ids) between 5 and 50),
  leader_token_hash text not null
);
create index quiz_sessions_group on public.quiz_sessions (group_key, created_at desc);

create table public.quiz_session_results (
  id bigint generated always as identity primary key,
  session_id bigint not null references public.quiz_sessions (id) on delete cascade,
  created_at timestamptz not null default now(),
  name text not null,
  device text not null check (device ~ '^[a-z0-9-]{8,40}$'),
  score smallint not null,
  total smallint not null,
  elapsed_ms int not null check (elapsed_ms between 0 and 3700000),
  answers jsonb not null,
  unique (session_id, device)
);

create table public.session_admins (key_hash text primary key);

alter table public.quiz_sessions enable row level security;
alter table public.quiz_session_results enable row level security;
alter table public.session_admins enable row level security;
revoke all on public.quiz_sessions, public.quiz_session_results, public.session_admins from anon, authenticated;

-- Helpers (not callable from the API) --------------------------------------

create function public.qs_hash(t text) returns text language sql immutable set search_path = '' as $$
  select encode(pg_catalog.sha256(convert_to(coalesce(t, ''), 'UTF8')), 'hex')
$$;

-- "Rank/Rate Lastname", a group name: letters, numbers, space . ' / -, starting with a letter or number.
create function public.qs_clean_name(t text) returns text language sql immutable set search_path = '' as $$
  select case when n ~ '^[A-Za-z0-9][A-Za-z0-9 .''/-]{1,29}$' then n end
  from (select regexp_replace(btrim(coalesce(t, '')), '\s+', ' ', 'g') as n) x
$$;

create function public.qs_is_open(s public.quiz_sessions) returns boolean language sql stable set search_path = '' as $$
  select s.closed_at is null and s.created_at > now() - interval '12 hours'
$$;

create function public.qs_can_read(s public.quiz_sessions, p_token text) returns boolean language sql stable security definer set search_path = '' as $$
  select s.leader_token_hash = public.qs_hash(p_token)
      or exists (select 1 from public.session_admins a where a.key_hash = public.qs_hash(p_token))
$$;

create function public.qs_summary(p_session bigint) returns json language sql stable set search_path = '' as $$
  select json_build_object('count', count(*),
    'avgPct', coalesce(round(avg(r.score * 100.0 / nullif(r.total, 0))), 0))
  from public.quiz_session_results r where r.session_id = p_session
$$;

-- Results are kept 30 days; each new session clears older ones, so no scheduled job is needed.
create function public.qs_cleanup() returns void language sql security definer set search_path = '' as $$
  delete from public.quiz_sessions where created_at < now() - interval '30 days'
$$;

-- API ------------------------------------------------------------------------

create function public.create_session(p_title text, p_leader text, p_group text, p_mode text,
  p_minutes int, p_level int, p_ids text[])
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

  insert into public.quiz_sessions (code, title, leader, group_name, group_key, mode, minutes, level, question_ids, leader_token_hash)
  values (new_code, title, leader, grp, lower(grp), p_mode, p_minutes, p_level, p_ids, public.qs_hash(token));
  return json_build_object('ok', true, 'code', new_code, 'token', token);
end $$;

create function public.get_session(p_code text)
returns json language sql stable security definer set search_path = '' as $$
  select coalesce((
    select json_build_object('ok', true, 'code', s.code, 'title', s.title, 'leader', s.leader,
      'group', s.group_name, 'mode', s.mode, 'minutes', s.minutes, 'level', s.level,
      'ids', s.question_ids, 'open', public.qs_is_open(s), 'createdAt', s.created_at)
    from public.quiz_sessions s where s.code = upper(btrim(coalesce(p_code, '')))),
    json_build_object('ok', false, 'error', 'no-session'))
$$;

create function public.open_sessions(p_groups text[])
returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('code', s.code, 'title', s.title, 'leader', s.leader,
      'group', s.group_name, 'minutes', s.minutes, 'questions', cardinality(s.question_ids), 'createdAt', s.created_at)
      order by s.created_at desc), '[]'::json)
  from (select * from public.quiz_sessions s
        where s.group_key = any (select lower(btrim(g)) from unnest(coalesce(p_groups, '{}')) g limit 10)
          and s.closed_at is null and s.created_at > now() - interval '3 hours'
        order by s.created_at desc limit 5) s
$$;

create function public.submit_session_result(p_code text, p_name text, p_device text, p_answers jsonb, p_elapsed_ms int)
returns json language plpgsql security definer set search_path = '' as $$
declare
  s public.quiz_sessions;
  nm text := public.qs_clean_name(p_name);
  n int;
  correct int;
begin
  select * into s from public.quiz_sessions where code = upper(btrim(coalesce(p_code, '')));
  if not found then return json_build_object('ok', false, 'error', 'no-session'); end if;
  if not (s.created_at > now() - interval '12 hours'
          and (s.closed_at is null or s.closed_at > now() - interval '2 minutes')) then
    return json_build_object('ok', false, 'error', 'closed'); end if;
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

create function public.session_summary(p_code text)
returns json language sql stable security definer set search_path = '' as $$
  select coalesce((select public.qs_summary(s.id) from public.quiz_sessions s where s.code = upper(btrim(coalesce(p_code, '')))),
    json_build_object('count', 0, 'avgPct', 0))
$$;

create function public.session_results(p_code text, p_token text)
returns json language plpgsql stable security definer set search_path = '' as $$
declare s public.quiz_sessions;
begin
  select * into s from public.quiz_sessions where code = upper(btrim(coalesce(p_code, '')));
  if not found then return json_build_object('ok', false, 'error', 'no-session'); end if;
  if not public.qs_can_read(s, p_token) then return json_build_object('ok', false, 'error', 'not-leader'); end if;
  return json_build_object('ok', true, 'open', public.qs_is_open(s), 'results', coalesce((
    select json_agg(json_build_object('name', r.name, 'score', r.score, 'total', r.total,
      'elapsedMs', r.elapsed_ms, 'answers', r.answers, 'at', r.created_at) order by r.score desc, r.elapsed_ms)
    from public.quiz_session_results r where r.session_id = s.id), '[]'::json));
end $$;

create function public.close_session(p_code text, p_token text)
returns json language plpgsql security definer set search_path = '' as $$
declare s public.quiz_sessions;
begin
  select * into s from public.quiz_sessions where code = upper(btrim(coalesce(p_code, '')));
  if not found then return json_build_object('ok', false, 'error', 'no-session'); end if;
  if not public.qs_can_read(s, p_token) then return json_build_object('ok', false, 'error', 'not-leader'); end if;
  update public.quiz_sessions set closed_at = coalesce(closed_at, now()) where id = s.id;
  return json_build_object('ok', true);
end $$;

create function public.admin_sessions(p_key text)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.session_admins a where a.key_hash = public.qs_hash(p_key)) then
    return json_build_object('ok', false, 'error', 'not-admin'); end if;
  return json_build_object('ok', true, 'sessions', coalesce((
    select json_agg(json_build_object('code', s.code, 'title', s.title, 'leader', s.leader, 'group', s.group_name,
      'createdAt', s.created_at, 'open', public.qs_is_open(s), 'questions', cardinality(s.question_ids),
      'summary', public.qs_summary(s.id)) order by s.created_at desc)
    from public.quiz_sessions s), '[]'::json));
end $$;

-- Grants: helpers stay private; anon may call the API functions only.
revoke all on function public.qs_cleanup(), public.qs_hash(text), public.qs_clean_name(text), public.qs_is_open(public.quiz_sessions),
  public.qs_can_read(public.quiz_sessions, text), public.qs_summary(bigint) from public, anon, authenticated;
revoke all on function public.create_session(text, text, text, text, int, int, text[]), public.get_session(text),
  public.open_sessions(text[]), public.submit_session_result(text, text, text, jsonb, int), public.session_summary(text),
  public.session_results(text, text), public.close_session(text, text), public.admin_sessions(text)
  from public, anon, authenticated;
grant execute on function public.create_session(text, text, text, text, int, int, text[]), public.get_session(text),
  public.open_sessions(text[]), public.submit_session_result(text, text, text, jsonb, int), public.session_summary(text),
  public.session_results(text, text), public.close_session(text, text), public.admin_sessions(text) to anon;
