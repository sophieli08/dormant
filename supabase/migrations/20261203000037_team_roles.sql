-- What each person on the Dormant team does, for the badge on their profile:
--   Kevin   "Dormant developer"
--   Ryan    "Dormant designer"
--   Sophie  "Dormant developer & designer"
--
-- Like is_developer (20261203000036_developers.sql), nobody can change this from the app. To change
-- someone's role in the SQL editor:
--   update public.profiles set is_developer = true, team_role = 'designer' where username = 'name';
-- team_role is one of: developer, designer, developer & designer.
-- (is_developer means "on the Dormant team" and is what turns the badge on.)

alter table public.profiles add column if not exists team_role text;

alter table public.profiles drop constraint if exists profiles_team_role;
alter table public.profiles add constraint profiles_team_role
  check (team_role is null or team_role in ('developer', 'designer', 'developer & designer'));

update public.profiles set is_developer = true, team_role = 'developer'            where username = 'kevin';
update public.profiles set is_developer = true, team_role = 'designer'             where username = 'ryan';
update public.profiles set is_developer = true, team_role = 'developer & designer' where username = 'sophie';