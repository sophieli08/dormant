-- A timer left running for 12+ hours counts nothing.
-- It used to be ended at exactly 12 hours and counted in full, so anyone who forgot to end a
-- session at night got 12 hours on the leaderboard (Lori, Laura and Grace on December 3).
-- Now it's taken off: no hours, nothing in their history. It returns how many it took off, so the
-- app can say so ("Your timer was still running"). Someone who really studied that long can still
-- end it themselves before then; the app asks "Still studying?" from 3 hours on.
-- Leaderboards and stats only count ended sessions (hours_between), so a running one never counted.

drop function if exists public.end_my_stale_sessions();

create function public.end_my_stale_sessions()
returns integer
language sql security definer set search_path = ''
as $$
  with gone as (
    delete from public.study_sessions
     where user_id = (select auth.uid())
       and ended_at is null
       and started_at < now() - interval '12 hours'
    returning 1
  )
  select count(*)::int from gone;
$$;

revoke execute on function public.end_my_stale_sessions() from public, anon;
grant execute on function public.end_my_stale_sessions() to authenticated;
