-- Backend for the newer screens: focus mode, Month / All-time stats, the friends leaderboard,
-- and the Quiet filter. Times and days are in Philadelphia time.

-- ---------- focus mode ----------

-- The app may set the mode when starting a session ('open' or 'focus', see 007).
grant insert (mode) on public.study_sessions to authenticated;

-- Focus mode: end the current break now. Moves started_at back by the time left in the
-- break so the next 25-minute block starts immediately. The server works out how much
-- break is left from its own clock, so this can't be used to add study time.
create or replace function public.skip_break(session_id uuid, seconds_left int)
returns public.study_sessions
language plpgsql security definer set search_path = ''
as $$
declare
  s public.study_sessions;
  elapsed int;
  in_block int;
  break_left int;
begin
  select * into s from public.study_sessions
   where id = session_id and user_id = (select auth.uid()) and ended_at is null
   for update;
  if not found then raise exception 'This session has already ended'; end if;
  if s.mode <> 'focus' then raise exception 'Breaks are only in focus mode'; end if;
  if s.paused_at is not null then raise exception 'Resume the session first'; end if;

  -- same math as src/lib/pomodoro.ts: 25 min focus + 5 min break, repeating
  elapsed := floor(extract(epoch from now() - s.started_at))::int - s.paused_seconds;
  in_block := elapsed % (30 * 60);
  if in_block < 25 * 60 then
    return s; -- not on a break (anymore): nothing to skip
  end if;
  break_left := 30 * 60 - in_block;

  update public.study_sessions
     set started_at = started_at - make_interval(secs => least(greatest(seconds_left, 0), break_left))
   where id = s.id
  returning * into s;
  return s;
end;
$$;

revoke execute on function public.skip_break(uuid, int) from public, anon;
grant execute on function public.skip_break(uuid, int) to authenticated;

-- ---------- Sessions tab: Month ----------
create or replace function public.get_month_summary()
returns json
language plpgsql stable set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  month_start timestamp := date_trunc('month', now() at time zone 'America/New_York');
  month_end timestamp := month_start + interval '1 month';
  prev_start timestamp := month_start - interval '1 month';
  total numeric := public.hours_between(me, month_start, month_end);
  prev numeric := public.hours_between(me, prev_start, month_start);
begin
  return json_build_object(
    'month_label', to_char(month_start, 'FMMonth'),
    'compare_label', 'vs ' || to_char(prev_start, 'FMMonth'),
    'total_hours', round(total, 1),
    'change_pct', case when prev > 0 then round((total - prev) / prev * 100)::int else 0 end,
    'first_weekday', extract(isodow from month_start)::int - 1,  -- 0 = Monday
    'days', (
      select json_agg(round(public.hours_between(me, d, d + interval '1 day'), 1) order by d)
        from generate_series(month_start, month_end - interval '1 day', interval '1 day') d
    ),
    'day_spots', (
      -- null on days that show 0 hours, so the calendar and the spot always agree
      select json_agg(case when round(public.hours_between(me, d, d + interval '1 day'), 1) = 0 then null else (
        select sp.short_name
          from public.study_sessions s
          join public.spots sp on sp.id = s.spot_id
         where s.user_id = me and s.ended_at is not null
           and (s.started_at at time zone 'America/New_York') >= d
           and (s.started_at at time zone 'America/New_York') < d + interval '1 day'
         group by sp.short_name
         order by sum(public.session_hours(s)) desc
         limit 1
      ) end order by d)
        from generate_series(month_start, month_end - interval '1 day', interval '1 day') d
    ),
    'by_spot', coalesce((
      select json_agg(json_build_object('name', name, 'hours', hours) order by hours desc)
        from (
          select sp.short_name as name, round(sum(public.session_hours(s)), 1) as hours
            from public.study_sessions s
            join public.spots sp on sp.id = s.spot_id
           where s.user_id = me and s.ended_at is not null
             and (s.started_at at time zone 'America/New_York') >= month_start
             and (s.started_at at time zone 'America/New_York') < month_end
           group by sp.short_name
          having round(sum(public.session_hours(s)), 1) > 0  -- leave out spots that show 0h
        ) x
    ), '[]'::json)
  );
end;
$$;

-- ---------- Sessions tab: All time ----------
create or replace function public.get_all_time_summary()
returns json
language plpgsql stable set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  first_local timestamp;
begin
  select min(s.started_at at time zone 'America/New_York') into first_local
    from public.study_sessions s where s.user_id = me and s.ended_at is not null;

  return (
    with done as (
      select s.*, public.session_hours(s) as hours
        from public.study_sessions s
       where s.user_id = me and s.ended_at is not null
    ),
    days as (
      select distinct (started_at at time zone 'America/New_York')::date as day from done
    ),
    runs as (
      select count(*) as len
        from (select day, day - (row_number() over (order by day))::int as grp from days) g
       group by grp
    ),
    fav as (
      select sp.short_name as name, sp.image_url, round(sum(d.hours), 1) as hours
        from done d join public.spots sp on sp.id = d.spot_id
       group by sp.id, sp.short_name, sp.image_url
       order by sum(d.hours) desc
       limit 1
    )
    select json_build_object(
      'since_label', case
        when first_local is null then 'No sessions yet'
        when extract(year from first_local) = extract(year from now() at time zone 'America/New_York')
          then 'Since ' || to_char(first_local, 'FMMonth')
        else 'Since ' || to_char(first_local, 'FMMonth YYYY') end,
      'total_hours', coalesce((select round(sum(hours), 1) from done), 0),
      'sessions', (select count(*) from done),
      'longest_streak_days', coalesce((select max(len) from runs), 0),
      'longest_session_hours', coalesce((select round(max(hours), 1) from done), 0),
      'average_session_hours', coalesce((select round(avg(hours), 1) from done), 0),
      'favorite_spot', (select json_build_object('name', name, 'image_url', image_url, 'hours', hours) from fav)
    )
  );
end;
$$;

-- ---------- Friends tab: leaderboard ----------
-- You and your accepted friends with study hours this week. This leaderboard's week is
-- Sunday–Saturday (see docs/BACKEND_TASKS.md). Also returns each person's weekly goal and
-- their last finished session this week, for "hit their weekly goal" activity items.
create or replace function public.get_leaderboard()
returns json
language plpgsql stable set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  -- shift by a day so date_trunc's Monday-start week becomes Sunday-start
  week_start timestamp := date_trunc('week', (now() at time zone 'America/New_York') + interval '1 day') - interval '1 day';
  week_end timestamp := week_start + interval '1 week';
begin
  return coalesce((
    select json_agg(json_build_object(
             'id', p.id,
             'full_name', p.full_name,
             'avatar_url', p.avatar_url,
             'is_you', p.id = me,
             'hours', round(public.hours_between(p.id, week_start, week_end), 1),
             'weekly_goal_hours', p.weekly_goal_hours,
             'last_ended_at', (
               select max(s.ended_at) from public.study_sessions s
                where s.user_id = p.id and s.ended_at is not null
                  and (s.started_at at time zone 'America/New_York') >= week_start
             )
           ))
      from public.profiles p
     where p.id = me
        or exists (
          select 1 from public.friendships f
           where f.status = 'accepted'
             and ((f.user_id = me and f.friend_id = p.id) or (f.friend_id = me and f.user_id = p.id))
        )
  ), '[]'::json);
end;
$$;

revoke execute on function public.get_month_summary() from public, anon;
revoke execute on function public.get_all_time_summary() from public, anon;
revoke execute on function public.get_leaderboard() from public, anon;
grant execute on function public.get_month_summary() to authenticated;
grant execute on function public.get_all_time_summary() to authenticated;
grant execute on function public.get_leaderboard() to authenticated;

-- ---------- Explore: Quiet filter ----------
-- Tag the quiet spots (the "quiet" feature is allowed since 006).
update public.spots
   set features = array_append(features, 'quiet')
 where name in ('Van Pelt-Dietrich Library Center', 'Fisher Fine Arts Library')
   and not ('quiet' = any(features));
