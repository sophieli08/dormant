-- While a timelapse is recording, leaving dormant pauses your session (the camera can't record
-- while you're away). Phones freeze a website almost as soon as you leave it, so there's no time to
-- tell the server then; instead the app remembers when you left and, when you're back, calls this
-- to count that time as paused. It can only take study time away, never add it.
create or replace function public.pause_while_away(session_id uuid, away_since timestamptz)
returns public.study_sessions
language plpgsql security definer set search_path = ''
as $$
declare
  s public.study_sessions;
  since timestamptz;
begin
  select * into s from public.study_sessions
   where id = session_id and user_id = (select auth.uid()) and ended_at is null
   for update;
  if not found then raise exception 'This session has already ended'; end if;
  if s.paused_at is not null then return s; end if; -- already paused by hand: nothing to add

  -- never before the session started, and never in the future
  since := least(greatest(away_since, s.started_at), now());
  update public.study_sessions
     set paused_seconds = paused_seconds + round(extract(epoch from now() - since))::int
   where id = s.id
  returning * into s;
  return s;
end;
$$;

revoke execute on function public.pause_while_away(uuid, timestamptz) from public, anon;
grant execute on function public.pause_while_away(uuid, timestamptz) to authenticated;
