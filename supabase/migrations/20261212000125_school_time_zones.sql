-- Each school keeps its own clock (schools.time_zone), so Rice in Houston works on Central time.
--   * your stats, streaks, weeks and badges: your school's clock
--   * a spot's "open now": the spot's school's clock
--   * a group's week, streak and Monday recap: the clock of the school of whoever made the group
-- Penn and Georgia Tech are on Eastern time, as before, so nothing changes for them.

create or replace function public.school_tz(school text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select sc.time_zone from public.schools sc where sc.id = school), 'America/New_York');
$$;

create or replace function public.tz_of(uid uuid)
returns text language sql stable security definer set search_path = '' as $$
  select public.school_tz((select p.school_id from public.profiles p where p.id = uid));
$$;

create or replace function public.group_tz(g uuid)
returns text language sql stable security definer set search_path = '' as $$
  select public.tz_of((select x.owner_id from public.groups x where x.id = g));
$$;

revoke all on function public.tz_of(uuid), public.group_tz(uuid) from public, anon;
grant execute on function public.tz_of(uuid), public.group_tz(uuid) to authenticated, service_role;
grant execute on function public.school_tz(text) to anon, authenticated, service_role; -- "open now" works logged out too

CREATE OR REPLACE FUNCTION public.get_all_time_summary(who uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  person uuid := public.stats_person(who); -- you, or the friend you're looking at
  local_tz text := public.tz_of(person); -- their school's clock
  first_local timestamp;
begin
  select min(s.started_at at time zone local_tz) into first_local
    from public.study_sessions s where s.user_id = person and s.ended_at is not null;

  return (
    with done as (
      select s.*, public.session_hours(s) as hours
        from public.study_sessions s
       where s.user_id = person and s.ended_at is not null
    ),
    days as (
      select distinct (started_at at time zone local_tz)::date as day from done
    ),
    runs as (
      select count(*) as len
        from (select day, day - (row_number() over (order by day))::int as grp from days) g
       group by grp
    ),
    fav as (
      select sp.short_name as name, sp.image_url, round(sum(h.hours), 4) as hours
        from public.study_sessions s
        cross join lateral public.session_spot_hours(s) h
        join public.spots sp on sp.id = h.spot_id
       where s.user_id = person and s.ended_at is not null
       group by sp.id, sp.short_name, sp.image_url
       order by sum(h.hours) desc
       limit 1
    )
    select json_build_object(
      'since_label', case
        when first_local is null then 'No sessions yet'
        when extract(year from first_local) = extract(year from now() at time zone local_tz)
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
$function$;

CREATE OR REPLACE FUNCTION public.get_hours(range text, who uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  person uuid := public.stats_person(who); -- you, or the friend you're looking at
  local_tz text := public.tz_of(person); -- their school's clock
  now_local timestamp := now() at time zone local_tz;
  period_start timestamp;
  period_end timestamp;
  total numeric;
  prev numeric;
  bars json;
  first_month timestamp;
begin
  if range = 'week' then
    period_start := date_trunc('week', now_local);
    period_end := period_start + interval '1 week';
    -- Reconstruct the total that would have been visible at the same local time last week.
    -- Running sessions only enter the stats once they finish.
    select coalesce(sum(public.session_hours(s)), 0) into prev
      from public.study_sessions s
     where s.user_id = person
       and s.started_at >= (period_start - interval '1 week') at time zone local_tz
       and s.ended_at <= (now_local - interval '1 week') at time zone local_tz;
    select json_agg(json_build_object(
             'label', to_char(d, 'Dy'),
             'hours', round(public.hours_between(person, d, d + interval '1 day'), 4)) order by d)
      into bars
      from generate_series(period_start, period_end - interval '1 day', interval '1 day') d;

  elsif range = 'month' then
    period_start := date_trunc('month', now_local);
    period_end := period_start + interval '1 month';
    prev := public.hours_between(person, period_start - interval '1 month', period_start);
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
    select date_trunc('month', min(s.started_at at time zone local_tz))
      into first_month
      from public.study_sessions s where s.user_id = person;
    period_start := coalesce(first_month, date_trunc('month', now_local));
    period_end := date_trunc('month', now_local) + interval '1 month';
    prev := 0;
    select json_agg(json_build_object(
             'label', to_char(m, 'Mon'),
             'hours', round(public.hours_between(person, m, m + interval '1 month'), 4)) order by m)
      into bars
      from generate_series(period_start, period_end - interval '1 month', interval '1 month') m;

  else
    raise exception 'range must be week, month, or all';
  end if;

  total := public.hours_between(person, period_start, period_end);

  return json_build_object(
    'total_hours', round(total, 4),
    'change_pct', case when prev > 0 then round((total - prev) / prev * 100)::int else null end,
    'bars', coalesce(bars, '[]'::json)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_month_summary(who uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  person uuid := public.stats_person(who); -- you, or the friend you're looking at
  local_tz text := public.tz_of(person); -- their school's clock
  month_start timestamp := date_trunc('month', now() at time zone local_tz);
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
          cross join lateral public.session_spot_hours(s) h
          join public.spots sp on sp.id = h.spot_id
         where s.user_id = person and s.ended_at is not null
           and s.started_at >= (d)::timestamp at time zone local_tz
           and s.started_at < (d + interval '1 day')::timestamp at time zone local_tz
         group by sp.short_name
         order by sum(h.hours) desc
         limit 1
      ) end order by d)
        from generate_series(month_start, month_end - interval '1 day', interval '1 day') d
    ),
    'by_spot', coalesce((
      select json_agg(json_build_object('name', name, 'hours', hours) order by hours desc)
        from (
          select sp.short_name as name, round(sum(h.hours), 4) as hours
            from public.study_sessions s
            cross join lateral public.session_spot_hours(s) h
            join public.spots sp on sp.id = h.spot_id
           where s.user_id = person and s.ended_at is not null
             and s.started_at >= (month_start)::timestamp at time zone local_tz
             and s.started_at < (month_end)::timestamp at time zone local_tz
           group by sp.short_name
          having round(sum(h.hours) * 60) > 0  -- leave out spots under a minute
        ) x
    ), '[]'::json)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_topic_hours(range text, who uuid DEFAULT NULL::uuid)
 RETURNS json
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  person uuid := public.stats_person(who); -- you, or the friend you're looking at
  local_tz text := public.tz_of(person); -- their school's clock
  now_local timestamp := now() at time zone local_tz;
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
           and s.started_at >= (period_start)::timestamp at time zone local_tz
           and s.started_at < (period_end)::timestamp at time zone local_tz
         group by t.id, t.name, t.color
        having round(sum(public.session_hours(s)
                         / greatest(1, (select count(*) from public.session_topics x where x.session_id = s.id))) * 60) > 0
      ) x
  ), '[]'::json);
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_home_stats()
 RETURNS json
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  me uuid := (select auth.uid());
  local_tz text := public.tz_of(me); -- your school's clock
  today date := (now() at time zone local_tz)::date;
  week_start timestamp := date_trunc('week', now() at time zone local_tz);
  day date;
  streak int := 0;
begin
  -- streak = consecutive days with a finished session, ending today (or yesterday,
  -- so it doesn't reset before you've studied today)
  day := today;
  if not exists (
    select 1 from public.study_sessions s
     where s.user_id = me and s.ended_at is not null
       and (s.started_at at time zone local_tz)::date = today
  ) then
    day := today - 1;
  end if;
  while exists (
    select 1 from public.study_sessions s
     where s.user_id = me and s.ended_at is not null
       and (s.started_at at time zone local_tz)::date = day
  ) loop
    streak := streak + 1;
    day := day - 1;
  end loop;

  return json_build_object(
    'streak_days', streak,
    'hours_this_week', round(public.hours_between(me, week_start, week_start + interval '1 week'), 1)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_leaderboard()
 RETURNS json
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  me uuid := (select auth.uid());
  local_tz text := public.tz_of(me); -- your school's clock
  week_start timestamp := date_trunc('week', now() at time zone local_tz);  -- Monday
  week_end timestamp := week_start + interval '1 week';
begin
  return coalesce((
    select json_agg(json_build_object(
             'id', p.id,
             'full_name', p.full_name,
             'avatar_url', p.avatar_url,
             'is_you', p.id = me,
             'hours', round(public.hours_between(p.id, week_start, week_end), 4)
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
$function$;

CREATE OR REPLACE FUNCTION public.badges_for(person uuid DEFAULT NULL::uuid)
 RETURNS TABLE(key text, tier integer, progress numeric, next_at integer, earned_on date, tier_on date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with who as (
    select public.stats_person(person) as id -- you or a friend; anyone else gets an error
  ),
  s as ( -- the sessions that count: over, with 15+ minutes studied
    select s.id, s.spot_id, s.started_at, s.ended_at,
           (s.started_at at time zone (select public.tz_of(w.id) from who w)) as local_start,
           (s.ended_at at time zone (select public.tz_of(w.id) from who w)) as local_end,
           extract(epoch from s.ended_at - s.started_at) - coalesce(s.paused_seconds, 0) as secs,
           (coalesce(s.timelapse_frames, 0) > 0 or s.timelapse_video is not null) as timelapse
      from public.study_sessions s
     where s.user_id = (select id from who)
       and s.ended_at is not null
       and extract(epoch from s.ended_at - s.started_at) - coalesce(s.paused_seconds, 0) >= 900
  ),
  first_visit as ( -- each public spot, and when you first studied there
    select sp.id, sp.name, sp.building, min(s.started_at) as at
      from s join public.spots sp on sp.id = s.spot_id
     where sp.is_public and not sp.is_dorm
     group by sp.id, sp.name, sp.building
  ),
  days as ( -- the days you studied
    select distinct s.local_start::date as d from s
  ),
  events (key, value, on_day) as (
    -- Hill explorer: different Hill spots
    select 'hill_explorer', row_number() over (order by f.at)::numeric, (f.at at time zone (select public.tz_of(w.id) from who w))::date
      from first_visit f where f.building = 'Hill College House'
    union all
    -- Library tour: Van Pelt (any floor) and Fisher Fine Arts
    select 'library_tour', row_number() over (order by l.at)::numeric, (l.at at time zone (select public.tz_of(w.id) from who w))::date
      from (select coalesce(f.building, f.name) as library, min(f.at) as at
              from first_visit f
             where coalesce(f.building, f.name) in ('Van Pelt Library', 'Fisher Fine Arts Library')
             group by 1) l
    union all
    -- Rooftops: the high rise rooftops
    select 'rooftops', row_number() over (order by f.at)::numeric, (f.at at time zone (select public.tz_of(w.id) from who w))::date
      from first_visit f where f.name ilike '%rooftop%'
    union all
    -- Campus explorer: different spots
    select 'explorer', row_number() over (order by f.at)::numeric, (f.at at time zone (select public.tz_of(w.id) from who w))::date
      from first_visit f
    union all
    -- Night owl: sessions that run past midnight (or start between midnight and 4am)
    select 'night_owl', row_number() over (order by s.started_at)::numeric, s.local_end::date
      from s where s.local_end::date > s.local_start::date or s.local_start::time < time '04:00'
    union all
    -- Early bird: sessions started between 4 and 7am
    select 'early_bird', row_number() over (order by s.started_at)::numeric, s.local_start::date
      from s where s.local_start::time >= time '04:00' and s.local_start::time < time '07:00'
    union all
    -- Marathon: one session's hours
    select 'marathon', (s.secs / 3600)::numeric, s.local_end::date from s
    union all
    -- Bookworm: hours in all, adding up session by session
    select 'bookworm', (sum(s.secs) over (order by s.ended_at, s.id) / 3600)::numeric, s.local_end::date from s
    union all
    -- Streak: day n of a run of days in a row
    select 'streak', row_number() over (partition by r.grp order by r.d)::numeric, r.d
      from (select days.d, days.d - (row_number() over (order by days.d))::int as grp from days) r
    union all
    -- Weekend warrior: weekends with both Saturday and Sunday
    select 'weekend', row_number() over (order by w.sat)::numeric, w.sat + 1
      from (select days.d - (extract(dow from days.d) = 0)::int as sat
              from days where extract(dow from days.d) in (0, 6)
             group by 1 having count(*) = 2) w
    union all
    -- Study buddy: sessions with a friend tagged
    select 'study_buddy', row_number() over (order by s.started_at)::numeric, s.local_start::date
      from s where exists (select 1 from public.session_mates m where m.session_id = s.id)
    union all
    -- Filmmaker: sessions with a timelapse
    select 'filmmaker', row_number() over (order by s.started_at)::numeric, s.local_start::date
      from s where s.timelapse
  ),
  defs (key, thresholds, ord) as ( -- the same thresholds as src/lib/badges.ts
    values ('hill_explorer', array[3, 5], 1),
           ('library_tour', array[2], 2),
           ('rooftops', array[1, 3], 3),
           ('explorer', array[5, 10, 20], 4),
           ('streak', array[7, 30, 100], 5),
           ('bookworm', array[10, 50, 100, 250], 6),
           ('marathon', array[4, 6, 8], 7),
           ('night_owl', array[1, 10, 25], 8),
           ('early_bird', array[1, 10, 25], 9),
           ('weekend', array[1, 5, 10], 10),
           ('study_buddy', array[1, 10, 25], 11),
           ('filmmaker', array[1, 10, 25], 13)
  ),
  best as (
    select e.key, max(e.value) as value from events e group by e.key
  ),
  tiers as (
    select d.key, d.thresholds, d.ord, coalesce(b.value, 0) as value,
           (select count(*) from unnest(d.thresholds) t where t <= coalesce(b.value, 0))::int as tier
      from defs d left join best b on b.key = d.key
  )
  select t.key,
         t.tier,
         round(t.value, 2) as progress,
         (select min(x) from unnest(t.thresholds) x where x > t.value)::int as next_at,
         (select min(e.on_day) from events e where e.key = t.key and e.value >= t.thresholds[1]) as earned_on,
         (select min(e.on_day) from events e where e.key = t.key and e.value >= t.thresholds[greatest(t.tier, 1)]) as tier_on
    from tiers t
   -- Hill explorer, Library tour and Rooftops are about Penn's places: only for Penn students
   where t.key not in ('hill_explorer', 'library_tour', 'rooftops')
      or (select p.school_id from public.profiles p where p.id = (select w.id from who w)) = 'penn'
   order by t.ord;
$function$;

CREATE OR REPLACE FUNCTION public.hours_between(uid uuid, from_local timestamp without time zone, to_local timestamp without time zone)
 RETURNS numeric
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(sum(public.session_hours(s)), 0)
    from public.study_sessions s
   where s.user_id = uid
     and s.ended_at is not null
     and s.started_at >= (from_local)::timestamp at time zone public.tz_of(uid)
     and s.started_at < (to_local)::timestamp at time zone public.tz_of(uid);
$function$;

CREATE OR REPLACE FUNCTION public.group_leaderboard(group_id uuid, period text DEFAULT 'week'::text)
 RETURNS TABLE(user_id uuid, full_name text, avatar_url text, is_you boolean, hours numeric, sessions integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  local_tz text := public.group_tz(group_leaderboard.group_id);
  local_now timestamp := now() at time zone local_tz;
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
     and s.started_at >= (from_local)::timestamp at time zone local_tz
   where m.group_id = group_leaderboard.group_id and m.status = 'member'
   group by p.id, p.full_name, p.avatar_url;
end;
$function$;

CREATE OR REPLACE FUNCTION public.group_minutes_between(g uuid, from_local timestamp without time zone, to_local timestamp without time zone)
 RETURNS TABLE(user_id uuid, minutes integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.user_id, coalesce(round(sum(public.session_hours(s)) * 60), 0)::int
    from public.group_members m
    left join public.study_sessions s
      on s.user_id = m.user_id
     and s.ended_at is not null
     and s.started_at >= (group_minutes_between.from_local)::timestamp at time zone public.group_tz(g)
     and s.started_at < (group_minutes_between.to_local)::timestamp at time zone public.group_tz(g)
   where m.group_id = group_minutes_between.g and m.status = 'member'
   group by m.user_id;
$function$;

CREATE OR REPLACE FUNCTION public.group_streak_of(g uuid)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  local_tz text := public.group_tz(g);
  today date := (now() at time zone local_tz)::date;
  days date[];
  d date;
  n int := 0;
  studied_today boolean;
begin
  select coalesce(array_agg(distinct (s.started_at at time zone local_tz)::date), '{}')
    into days
    from public.group_members m
    join public.study_sessions s on s.user_id = m.user_id
   where m.group_id = g and m.status = 'member'
     and s.started_at > now() - interval '400 days'
     and (s.ended_at is not null or s.started_at > now() - interval '12 hours');
  studied_today := today = any (days);
  d := case when studied_today then today else today - 1 end;
  while d = any (days) loop
    n := n + 1;
    d := d - 1;
  end loop;
  return json_build_object('days', n, 'today', studied_today);
end;
$function$;

CREATE OR REPLACE FUNCTION public.post_weekly_recaps()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  this_week timestamp; -- Monday, on each group's clock
  g uuid;
  total int;
  winner record;
  riser record;
  streak int;
  line text;
  posted int := 0;
begin
  for g in
    select x.id from public.groups x
     where (select count(*) from public.group_members m where m.group_id = x.id and m.status = 'member') >= 2
  loop
    this_week := date_trunc('week', now() at time zone public.group_tz(g));
    continue when exists (
      select 1 from public.group_messages r
       where r.group_id = g and r.kind = 'recap' and r.created_at >= (this_week at time zone public.group_tz(g)));
    select coalesce(sum(h.minutes), 0) into total from public.group_minutes_between(g, this_week - interval '7 days', this_week) h;
    continue when total = 0;

    select h.user_id, h.minutes into winner
      from public.group_minutes_between(g, this_week - interval '7 days', this_week) h
     order by h.minutes desc, h.user_id limit 1;

    select a.user_id, a.minutes - coalesce(b.minutes, 0) as up into riser
      from public.group_minutes_between(g, this_week - interval '7 days', this_week) a
      left join public.group_minutes_between(g, this_week - interval '14 days', this_week - interval '7 days') b on b.user_id = a.user_id
     where a.user_id <> winner.user_id and a.minutes - coalesce(b.minutes, 0) >= 30
     order by up desc, a.user_id limit 1;

    streak := (public.group_streak_of(g)->>'days')::int;

    line := 'Last week: '
         || case when total >= 600 then round(total / 60.0) || 'h' else public.short_duration(total) end
         || ' together. ' || public.first_names(array[winner.user_id]) || ' won with ' || public.short_duration(winner.minutes)
         || coalesce(', ' || public.first_names(array[riser.user_id]) || '’s up ' || public.short_duration(riser.up), '')
         || '.'
         || case when streak >= 2 then ' ' || streak || '-day streak.' else '' end;

    insert into public.group_messages (group_id, sender_id, kind, body) values (g, null, 'recap', line);
    posted := posted + 1;
  end loop;
  return posted;
end;
$function$;

CREATE OR REPLACE FUNCTION public.spot_is_open(s spots)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  now_local timestamp := now() at time zone public.school_tz(s.school_id);
  t time := now_local::time;
begin
  return exists (
           select 1 from public.spot_day_ranges(s, now_local::date) r
            where r.opens is null or r.closes is null                         -- 24 hours
               or (r.opens < r.closes and t >= r.opens and t < r.closes)
               or (r.opens >= r.closes and t >= r.opens))                     -- open past midnight
      or exists (
           select 1 from public.spot_day_ranges(s, now_local::date - 1) r
            where r.opens is not null and r.closes is not null
              and r.opens >= r.closes and t < r.closes);                      -- yesterday's, past midnight
end;
$function$;
