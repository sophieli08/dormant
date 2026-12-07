-- Moving during a session splits it between the places, instead of counting all of it at the new one.
-- Each move is a stop: the spot, and how much of the session had been studied when you got there
-- (pauses already left out). So time before the move, paused or not, stays where it was, and only
-- what you study after it counts at the new spot. A session that never moved has no stops: all of
-- it is at study_sessions.spot_id, which is always where you are now (who's here, live counts).

create table if not exists public.session_stops (
  session_id uuid not null references public.study_sessions on delete cascade,
  spot_id uuid not null references public.spots,
  studied_from integer not null check (studied_from >= 0), -- seconds studied in the session before you got here
  arrived_at timestamptz not null default now(),
  primary key (session_id, studied_from)
);
alter table public.session_stops enable row level security;
drop policy if exists "Session stops are visible with their session" on public.session_stops;
create policy "Session stops are visible with their session"
  on public.session_stops for select to authenticated
  using (exists (select 1 from public.study_sessions s where s.id = session_stops.session_id));
revoke all on public.session_stops from anon, authenticated;
grant select on public.session_stops to authenticated;

-- Hours studied at each spot in one session: split at the stops, or all of it at its spot
create or replace function public.session_spot_hours(s public.study_sessions)
returns table (spot_id uuid, hours numeric)
language sql stable set search_path = ''
as $$
  with total as (select public.session_hours(s) * 3600 as secs),
  stops as (
    select st.spot_id, st.studied_from,
           lead(st.studied_from) over (order by st.studied_from) as next_from
      from public.session_stops st
     where st.session_id = s.id
  ),
  parts as (
    select stops.spot_id,
           greatest(0, least(coalesce(stops.next_from, t.secs), t.secs) - least(stops.studied_from, t.secs)) as secs
      from stops, total t
    union all
    select s.spot_id, t.secs
      from total t
     where not exists (select 1 from public.session_stops st where st.session_id = s.id)
  )
  select parts.spot_id, sum(parts.secs) / 3600.0 from parts group by parts.spot_id;
$$;
revoke execute on function public.session_spot_hours(public.study_sessions) from public, anon;
grant execute on function public.session_spot_hours(public.study_sessions) to authenticated;

-- move_session: whole => the session was at the wrong spot (all of it counts at the new one, as
-- before; older apps only ever send that). Otherwise you moved: the time so far stays where it was.
-- A session under a minute old has nothing to split, so it's just moved.
drop function if exists public.move_session(uuid, uuid);
create function public.move_session(session_id uuid, spot_id uuid, whole boolean default true)
returns public.study_sessions
language plpgsql security definer set search_path = ''
as $$
declare
  s public.study_sessions;
  studied integer;
begin
  if not exists (select 1 from public.spots sp where sp.id = move_session.spot_id) then
    raise exception 'Pick a spot';
  end if;
  select * into s from public.study_sessions
   where id = move_session.session_id and user_id = (select auth.uid()) and ended_at is null
   for update;
  if not found then raise exception 'This session has already ended'; end if;
  if s.spot_id = move_session.spot_id then return s; end if;

  studied := greatest(0, round(extract(epoch from coalesce(s.paused_at, now()) - s.started_at)) - s.paused_seconds)::int;
  if whole or studied < 60 then
    delete from public.session_stops st where st.session_id = s.id;
  else
    -- the first stop: where it started
    insert into public.session_stops (session_id, spot_id, studied_from, arrived_at)
    values (s.id, s.spot_id, 0, s.started_at)
    on conflict do nothing;
    -- moved twice without studying in between (while paused): the last move is the one that counts
    insert into public.session_stops (session_id, spot_id, studied_from)
    values (s.id, move_session.spot_id, studied)
    on conflict (session_id, studied_from) do update set spot_id = excluded.spot_id, arrived_at = now();
    -- back where you just were, with nothing studied elsewhere in between: one stop, not two
    delete from public.session_stops st
     using (
       select x.studied_from, x.spot_id, lag(x.spot_id) over (order by x.studied_from) as before
         from public.session_stops x where x.session_id = s.id
     ) d
     where st.session_id = s.id and st.studied_from = d.studied_from and d.spot_id = d.before;
    if (select count(*) from public.session_stops st where st.session_id = s.id) < 2 then
      delete from public.session_stops st where st.session_id = s.id;
    end if;
  end if;

  update public.study_sessions set spot_id = move_session.spot_id where id = s.id
  returning * into s;
  return s;
end;
$$;
revoke execute on function public.move_session(uuid, uuid, boolean) from public, anon;
grant execute on function public.move_session(uuid, uuid, boolean) to authenticated;

-- Stats by spot use the split: the month's spots (and each day's), and your favorite spot.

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
          cross join lateral public.session_spot_hours(s) h
          join public.spots sp on sp.id = h.spot_id
         where s.user_id = person and s.ended_at is not null
           and s.started_at >= (d)::timestamp at time zone 'America/New_York'
           and s.started_at < (d + interval '1 day')::timestamp at time zone 'America/New_York'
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
             and s.started_at >= (month_start)::timestamp at time zone 'America/New_York'
             and s.started_at < (month_end)::timestamp at time zone 'America/New_York'
           group by sp.short_name
          having round(sum(h.hours) * 60) > 0  -- leave out spots under a minute
        ) x
    ), '[]'::json)
  );
end;
$$;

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
