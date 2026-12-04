-- Carol joins the Dormant team as a designer: the "Dormant designer" badge on her profile,
-- like Ryan's (see 20261203000037_team_roles.sql).
update public.profiles set is_developer = true, team_role = 'designer' where username = 'carolli';
