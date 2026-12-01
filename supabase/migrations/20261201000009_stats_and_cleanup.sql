-- Tasks 7 & 8: auto-end forgotten sessions, and stats for Home / Sessions / Friends.
-- All "days" and "weeks" are in Philadelphia time; weeks start on Monday.

-- ---------- forgotten sessions ----------
-- A session left running for over 12 hours is treated as forgotten.
-- 1. Counts and "friends studying now" ignore them (spot_status below, and the app).
-- 2. The owner's app ends them (capped at 12 hours) when it opens or starts a new session.

create or replace function public.end_my_stale_sessions()
returns void
language sql security definer set search_path = ''
as $$
  update public.study_sessions
     set paused_seconds = least(
           paused_seconds + coalesce(
             greatest(0, extract(epoch from (started_at + interval '12 hours') - paused_at))::int, 0),
           43200),
         paused_at = null,
         ended_at = started_at + interval '12 hours'
   where user_id = (select auth.uid())
     and ended_at is null
     and started_at < now() - interval '12 hours';
$$;

revoke execute on function public.end_my_stale_sessions() from public, anon;
grant execute on function public.end_my_stale_sessions() to authenticated;

create or replace view public.spot_status with (security_invoker = false) as
select
  s.id as spot_id,
  (select count(*)::int
     from public.study_sessions ss
    where ss.spot_id = s.id
      and ss.ended_at is null
      and ss.started_at > now() - interval '12 hours') as studying_count,
  case
    when s.opens_at is null or s.closes_at is null then true
    when s.opens_at < s.closes_at then t.now_local >= s.opens_at and t.now_local < s.closes_at
    else t.now_local >= s.opens_at or t.now_local < s.closes_at
  end as is_open
from public.spots s
cross join lateral (select (now() at time zone 'America/New_York')::time as now_local) t;

-- ---------- helpers ----------

-- hours studied in a finished session
create or replace function public.session_hours(s public.study_sessions)
returns numeric
language sql immutable set search_path = ''
as $$
  select greatest(0, extract(epoch from s.ended_at - s.started_at) - s.paused_seconds) / 3600.0;
$$;

-- a user's finished study hours between two local (Philadelphia) times, by session start
create or replace function public.hours_between(uid uuid, from_local timestamp, to_local timestamp)
returns numeric
language sql stable set search_path = ''
as $$
  select coalesce(sum(public.session_hours(s)), 0)
    from public.study_sessions s
   where s.user_id = uid
     and s.ended_at is not null
     and (s.started_at at time zone 'America/New_York') >= from_local
     and (s.started_at at time zone 'America/New_York') <  to_local;
$$;

-- These run as the caller, so RLS still applies: you only ever see your own and
-- your friends' sessions.

-- ---------- Home: streak + hours this week ----------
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
    'hours_this_week', round(public.hours_between(me, week_start, week_start + interval '1 week'), 1)
  );
end;
$$;

-- ---------- Sessions tab: total, % change, chart bars ----------
-- range: 'week' (Mon–Sun bars), 'month' (Wk 1–5 bars), 'all' (one bar per month)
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
    'change_pct', case when prev > 0 then round((total - prev) / prev * 100)::int else 0 end,
    'bars', coalesce(bars, '[]'::json)
  );
end;
$$;

-- ---------- Friends tab: your hours vs. your friends' average this week ----------
create or replace function public.get_weekly_recap()
returns json
language plpgsql stable set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  week_start timestamp := date_trunc('week', now() at time zone 'America/New_York');
  week_end timestamp := week_start + interval '1 week';
begin
  return json_build_object(
    'your_hours', round(public.hours_between(me, week_start, week_end), 1),
    'friend_average', coalesce((
      select round(avg(public.hours_between(f.id, week_start, week_end)), 1)
        from (
          select case when fr.user_id = me then fr.friend_id else fr.user_id end as id
            from public.friendships fr
           where fr.status = 'accepted' and me in (fr.user_id, fr.friend_id)
        ) f
    ), 0)
  );
end;
$$;

revoke execute on function public.session_hours(public.study_sessions) from public, anon;
revoke execute on function public.hours_between(uuid, timestamp, timestamp) from public, anon;
revoke execute on function public.get_home_stats() from public, anon;
revoke execute on function public.get_hours(text) from public, anon;
revoke execute on function public.get_weekly_recap() from public, anon;
grant execute on function public.session_hours(public.study_sessions) to authenticated;
grant execute on function public.hours_between(uuid, timestamp, timestamp) to authenticated;
grant execute on function public.get_home_stats() to authenticated;
grant execute on function public.get_hours(text) to authenticated;
grant execute on function public.get_weekly_recap() to authenticated;
