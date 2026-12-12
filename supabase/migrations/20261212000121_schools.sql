-- Dormant at more than one school. Each school has its email domains (signing up with one puts
-- you at that school), its study spots and its dorms. Explore, dorm choices and "people to add"
-- show your school's; friends, groups and the feed work across schools. Georgia Tech is the first
-- school after Penn (its spots and dorms: 20261212000122_georgia_tech.sql).
--
-- Not per school yet: time zones (every school so far is on Eastern time, 'America/New_York' in
-- the stats functions). schools.time_zone is there for when one isn't.

create table if not exists public.schools (
  id text primary key check (id ~ '^[a-z0-9-]{2,30}$'),
  name text not null,                -- "University of Pennsylvania"
  short_name text not null,          -- "Penn"
  domains text[] not null,           -- email domains, subdomains included: {upenn.edu}
  city text not null,                -- added to addresses for maps and address lookups
  latitude double precision not null,  -- the middle of campus
  longitude double precision not null,
  time_zone text not null default 'America/New_York',
  launched boolean not null default false -- false: nobody can sign up with its email yet
);
alter table public.schools enable row level security;
drop policy if exists "Anyone can see the schools" on public.schools;
create policy "Anyone can see the schools" on public.schools for select to anon, authenticated using (true);
revoke all on public.schools from anon, authenticated;
grant select on public.schools to anon, authenticated;

insert into public.schools (id, name, short_name, domains, city, latitude, longitude, launched) values
  ('penn', 'University of Pennsylvania', 'Penn', '{upenn.edu}', 'Philadelphia, PA', 39.9522, -75.1932, true),
  ('gatech', 'Georgia Institute of Technology', 'Georgia Tech', '{gatech.edu}', 'Atlanta, GA', 33.7756, -84.3963, true)
on conflict (id) do update set
  name = excluded.name, short_name = excluded.short_name, domains = excluded.domains, city = excluded.city,
  latitude = excluded.latitude, longitude = excluded.longitude, launched = excluded.launched;

-- The launched school an email belongs to (its domain, or a subdomain: you@cc.gatech.edu), or null
create or replace function public.school_for_email(email text)
returns text
language sql stable security definer set search_path = ''
as $$
  select s.id
    from public.schools s, unnest(s.domains) d
   where s.launched
     and lower(btrim(email)) ~ ('@([a-z0-9-]+\.)*' || replace(lower(d), '.', '\.') || '$')
   order by s.id
   limit 1;
$$;
revoke execute on function public.school_for_email(text) from public, anon, authenticated;

-- ---------- Everyone and everything has a school (all of it Penn's so far) ----------
alter table public.profiles add column if not exists school_id text references public.schools;
update public.profiles p set school_id = coalesce(public.school_for_email(u.email), 'penn')
  from auth.users u where u.id = p.id and p.school_id is null;
update public.profiles set school_id = 'penn' where school_id is null;
alter table public.profiles alter column school_id set not null;
create index if not exists profiles_school_id_idx on public.profiles (school_id);
-- (not in the columns you may update yourself: your school comes from your email)

create or replace function public.my_school()
returns text
language sql stable security definer set search_path = ''
as $$
  select p.school_id from public.profiles p where p.id = (select auth.uid());
$$;
revoke execute on function public.my_school() from public, anon;
grant execute on function public.my_school() to authenticated;

alter table public.spots add column if not exists school_id text references public.schools;
update public.spots set school_id = 'penn' where school_id is null;
alter table public.spots alter column school_id set not null;
alter table public.spots alter column school_id set default public.my_school(); -- a spot you add is at your school
create index if not exists spots_school_id_idx on public.spots (school_id);

-- two schools can each have a "Starbucks"
drop index if exists public.spots_public_name_key;
create unique index spots_public_name_key on public.spots (school_id, lower(name)) where is_public;

alter table public.college_houses add column if not exists school_id text references public.schools;
update public.college_houses set school_id = 'penn' where school_id is null;
alter table public.college_houses alter column school_id set not null;

-- ---------- Signing up: an email from a school dormant is at ----------
create or replace function public.enforce_penn_email()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.email is null or public.school_for_email(new.email) is null then
    raise exception 'dormant is at % so far. Sign up with your school email.',
      (select string_agg(s.short_name, ' and ' order by s.short_name) from public.schools s where s.launched);
  end if;
  return new;
end;
$$;

-- a new account's profile, at the school its email belongs to
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  v_username text := lower(nullif(trim(new.raw_user_meta_data ->> 'username'), ''));
  v_school text := coalesce(public.school_for_email(new.email), 'penn');
begin
  if v_username is not null and v_username !~ '^[a-z0-9][a-z0-9_.]{2,19}$' then
    v_username := null;
  end if;
  begin
    insert into public.profiles (id, full_name, username, school_id) values (new.id, v_name, v_username, v_school);
  exception when unique_violation then
    insert into public.profiles (id, full_name, username, school_id) values (new.id, v_name, null, v_school);
  end;
  return new;
end;
$function$;

-- ---------- People to add: your school's ----------
CREATE OR REPLACE FUNCTION public.people_to_add(page_offset integer DEFAULT 0, page_size integer DEFAULT 30)
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with me as (
    select (select auth.uid()) as id
  ),
  mine as (
    select case when f.user_id = me.id then f.friend_id else f.user_id end as id
      from public.friendships f, me
     where f.status = 'accepted' and me.id in (f.user_id, f.friend_id)
  ),
  linked as (
    select case when f.user_id = me.id then f.friend_id else f.user_id end as id
      from public.friendships f, me
     where me.id in (f.user_id, f.friend_id)
  ),
  together as ( -- people in groups with you, and which
    select b.user_id as id, array_agg(distinct g.name order by g.name) as group_names
      from public.group_members a
      join public.group_members b on b.group_id = a.group_id and b.status = 'member'
      join public.groups g on g.id = a.group_id
      cross join me
     where a.user_id = me.id and a.status = 'member' and b.user_id <> me.id
     group by b.user_id
  ),
  people as (
    select p.id, p.full_name, p.avatar_url, p.username,
           coalesce(array_agg(q.full_name order by q.full_name) filter (where q.id is not null), '{}') as mutual_names
      from public.profiles p
      cross join me
      left join public.friendships f
        on f.status = 'accepted' and p.id in (f.user_id, f.friend_id)
       and (case when f.user_id = p.id then f.friend_id else f.user_id end) in (select id from mine)
      left join public.profiles q
        on q.id = case when f.user_id = p.id then f.friend_id else f.user_id end
     where me.id is not null
       and p.id <> me.id
       and p.id not in (select id from linked)
       and not public.blocked_between(me.id, p.id)
       -- people at your school (and anyone in a group with you, wherever they study)
       and (p.school_id = (select pr.school_id from public.profiles pr where pr.id = me.id)
            or p.id in (select t.id from together t))
     group by p.id
  ),
  ranked as (
    select x.*, coalesce(t.group_names, '{}') as group_names
      from people x left join together t on t.id = x.id
  )
  select json_build_object(
    'total', (select count(*) from ranked),
    'people', coalesce((
      select json_agg(json_build_object(
               'id', x.id, 'full_name', x.full_name, 'avatar_url', x.avatar_url, 'username', x.username,
               'mutuals', cardinality(x.mutual_names), 'mutual_names', x.mutual_names[1:2],
               'group_names', x.group_names[1:2])
             order by cardinality(x.group_names) > 0 desc, cardinality(x.mutual_names) desc, lower(x.full_name), x.id)
        from (
          select * from ranked
           order by cardinality(group_names) > 0 desc, cardinality(mutual_names) desc, lower(full_name), id
          offset greatest(people_to_add.page_offset, 0)
           limit least(greatest(people_to_add.page_size, 1), 100)
        ) x
    ), '[]'::json)
  );
$function$;

-- ---------- Adding and approving spots: names only need to be new at that school ----------
CREATE OR REPLACE FUNCTION public.add_my_spot(spot_name text, building_name text DEFAULT NULL::text, lat double precision DEFAULT NULL::double precision, lng double precision DEFAULT NULL::double precision, pitch boolean DEFAULT false, note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid := (select auth.uid());
  clean text := btrim(regexp_replace(coalesce(spot_name, ''), '\s+', ' ', 'g'));
  new_id uuid;
begin
  if me is null then raise exception 'Log in first'; end if;
  if clean = '' then raise exception 'Give the spot a name'; end if;
  if length(clean) > 40 then raise exception 'Spot names are at most 40 characters'; end if;
  if exists (select 1 from public.spots where is_public and school_id = public.my_school() and lower(name) = lower(clean)) then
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
$function$;

CREATE OR REPLACE FUNCTION public.approve_spot_pitch(pitch uuid, spot_name text, short_name text, about text, address text, lat double precision, lng double precision, opens_at time without time zone, closes_at time without time zone, weekly_hours jsonb, features text[], image_url text, building text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  if exists (select 1 from public.spots where is_public and lower(name) = lower(clean) and id <> target
                and school_id = (select t.school_id from public.spots t where t.id = target)) then
    raise exception '% is already on the list', clean;
  end if;
  if coalesce(btrim(image_url), '') = '' then raise exception 'Add a photo'; end if;
  if (opens_at is null) <> (closes_at is null) then raise exception 'Give both an opening and a closing time'; end if;
  if weekly_hours is not null then
    if jsonb_typeof(weekly_hours) <> 'object' then raise exception 'Those hours don''t look right'; end if;
    for day in select jsonb_object_keys(weekly_hours) loop
      if day not in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun') or not public.valid_day_hours(weekly_hours -> day) then
        raise exception 'Those hours don''t look right';
      end if;
    end loop;
  end if;
  if building is not null and not exists (select 1 from public.spots s where s.building = approve_spot_pitch.building and s.is_public
                                             and s.school_id = (select t.school_id from public.spots t where t.id = target)) then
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
$function$;

-- ---------- Badges: the Penn-only ones only for Penn students ----------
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
   -- Hill explorer, Library tour and Rooftops are about Penn's places: only for Penn students
   where t.key not in ('hill_explorer', 'library_tour', 'rooftops')
      or (select p.school_id from public.profiles p where p.id = (select w.id from who w)) = 'penn'
   order by t.ord;
$function$;
