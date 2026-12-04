-- Hours by topic: a session with several topics is split equally between them (an hour on
-- CIS 1200 and WRIT 0250 counts half an hour each), instead of the full hour toward each, so the
-- topics add up to the time you actually studied. Otherwise the same as
-- 20261203000029_stats_to_the_minute.sql.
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
           and (s.started_at at time zone 'America/New_York') >= period_start
           and (s.started_at at time zone 'America/New_York') < period_end
         group by t.id, t.name, t.color
        having round(sum(public.session_hours(s)
                         / greatest(1, (select count(*) from public.session_topics x where x.session_id = s.id))) * 60) > 0
      ) x
  ), '[]'::json);
end;
$$;

revoke execute on function public.get_topic_hours(text, uuid) from public, anon;
grant execute on function public.get_topic_hours(text, uuid) to authenticated;
