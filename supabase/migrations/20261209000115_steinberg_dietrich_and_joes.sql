-- Steinberg-Dietrich Hall (Wharton, on Locust Walk) and Joe's Café on its ground floor
-- (photos: spot-photos/shdh.jpg, spot-photos/joes.jpg). Joe's building is the hall's name, so
-- Lock in near the hall asks which one you're in.
--
-- Hours (Dec 9 2026):
--   Steinberg-Dietrich: Wharton Operations' fall/spring hours, weekdays 7 AM-10 PM, weekends
--   8 AM-5 PM.
--   Joe's Café: Penn Dining / Bon Appétit, Mon-Thu 8 AM-5 PM, Fri 8 AM-1:30 PM, closed weekends.
insert into public.spots
  (name, short_name, building, about, image_url, address, latitude, longitude, opens_at, closes_at, weekly_hours, features)
values
  ('Steinberg-Dietrich Hall', 'SH-DH', 'Steinberg-Dietrich Hall',
   'Wharton''s older home on Locust Walk, with classrooms, quiet corners and Joe''s Café downstairs.',
   'shdh.jpg', '3620 Locust Walk', 39.95190, -75.19640, '07:00', '22:00',
   '{"sat": ["08:00", "17:00"], "sun": ["08:00", "17:00"]}'::jsonb,
   '{wifi,outlets,open_seating}'),

  ('Joe''s Café', 'Joe''s', 'Steinberg-Dietrich Hall',
   'Joe''s Café on the ground floor of Steinberg-Dietrich: coffee, and tables under tall windows onto the garden.',
   'joes.jpg', '3620 Locust Walk', 39.95190, -75.19640, '08:00', '17:00',
   '{"fri": ["08:00", "13:30"], "sat": null, "sun": null}'::jsonb,
   '{wifi,outlets,open_seating}')
on conflict (lower(name)) where is_public do update set
  short_name = excluded.short_name, building = excluded.building, about = excluded.about,
  image_url = excluded.image_url, address = excluded.address, latitude = excluded.latitude,
  longitude = excluded.longitude, opens_at = excluded.opens_at, closes_at = excluded.closes_at,
  weekly_hours = excluded.weekly_hours, features = excluded.features;
