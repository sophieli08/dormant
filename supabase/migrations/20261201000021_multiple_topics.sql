-- Several topics per session ("CIS 1200" + "Group project"), and hours per topic for the Sessions tab.
-- Replaces study_sessions.topic_id (from 20261201000020) with a link table; existing topics are copied over.

create table if not exists public.session_topics (
  session_id uuid not null references public.study_sessions on delete cascade,
  topic_id uuid not null references public.topics on delete cascade, -- deleting a topic just unlinks it
  primary key (session_id, topic_id)
);
create index if not exists session_topics_topic on public.session_topics (topic_id);

alter table public.session_topics enable row level security;

-- You can see a session's topics when you can see the session (yours, or a friend's, by study_sessions' rules)
create policy "Topics of sessions you can see"
  on public.session_topics for select to authenticated
  using (exists (select 1 from public.study_sessions s where s.id = session_id));

grant select on public.session_topics to authenticated;
-- no insert/delete for the app: topics are set with set_session_topics() below

-- Copy each session's single topic over, then remove the old column and its trigger
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'study_sessions' and column_name = 'topic_id') then
    insert into public.session_topics (session_id, topic_id)
    select id, topic_id from public.study_sessions where topic_id is not null
    on conflict do nothing;
  end if;
end;
$$;
drop trigger if exists check_session_topic on public.study_sessions;
drop function if exists public.check_session_topic();
alter table public.study_sessions drop column if exists topic_id;

-- Set a session's topics (replaces what it had). Only your own session, only your own topics, at most 5.
-- Using a topic moves it to the top of your list (last_used_at).
create or replace function public.set_session_topics(session_id uuid, topic_ids uuid[])
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  ids uuid[] := array(select distinct unnest(coalesce(topic_ids, '{}')));
begin
  if not exists (select 1 from public.study_sessions s where s.id = session_id and s.user_id = me) then
    raise exception 'Session not found';
  end if;
  if cardinality(ids) > 5 then
    raise exception 'Pick at most 5 topics';
  end if;
  if exists (select 1 from unnest(ids) t(id) where not exists (
               select 1 from public.topics tp where tp.id = t.id and tp.user_id = me)) then
    raise exception 'That topic isn''t yours';
  end if;

  delete from public.session_topics st where st.session_id = set_session_topics.session_id;
  insert into public.session_topics (session_id, topic_id) select set_session_topics.session_id, unnest(ids);
  update public.topics set last_used_at = now() where id = any(ids);
end;
$$;

revoke execute on function public.set_session_topics(uuid, uuid[]) from public, anon;
grant execute on function public.set_session_topics(uuid, uuid[]) to authenticated;

-- Your hours per topic for 'week' (Mon–Sun), 'month' or 'all', most first, plus untagged time
-- (id null). A session with two topics counts fully toward both. Philadelphia time, finished sessions.
create or replace function public.get_topic_hours(range text)
returns json
language plpgsql stable set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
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
        select t.id, t.name, t.color, round(sum(public.session_hours(s)), 1) as hours
          from public.study_sessions s
          left join public.session_topics st on st.session_id = s.id
          left join public.topics t on t.id = st.topic_id
         where s.user_id = me and s.ended_at is not null
           and (s.started_at at time zone 'America/New_York') >= period_start
           and (s.started_at at time zone 'America/New_York') < period_end
         group by t.id, t.name, t.color
        having round(sum(public.session_hours(s)), 1) > 0
      ) x
  ), '[]'::json);
end;
$$;

revoke execute on function public.get_topic_hours(text) from public, anon;
grant execute on function public.get_topic_hours(text) to authenticated;
