-- Fix for 20261204000055: a session that has just started has started_at = now(), so ending it "at
-- now()" made it overlap nothing (a friend who'd tagged you before you locked in wasn't picked up).
-- A running session now overlaps anything after its start; a forgotten one (12+ hours) still ends
-- at 12 hours.
create or replace function public.sessions_overlap(a public.study_sessions, b public.study_sessions)
returns boolean
language sql stable set search_path = ''
as $$
  select a.started_at < coalesce(b.ended_at, case when b.started_at > now() - interval '12 hours' then 'infinity'::timestamptz else b.started_at + interval '12 hours' end)
     and b.started_at < coalesce(a.ended_at, case when a.started_at > now() - interval '12 hours' then 'infinity'::timestamptz else a.started_at + interval '12 hours' end);
$$;
