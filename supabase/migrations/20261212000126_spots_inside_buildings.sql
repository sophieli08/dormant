-- Spots inside buildings, at every school, and each school's own "My dorm" photo.
--   * Add a study spot inside a building or your residence hall ("3rd floor lounge" in Clough, or in
--     Towers): it's filed under that building and placed there, so Lock in asks "Where in Clough?".
--     A spot on its own counts as its own building (Kaldi's at Tech Square), so you can add inside it too.
--   * The team can approve a pitched spot into any of those, residence halls included.
--   * "My dorm" shows a photo of a dorm at your school (Peterson Hall at Georgia Tech), not Penn's.
--   * Residence halls are named per school: two schools can each have a "Thompson Hall".

alter table public.schools
  add column if not exists dorm_image text,        -- a file in R2 spot-photos, for "My dorm"
  add column if not exists dorm_image_credit text; -- shown under it, when the photo asks for credit
update public.schools set dorm_image = 'dorm.jpg' where id = 'penn';
update public.schools set dorm_image = 'gt-dorm-peterson.jpg',
  dorm_image_credit = 'Peterson Hall. ElToAn123, CC BY-SA 4.0, via Wikimedia Commons' where id = 'gatech';

-- halls: one name per school
alter table public.college_houses drop constraint college_houses_pkey;
alter table public.college_houses alter column school_id set not null;
alter table public.college_houses add primary key (school_id, name);

create or replace function public.set_my_dorm(house text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  school text := public.my_school();
  h public.college_houses;
  sc public.schools;
  spot_id uuid;
  label text;
begin
  if me is null then raise exception 'Log in first'; end if;
  select id into spot_id from public.spots where created_by = me and is_dorm limit 1;

  if house is null then
    update public.spots set archived = true where id = spot_id;
    return;
  end if;

  select * into h from public.college_houses where name = house and school_id = school;
  if not found then raise exception 'Pick a house from the list'; end if;
  select * into sc from public.schools where id = school;
  label := 'My dorm · ' || h.short_name;

  if spot_id is null then
    insert into public.spots
      (name, short_name, building, about, image_url, image_credit, address, latitude, longitude, features, created_by, is_dorm)
    values
      (label, 'My dorm', h.name, 'Your room in ' || h.name || '.', coalesce(sc.dorm_image, 'dorm.jpg'), sc.dorm_image_credit,
       h.address, h.latitude, h.longitude, '{wifi,outlets,quiet}', me, true);
  else
    update public.spots set
      name = label, building = h.name, about = 'Your room in ' || h.name || '.',
      image_url = coalesce(sc.dorm_image, 'dorm.jpg'), image_credit = sc.dorm_image_credit,
      address = h.address, latitude = h.latitude, longitude = h.longitude, archived = false
    where id = spot_id;
  end if;
end;
$$;

-- dorm spots already made at other schools get their school's photo
update public.spots s set image_url = sc.dorm_image, image_credit = sc.dorm_image_credit
  from public.schools sc
 where s.is_dorm and sc.id = s.school_id and sc.dorm_image is not null and s.image_url is distinct from sc.dorm_image;

-- add_my_spot: optionally inside a building (in_building), placed where that building is
drop function if exists public.add_my_spot(text, double precision, double precision, boolean, text);
create function public.add_my_spot(spot_name text, lat double precision, lng double precision, pitch boolean, note text,
                                   in_building text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  school text := public.my_school();
  clean text := btrim(regexp_replace(coalesce(spot_name, ''), '\s+', ' ', 'g'));
  place text := nullif(btrim(coalesce(in_building, '')), '');
  b_lat double precision;
  b_lng double precision;
  new_id uuid;
begin
  if me is null then raise exception 'Log in first'; end if;
  if clean = '' then raise exception 'Give the spot a name'; end if;
  if length(clean) > 40 then raise exception 'Spot names are at most 40 characters'; end if;
  if exists (select 1 from public.spots where is_public and school_id = school and lower(name) = lower(clean)) then
    raise exception '% is already on the list', clean;
  end if;

  if place is not null then
    -- a building on your school's list (the building's own spot first), or one of its residence halls
    select s.latitude, s.longitude into b_lat, b_lng
      from public.spots s
     where s.is_public and not s.archived and s.school_id = school and coalesce(s.building, s.name) = place
     order by (s.name = place) desc, (s.latitude is null), s.name
     limit 1;
    if not found then
      select h.latitude, h.longitude into b_lat, b_lng from public.college_houses h where h.school_id = school and h.name = place;
      if not found then raise exception 'That building isn''t in dormant yet'; end if;
    end if;
  end if;

  select id into new_id from public.spots where created_by = me and not is_dorm and lower(name) = lower(clean);
  if new_id is not null then
    -- a removed one comes back: in the building you picked, or where you are now if we know
    update public.spots set
      archived = false,
      building = case when place is not null then place when lat is not null then null else building end,
      latitude = coalesce(b_lat, lat, latitude),
      longitude = coalesce(b_lng, lng, longitude)
    where id = new_id;
  else
    if (select count(*) from public.spots where created_by = me and not is_dorm and not archived) >= 10 then
      raise exception 'You''ve added 10 spots already';
    end if;
    insert into public.spots (name, short_name, building, latitude, longitude, created_by)
    values (clean, clean, place, coalesce(b_lat, lat), coalesce(b_lng, lng), me)
    returning id into new_id;
  end if;

  if pitch and not exists (select 1 from public.spot_pitches where spot_id = new_id) then
    insert into public.spot_pitches (user_id, spot_id, note) values (me, new_id, nullif(btrim(coalesce(note, '')), ''));
  end if;
  return new_id;
end;
$$;
revoke all on function public.add_my_spot(text, double precision, double precision, boolean, text, text) from public, anon;
grant execute on function public.add_my_spot(text, double precision, double precision, boolean, text, text) to authenticated;

-- approving a pitch into a building: any building on the school's list, or one of its residence halls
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
  if building is not null
     and not exists (select 1 from public.spots s where coalesce(s.building, s.name) = approve_spot_pitch.building and s.is_public
                        and s.school_id = (select t.school_id from public.spots t where t.id = target))
     and not exists (select 1 from public.college_houses h where h.name = approve_spot_pitch.building
                        and h.school_id = (select t.school_id from public.spots t where t.id = target)) then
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
