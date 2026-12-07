-- pause_while_away counted everything from leaving until the call as paused. The call only happens
-- once the timer screen is open, so after closing the app, the time spent back in the app before
-- opening the timer (or the whole session, if it was closed right after locking in) was taken away.
-- Now the app also says when you came back, and only that gap counts as paused.
drop function if exists public.pause_while_away(uuid, timestamptz);

create or replace function public.pause_while_away(session_id uuid, away_since timestamptz, away_until timestamptz default null)
returns public.study_sessions
language plpgsql security definer set search_path = ''
as $$
declare
  s public.study_sessions;
  since timestamptz;
  back timestamptz;
begin
  select * into s from public.study_sessions
   where id = session_id and user_id = (select auth.uid()) and ended_at is null
   for update;
  if not found then raise exception 'This session has already ended'; end if;
  if s.paused_at is not null then return s; end if; -- already paused by hand: nothing to add

  -- never before the session started, and never in the future
  since := least(greatest(away_since, s.started_at), now());
  back := least(greatest(coalesce(away_until, now()), since), now());
  update public.study_sessions
     set paused_seconds = paused_seconds + round(extract(epoch from back - since))::int
   where id = s.id
  returning * into s;
  return s;
end;
$$;
revoke execute on function public.pause_while_away(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.pause_while_away(uuid, timestamptz, timestamptz) to authenticated;
