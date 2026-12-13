-- A spot added inside a residence takes its building's location, even if it has no map pin yet.
create or replace function public.add_my_spot(spot_name text, lat double precision, lng double precision, pitch boolean, note text,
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

  -- Serialize a student's retries and enforce the personal spot limit across tabs.
  perform 1 from public.profiles where id = me for update;
  if place is not null and exists (
    select 1 from public.spots s where s.created_by = me and not s.archived
      and not s.is_dorm and lower(s.name) = lower(clean) and s.building is distinct from place
  ) then raise exception 'You already have a spot with that name. Give this one a different name.'; end if;
  select id into new_id from public.spots where created_by = me and not is_dorm and lower(name) = lower(clean);
  if new_id is not null then
    -- a removed one comes back: in the building you picked, or where you are now if we know
    update public.spots set
      archived = false,
      building = case when place is not null then place when lat is not null then null else building end,
      latitude = case when place is not null then b_lat else coalesce(lat, latitude) end,
      longitude = case when place is not null then b_lng else coalesce(lng, longitude) end
    where id = new_id;
  else
    if (select count(*) from public.spots where created_by = me and not is_dorm and not archived) >= 10 then
      raise exception 'You''ve added 10 spots already';
    end if;
    insert into public.spots (name, short_name, building, latitude, longitude, created_by)
    values (clean, clean, place, case when place is null then lat else b_lat end, case when place is null then lng else b_lng end, me)
    returning id into new_id;
  end if;

  if pitch and not exists (select 1 from public.spot_pitches where spot_id = new_id) then
    insert into public.spot_pitches (user_id, spot_id, note) values (me, new_id, nullif(btrim(coalesce(note, '')), ''));
  end if;
  return new_id;
end;
$$;
-- Let Explore fetch status for the student's campus in the same request as before.
create or replace view public.spot_status with (security_invoker = true) as
select s.id as spot_id, public.studying_count(s.id) as studying_count,
       public.spot_is_open(s) as is_open, s.school_id
from public.spots s;
