-- All the study spots, and spots that share a building.
--
-- spots.building: spots in the same place (Hill's three lounges, Van Pelt's reading room and
-- basement) share a building name. When Lock in's nearest spot is in a building with more than
-- one spot, the app asks which one you're in, and you can add one that isn't listed
-- (add_spot_in_building below). Spots on their own leave it null.
--
-- Spot names are now unique (ignoring case), so re-running this updates spots instead of
-- duplicating them. Existing spots are updated in place: past sessions and plans point to them.
--
-- Hours are Philadelphia time, 24-hour; null opens/closes = open 24 hours; weekly_hours lists
-- only the days that differ (20261201000018_weekly_hours.sql). Several are best guesses from
-- Penn's pages (marked "check"): fix them here or in the dashboard.

alter table public.spots add column if not exists building text;
alter table public.spots add column if not exists created_by uuid references public.profiles on delete set null; -- null = added by us
create unique index if not exists spots_name_key on public.spots (lower(name));

-- ---------- the spots that were already here ----------

update public.spots set image_url = 'agh.jpg' where name = 'Amy Gutmann Hall'; -- hours: check

update public.spots set
  features = '{wifi,outlets,open_seating,group_rooms}'
where name = 'Biotech Commons';

-- Fisher: hours check (Penn's page varies by day and semester)

update public.spots set opens_at = '07:00', closes_at = '02:00' where name = 'Huntsman Hall';

update public.spots set
  short_name = 'Stommons',
  image_url = 'stommons.jpg',
  about = 'The Starbucks under 1920 Commons. Coffee, lots of tables, and a steady hum.',
  opens_at = '08:00', closes_at = '00:00',
  weekly_hours = '{"fri": ["08:00", "21:00"], "sat": ["11:00", "18:00"], "sun": ["11:00", "00:00"]}',
  features = '{wifi,outlets,open_seating}'
where name = 'Starbucks @ 1920 Commons';

-- Tangen: 7 AM – 10 PM business hours (PennCard after hours): unchanged

-- Van Pelt was one spot; it becomes the Moelis reading room (its past sessions stay with it)
update public.spots set
  name = 'Van Pelt Moelis Reading Room',
  short_name = 'VP Moelis',
  building = 'Van Pelt Library',
  image_url = 'vpmoelis.jpg',
  about = 'The Moelis Family Grand Reading Room in Van Pelt: long tables, high ceilings, and very quiet.',
  opens_at = '08:30', closes_at = '00:00', -- check
  features = '{wifi,outlets,quiet}'
where name = 'Van Pelt-Dietrich Library Center';

-- ---------- new spots ----------

insert into public.spots
  (name, short_name, building, about, image_url, address, latitude, longitude, opens_at, closes_at, weekly_hours, features)
values
  ('Van Pelt Basement', 'VP Basement', 'Van Pelt Library',
   'The Goldstein Undergraduate Study Center on Van Pelt''s ground floor. Open all night on weeknights during the semester; PennCard after 10 PM.',
   'vpbasement.jpeg', '3420 Walnut Street', 39.9527, -75.1934, null, null, null,
   '{wifi,outlets,open_seating,group_rooms}'),

  ('Hill Study Lounge', 'Hill Study Lounge', 'Hill College House',
   'Hill''s study lounge. Residents only.',
   'hillstudylounge.jpg', '3333 Walnut Street', 39.95299, -75.19062, null, null, null,
   '{wifi,outlets,quiet}'),

  ('Hill Closed Lounge', 'Hill Closed Lounge', 'Hill College House',
   'Hill''s closed lounge: a room with a door, so it stays quieter. Residents only.',
   'hillclosedlounge.jpg', '3333 Walnut Street', 39.95299, -75.19062, null, null, null,
   '{wifi,outlets,quiet}'),

  ('Hill Open Lounge', 'Hill Open Lounge', 'Hill College House',
   'Hill''s open lounge: the social one. Residents only.',
   'hillopenlounge.jpg', '3333 Walnut Street', 39.95299, -75.19062, null, null, null,
   '{wifi,outlets,open_seating}'),

  ('Harnwell Rooftop', 'Harnwell Rooftop', null,
   'The rooftop lounge at the top of Harnwell, with views over the city. Residents only.',
   'harnwellrooftop.jpg', '3820 Locust Walk', 39.95237, -75.20024, null, null, null,
   '{wifi,outlets,open_seating,quiet}'),

  ('Rodin Rooftop', 'Rodin Rooftop', null,
   'Rodin''s top-floor lounge: event space on weekends, quiet study the rest of the time. Residents only.',
   'rodinrooftop.jpg', '3901 Locust Walk', 39.95310, -75.20125, null, null, null,
   '{wifi,outlets,open_seating,quiet}'),

  ('Harrison Rooftop', 'Harrison Rooftop', null,
   'The Heyer Sky Lounge at the top of Harrison, a designated quiet space. Residents only.',
   'harrisonrooftop.jpg', '3910 Irving Street', 39.95193, -75.20112, null, null, null,
   '{wifi,outlets,open_seating,quiet}'),

  ('Academic Research Building', 'ARB', null,
   'Wharton''s Academic Research Building, with open study space and group study rooms.',
   'arb.jpg', '265 S. 37th Street', 39.95147, -75.19704, '07:00', '22:00',
   '{"sat": ["08:00", "17:00"], "sun": ["08:00", "17:00"]}',
   '{wifi,outlets,open_seating,group_rooms}'),

  ('Towne Building', 'Towne', null,
   'Penn Engineering''s main building, with study tables in the halls and a café.',
   'towne.jpeg', '220 S. 33rd Street', 39.95186, -75.19093, '08:00', '22:00', null, -- check
   '{wifi,outlets,open_seating}'),

  ('Singh Center for Nanotechnology', 'Singh Center', null,
   'The glass-walled nanotech building on Walnut, with a calm, bright atrium.',
   'nanotech.jpg', '3205 Walnut Street', 39.95280, -75.18879, '09:00', '17:00',
   '{"sat": null, "sun": null}',
   '{wifi,outlets,open_seating,quiet}')
on conflict ((lower(name))) do update set
  short_name = excluded.short_name,
  building = excluded.building,
  about = excluded.about,
  image_url = excluded.image_url,
  address = excluded.address,
  latitude = excluded.latitude,
  longitude = excluded.longitude,
  opens_at = excluded.opens_at,
  closes_at = excluded.closes_at,
  weekly_hours = excluded.weekly_hours,
  features = excluded.features;

-- ---------- adding a spot to a building, from the app ----------
-- "Not listed? Add it": a new spot in a building that already has spots. It copies the
-- building's address, location, hours, features and photo, so all you give is a name.
-- Returns the spot's id (an existing one if that name is already in this building).
create or replace function public.add_spot_in_building(building_name text, spot_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  clean text := btrim(regexp_replace(coalesce(spot_name, ''), '\s+', ' ', 'g'));
  model public.spots;
  existing public.spots;
  new_id uuid;
begin
  if me is null then raise exception 'Log in first'; end if;
  if clean = '' then raise exception 'Give the spot a name'; end if;
  if length(clean) > 40 then raise exception 'Spot names are at most 40 characters'; end if;

  select * into model from public.spots where building = building_name order by created_by nulls first limit 1;
  if not found then raise exception 'That building isn''t in dormant yet'; end if;

  select * into existing from public.spots where lower(name) = lower(clean);
  if found then
    if existing.building is not distinct from building_name then return existing.id; end if;
    raise exception 'There''s already a spot called %', clean;
  end if;

  if (select count(*) from public.spots where created_by = me) >= 10 then
    raise exception 'You''ve added 10 spots already';
  end if;

  insert into public.spots
    (name, short_name, building, about, image_url, address, latitude, longitude, opens_at, closes_at, weekly_hours, features, created_by)
  values
    (clean, clean, model.building, null, model.image_url, model.address, model.latitude, model.longitude,
     model.opens_at, model.closes_at, model.weekly_hours, model.features, me)
  returning id into new_id;
  return new_id;
end;
$$;

revoke execute on function public.add_spot_in_building(text, text) from public, anon;
grant execute on function public.add_spot_in_building(text, text) to authenticated;
