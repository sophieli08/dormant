-- Two team accounts opted out of automatic signup friendships.
create or replace function public.befriend_developers()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.school_id is distinct from 'penn' then
    return new;
  end if;
  insert into public.friendships (user_id, friend_id, status)
  select dev.id, new.id, 'accepted'
    from public.profiles dev
   where dev.is_developer
     and dev.id <> new.id
     and dev.id not in ('0b8816e1-8827-44e6-9d72-5fbec0052b96', '9d55f148-88ba-4e27-a48b-82ded2c047e4')
  on conflict do nothing; -- already friends, or a request already exists
  return new;
exception when others then
  return new; -- never let this stop someone from signing up
end;
$$;

-- A verified hall may have no mapped entrance or published year designation.
alter table public.college_houses
  alter column latitude drop not null, alter column longitude drop not null,
  alter column first_year drop not null, alter column years drop not null,
  add constraint college_houses_coordinates_pair check ((latitude is null) = (longitude is null));

alter table public.spots add column hours_known boolean not null default true;
CREATE OR REPLACE FUNCTION public.spot_is_open(s spots)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  now_local timestamp := now() at time zone public.school_tz(s.school_id);
  t time := now_local::time;
begin
  if not s.hours_known then return null; end if;
  return exists (
           select 1 from public.spot_day_ranges(s, now_local::date) r
            where r.opens is null or r.closes is null                         -- 24 hours
               or (r.opens < r.closes and t >= r.opens and t < r.closes)
               or (r.opens >= r.closes and t >= r.opens))                     -- open past midnight
      or exists (
           select 1 from public.spot_day_ranges(s, now_local::date - 1) r
            where r.opens is not null and r.closes is not null
              and r.opens >= r.closes and t < r.closes);                      -- yesterday's, past midnight
end;
$function$;

-- Buildings with the same name on different campuses have different map locations.
create or replace function public.spot_building_location()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.building is not null and (new.latitude is null or new.longitude is null) then
    select s.latitude, s.longitude into new.latitude, new.longitude
      from public.spots s
     where s.school_id = new.school_id and s.building = new.building
       and s.is_public and not s.archived and s.id is distinct from new.id
       and s.latitude is not null and s.longitude is not null
     order by (s.name = new.building) desc, s.name limit 1;
  end if;
  return new;
end;
$$;
drop function public.building_location(text, uuid);
