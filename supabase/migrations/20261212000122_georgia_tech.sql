-- Georgia Tech: its residence halls and study spots (the school itself: 20261212000121_schools.sql).
-- Sources, checked 2026-12-12: hours from library.gatech.edu/hours, scpc.gatech.edu/hours,
-- dining.gatech.edu/dining-locations and scheller.gatech.edu (visit campus); halls from
-- housing.gatech.edu (each hall's page); locations from OpenStreetMap. Times are Atlanta time
-- (Eastern, like Philadelphia). Spots whose hours or study use couldn't be confirmed are left out
-- for now (Klaus, the Engineered Biosystems Building, the Bill Moore Student Success Center).

-- What students call where they live ("Your college house", "Your residence hall")
alter table public.schools add column if not exists dorm_word text not null default 'dorm';
update public.schools set dorm_word = 'college house' where id = 'penn';
update public.schools set dorm_word = 'residence hall' where id = 'gatech';

-- Who took a spot's photo, for photos under a Creative Commons license (shown under the photo)
alter table public.spots add column if not exists image_credit text check (length(image_credit) <= 200);

-- ---------- Residence halls ----------
-- years: first-year for the halls in Housing's first-year communities (First-Year Wellness
-- Experience, First-Year Semester Abroad); upperclass for the rest. Graduate and family housing
-- (Tenth and Home) isn't listed.
insert into public.college_houses (name, short_name, first_year, address, latitude, longitude, years, school_id) values
  ('Brown Hall', 'Brown', true, '625 Techwood Dr NW, Atlanta, GA', 33.77169, -84.39182, 'first-year', 'gatech'),
  ('Cloudman Hall', 'Cloudman', true, '661 Techwood Drive NW, Atlanta, GA', 33.77284, -84.39172, 'first-year', 'gatech'),
  ('Field Hall', 'Field', true, '711 Techwood Dr NW, Atlanta, GA', 33.77452, -84.39155, 'first-year', 'gatech'),
  ('Glenn Hall', 'Glenn', true, '118 Bobby Dodd Way, Atlanta, GA', 33.77343, -84.39155, 'first-year', 'gatech'),
  ('Goldin House', 'Goldin House', false, '733 Techwood Dr NW, Atlanta, GA', 33.77487, -84.39159, 'upperclass', 'gatech'),
  ('Gray House', 'Gray House', false, '733 Techwood Dr NW, Atlanta, GA', 33.77487, -84.39159, 'upperclass', 'gatech'),
  ('Hanson Hall', 'Hanson', true, '711 Techwood Dr NW, Atlanta, GA', 33.77452, -84.39155, 'first-year', 'gatech'),
  ('Harris Hall', 'Harris', false, '633 Techwood Dr NW, Atlanta, GA', 33.77208, -84.39181, 'upperclass', 'gatech'),
  ('Harrison Hall', 'Harrison', true, '660 Williams St NW, Atlanta, GA', 33.77277, -84.39102, 'first-year', 'gatech'),
  ('Hayes House', 'Hayes House', false, '733 Techwood Dr NW, Atlanta, GA', 33.77487, -84.39159, 'upperclass', 'gatech'),
  ('Hopkins Hall', 'Hopkins', true, '711 Techwood Dr NW, Atlanta, GA', 33.77452, -84.39155, 'first-year', 'gatech'),
  ('Howell Hall', 'Howell', true, '640 Williams St NW, Atlanta, GA', 33.77213, -84.39099, 'first-year', 'gatech'),
  ('Matheson Hall', 'Matheson', true, '711 Techwood Dr NW, Atlanta, GA', 33.77452, -84.39155, 'first-year', 'gatech'),
  ('Perry Hall', 'Perry', true, '711 Techwood Dr NW, Atlanta, GA', 33.77452, -84.39155, 'first-year', 'gatech'),
  ('Stein House', 'Stein House', false, '733 Techwood Dr NW, Atlanta, GA', 33.77487, -84.39159, 'upperclass', 'gatech'),
  ('Towers Hall', 'Towers', true, '112 Bobby Dodd Way, Atlanta, GA', 33.77343, -84.39106, 'first-year', 'gatech'),
  ('Armstrong Hall', 'Armstrong', true, '498 Eighth St NW, Atlanta, GA', 33.77911, -84.40359, 'first-year', 'gatech'),
  ('Bud and Val Peterson Residence Hall', 'Peterson', true, '920 Curran St NW, Atlanta, GA', 33.77981, -84.40625, 'first-year', 'gatech'),
  ('Caldwell Hall', 'Caldwell', true, '521 Turner Place NW, Atlanta, GA', 33.77878, -84.40589, 'first-year', 'gatech'),
  ('Center Street North Apartments', 'Center Street North', false, '939 Hemphill Ave NW, Atlanta, GA', 33.7799, -84.40258, 'upperclass', 'gatech'),
  ('Center Street South Apartments', 'Center Street South', false, '939 Hemphill Ave NW, Atlanta, GA', 33.7799, -84.40258, 'upperclass', 'gatech'),
  ('Crecine Apartments', 'Crecine', false, '900 Hemphill Ave NW, Atlanta, GA', 33.7801, -84.40326, 'upperclass', 'gatech'),
  ('Eighth Street East Apartments', 'Eighth Street East', true, '555 8th St NW, Atlanta, GA', 33.77972, -84.40564, 'first-year', 'gatech'),
  ('Eighth Street South Apartments', 'Eighth Street South', true, '555 8th St NW, Atlanta, GA', 33.77972, -84.40564, 'first-year', 'gatech'),
  ('Eighth Street West Apartments', 'Eighth Street West', false, '555 8th St NW, Atlanta, GA', 33.77972, -84.40564, 'upperclass', 'gatech'),
  ('Fitten Hall', 'Fitten', true, '855 McMillan St NW, Atlanta, GA', 33.77823, -84.40372, 'first-year', 'gatech'),
  ('Folk Hall', 'Folk', true, '531 Turner Place NW, Atlanta, GA', 33.77887, -84.40485, 'first-year', 'gatech'),
  ('Freeman Hall', 'Freeman', false, '835 McMillan St NW, Atlanta, GA', 33.77752, -84.40393, 'upperclass', 'gatech'),
  ('Fulmer Hall', 'Fulmer', true, '871 McMillan St NW, Atlanta, GA', 33.77863, -84.40388, 'first-year', 'gatech'),
  ('Hefner Hall', 'Hefner', true, '510 8th St NW, Atlanta, GA', 33.77974, -84.40447, 'first-year', 'gatech'),
  ('Maulding Apartments', 'Maulding', false, '501 6th St NW, Atlanta, GA', 33.77698, -84.40574, 'upperclass', 'gatech'),
  ('Montag Hall', 'Montag', true, '845 McMillan St NW, Atlanta, GA', 33.77786, -84.40391, 'first-year', 'gatech'),
  ('Nelson-Shell Apartments', 'Nelson-Shell', false, '580 Turner Place NW, Atlanta, GA', 33.77815, -84.40586, 'upperclass', 'gatech'),
  ('Woodruff North', 'Woodruff North', false, '890 Curran Street NW, Atlanta, GA', 33.77937, -84.40634, 'upperclass', 'gatech'),
  ('Woodruff South', 'Woodruff South', true, '890 Curran Street NW, Atlanta, GA', 33.77886, -84.40636, 'first-year', 'gatech'),
  ('Zbar Apartments', 'Zbar', false, '501 6th Street NW, Atlanta, GA', 33.77698, -84.40574, 'upperclass', 'gatech'),
  ('North Avenue East Apartments', 'North Ave East', false, '120 North Avenue NW, Atlanta, GA', 33.7694, -84.39182, 'upperclass', 'gatech'),
  ('North Avenue North Apartments', 'North Ave North', false, '120 North Avenue NW, Atlanta, GA', 33.7694, -84.39182, 'upperclass', 'gatech'),
  ('North Avenue South Apartments', 'North Ave South', false, '120 North Avenue NW, Atlanta, GA', 33.7694, -84.39182, 'upperclass', 'gatech'),
  ('North Avenue West Apartments', 'North Ave West', false, '120 North Avenue NW, Atlanta, GA', 33.7694, -84.39182, 'upperclass', 'gatech'),
  ('Graduate Living Center', 'GLC', false, '301 10th St NW, Atlanta, GA', 33.78159, -84.39716, 'upperclass', 'gatech')
on conflict (name) do update set
  short_name = excluded.short_name, first_year = excluded.first_year, address = excluded.address,
  latitude = excluded.latitude, longitude = excluded.longitude, years = excluded.years, school_id = excluded.school_id;

-- ---------- Study spots ----------
-- No opening times = open 24 hours. weekly_hours: the days that differ (null = closed that day).
insert into public.spots (school_id, name, short_name, about, address, building, latitude, longitude, opens_at, closes_at, weekly_hours, features)
select 'gatech', v.* from (values
  ('Price Gilbert Memorial Library', 'Price Gilbert',
   'The main library, open 24 hours during the term, with study rooms you can book on most floors. Bring your BuzzCard after 6 PM.',
   '260 4th Street NW', 'Price Gilbert Memorial Library', 33.77440, -84.39578, null::time, null::time, null::jsonb,
   array['wifi', 'outlets', 'open_seating', 'group_rooms', 'quiet']),
  ('Crosland Tower', 'Crosland Tower',
   'The library''s tower, joined to Price Gilbert: quiet floors up top, group areas and study rooms you can book. BuzzCard after 6 PM.',
   '260 4th Street NW', 'Crosland Tower', 33.77420, -84.39516, null, null, null,
   array['wifi', 'outlets', 'open_seating', 'group_rooms', 'quiet']),
  ('Crosland Terrace', 'Crosland Terrace',
   'The outdoor terrace at Crosland Tower.',
   '260 4th Street NW', 'Crosland Tower', 33.77420, -84.39516, '07:00', '21:00', null,
   array['wifi', 'open_seating']),
  ('Clough Undergraduate Learning Commons', 'Clough',
   'Five floors of open study space, classrooms and labs, with tutoring and the writing center. Open 24 hours, except over breaks.',
   '266 4th Street NW', 'Clough Undergraduate Learning Commons', 33.77465, -84.39642, null, null, null,
   array['wifi', 'outlets', 'open_seating', 'group_rooms']),
  ('Clough Rooftop', 'Clough Rooftop',
   'The roof terrace on top of Clough, open in the daytime.',
   '266 4th Street NW', 'Clough Undergraduate Learning Commons', 33.77465, -84.39642, '07:30', '18:00',
   '{"sat": ["09:00", "17:00"], "sun": ["09:00", "17:00"]}'::jsonb,
   array['wifi', 'open_seating']),
  ('Kaldi''s Coffee at Clough', 'Kaldi''s at Clough',
   'Coffee on the first floor of Clough, next to its 24-hour study space.',
   '266 4th Street NW', 'Clough Undergraduate Learning Commons', 33.77465, -84.39642, '07:00', '19:00',
   '{"sat": null, "sun": null}'::jsonb,
   array['wifi', 'open_seating']),
  ('John Lewis Student Center', 'Student Center',
   'The student center: lounges, Stamps Commons and coffee. BuzzCard after hours.',
   '351 Ferst Drive NW', 'John Lewis Student Center', 33.77420, -84.39882, '07:00', '23:00', null,
   array['wifi', 'outlets', 'open_seating']),
  ('Dancing Goats Coffee Bar', 'Dancing Goats',
   'The coffee bar inside the John Lewis Student Center.',
   '351 Ferst Drive NW', 'John Lewis Student Center', 33.77420, -84.39882, '07:00', '21:00',
   '{"sat": ["09:00", "16:00"], "sun": ["09:00", "16:00"]}'::jsonb,
   array['wifi', 'open_seating']),
  ('Scheller College of Business', 'Scheller',
   'The business school at Tech Square. The main entrance on West Peachtree is open weekdays; other times need a BuzzCard.',
   '800 West Peachtree Street NW', null, 33.77633, -84.38785, '07:30', '17:00',
   '{"sat": null, "sun": null}'::jsonb,
   array['wifi', 'outlets', 'open_seating', 'group_rooms']),
  ('Kaldi''s Coffee at Tech Square', 'Kaldi''s Tech Square',
   'A weekday coffee shop at Tech Square.',
   '55 5th Street NW', null, 33.77724, -84.38806, '08:00', '17:00',
   '{"sat": null, "sun": null}'::jsonb,
   array['wifi', 'open_seating'])
) as v(name, short_name, about, address, building, latitude, longitude, opens_at, closes_at, weekly_hours, features)
where not exists (select 1 from public.spots s where s.school_id = 'gatech' and s.is_public and lower(s.name) = lower(v.name));
