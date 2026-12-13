-- Penn Residential Services lists 13 college houses with five first-year, three four-year
-- and five upperclass communities. The pins below identify a house entrance or primary hall.
-- https://residential-services.business-services.upenn.edu/college-houses
-- https://residential-services.business-services.upenn.edu/house/riepe-college-house
-- https://residential-services.business-services.upenn.edu/house/ware-college-house
-- https://facilities.upenn.edu/maps/locations/kings-court-english-college-house
-- https://facilities.upenn.edu/maps/locations/stouffer-college-house
-- https://facilities.upenn.edu/maps/locations/lauder-college-house
-- https://facilities.upenn.edu/maps/locations/gutmann-college-house
with houses(name, address, latitude, longitude) as (values
  ('Riepe College House', '310 South 36th Street', 39.9505101, -75.1956066),
  ('Ware College House', '3650 Spruce Street', 39.9508364, -75.1973030),
  ('Kings Court English College House', '3565 Sansom Street', 39.954300, -75.194099),
  ('Stouffer College House', '3715 Woodland Walk', 39.951000, -75.198799),
  ('Lauder College House', '3335 Woodland Walk', 39.953826, -75.191329),
  ('Gutmann College House', '211 South 40th Street', 39.953571, -75.202112)
), corrected as (
  update public.college_houses h
     set address = v.address, latitude = v.latitude, longitude = v.longitude
    from houses v where h.school_id = 'penn' and h.name = v.name
    returning h.name, h.address, h.latitude, h.longitude
)
update public.spots s
   set address = c.address, latitude = c.latitude, longitude = c.longitude
  from corrected c
 where s.school_id = 'penn' and s.building = c.name and (s.is_dorm or (s.is_public and s.name = c.name));

update public.spots set about = 'Riepe is at the east end of the Quad on South 36th Street. Residential entry rules apply.'
 where school_id = 'penn' and is_public and name = 'Riepe College House';

-- https://collegehouses.upenn.edu/ware/spaces-at-ware
-- https://www.openstreetmap.org/way/320602388 | https://www.openstreetmap.org/copyright
update public.spots set latitude = 39.9508214, longitude = -75.1973047
 where school_id = 'penn' and is_public and name = 'Memorial Tower' and building = 'Ware College House';

-- https://www.library.upenn.edu/vanpelt/hours
-- https://www.library.upenn.edu/floor-plans/van-pelt/sixth-floor
-- https://www.library.upenn.edu/spaces/moelis-family-grand-reading
-- https://www.library.upenn.edu/spaces/goldstein-undergraduate-study
-- https://facilities.upenn.edu/maps/locations/van-pelt-dietrich-library-center
update public.spots set address = '3420 Walnut Street', latitude = 39.952599, longitude = -75.193901
 where school_id = 'penn' and is_public and name in
 ('Van Pelt 2nd floor', 'Van Pelt 4th Floor', 'Van Pelt 6th Floor', 'Van Pelt Basement', 'Van Pelt Moelis Reading Room');

update public.spots set hours_known = true, opens_at = '08:30', closes_at = '00:00',
       weekly_hours = '{"fri":["08:30","21:00"],"sat":["10:00","18:00"],"sun":["10:00","00:00"]}'::jsonb
 where school_id = 'penn' and is_public and name in
 ('Van Pelt 2nd floor', 'Van Pelt 4th Floor', 'Van Pelt 6th Floor', 'Van Pelt Moelis Reading Room');

update public.spots set hours_known = true, opens_at = '00:00', closes_at = '00:00',
       weekly_hours = '{"fri":["00:00","21:00"],"sat":["10:00","18:00"],"sun":["10:00","00:00"]}'::jsonb,
       about = 'PennCard required throughout the day. The Goldstein Undergraduate Study Center has its own ground-floor entrance and late-night hours.'
 where school_id = 'penn' and is_public and name = 'Van Pelt Basement';

-- Dates compare each location’s fall semester schedule with all 56 published dates
-- from December 6 through January 30. Goldstein has a separate calendar from the upper floors.
-- https://libcal.library.upenn.edu/api_hours_grid.php?iid=335&format=json&weeks=1&date=2026-12-13
-- https://www.library.upenn.edu/finearts/hours | https://www.library.upenn.edu/holman/hours
-- https://www.library.upenn.edu/page/service-alerts
with locations(calendar_id, names) as (values
  (437, array['Van Pelt 2nd floor','Van Pelt 4th Floor','Van Pelt 6th Floor','Van Pelt Moelis Reading Room']),
  (457, array['Van Pelt Basement']),
  (427, array['Fisher Fine Arts Library']),
  (17674, array['Biotech Commons'])
), overrides(calendar_id, first_day, last_day, hours) as (values
  (427, date '2026-12-17', date '2026-12-18', '["09:00","17:00"]'::jsonb),
  (427, date '2026-12-19', date '2026-12-20', 'null'::jsonb),
  (427, date '2026-12-21', date '2026-12-24', '["09:00","17:00"]'::jsonb),
  (427, date '2026-12-25', date '2027-01-03', 'null'::jsonb),
  (427, date '2027-01-04', date '2027-01-08', '["09:00","17:00"]'::jsonb),
  (427, date '2027-01-09', date '2027-01-10', 'null'::jsonb),
  (427, date '2027-01-11', date '2027-01-15', '["09:00","17:00"]'::jsonb),
  (427, date '2027-01-16', date '2027-01-18', 'null'::jsonb),
  (427, date '2027-01-19', date '2027-01-19', '["09:00","17:00"]'::jsonb),
  (17674, date '2026-12-18', date '2026-12-18', '["09:00","17:00"]'::jsonb),
  (17674, date '2026-12-19', date '2026-12-20', 'null'::jsonb),
  (17674, date '2026-12-21', date '2026-12-24', '["09:00","17:00"]'::jsonb),
  (17674, date '2026-12-25', date '2027-01-03', 'null'::jsonb),
  (17674, date '2027-01-04', date '2027-01-08', '["09:00","17:00"]'::jsonb),
  (17674, date '2027-01-09', date '2027-01-10', 'null'::jsonb),
  (17674, date '2027-01-11', date '2027-01-15', '["09:00","17:00"]'::jsonb),
  (17674, date '2027-01-16', date '2027-01-18', 'null'::jsonb),
  (17674, date '2027-01-19', date '2027-01-19', '["09:00","17:00"]'::jsonb),
  (437, date '2026-12-11', date '2026-12-11', '["08:30","00:00"]'::jsonb),
  (437, date '2026-12-12', date '2026-12-12', '["10:00","00:00"]'::jsonb),
  (437, date '2026-12-18', date '2026-12-18', '["08:30","18:00"]'::jsonb),
  (437, date '2026-12-20', date '2026-12-20', '["10:00","18:00"]'::jsonb),
  (437, date '2026-12-21', date '2026-12-24', '["08:30","18:00"]'::jsonb),
  (437, date '2026-12-25', date '2026-12-27', 'null'::jsonb),
  (437, date '2026-12-28', date '2026-12-31', '["08:30","18:00"]'::jsonb),
  (437, date '2027-01-01', date '2027-01-01', 'null'::jsonb),
  (437, date '2027-01-03', date '2027-01-03', '["10:00","18:00"]'::jsonb),
  (437, date '2027-01-04', date '2027-01-08', '["08:30","18:00"]'::jsonb),
  (437, date '2027-01-10', date '2027-01-10', '["10:00","18:00"]'::jsonb),
  (437, date '2027-01-11', date '2027-01-15', '["08:30","18:00"]'::jsonb),
  (437, date '2027-01-17', date '2027-01-17', '["10:00","18:00"]'::jsonb),
  (437, date '2027-01-18', date '2027-01-19', '["08:30","18:00"]'::jsonb),
  (457, date '2026-12-11', date '2026-12-11', '["00:00","00:00"]'::jsonb),
  (457, date '2026-12-12', date '2026-12-12', '["10:00","00:00"]'::jsonb),
  (457, date '2026-12-18', date '2026-12-18', '["08:30","18:00"]'::jsonb),
  (457, date '2026-12-20', date '2026-12-20', '["10:00","18:00"]'::jsonb),
  (457, date '2026-12-21', date '2026-12-24', '["08:30","18:00"]'::jsonb),
  (457, date '2026-12-25', date '2026-12-27', 'null'::jsonb),
  (457, date '2026-12-28', date '2026-12-31', '["08:30","18:00"]'::jsonb),
  (457, date '2027-01-01', date '2027-01-01', 'null'::jsonb),
  (457, date '2027-01-03', date '2027-01-03', '["10:00","18:00"]'::jsonb),
  (457, date '2027-01-04', date '2027-01-08', '["08:30","18:00"]'::jsonb),
  (457, date '2027-01-10', date '2027-01-10', '["10:00","18:00"]'::jsonb),
  (457, date '2027-01-11', date '2027-01-15', '["08:30","18:00"]'::jsonb),
  (457, date '2027-01-17', date '2027-01-17', '["10:00","18:00"]'::jsonb),
  (457, date '2027-01-18', date '2027-01-19', '["08:30","18:00"]'::jsonb)
)
insert into public.spot_hours_exceptions (spot_id, day, hours)
select s.id, o.first_day + d.offset_days, o.hours
  from overrides o join locations l using (calendar_id)
  join public.spots s on s.school_id = 'penn' and s.is_public and s.name = any(l.names)
 cross join lateral generate_series(0, o.last_day - o.first_day) as d(offset_days)
on conflict (spot_id, day) do update set hours = excluded.hours;

-- Philadelphia's MOTW lists Friday 6:30 am to midnight at 2101 Market Street.
-- https://motw.coffee/location/ | https://linktr.ee/motwphilly
update public.spots
   set weekly_hours = jsonb_set(weekly_hours, '{fri}', '["06:30","00:00"]'::jsonb)
 where school_id = 'penn' and is_public and name = 'MOTW Coffee and Pastries'
   and weekly_hours -> 'fri' = '["06:30","12:00"]'::jsonb;
