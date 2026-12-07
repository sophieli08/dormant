create or replace function public.get_hours(range text, who uuid default null)
returns json
language plpgsql stable set search_path = ''
as $$
declare
  person uuid := public.stats_person(who); -- you, or the friend you're looking at
  now_local timestamp := now() at time zone 'America/New_York';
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
       and s.started_at >= (period_start - interval '1 week') at time zone 'America/New_York'
       and s.ended_at <= (now_local - interval '1 week') at time zone 'America/New_York';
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
    select date_trunc('month', min(s.started_at at time zone 'America/New_York'))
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
$$;

revoke execute on function public.get_hours(text, uuid) from public, anon;
grant execute on function public.get_hours(text, uuid) to authenticated;
