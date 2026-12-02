-- The weekly goal feature was dropped, so remove its column
alter table public.profiles drop column if exists weekly_goal_hours;
