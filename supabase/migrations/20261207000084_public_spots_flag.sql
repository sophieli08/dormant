-- Whether a spot is on everyone's list used to be "it has no owner" (created_by is null). But
-- deleting an account sets created_by to null on that person's spots (on delete set null), so their
-- dorm (with its address) and any spot saved where they were standing became public to everyone;
-- and the second person to delete an account with a dorm in Hill failed, because public names must
-- be unique. Now it's its own column, is_public. A spot whose owner deleted their account has no
-- owner and isn't public: nobody can see it, and it's archived.

alter table public.spots add column if not exists is_public boolean not null default false;
update public.spots set is_public = true where created_by is null and not is_public;

-- Keeps is_public right however a spot is written, so the functions that add spots don't need to
-- set it: a new spot without an owner is a public one (added by us); a pitch approved by a
-- developer (approve_spot_pitch clears its owner while the owner still exists) becomes public; an
-- owner deleting their account (the profile is already gone) leaves it private and archived.
create or replace function public.spot_is_public()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.is_public := new.created_by is null;
  elsif old.created_by is not null and new.created_by is null then
    if exists (select 1 from public.profiles p where p.id = old.created_by) then
      new.is_public := true;
    else
      new.is_public := false;
      new.archived := true;
    end if;
  elsif new.created_by is not null then
    new.is_public := false;
  end if;
  return new;
end;
$$;
revoke execute on function public.spot_is_public() from public, anon, authenticated;

drop trigger if exists spot_is_public on public.spots;
create trigger spot_is_public
  before insert or update of created_by on public.spots
  for each row execute function public.spot_is_public();

-- names: unique among public spots (not among every spot without an owner)
drop index if exists public.spots_public_name_key;
create unique index if not exists spots_public_name_key on public.spots (lower(name)) where is_public;

drop policy if exists "Users can read public spots, their own, and their friends'" on public.spots;
create policy "Users can read public spots, their own, and their friends'"
  on public.spots for select to authenticated
  using (
    is_public
    or created_by = (select auth.uid())
    or public.are_friends((select auth.uid()), created_by)
  );

-- The functions that asked "created_by is null" to mean "public", unchanged except for that.
-- (CREATE OR REPLACE keeps their grants.)

-- public.start_session (from 20261203000043_one_trip_session_actions.sql): 1 change(s)
create or replace function public.start_session(
  spot_id uuid,
  project text default null,
  mode text default 'open',
  topic_ids uuid[] default '{}'
)
returns public.study_sessions
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  s public.study_sessions;
  mine uuid[];
begin
  if me is null then raise exception 'You are logged out'; end if;
  if not exists (
    select 1 from public.spots sp
     where sp.id = start_session.spot_id
       and (sp.is_public or sp.created_by = me or public.are_friends(me, sp.created_by))
  ) then
    raise exception 'Pick a spot';
  end if;

  perform public.end_my_stale_sessions();
  begin
    insert into public.study_sessions (user_id, spot_id, project, mode)
    values (me, start_session.spot_id, nullif(btrim(coalesce(start_session.project, '')), ''), coalesce(start_session.mode, 'open'))
    returning * into s;
  exception when unique_violation then
    raise exception 'You already have a session running';
  end;

  mine := array(
    select t.id from public.topics t
     where t.user_id = me and t.id = any (coalesce(start_session.topic_ids, '{}'))
     limit 5
  );
  if cardinality(mine) > 0 then
    insert into public.session_topics (session_id, topic_id) select s.id, unnest(mine);
    update public.topics set last_used_at = now() where id = any (mine);
  end if;
  return s;
end;
$$;

-- public.move_plan (from 20261204000061_flexible_plans.sql): 1 change(s)
create or replace function public.move_plan(plan_id uuid, spot_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  p public.plans;
begin
  select * into p from public.plans where id = move_plan.plan_id;
  if p.id is null or p.host_id <> me then
    raise exception 'Only the host can change this plan';
  end if;
  if p.starts_at <= now() then
    raise exception 'This plan already started';
  end if;
  -- a spot on everyone's list, or one of your own (your friends on the plan can see those)
  if not exists (
    select 1 from public.spots s
     where s.id = move_plan.spot_id and not s.archived and (s.is_public or s.created_by = me)
  ) then
    raise exception 'Pick a spot';
  end if;
  if move_plan.spot_id = p.spot_id then
    return;
  end if;
  update public.plans
     set spot_id = move_plan.spot_id,
         moved_from_spot = (select s.short_name from public.spots s where s.id = p.spot_id)
   where id = p.id;
end;
$$;

-- public.group_spot_name (from 20261205000068_groups.sql): 1 change(s)
create or replace function public.group_spot_name(spot uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select case
           when s.is_public or s.created_by = (select auth.uid()) or public.are_friends((select auth.uid()), s.created_by)
             then s.name
           else 'Their own spot'
         end
    from public.spots s
   where s.id = spot;
$$;

-- public.group_session_activity (from 20261205000069_group_links_and_life.sql): 1 change(s)
create or replace function public.group_session_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  who uuid := coalesce(new.user_id, old.user_id);
  g uuid;
  place text;
  minutes int;
begin
  begin
    for g in select m.group_id from public.group_members m where m.user_id = who and m.status = 'member' loop
      perform realtime.send(jsonb_build_object('user_id', who), 'session', 'group-live:' || g::text, true);
    end loop;

    if tg_op = 'INSERT' and new.ended_at is null
       and exists (select 1 from public.profiles p where p.id = new.user_id and p.share_studying) then
      select case when s.is_public then s.name end into place from public.spots s where s.id = new.spot_id;
      insert into public.group_messages (group_id, sender_id, kind, body, session_id)
      select m.group_id, new.user_id, 'activity', case when place is null then 'locked in' else 'locked in at ' || place end, new.id
        from public.group_members m
       where m.user_id = new.user_id and m.status = 'member';
    elsif tg_op = 'UPDATE' and old.ended_at is null and new.ended_at is not null then
      minutes := round(public.session_hours(new) * 60);
      if minutes >= 10 then
        insert into public.group_messages (group_id, sender_id, kind, body, session_id)
        select m.group_id, new.user_id, 'activity', 'finished ' || public.short_duration(minutes), new.id
          from public.group_members m
         where m.user_id = new.user_id and m.status = 'member';
      else
        delete from public.group_messages x where x.session_id = new.id and x.kind = 'activity';
      end if;
    end if;
  exception when others then
    null; -- a chat line is a nice-to-have: never let it stop a session from saving
  end;
  return null;
end;
$$;

-- public.badges_for (from 20261205000073_badges.sql): 1 change(s)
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
  my_plans as ( -- plans you made or said you're going to
    select p.id, p.spot_id, p.starts_at, p.ends_at
      from public.plans p where p.host_id = (select id from who)
    union
    select p.id, p.spot_id, p.starts_at, p.ends_at
      from public.plan_guests g join public.plans p on p.id = g.plan_id
     where g.user_id = (select id from who) and g.status = 'going'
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
    -- Showed up: plans you studied at (same spot, during the plan)
    select 'showed_up', row_number() over (order by mp.starts_at)::numeric, (mp.starts_at at time zone 'America/New_York')::date
      from my_plans mp
     where exists (select 1 from s
                    where s.spot_id = mp.spot_id and s.started_at < mp.ends_at and s.ended_at > mp.starts_at)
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
           ('showed_up', array[1, 5, 20], 12),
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

-- public.add_my_spot (from 20261204000060_spots_where_you_are_and_pitch_review.sql): 1 change(s)
create or replace function public.add_my_spot(
  spot_name text,
  building_name text default null,
  lat double precision default null,
  lng double precision default null,
  pitch boolean default false,
  note text default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  clean text := btrim(regexp_replace(coalesce(spot_name, ''), '\s+', ' ', 'g'));
  new_id uuid;
begin
  if me is null then raise exception 'Log in first'; end if;
  if clean = '' then raise exception 'Give the spot a name'; end if;
  if length(clean) > 40 then raise exception 'Spot names are at most 40 characters'; end if;
  if exists (select 1 from public.spots where is_public and lower(name) = lower(clean)) then
    raise exception '% is already on the list', clean;
  end if;

  select id into new_id from public.spots where created_by = me and lower(name) = lower(clean);
  if new_id is not null then
    -- a removed one comes back, where you are now if we know
    update public.spots set
      archived = false,
      building = case when lat is not null then null else building end,
      latitude = coalesce(lat, latitude),
      longitude = coalesce(lng, longitude)
    where id = new_id;
  else
    if (select count(*) from public.spots where created_by = me and not is_dorm and not archived) >= 10 then
      raise exception 'You''ve added 10 spots already';
    end if;
    insert into public.spots (name, short_name, latitude, longitude, created_by)
    values (clean, clean, lat, lng, me)
    returning id into new_id;
  end if;

  if pitch and not exists (select 1 from public.spot_pitches where spot_id = new_id) then
    insert into public.spot_pitches (user_id, spot_id, note) values (me, new_id, nullif(btrim(coalesce(note, '')), ''));
  end if;
  return new_id;
end;
$$;

-- public.approve_spot_pitch (from 20261204000060_spots_where_you_are_and_pitch_review.sql): 2 change(s)
create or replace function public.approve_spot_pitch(
  pitch uuid,
  spot_name text,
  short_name text,
  about text,
  address text,
  lat double precision,
  lng double precision,
  opens_at time,
  closes_at time,
  weekly_hours jsonb,
  features text[],
  image_url text,
  building text default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  target uuid;
  clean text := btrim(regexp_replace(coalesce(spot_name, ''), '\s+', ' ', 'g'));
  short text := btrim(regexp_replace(coalesce(short_name, ''), '\s+', ' ', 'g'));
  day text;
begin
  if not public.am_developer() then raise exception 'Only the dormant team can review pitches'; end if;
  select sp.spot_id into target
    from public.spot_pitches sp join public.spots s on s.id = sp.spot_id
   where sp.id = pitch and sp.status = 'pending' and s.created_by is not null and not s.is_dorm;
  if target is null then raise exception 'That pitch was already reviewed'; end if;

  if clean = '' then raise exception 'Give the spot a name'; end if;
  if length(clean) > 40 then raise exception 'Spot names are at most 40 characters'; end if;
  if short = '' then short := clean; end if;
  if length(short) > 24 then raise exception 'Short names are at most 24 characters'; end if;
  if exists (select 1 from public.spots where is_public and lower(name) = lower(clean) and id <> target) then
    raise exception '% is already on the list', clean;
  end if;
  if coalesce(btrim(image_url), '') = '' then raise exception 'Add a photo'; end if;
  if (opens_at is null) <> (closes_at is null) then raise exception 'Give both an opening and a closing time'; end if;
  if weekly_hours is not null then
    if jsonb_typeof(weekly_hours) <> 'object' then raise exception 'Those hours don''t look right'; end if;
    for day in select jsonb_object_keys(weekly_hours) loop
      if day not in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun')
         or (jsonb_typeof(weekly_hours -> day) <> 'null'
             and (jsonb_typeof(weekly_hours -> day) <> 'array' or jsonb_array_length(weekly_hours -> day) <> 2)) then
        raise exception 'Those hours don''t look right';
      end if;
    end loop;
  end if;
  if building is not null and not exists (select 1 from public.spots s where s.building = approve_spot_pitch.building and s.is_public) then
    raise exception 'That building isn''t in dormant yet';
  end if;

  update public.spots s set
    created_by = null, archived = false,
    name = clean, short_name = short,
    about = nullif(btrim(coalesce(approve_spot_pitch.about, '')), ''),
    address = nullif(btrim(coalesce(approve_spot_pitch.address, '')), ''),
    latitude = lat, longitude = lng,
    opens_at = approve_spot_pitch.opens_at, closes_at = approve_spot_pitch.closes_at,
    weekly_hours = nullif(approve_spot_pitch.weekly_hours, '{}'::jsonb),
    features = coalesce(approve_spot_pitch.features, '{}'),
    image_url = btrim(approve_spot_pitch.image_url),
    building = approve_spot_pitch.building
  where s.id = target;

  update public.spot_pitches set status = 'approved', reviewed_at = now(), reviewed_by = (select auth.uid())
   where spot_id = target and status = 'pending';
  return target;
end;
$$;
