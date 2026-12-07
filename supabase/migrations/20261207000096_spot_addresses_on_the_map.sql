-- Spots on the map without standing at them.
--
-- 1. A spot inside a building ("Where in Levine Hall?") that has no location of its own is where its
--    building is, so it shows how far away it is and Lock in can suggest it. Wu & Chen Auditorium
--    was approved into Levine Hall with no location and showed no distance on Explore.
-- 2. The team can change a spot's address and location from its page (set_spot_address); the app
--    looks the address up on the map, so nobody has to walk there to set it.

-- ---------- 1. a building's spots are where the building is ----------

-- The building's location: the spot named after it ("Levine Hall" in Levine Hall), else any of its
-- spots that has one.
create or replace function public.building_location(building text, not_spot uuid default null)
returns table (latitude double precision, longitude double precision)
language sql stable security definer set search_path = ''
as $$
  select s.latitude, s.longitude
    from public.spots s
   where s.building = building_location.building and s.is_public
     and s.latitude is not null and s.longitude is not null
     and s.id is distinct from not_spot
   order by (s.name = building_location.building) desc, s.name
   limit 1;
$$;
revoke execute on function public.building_location(text, uuid) from public, anon, authenticated;

create or replace function public.spot_building_location()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  b record;
begin
  if new.building is not null and (new.latitude is null or new.longitude is null) then
    select * into b from public.building_location(new.building, new.id);
    if found then
      new.latitude := b.latitude;
      new.longitude := b.longitude;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.spot_building_location() from public, anon, authenticated;

drop trigger if exists spot_building_location on public.spots;
create trigger spot_building_location
  before insert or update of building, latitude, longitude on public.spots
  for each row execute function public.spot_building_location();

-- the ones already missing it (Wu & Chen)
update public.spots s set (latitude, longitude) = (select b.latitude, b.longitude from public.building_location(s.building, s.id) b)
 where s.building is not null and (s.latitude is null or s.longitude is null)
   and exists (select 1 from public.building_location(s.building, s.id));

-- ---------- 2. the team edits a spot's address and location ----------

create or replace function public.set_spot_address(spot uuid, address text, lat double precision, lng double precision)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.am_developer() then raise exception 'Only the dormant team can edit spots'; end if;
  if (lat is null) <> (lng is null)
     or (lat is not null and (lat not between -90 and 90 or lng not between -180 and 180)) then
    raise exception 'That location doesn''t look right';
  end if;
  if length(btrim(coalesce(address, ''))) > 120 then raise exception 'Addresses are at most 120 characters'; end if;
  update public.spots s set
    address = nullif(btrim(coalesce(set_spot_address.address, '')), ''),
    latitude = lat, longitude = lng
  where s.id = spot and s.is_public;
  if not found then raise exception 'Only spots on everyone''s list can be edited here'; end if;
end;
$$;
revoke execute on function public.set_spot_address(uuid, text, double precision, double precision) from public, anon;
grant execute on function public.set_spot_address(uuid, text, double precision, double precision) to authenticated;
