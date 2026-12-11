-- Deletes for the rank & medal standings, kept apart from standings.sql.
-- 1. remove_standing: a player takes themselves off the board (their events go too).
-- 2. Clean-up: whenever a new event is written, drop players idle for 60+ days
--    and events older than 30 days, so the tables stay small without a cron job.

create function public.remove_standing(p_device text)
returns json language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p_device, '') !~ '^[a-z0-9-]{8,40}$' then
    return json_build_object('ok', false, 'error', 'bad-device'); end if;
  delete from public.standings where device = p_device;
  return json_build_object('ok', true);
end $$;

create function public.standings_prune() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.standings where updated_at < now() - interval '60 days';
  delete from public.standings_events where created_at < now() - interval '30 days';
  return null;
end $$;

create trigger standings_prune after insert on public.standings_events
for each statement execute function public.standings_prune();

revoke all on function public.remove_standing(text) from public, anon, authenticated;
revoke all on function public.standings_prune() from public, anon, authenticated;
grant execute on function public.remove_standing(text) to anon;
