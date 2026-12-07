-- Faster stats. The week, month, topic and group totals picked sessions with
-- (started_at at time zone 'America/New_York') >= <a New York date>: changing the column first
-- means the (user_id, started_at) index can't be used, so every session someone ever had was read
-- (for each friend, on the leaderboard). Now the date is changed instead:
-- started_at >= <date>::timestamp at time zone 'America/New_York'. Same sessions (the dates are
-- midnights, which never fall in the hour that repeats when the clocks go back), found by the index.
-- The functions are otherwise unchanged; CREATE OR REPLACE keeps their grants.

-- public.get_month_summary (from 20261203000029_stats_to_the_minute.sql): 4 comparison(s)
create or replace function public.get_month_summary(who uuid default null)
returns json
language plpgsql stable set search_path = ''
as $$
declare
  person uuid := public.stats_person(who); -- you, or the friend you're looking at
  month_start timestamp := date_trunc('month', now() at time zone 'America/New_York');
  month_end timestamp := month_start + interval '1 month';
  prev_start timestamp := month_start - interval '1 month';
  total numeric := public.hours_between(person, month_start, month_end);
  prev numeric := public.hours_between(person, prev_start, month_start);
begin
  return json_build_object(
    'month_label', to_char(month_start, 'FMMonth'),
    'compare_label', 'vs ' || to_char(prev_start, 'FMMonth'),
    'total_hours', round(total, 4),
    'change_pct', case when prev > 0 then round((total - prev) / prev * 100)::int else null end,
    'first_weekday', extract(isodow from month_start)::int - 1,  -- 0 = Monday
    'days', (
      select json_agg(round(public.hours_between(person, d, d + interval '1 day'), 4) order by d)
        from generate_series(month_start, month_end - interval '1 day', interval '1 day') d
    ),
    'day_spots', (
      -- null on days under a minute, so the calendar and the spot always agree
      select json_agg(case when round(public.hours_between(person, d, d + interval '1 day') * 60) = 0 then null else (
        select sp.short_name
          from public.study_sessions s
          join public.spots sp on sp.id = s.spot_id
         where s.user_id = person and s.ended_at is not null
           and s.started_at >= (d)::timestamp at time zone 'America/New_York'
           and s.started_at < (d + interval '1 day')::timestamp at time zone 'America/New_York'
         group by sp.short_name
         order by sum(public.session_hours(s)) desc
         limit 1
      ) end order by d)
        from generate_series(month_start, month_end - interval '1 day', interval '1 day') d
    ),
    'by_spot', coalesce((
      select json_agg(json_build_object('name', name, 'hours', hours) order by hours desc)
        from (
          select sp.short_name as name, round(sum(public.session_hours(s)), 4) as hours
            from public.study_sessions s
            join public.spots sp on sp.id = s.spot_id
           where s.user_id = person and s.ended_at is not null
             and s.started_at >= (month_start)::timestamp at time zone 'America/New_York'
             and s.started_at < (month_end)::timestamp at time zone 'America/New_York'
           group by sp.short_name
          having round(sum(public.session_hours(s)) * 60) > 0  -- leave out spots under a minute
        ) x
    ), '[]'::json)
  );
end;
$$;

-- public.get_topic_hours (from 20261204000053_split_topic_hours.sql): 2 comparison(s)
create or replace function public.get_topic_hours(range text, who uuid default null)
returns json
language plpgsql stable set search_path = ''
as $$
declare
  person uuid := public.stats_person(who); -- you, or the friend you're looking at
  now_local timestamp := now() at time zone 'America/New_York';
  period_start timestamp;
  period_end timestamp;
begin
  if range = 'week' then
    period_start := date_trunc('week', now_local);
    period_end := period_start + interval '1 week';
  elsif range = 'month' then
    period_start := date_trunc('month', now_local);
    period_end := period_start + interval '1 month';
  elsif range = 'all' then
    period_start := '-infinity';
    period_end := 'infinity';
  else
    raise exception 'range must be week, month, or all';
  end if;

  return coalesce((
    select json_agg(json_build_object('id', id, 'name', name, 'color', color, 'hours', hours)
                    order by (id is null), hours desc, name)
      from (
        select t.id, t.name, t.color,
               round(sum(public.session_hours(s)
                         / greatest(1, (select count(*) from public.session_topics x where x.session_id = s.id))), 4) as hours
          from public.study_sessions s
          left join public.session_topics st on st.session_id = s.id
          left join public.topics t on t.id = st.topic_id
         where s.user_id = person and s.ended_at is not null
           and s.started_at >= (period_start)::timestamp at time zone 'America/New_York'
           and s.started_at < (period_end)::timestamp at time zone 'America/New_York'
         group by t.id, t.name, t.color
        having round(sum(public.session_hours(s)
                         / greatest(1, (select count(*) from public.session_topics x where x.session_id = s.id))) * 60) > 0
      ) x
  ), '[]'::json);
end;
$$;

-- public.group_leaderboard (from 20261205000068_groups.sql): 1 comparison(s)
create or replace function public.group_leaderboard(group_id uuid, period text default 'week')
returns table (user_id uuid, full_name text, avatar_url text, is_you boolean, hours numeric, sessions integer)
language plpgsql stable security definer set search_path = ''
as $$
declare
  local_now timestamp := now() at time zone 'America/New_York';
  from_local timestamp := case group_leaderboard.period
                            when 'month' then date_trunc('month', local_now)
                            when 'all' then '-infinity'::timestamp
                            else date_trunc('week', local_now) -- Monday
                          end;
begin
  if not public.in_group(group_leaderboard.group_id) then
    raise exception 'Join the group to see its hours';
  end if;
  return query
  select p.id, p.full_name, p.avatar_url, p.id = (select auth.uid()),
         round(coalesce(sum(public.session_hours(s)), 0), 4),
         count(s.id)::int
    from public.group_members m
    join public.profiles p on p.id = m.user_id
    left join public.study_sessions s
      on s.user_id = m.user_id
     and s.ended_at is not null
     and s.started_at >= (from_local)::timestamp at time zone 'America/New_York'
   where m.group_id = group_leaderboard.group_id and m.status = 'member'
   group by p.id, p.full_name, p.avatar_url;
end;
$$;

-- public.group_minutes_between (from 20261205000069_group_links_and_life.sql): 2 comparison(s)
create or replace function public.group_minutes_between(g uuid, from_local timestamp, to_local timestamp)
returns table (user_id uuid, minutes integer)
language sql stable security definer set search_path = ''
as $$
  select m.user_id, coalesce(round(sum(public.session_hours(s)) * 60), 0)::int
    from public.group_members m
    left join public.study_sessions s
      on s.user_id = m.user_id
     and s.ended_at is not null
     and s.started_at >= (group_minutes_between.from_local)::timestamp at time zone 'America/New_York'
     and s.started_at < (group_minutes_between.to_local)::timestamp at time zone 'America/New_York'
   where m.group_id = group_minutes_between.g and m.status = 'member'
   group by m.user_id;
$$;

-- public.hours_between (from 20261201000009_stats_and_cleanup.sql): 2 comparison(s)
create or replace function public.hours_between(uid uuid, from_local timestamp, to_local timestamp)
returns numeric
language sql stable set search_path = ''
as $$
  select coalesce(sum(public.session_hours(s)), 0)
    from public.study_sessions s
   where s.user_id = uid
     and s.ended_at is not null
     and s.started_at >= (from_local)::timestamp at time zone 'America/New_York'
     and s.started_at < (to_local)::timestamp at time zone 'America/New_York';
$$;
