-- 1. The leaderboard's week is Monday–Sunday, like Home and the Sessions chart.
-- 2. The weekly goal and the weekly recap are gone.
-- 3. change_pct is null (instead of 0) when there's nothing to compare with, so the app
--    can hide the "vs last week" badge instead of showing a misleading "0%".

create or replace function public.get_leaderboard()
returns json
language plpgsql stable set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  week_start timestamp := date_trunc('week', now() at time zone 'America/New_York');  -- Monday
  week_end timestamp := week_start + interval '1 week';
begin
  return coalesce((
    select json_agg(json_build_object(
             'id', p.id,
             'full_name', p.full_name,
             'avatar_url', p.avatar_url,
             'is_you', p.id = me,
             'hours', round(public.hours_between(p.id, week_start, week_end), 1)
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

drop function if exists public.get_weekly_recap();
alter table public.profiles drop column if exists weekly_goal_hours;

-- Same as in 20261201000009, except change_pct
create or replace function public.get_hours(range text)
returns json
language plpgsql stable set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  now_local timestamp := now() at time zone 'America/New_York';
  period_start timestamp;
  period_end timestamp;
  prev_start timestamp;
  total numeric;
  prev numeric;
  bars json;
  first_month timestamp;
begin
  if range = 'week' then
    period_start := date_trunc('week', now_local);
    period_end := period_start + interval '1 week';
    prev_start := period_start - interval '1 week';
    select json_agg(json_build_object(
             'label', to_char(d, 'Dy'),
             'hours', round(public.hours_between(me, d, d + interval '1 day'), 1)) order by d)
      into bars
      from generate_series(period_start, period_end - interval '1 day', interval '1 day') d;

  elsif range = 'month' then
    period_start := date_trunc('month', now_local);
    period_end := period_start + interval '1 month';
    prev_start := period_start - interval '1 month';
    -- Wk 1 = days 1–7, Wk 2 = days 8–14, ...
    select json_agg(json_build_object(
             'label', 'Wk ' || (i + 1),
             'hours', round(public.hours_between(
                        me,
                        period_start + i * interval '7 days',
                        least(period_start + (i + 1) * interval '7 days', period_end)), 1)) order by i)
      into bars
      from generate_series(0, (extract(day from period_end - interval '1 day')::int - 1) / 7) i;

  elsif range = 'all' then
    select date_trunc('month', min(s.started_at at time zone 'America/New_York'))
      into first_month
      from public.study_sessions s where s.user_id = me;
    period_start := coalesce(first_month, date_trunc('month', now_local));
    period_end := date_trunc('month', now_local) + interval '1 month';
    prev_start := null;
    select json_agg(json_build_object(
             'label', to_char(m, 'Mon'),
             'hours', round(public.hours_between(me, m, m + interval '1 month'), 1)) order by m)
      into bars
      from generate_series(period_start, period_end - interval '1 month', interval '1 month') m;

  else
    raise exception 'range must be week, month, or all';
  end if;

  total := public.hours_between(me, period_start, period_end);
  prev := case when prev_start is null then 0 else public.hours_between(me, prev_start, period_start) end;

  return json_build_object(
    'total_hours', round(total, 1),
    'change_pct', case when prev > 0 then round((total - prev) / prev * 100)::int else null end,
    'bars', coalesce(bars, '[]'::json)
  );
end;
$$;

-- Same as in 20261201000010, except change_pct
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
    'change_pct', case when prev > 0 then round((total - prev) / prev * 100)::int else null end,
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
