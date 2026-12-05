-- "Still studying?": someone who left their timer running says when they actually stopped, and
-- the session ends then instead of now. It can only take time off: the stop time is kept between
-- the start and now. Pauses already counted stay counted, and a pause still running counts up to
-- the stop time; paused time is never more than the whole session.
create or replace function public.end_session_at(session_id uuid, stopped_at timestamptz)
returns public.study_sessions
language plpgsql security definer set search_path = ''
as $$
declare
  s public.study_sessions;
  stop timestamptz;
begin
  select * into s
    from public.study_sessions ss
   where ss.id = end_session_at.session_id
     and ss.user_id = (select auth.uid())
     and ss.ended_at is null
     for update;
  if not found then raise exception 'This session has already ended'; end if;

  stop := least(greatest(end_session_at.stopped_at, s.started_at), now());
  update public.study_sessions ss
     set paused_seconds = least(
           s.paused_seconds + coalesce(greatest(0, extract(epoch from stop - s.paused_at))::int, 0),
           greatest(0, floor(extract(epoch from stop - s.started_at)))::int),
         paused_at = null,
         ended_at = stop
   where ss.id = s.id
  returning * into s;
  return s;
end;
$$;

revoke execute on function public.end_session_at(uuid, timestamptz) from public, anon;
grant execute on function public.end_session_at(uuid, timestamptz) to authenticated;
