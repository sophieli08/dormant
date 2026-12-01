-- Study spots (Task 5). Run once in the SQL Editor after the migrations.
-- image_url is a file name in the 'spot-photos' Storage bucket (photos are in assets/images/).
-- Coordinates are approximate building locations, used for the distance shown in the app.

insert into public.spots
  (name, short_name, about, image_url, address, latitude, longitude, opens_at, closes_at, features)
values
  ('Tangen Hall', 'Tangen Hall',
   'A modern entrepreneurship and innovation hub with collaborative workspaces, open seating areas, and reservable group rooms.',
   'tangen.jpg', '115 S. 40th Street', 39.9537, -75.2027, '07:00', '22:00',
   '{wifi,outlets,open_seating,group_rooms}'),

  ('Van Pelt-Dietrich Library Center', 'Van Pelt Library',
   'Penn''s main library, with quiet floors, group study rooms, and the Weigle Information Commons.',
   'vanpelt.jpg', '3420 Walnut Street', 39.9527, -75.1934, '08:00', '02:00',
   '{wifi,outlets,open_seating,group_rooms,quiet}'),

  ('Biotech Commons', 'Biotech Commons',
   'A bright study space with long tables and booths, popular with pre-med and science students.',
   'biotech.jpg', '3610 Hamilton Walk', 39.9496, -75.1977, '08:00', '00:00',
   '{wifi,outlets,open_seating}'),

  ('Fisher Fine Arts Library', 'Fisher Fine Arts',
   'A historic reading room with high ceilings and big windows. Very quiet.',
   'fisher.jpg', '220 S. 34th Street', 39.9516, -75.1927, '09:00', '23:00',
   '{wifi,outlets,quiet}'),

  ('Amy Gutmann Hall', 'Amy Gutmann Hall',
   'Penn Engineering''s data science building, with open lounges and bookable rooms.',
   'gutmann.jpg', '3317 Chestnut Street', 39.9550, -75.1911, '07:00', '23:00',
   '{wifi,outlets,open_seating,group_rooms}'),

  ('Huntsman Hall', 'Huntsman Hall',
   'Wharton''s main building, with group study rooms on every floor and a busy forum.',
   'huntsman.jpg', '3730 Walnut Street', 39.9530, -75.1985, '07:00', '00:00',
   '{wifi,outlets,open_seating,group_rooms}'),

  ('Starbucks @ 1920 Commons', 'Starbucks @ 1920',
   'Coffee and casual seating. Good for light work, but it gets loud.',
   'starbucks.jpg', '3800 Locust Walk', 39.9524, -75.2000, '07:00', '21:00',
   '{wifi,open_seating}');
