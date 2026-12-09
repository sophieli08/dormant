-- Study plans are taken out of the app (Dec 9, 2026: 7 plans were made the week before).
-- First the functions the rest of the app still uses stop reading plans (joining a group, removing
-- a spot, tagging people on a session, badges), then the plan tables and their functions go.
-- Old plan invites stay in chats as 'plan' messages; their plan_id columns stay (as plain ids).

-- Removing a spot: archived (not deleted) only when sessions or a pitch point to it
create or replace function public.remove_my_spot(spot uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Log in first'; end if;
  if not exists (select 1 from public.spots where id = spot and created_by = me and not is_dorm) then
    raise exception 'You can only remove spots you added';
  end if;
  update public.profiles set default_spot_id = null where id = me and default_spot_id = spot;
  if exists (select 1 from public.study_sessions where spot_id = spot)
     or exists (select 1 from public.spot_pitches where spot_id = spot) then
    update public.spots set archived = true where id = spot;
  else
    delete from public.spots where id = spot;
  end if;
end;
$$;

-- A session starting or ending: mirror tags from people who tagged you (no more plan mates)
create or replace function public.session_mates_on_session()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.session_mates (session_id, user_id, mirror_of)
    select new.id, theirs.user_id, m.id
      from public.session_mates m
      join public.study_sessions theirs on theirs.id = m.session_id
     where m.user_id = new.user_id
       and m.mirror_of is null
       and theirs.user_id <> new.user_id
       and public.sessions_overlap(new, theirs)
       and public.same_place(new.spot_id, theirs.spot_id)
    on conflict (session_id, user_id) do nothing;
  end if;
  return null;
end;
$$;

-- Joining a group you were invited to (no longer joins its plans)
create or replace function public.respond_to_group(group_id uuid, join_group boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if not exists (
    select 1 from public.group_members m
     where m.group_id = respond_to_group.group_id and m.user_id = me and m.status = 'invited'
  ) then
    raise exception 'This invite is gone';
  end if;

  if not join_group then
    delete from public.group_members m where m.group_id = respond_to_group.group_id and m.user_id = me;
    return;
  end if;

  update public.group_members m
     set status = 'member', joined_at = now()
   where m.group_id = respond_to_group.group_id and m.user_id = me;
  perform public.group_event(respond_to_group.group_id, me, 'joined');
  -- what was said before you joined isn't unread
  insert into public.group_reads (group_id, user_id, read_at) values (respond_to_group.group_id, me, now())
  on conflict on constraint group_reads_pkey do update set read_at = excluded.read_at;
end;
$$;

-- Joining with a link or being let in: what was said before isn't unread
create or replace function public.welcome_to_group(g uuid, who uuid)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.group_reads (group_id, user_id, read_at) values (g, who, now())
  on conflict on constraint group_reads_pkey do update set read_at = excluded.read_at;
$$;

-- Badges without "Showed up" (studying at plans you were going to)
create or replace function public.badges_for(person uuid default null)
returns table (key text, tier int, progress numeric, next_at int, earned_on date, tier_on date)
language sql stable security definer set search_path = ''
as $$
  with who as (
    select public.stats_person(person) as id -- you or a friend; anyone else gets an error
  ),
  s as ( -- the sessions that count: over, with 15+ minutes studied
    select s.id, s.spot_id, s.started_at, s.ended_at,
           (s.started_at at time zone 'America/New_York') as local_start,
           (s.ended_at at time zone 'America/New_York') as local_end,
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
    select 'hill_explorer', row_number() over (order by f.at)::numeric, (f.at at time zone 'America/New_York')::date
      from first_visit f where f.building = 'Hill College House'
    union all
    -- Library tour: Van Pelt (any floor) and Fisher Fine Arts
    select 'library_tour', row_number() over (order by l.at)::numeric, (l.at at time zone 'America/New_York')::date
      from (select coalesce(f.building, f.name) as library, min(f.at) as at
              from first_visit f
             where coalesce(f.building, f.name) in ('Van Pelt Library', 'Fisher Fine Arts Library')
             group by 1) l
    union all
    -- Rooftops: the high rise rooftops
    select 'rooftops', row_number() over (order by f.at)::numeric, (f.at at time zone 'America/New_York')::date
      from first_visit f where f.name ilike '%rooftop%'
    union all
    -- Campus explorer: different spots
    select 'explorer', row_number() over (order by f.at)::numeric, (f.at at time zone 'America/New_York')::date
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
   order by t.ord;
$$;

-- The plan cards' triggers, then every plan function (whatever its arguments), then the tables
drop trigger if exists plan_guest_card on public.plan_guests;
drop trigger if exists group_plan_card on public.plans;

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in (
         'can_see_plan', 'create_plan', 'get_plan_recap', 'group_plan_card', 'invite_to_plan',
         'move_plan', 'next_week_plan', 'plan_presence', 'repeat_plan', 'reschedule_plan',
         'respond_to_plan', 'roll_my_weekly_plans', 'send_plan_card', 'set_my_plan_topics',
         'spot_usual_count', 'tag_plan_mates'
       )
  loop
    execute format('drop function %s cascade', f);
  end loop;
end;
$$;

-- cascade: also drops the messages' and group messages' links to plans (the plan_id columns stay)
drop table if exists public.plan_topics, public.plan_notes, public.plan_guests, public.plans cascade;
