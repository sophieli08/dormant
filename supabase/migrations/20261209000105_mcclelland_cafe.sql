-- McClelland Café, in Ware College House on the Quad (photo: spot-photos/mcclelland.jpg).
-- In the same building as Ware, so Lock in near Ware asks which one you're in.
-- Hours from Penn Dining's weekly schedule (Dec 9 2026): Mon-Thu 11 AM-8 PM, Fri 11 AM-7 PM,
-- Sat-Sun 11 AM-5 PM.
insert into public.spots
  (name, short_name, building, about, image_url, address, latitude, longitude, opens_at, closes_at, weekly_hours, features)
select 'McClelland Café', 'McClelland', 'Ware College House',
       'McClelland Café on the Quad, in Ware: tables under big arched windows onto the lawn.',
       'mcclelland.jpg', w.address, w.latitude, w.longitude, '11:00', '20:00',
       '{"fri": ["11:00", "19:00"], "sat": ["11:00", "17:00"], "sun": ["11:00", "17:00"]}'::jsonb,
       '{wifi,outlets,open_seating}'
  from public.spots w
 where w.is_public and w.name = 'Ware College House'
on conflict (lower(name)) where is_public do update set
  short_name = excluded.short_name, building = excluded.building, about = excluded.about,
  image_url = excluded.image_url, address = excluded.address, latitude = excluded.latitude,
  longitude = excluded.longitude, opens_at = excluded.opens_at, closes_at = excluded.closes_at,
  weekly_hours = excluded.weekly_hours, features = excluded.features;
