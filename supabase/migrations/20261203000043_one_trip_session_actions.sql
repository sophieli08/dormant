-- Session buttons in one request each. On a phone every request is a noticeable wait, and these
-- were two or three in a row:
--   Lock in:     insert the session, then save its topics, then read it back   → start_session()
--   Move spot:   move it, then read it back                                    → move_session() returns it
-- Pause, resume, skip break and pause-while-away already return the session; the app now reads
-- it (with its spot and topics) from that same request instead of asking again.

-- ---------- Lock in ----------
-- Starts your session at a spot, with its topics, and returns it. Like the app's old steps:
--   - a session forgotten for 12+ hours is ended first (end_my_stale_sessions)
--   - one running session per person ("You already have a session running")
--   - the spot has to be one you can see: everyone's, yours, or a friend's
--   - topics: your own only, at most 5; ones that aren't yours anymore (deleted in another tab) are skipped
-- Focus and break lengths are copied from your profile by the existing trigger.
create or replace function public.start_session(
  spot_id uuid,
  project text default null,
  mode text default 'open',
  topic_ids uuid[] default '{}'
)
returns public.study_sessions
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  s public.study_sessions;
  mine uuid[];
begin
  if me is null then raise exception 'You are logged out'; end if;
  if not exists (
    select 1 from public.spots sp
     where sp.id = start_session.spot_id
       and (sp.created_by is null or sp.created_by = me or public.are_friends(me, sp.created_by))
  ) then
    raise exception 'Pick a spot';
  end if;

  perform public.end_my_stale_sessions();
  begin
    insert into public.study_sessions (user_id, spot_id, project, mode)
    values (me, start_session.spot_id, nullif(btrim(coalesce(start_session.project, '')), ''), coalesce(start_session.mode, 'open'))
    returning * into s;
  exception when unique_violation then
    raise exception 'You already have a session running';
  end;

  mine := array(
    select t.id from public.topics t
     where t.user_id = me and t.id = any (coalesce(start_session.topic_ids, '{}'))
     limit 5
  );
  if cardinality(mine) > 0 then
    insert into public.session_topics (session_id, topic_id) select s.id, unnest(mine);
    update public.topics set last_used_at = now() where id = any (mine);
  end if;
  return s;
end;
$$;

revoke execute on function public.start_session(uuid, text, text, uuid[]) from public, anon;
grant execute on function public.start_session(uuid, text, text, uuid[]) to authenticated;

-- ---------- Move spot ----------
-- Same as 20261202000023_late_invites_and_moving.sql, but returns the session (it returned nothing).
drop function if exists public.move_session(uuid, uuid);

create function public.move_session(session_id uuid, spot_id uuid)
returns public.study_sessions
language plpgsql security definer set search_path = ''
as $$
declare s public.study_sessions;
begin
  if not exists (select 1 from public.spots sp where sp.id = move_session.spot_id) then
    raise exception 'Pick a spot';
  end if;
  update public.study_sessions
     set spot_id = move_session.spot_id
   where id = move_session.session_id and user_id = (select auth.uid()) and ended_at is null
  returning * into s;
  if not found then
    raise exception 'This session has already ended';
  end if;
  return s;
end;
$$;

revoke execute on function public.move_session(uuid, uuid) from public, anon;
grant execute on function public.move_session(uuid, uuid) to authenticated;
