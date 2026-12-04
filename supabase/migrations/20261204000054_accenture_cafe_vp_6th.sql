-- Two more spots in buildings that have other spots, so Lock in asks which one you're in:
--   Towne Building: Towne itself, or the Accenture Café ("eCafé") inside it
--   Van Pelt Library: the 6th floor, with the basement and the Moelis reading room

-- Towne becomes a building with more than one spot
update public.spots set building = 'Towne Building' where name = 'Towne Building' and created_by is null;

-- The café's counter keeps shorter hours (Mon–Thu 8 AM–5 PM, Fri 8 AM–1:30 PM), but you can keep
-- studying there after it closes, so the spot has Towne's hours.
insert into public.spots
  (name, short_name, building, about, image_url, address, latitude, longitude, opens_at, closes_at, weekly_hours, features)
select 'Accenture Café', 'eCafé', 'Towne Building',
       'The Accenture Café ("eCafé") in Towne. The café is open Mon–Thu 8 AM–5 PM and Fri 8 AM–1:30 PM; you can keep studying there after it closes.',
       'ecafe.jpg', t.address, t.latitude, t.longitude, t.opens_at, t.closes_at, t.weekly_hours, '{wifi,outlets,open_seating}'
  from public.spots t
 where t.name = 'Towne Building' and t.created_by is null
on conflict (lower(name)) where created_by is null do update set
  short_name = excluded.short_name, building = excluded.building, about = excluded.about,
  image_url = excluded.image_url, address = excluded.address, latitude = excluded.latitude,
  longitude = excluded.longitude, opens_at = excluded.opens_at, closes_at = excluded.closes_at,
  weekly_hours = excluded.weekly_hours, features = excluded.features;

-- Van Pelt's 6th floor: Van Pelt's hours, closing at midnight like the Moelis reading room (check)
insert into public.spots
  (name, short_name, building, about, image_url, address, latitude, longitude, opens_at, closes_at, weekly_hours, features)
select 'Van Pelt 6th Floor', 'VP 6th Floor', 'Van Pelt Library',
       'The 6th floor of Van Pelt Library.',
       'vp6th.jpg', m.address, m.latitude, m.longitude, m.opens_at, '00:00', m.weekly_hours, '{wifi}'
  from public.spots m
 where m.name = 'Van Pelt Moelis Reading Room' and m.created_by is null
on conflict (lower(name)) where created_by is null do update set
  short_name = excluded.short_name, building = excluded.building, about = excluded.about,
  image_url = excluded.image_url, address = excluded.address, latitude = excluded.latitude,
  longitude = excluded.longitude, opens_at = excluded.opens_at, closes_at = excluded.closes_at,
  weekly_hours = excluded.weekly_hours, features = excluded.features;
