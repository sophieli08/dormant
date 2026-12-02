-- Dormant showcase demo data. Run in the Supabase SQL Editor.
--
-- 1. Put your own account's email on the two lines marked EMAIL below.
-- 2. Run it the day of the showcase (dates are relative to today, and the
--    "studying now" sessions only show for 12 hours). Safe to re-run: it clears
--    the previous demo data first.
--
-- What it does:
--   * makes the demo accounts Maya Patel (test1@dormant-test.upenn.edu) and
--     Jordan Rivera (test2@dormant-test.upenn.edu) your friends
--   * adds ~2 weeks of past study sessions for you, Maya and Jordan, so your streak,
--     the Week / Month / All charts, the leaderboard and friend activity have data
--   * starts sessions for Maya and Jordan right now, so "Friends studying now"
--     and the "N studying" counts show them
--
-- Demo sessions start exactly on the minute; your real sessions never do. To remove
-- all demo data, run only the "clear old demo data" step below.

begin;

create temporary table demo_people on commit drop as
select
  (select id from auth.users where email = lower('YOUR_EMAIL@upenn.edu')) as me,  -- EMAIL
  (select id from auth.users where email = 'test1@dormant-test.upenn.edu') as maya,
  (select id from auth.users where email = 'test2@dormant-test.upenn.edu') as jordan,
  (now() at time zone 'America/New_York')::date as today;

do $$
begin
  if exists (select 1 from demo_people where me is null) then
    raise exception 'No account with that email. Check the EMAIL line at the top.';
  end if;
  if exists (select 1 from demo_people where maya is null or jordan is null) then
    raise exception 'Demo accounts not found (test1/test2@dormant-test.upenn.edu).';
  end if;
end $$;

-- ---------- clear old demo data ----------
delete from public.study_sessions s
 using demo_people p
 where (s.user_id in (p.maya, p.jordan))                                   -- all of the demo accounts' sessions
    or (s.user_id = p.me and s.started_at = date_trunc('minute', s.started_at));  -- your demo sessions only

-- ---------- friends ----------
insert into public.friendships (user_id, friend_id, status)
select p.maya, p.me, 'accepted' from demo_people p
union all select p.jordan, p.me, 'accepted' from demo_people p
union all select p.maya, p.jordan, 'accepted' from demo_people p
on conflict do nothing;

update public.friendships f set status = 'accepted'
  from demo_people p
 where (least(f.user_id, f.friend_id), greatest(f.user_id, f.friend_id)) in (
   (least(p.me, p.maya), greatest(p.me, p.maya)),
   (least(p.me, p.jordan), greatest(p.me, p.jordan)),
   (least(p.maya, p.jordan), greatest(p.maya, p.jordan)));

-- Maya's weekly goal is low enough that "Maya hit her weekly goal" shows by Tuesday
update public.profiles set weekly_goal_hours = 6 where id = (select maya from demo_people);

-- ---------- past sessions ----------
-- spot #1..7 by name, so the same number always means the same place
create temporary table demo_spots on commit drop as
select row_number() over (order by name) as n, id from public.spots;

-- helper: local Philadelphia date + time → timestamptz
create or replace function pg_temp.at_local(d date, hhmm time) returns timestamptz
language sql immutable as $$ select (d + hhmm) at time zone 'America/New_York' $$;

-- You: one afternoon session most days for the past 16 days (day 9 off, so the streak is 8),
-- plus an evening session every other day.
insert into public.study_sessions (user_id, spot_id, project, started_at, ended_at, paused_seconds, mode)
select p.me,
       (select id from demo_spots where n = 1 + d % 7),
       (array['CIS 1200 homework', 'Dormant', 'MATH 1410 problem set', 'ECON 0100 reading', 'Spark Work'])[1 + d % 5],
       pg_temp.at_local(p.today - d, make_time(13 + d % 4, 0, 0)),
       pg_temp.at_local(p.today - d, make_time(13 + d % 4, 0, 0)) + make_interval(mins => 70 + (d * 37) % 110),
       (d % 3) * 300,
       case when d % 2 = 0 then 'focus' else 'open' end
  from demo_people p, generate_series(1, 16) d
 where d <> 9
union all
select p.me,
       (select id from demo_spots where n = 1 + (d + 3) % 7),
       (array['Dormant', 'Midterm review', 'CIS 1200 homework'])[1 + d % 3],
       pg_temp.at_local(p.today - d, '19:00'),
       pg_temp.at_local(p.today - d, '19:00') + make_interval(mins => 45 + (d * 23) % 60),
       0, 'open'
  from demo_people p, generate_series(2, 16, 2) d;

-- Maya: two long sessions a day for 10 days (she'll top the leaderboard and hit her weekly goal).
insert into public.study_sessions (user_id, spot_id, project, started_at, ended_at, paused_seconds, mode)
select p.maya,
       (select id from demo_spots where n = 1 + d % 3),
       'Organic chemistry',
       pg_temp.at_local(p.today - d, slot.start),
       pg_temp.at_local(p.today - d, slot.start) + interval '2 hours',
       600, 'focus'
  from demo_people p, generate_series(1, 10) d,
       (values (time '10:00'), (time '15:00')) slot(start);

-- Jordan: some days, often at the same spot and time as Maya's morning session,
-- so friend activity shows them studying together.
insert into public.study_sessions (user_id, spot_id, project, started_at, ended_at, paused_seconds, mode)
select p.jordan,
       (select id from demo_spots where n = 1 + d % 3),
       'Group study',
       pg_temp.at_local(p.today - d, '10:15'),
       pg_temp.at_local(p.today - d, '10:15') + interval '100 minutes',
       0, 'open'
  from demo_people p, unnest(array[1, 2, 4, 5, 7, 8, 11]) d;

-- ---------- studying right now ----------
insert into public.study_sessions (user_id, spot_id, project, started_at, mode)
select p.maya, (select id from demo_spots where n = 7), 'Organic chemistry',
       date_trunc('minute', now()) - interval '47 minutes', 'focus'
  from demo_people p
union all
select p.jordan, (select id from demo_spots where n = 3), 'Group study',
       date_trunc('minute', now()) - interval '1 hour 20 minutes', 'open'
  from demo_people p;

commit;

-- What was added (should show 3 rows: you, Maya, Jordan)
select pr.full_name, count(*) as sessions,
       round(sum(public.session_hours(s)) filter (where s.ended_at is not null), 1) as finished_hours,
       count(*) filter (where s.ended_at is null) as studying_now
  from public.study_sessions s
  join public.profiles pr on pr.id = s.user_id
  join auth.users u on u.id = s.user_id
 where s.started_at = date_trunc('minute', s.started_at)
   and (u.email like '%@dormant-test.upenn.edu' or u.email = lower('YOUR_EMAIL@upenn.edu'))  -- EMAIL
 group by pr.full_name
 order by pr.full_name;
