-- Task 3: Row Level Security
-- Every table has RLS on. With RLS on and no matching policy, a request sees/changes nothing.
-- `(select auth.uid())` instead of `auth.uid()` lets Postgres compute it once per query, not per row.

-- true if a and b have an accepted friendship, in either direction
create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.user_id = a and f.friend_id = b) or (f.user_id = b and f.friend_id = a))
  );
$$;

revoke execute on function public.are_friends(uuid, uuid) from public, anon;
grant execute on function public.are_friends(uuid, uuid) to authenticated;

-- ---------- profiles ----------
alter table public.profiles enable row level security;

create policy "Logged-in users can read profiles"
  on public.profiles for select to authenticated
  using (true);

create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- profiles are created by the signup trigger, not the app
revoke insert, delete on public.profiles from anon, authenticated;
revoke update on public.profiles from anon, authenticated;
grant update (full_name, avatar_url, weekly_goal_hours) on public.profiles to authenticated;

-- ---------- spots ----------
alter table public.spots enable row level security;

create policy "Logged-in users can read spots"
  on public.spots for select to authenticated
  using (true);
-- no insert/update/delete policies: spots are managed from the dashboard

-- ---------- study_sessions ----------
alter table public.study_sessions enable row level security;

create policy "Users can read their own and friends' sessions"
  on public.study_sessions for select to authenticated
  using (user_id = (select auth.uid()) or public.are_friends((select auth.uid()), user_id));

create policy "Users can start their own sessions"
  on public.study_sessions for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can update their own sessions"
  on public.study_sessions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users can delete their own sessions"
  on public.study_sessions for delete to authenticated
  using (user_id = (select auth.uid()));

-- Keep stats honest: the app can only choose the spot and project when starting,
-- and only rename/add notes afterwards. user_id and started_at come from defaults.
-- Pausing, resuming and ending go through the functions below, which use the
-- server's clock, so a modified app can't fake its study time.
revoke insert, update on public.study_sessions from anon, authenticated;
grant insert (spot_id, project, project_tag, notes) on public.study_sessions to authenticated;
grant update (project, project_tag, notes) on public.study_sessions to authenticated;

-- Called from the app with supabase.rpc('pause_session', { session_id }).
-- Each one only touches the caller's own running session and returns the updated row.
create or replace function public.pause_session(session_id uuid)
returns public.study_sessions
language plpgsql security definer set search_path = ''
as $$
declare s public.study_sessions;
begin
  update public.study_sessions
     set paused_at = coalesce(paused_at, now())
   where id = session_id and user_id = (select auth.uid()) and ended_at is null
  returning * into s;
  if not found then raise exception 'This session has already ended'; end if;
  return s;
end;
$$;

create or replace function public.resume_session(session_id uuid)
returns public.study_sessions
language plpgsql security definer set search_path = ''
as $$
declare s public.study_sessions;
begin
  update public.study_sessions
     set paused_seconds = paused_seconds
           + coalesce(round(extract(epoch from now() - paused_at))::int, 0),
         paused_at = null
   where id = session_id and user_id = (select auth.uid()) and ended_at is null
  returning * into s;
  if not found then raise exception 'This session has already ended'; end if;
  return s;
end;
$$;

-- Counts an unfinished pause, then ends the session.
create or replace function public.end_session(session_id uuid)
returns public.study_sessions
language plpgsql security definer set search_path = ''
as $$
declare s public.study_sessions;
begin
  update public.study_sessions
     set paused_seconds = paused_seconds
           + coalesce(round(extract(epoch from now() - paused_at))::int, 0),
         paused_at = null,
         ended_at = now()
   where id = session_id and user_id = (select auth.uid()) and ended_at is null
  returning * into s;
  if not found then raise exception 'This session has already ended'; end if;
  return s;
end;
$$;

revoke execute on function public.pause_session(uuid) from public, anon;
revoke execute on function public.resume_session(uuid) from public, anon;
revoke execute on function public.end_session(uuid) from public, anon;
grant execute on function public.pause_session(uuid) to authenticated;
grant execute on function public.resume_session(uuid) to authenticated;
grant execute on function public.end_session(uuid) to authenticated;

-- ---------- friendships ----------
alter table public.friendships enable row level security;

create policy "Users can see their own friendships"
  on public.friendships for select to authenticated
  using ((select auth.uid()) in (user_id, friend_id));

create policy "Users can send friend requests"
  on public.friendships for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending');

create policy "Only the receiver can accept a request"
  on public.friendships for update to authenticated
  using (friend_id = (select auth.uid()))
  with check (friend_id = (select auth.uid()) and status = 'accepted');

create policy "Either side can decline, cancel, or unfriend"
  on public.friendships for delete to authenticated
  using ((select auth.uid()) in (user_id, friend_id));

revoke update on public.friendships from anon, authenticated;
grant update (status) on public.friendships to authenticated;
