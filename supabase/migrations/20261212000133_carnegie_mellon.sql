-- Carnegie Mellon University — Pittsburgh. Staged for a separate campus launch.
-- Undergraduate housing and year eligibility: https://www.cmu.edu/housing/our-communities/residences/index.html
-- County address points: https://www.arcgis.com/home/item.html?id=626854df63a84eeaa2b3fca9b0a3b911
-- Physical addresses: https://www.cmu.edu/fms/files/BuildingPictures/BuildingPictures/BuildingListing.htm
-- https://www.cmu.edu/student-affairs/slice/civic-engagement/voter/polling-locations-by-housing-address-fall-2024-4.pdf
-- Libraries and regular fall-term hours: https://www.library.cmu.edu/visit
-- https://guides.library.cmu.edu/access-services and https://library.cmu.edu/visit/mellon (Mellon requires clearance)
-- https://www.cmu.edu/cohon-university-center/center-facilities/Skibo/index.html (seating area is open 24 hours)
-- https://www.cmu.edu/cohon-university-center/center-facilities/Kirr-Commons/index.html
-- https://apps.studentaffairs.cmu.edu/dining/conceptinfo/Concept/115 (La Prima at Rohr Café)
-- https://www.cmu.edu/cdfd/buildings/tepper-quad/index.html and https://building.cs.cmu.edu/scs-space/
-- Student recommendations: https://www.reddit.com/r/cmu/comments/1wohtnt/underrated_hidden_spots_to_study_or_work_in_campus/
-- https://www.reddit.com/r/cmu/comments/xjglxv/
-- Mapped buildings: © OpenStreetMap contributors, https://www.openstreetmap.org/copyright
-- Original photos, authors and license URLs: /campuses/cmu/credits.txt

insert into public.schools (id, name, short_name, domains, city, latitude, longitude, time_zone, launched, dorm_word, dorm_image, dorm_image_credit) values
  ('cmu', 'Carnegie Mellon University', 'CMU', '{cmu.edu}', 'Pittsburgh, PA', 40.4433, -79.9436, 'America/New_York', false, 'residence hall', '/campuses/cmu/housing.webp', 'Mihir Dhamankar · CC BY-SA 4.0')
on conflict (id) do update set
  name = excluded.name, short_name = excluded.short_name, domains = excluded.domains, city = excluded.city,
  latitude = excluded.latitude, longitude = excluded.longitude, time_zone = excluded.time_zone,
  dorm_word = excluded.dorm_word, dorm_image = excluded.dorm_image, dorm_image_credit = excluded.dorm_image_credit;

insert into public.college_houses (school_id, name, short_name, first_year, address, latitude, longitude, years) values
  ('cmu', 'Boss House', 'Boss', true, '5126 Margaret Morrison Street, Pittsburgh, PA', 40.441604, -79.939318, 'first-year'),
  ('cmu', 'Clyde House', 'Clyde', true, '624 Clyde Street, Pittsburgh, PA', 40.448245, -79.946097, 'first-year'),
  ('cmu', 'Donner House', 'Donner', true, '5115 Margaret Morrison Street, Pittsburgh, PA', 40.441944, -79.940221, 'first-year'),
  ('cmu', 'E-Tower', 'E-Tower', true, '4921 Forbes Avenue, Pittsburgh, PA', 40.445067, -79.943351, 'first-year'),
  ('cmu', 'Fairfax Apartments', 'Fairfax Apartments', false, '4614 Fifth Avenue, Pittsburgh, PA', 40.446707, -79.948118, 'upperclass'),
  ('cmu', 'Fifth & Clyde House', 'Fifth & Clyde', false, '4735 Fifth Avenue, Pittsburgh, PA', 40.447592, -79.945815, 'upperclass'),
  ('cmu', 'Fifth Neville Apartments', 'Fifth Neville Apartments', false, '4705 Fifth Avenue, Pittsburgh, PA', 40.447455, -79.946737, 'upperclass'),
  ('cmu', 'Forbes Beeler Apartments', 'Forbes Beeler Apartments', false, '5087 Forbes Avenue, Pittsburgh, PA', 40.444317, -79.939588, 'upperclass'),
  ('cmu', 'Hamerschlag House', 'Hamerschlag', true, '5122 Skibo Drive, Pittsburgh, PA', 40.441309, -79.938933, 'first-year'),
  ('cmu', 'Henderson House', 'Henderson', true, '5118 Skibo Drive, Pittsburgh, PA', 40.441003, -79.939255, 'first-year'),
  ('cmu', 'Highlands Apartments', 'Highlands Apartments', false, '618 Clyde Street, Pittsburgh, PA', 40.448328, -79.946337, 'upperclass'),
  ('cmu', 'Maggie Mo First-Year Houses', 'Maggie Mo First-Year Houses', true, 'Margaret Morrison Street, Pittsburgh, PA', null, null, 'first-year'),
  ('cmu', 'Margaret Morrison Apartments', 'Margaret Morrison Apartments', false, 'Margaret Morrison Street, Pittsburgh, PA', 40.441756, -79.938493, 'upperclass'),
  ('cmu', 'McGill House', 'McGill', true, '5128 Margaret Morrison Street, Pittsburgh, PA', 40.441726, -79.939028, 'first-year'),
  ('cmu', 'Morewood Gardens', 'Morewood Gardens', true, '1060 Morewood Avenue, Pittsburgh, PA', 40.445544, -79.943088, 'four-year'),
  ('cmu', 'Mudge House', 'Mudge', true, '1000 Morewood Avenue, Pittsburgh, PA', 40.446922, -79.942674, 'first-year'),
  ('cmu', 'Neville Apartments', 'Neville Apartments', false, '617 N Neville Street, Pittsburgh, PA', 40.44749, -79.947186, 'upperclass'),
  ('cmu', 'Residence on Fifth Apartments', 'Residence on Fifth Apartments', true, '4700 Fifth Avenue, Pittsburgh, PA', 40.44687, -79.946786, 'first-year'),
  ('cmu', 'Resnik House', 'Resnik', false, '5125 Margaret Morrison Street, Pittsburgh, PA', 40.442512, -79.940019, 'upperclass'),
  ('cmu', 'Roselawn Houses', 'Roselawn Houses', false, 'Roselawn Terrace, Pittsburgh, PA', 40.442113, -79.938069, 'upperclass'),
  ('cmu', 'Scobell House', 'Scobell', true, '5120 Margaret Morrison Street, Pittsburgh, PA', 40.441347, -79.939628, 'first-year'),
  ('cmu', 'Spirit House', 'Spirit', false, '5170 Margaret Morrison Street, Pittsburgh, PA', 40.44233, -79.93793, 'upperclass'),
  ('cmu', 'Stever House', 'Stever', true, '1030 Morewood Avenue, Pittsburgh, PA', 40.446295, -79.942661, 'first-year'),
  ('cmu', 'Welch House', 'Welch', true, '5110 Skibo Drive, Pittsburgh, PA', 40.441153, -79.939489, 'first-year'),
  ('cmu', 'West Wing', 'West Wing', false, '5125 Margaret Morrison Street, Pittsburgh, PA', 40.442733, -79.940837, 'upperclass'),
  ('cmu', 'Woodlawn Apartments', 'Woodlawn Apartments', false, '5176 Margaret Morrison Street, Pittsburgh, PA', 40.442442, -79.937717, 'upperclass')
on conflict (school_id, name) do update set
  short_name = excluded.short_name, first_year = excluded.first_year, address = excluded.address,
  latitude = excluded.latitude, longitude = excluded.longitude, years = excluded.years;

insert into public.spots (school_id, name, short_name, about, building, address, latitude, longitude, image_url, image_credit, hours_known, weekly_hours, features) values
  ('cmu', 'Hunt Library', 'Hunt', 'Frew Street library with collaborative work areas and quiet study seating.', 'Hunt Library', '4909 Frew Street, Pittsburgh, PA', 40.44111, -79.94374, '/campuses/cmu/hunt.webp', 'Dllu · CC BY-SA 4.0', true, '{"mon":["08:00","03:00"],"tue":["08:00","03:00"],"wed":["08:00","03:00"],"thu":["08:00","03:00"],"fri":["08:00","03:00"],"sat":["10:00","03:00"],"sun":["12:00","03:00"]}', '{open_seating,group_rooms,quiet}'),
  ('cmu', 'Sorrells Engineering and Science Library', 'Sorrells', 'Study tables and reservable spaces on the fourth floor of Wean Hall.', 'Wean Hall', '4811 Frew Street, Pittsburgh, PA', 40.442671, -79.945819, '/campuses/cmu/sorrells.webp', 'Tomwsulcer · CC0', true, '{"mon":["08:00","00:00"],"tue":["08:00","00:00"],"wed":["08:00","00:00"],"thu":["08:00","00:00"],"fri":["08:00","21:00"],"sat":null,"sun":["12:00","20:00"]}', '{open_seating,group_rooms}'),
  ('cmu', 'Mellon Institute Library', 'Mellon Library', 'A science library for affiliates with clearance to enter the Mellon Institute building.', 'Mellon Institute', '4400 Fifth Avenue, Pittsburgh, PA', 40.446106, -79.951099, '/campuses/cmu/mellon.webp', 'Cbaile19 · CC0', true, '{"mon":["09:00","17:00"],"tue":["09:00","17:00"],"wed":["09:00","17:00"],"thu":["09:00","17:00"],"fri":["09:00","17:00"],"sat":null,"sun":null}', '{open_seating}'),
  ('cmu', 'Skibo Café Seating Area', 'Skibo Café', 'Communal tables, booths, and outlets on the second floor. Seating is open around the clock.', 'Cohon University Center', '5032 Forbes Avenue, Pittsburgh, PA', 40.443497, -79.942071, '/campuses/cmu/cohon.webp', 'Dllu · CC BY-SA 4.0', true, null, '{open_seating,outlets}'),
  ('cmu', 'Kirr Commons', 'Kirr Commons', 'The black lounge chairs in the main lobby of the Cohon University Center.', 'Cohon University Center', '5032 Forbes Avenue, Pittsburgh, PA', 40.443497, -79.942071, '/campuses/cmu/cohon-inside.webp', 'Dllu · CC BY-SA 4.0', false, null, '{open_seating}'),
  ('cmu', 'Rohr Café', 'Rohr Café', 'La Prima espresso and seating on the third floor of the Gates Hillman Centers.', 'Gates Hillman Centers', '4902 Forbes Avenue, Pittsburgh, PA', 40.443147, -79.944773, '/campuses/cmu/gates.webp', 'Dllu · CC BY-SA 4.0', true, '{"mon":["07:30","18:00"],"tue":["07:30","18:00"],"wed":["07:30","18:00"],"thu":["07:30","18:00"],"fri":["07:30","18:00"],"sat":["09:00","17:00"],"sun":["09:00","17:00"]}', '{open_seating}'),
  ('cmu', 'Tepper Quad Atrium', 'Tepper Atrium', 'Open common areas in the Tepper School of Business building on Forbes Avenue.', 'Tepper Quad', '4765 Forbes Avenue, Pittsburgh, PA', 40.44513, -79.945369, '/campuses/cmu/tepper.webp', 'Tony Webster · CC BY-SA 2.0', false, null, '{open_seating}')
on conflict (school_id, lower(name)) where is_public do update set
  short_name = excluded.short_name, about = excluded.about, building = excluded.building, address = excluded.address,
  latitude = excluded.latitude, longitude = excluded.longitude, image_url = excluded.image_url, image_credit = excluded.image_credit,
  opens_at = null, closes_at = null, hours_known = excluded.hours_known, weekly_hours = excluded.weekly_hours, features = excluded.features;
