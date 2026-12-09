-- Four more college houses on everyone's list: Kings Court English (KCECH) and the Quad's
-- Riepe, Fisher Hassenfeld and Ware.
--
-- Hours: college houses are open to their residents 24 hours a day (PennCard swipe), so the hours
-- are null (= open 24 hours), like Hill's lounges. Residents only.
--
-- building is the house's name, the same as college_houses.name, so someone whose "My dorm" is in
-- one of these houses gets asked which one they're in when they lock in there.
--
-- Photos: KCECH's is spot-photos/kcech.jpg; the Quad houses' are set in 20261209000104_quad_spot_photos.sql.

insert into public.spots
  (name, short_name, building, about, image_url, address, latitude, longitude, opens_at, closes_at, weekly_hours, features)
values
  ('Kings Court English College House', 'KCECH', 'Kings Court English College House',
   'Kings Court English College House at 36th and Sansom. Residents only.',
   'kcech.jpg', '3465 Sansom Street', 39.95419, -75.19391, null, null, null,
   '{wifi,outlets,open_seating}'),

  ('Riepe College House', 'Riepe', 'Riepe College House',
   'Riepe, the Quad''s house at 38th and Spruce. Residents only.',
   null, '3700 Spruce Street', 39.95030, -75.19890, null, null, null,
   '{wifi,outlets,open_seating}'),

  ('Fisher Hassenfeld College House', 'Fisher Hassenfeld', 'Fisher Hassenfeld College House',
   'Fisher Hassenfeld, the Quad''s house at 37th and Spruce. Residents only.',
   null, '3700 Spruce Street', 39.95080, -75.19720, null, null, null,
   '{wifi,outlets,open_seating}'),

  ('Ware College House', 'Ware', 'Ware College House',
   'Ware, in the middle of the Quad. Residents only.',
   null, '3700 Spruce Street', 39.95055, -75.19800, null, null, null,
   '{wifi,outlets,open_seating}')
on conflict (lower(name)) where is_public do update set
  short_name = excluded.short_name, building = excluded.building, about = excluded.about,
  image_url = excluded.image_url, address = excluded.address, latitude = excluded.latitude,
  longitude = excluded.longitude, opens_at = excluded.opens_at, closes_at = excluded.closes_at,
  weekly_hours = excluded.weekly_hours, features = excluded.features;
