-- Home's "this week" card to the minute, like the Sessions tab (20261203000029_stats_to_the_minute.sql):
-- the app shows "2h 54m", so hours come rounded to 4 decimals instead of 1. Otherwise unchanged.

create or replace function public.get_home_stats()
returns json
language plpgsql stable set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  today date := (now() at time zone 'America/New_York')::date;
  week_start timestamp := date_trunc('week', now() at time zone 'America/New_York');
  day date;
  streak int := 0;
begin
  -- streak = consecutive days with a finished session, ending today (or yesterday,
  -- so it doesn't reset before you've studied today)
  day := today;
  if not exists (
    select 1 from public.study_sessions s
     where s.user_id = me and s.ended_at is not null
       and (s.started_at at time zone 'America/New_York')::date = today
  ) then
    day := today - 1;
  end if;
  while exists (
    select 1 from public.study_sessions s
     where s.user_id = me and s.ended_at is not null
       and (s.started_at at time zone 'America/New_York')::date = day
  ) loop
    streak := streak + 1;
    day := day - 1;
  end loop;

  return json_build_object(
    'streak_days', streak,
    'hours_this_week', round(public.hours_between(me, week_start, week_start + interval '1 week'), 4)
  );
end;
$$;
