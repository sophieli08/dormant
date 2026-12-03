-- Sessions stats to the minute: the app now shows "2h 54m" instead of "2.9h", so the stats
-- functions round hours to 4 decimals (well under a second) instead of 1 (6 minutes).
-- Same functions as 20261203000024_friend_profiles.sql otherwise; days, spots and topics under
-- a minute are still left out, so nothing shows "0m".

-- ---------- get_hours ----------

create or replace function public.get_hours(range text, who uuid default null)
returns json
language plpgsql stable set search_path = ''
as $$
declare
  person uuid := public.stats_person(who); -- you, or the friend you're looking at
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
             'hours', round(public.hours_between(person, d, d + interval '1 day'), 4)) order by d)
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
                        person,
                        period_start + i * interval '7 days',
                        least(period_start + (i + 1) * interval '7 days', period_end)), 4)) order by i)
      into bars
      from generate_series(0, (extract(day from period_end - interval '1 day')::int - 1) / 7) i;

  elsif range = 'all' then
    select date_trunc('month', min(s.started_at at time zone 'America/New_York'))
      into first_month
      from public.study_sessions s where s.user_id = person;
    period_start := coalesce(first_month, date_trunc('month', now_local));
    period_end := date_trunc('month', now_local) + interval '1 month';
    prev_start := null;
    select json_agg(json_build_object(
             'label', to_char(m, 'Mon'),
             'hours', round(public.hours_between(person, m, m + interval '1 month'), 4)) order by m)
      into bars
      from generate_series(period_start, period_end - interval '1 month', interval '1 month') m;

  else
    raise exception 'range must be week, month, or all';
  end if;

  total := public.hours_between(person, period_start, period_end);
  prev := case when prev_start is null then 0 else public.hours_between(person, prev_start, period_start) end;

  return json_build_object(
    'total_hours', round(total, 4),
    'change_pct', case when prev > 0 then round((total - prev) / prev * 100)::int else null end,
    'bars', coalesce(bars, '[]'::json)
  );
end;
$$;

revoke execute on function public.get_hours(text, uuid) from public, anon;
grant execute on function public.get_hours(text, uuid) to authenticated;

-- ---------- get_month_summary ----------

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
          select sp.short_name as name, round(sum(public.session_hours(s)), 4) as hours
            from public.study_sessions s
            join public.spots sp on sp.id = s.spot_id
           where s.user_id = person and s.ended_at is not null
             and (s.started_at at time zone 'America/New_York') >= month_start
             and (s.started_at at time zone 'America/New_York') < month_end
           group by sp.short_name
          having round(sum(public.session_hours(s)) * 60) > 0  -- leave out spots under a minute
        ) x
    ), '[]'::json)
  );
end;
$$;

revoke execute on function public.get_month_summary(uuid) from public, anon;
grant execute on function public.get_month_summary(uuid) to authenticated;

-- ---------- get_all_time_summary ----------

create or replace function public.get_all_time_summary(who uuid default null)
returns json
language plpgsql stable set search_path = ''
as $$
declare
  person uuid := public.stats_person(who); -- you, or the friend you're looking at
  first_local timestamp;
begin
  select min(s.started_at at time zone 'America/New_York') into first_local
    from public.study_sessions s where s.user_id = person and s.ended_at is not null;

  return (
    with done as (
      select s.*, public.session_hours(s) as hours
        from public.study_sessions s
       where s.user_id = person and s.ended_at is not null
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
      select sp.short_name as name, sp.image_url, round(sum(d.hours), 4) as hours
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
      'total_hours', coalesce((select round(sum(hours), 4) from done), 0),
      'sessions', (select count(*) from done),
      'longest_streak_days', coalesce((select max(len) from runs), 0),
      'longest_session_hours', coalesce((select round(max(hours), 4) from done), 0),
      'average_session_hours', coalesce((select round(avg(hours), 4) from done), 0),
      'favorite_spot', (select json_build_object('name', name, 'image_url', image_url, 'hours', hours) from fav)
    )
  );
end;
$$;

revoke execute on function public.get_all_time_summary(uuid) from public, anon;
grant execute on function public.get_all_time_summary(uuid) to authenticated;

-- ---------- get_topic_hours ----------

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
        select t.id, t.name, t.color, round(sum(public.session_hours(s)), 4) as hours
          from public.study_sessions s
          left join public.session_topics st on st.session_id = s.id
          left join public.topics t on t.id = st.topic_id
         where s.user_id = person and s.ended_at is not null
           and (s.started_at at time zone 'America/New_York') >= period_start
           and (s.started_at at time zone 'America/New_York') < period_end
         group by t.id, t.name, t.color
        having round(sum(public.session_hours(s)) * 60) > 0
      ) x
  ), '[]'::json);
end;
$$;

revoke execute on function public.get_topic_hours(text, uuid) from public, anon;
grant execute on function public.get_topic_hours(text, uuid) to authenticated;
