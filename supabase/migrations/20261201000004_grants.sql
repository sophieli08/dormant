-- Explicit table access for logged-in users.
-- This project doesn't automatically expose new tables to the API, so without these
-- grants every request fails with "permission denied". Grants decide WHICH actions are
-- allowed on a table; the RLS policies in 002 still decide WHICH ROWS. Logged-out
-- users (anon) get no access at all.

grant select on public.profiles, public.spots, public.study_sessions, public.friendships to authenticated;
grant delete on public.study_sessions to authenticated;
grant insert, delete on public.friendships to authenticated;

-- Already granted in 002, repeated here so this file is the full list:
--   profiles:        update (full_name, avatar_url, weekly_goal_hours)
--   study_sessions:  insert (spot_id, project, project_tag, notes), update (project, project_tag, notes)
--   friendships:     update (status)
--   functions:       are_friends, pause_session, resume_session, end_session
