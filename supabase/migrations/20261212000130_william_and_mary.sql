-- William & Mary, Williamsburg. Staged for the school's individual launch.
-- Housing eligibility and addresses: the current Residence Life directory includes chapter houses,
-- apartments and shared undergraduate/graduate housing: https://www.wm.edu/offices/residencelife/housing/halls/
-- Directions pins for individual buildings: https://www.wm.edu/about/visiting/campusmap/location/
-- https://www.wm.edu/contactus/streetaddresses/
-- Campus center: https://www.wm.edu/about/visiting/campusmap/location/sunken-garden.php
-- Student email: https://www.wm.edu/offices/it/announcements/o365studentemail.php
-- Student recommendations and official study spaces:
-- https://www.reddit.com/r/williamandmary/comments/jau3aq/
-- https://www.reddit.com/r/williamandmary/comments/1g8wdcp/
-- https://www.wm.edu/offices/studentsuccess/academic-wellbeing/resources/studylocations/
-- https://peeradvising.pages.wm.edu/2025/10/24/study-spots-on-campus/
-- https://libraries.wm.edu/libraries-spaces/room-space-reservations
-- Regular semester schedules (exams, holidays and breaks vary):
-- https://libraries.wm.edu/hours
-- https://www.wm.edu/offices/sue/about/
-- https://law.wm.edu/library/about/hours/
-- ISC and Miller Hall have no verified recurring study hours.
-- Photographs, license terms and original source links: /campuses/wm/credits.txt.

insert into public.schools (id, name, short_name, domains, city, latitude, longitude, time_zone,
  launched, dorm_word, dorm_image, dorm_image_credit)
values ('wm', 'William & Mary', 'W&M', '{wm.edu}', 'Williamsburg, VA', 37.270856, -76.711231, 'America/New_York', false, 'residence hall', '/campuses/wm/dorm.jpg', 'Barrett and Chandler Halls. Pbritti, CC BY 4.0, via Wikimedia Commons')
on conflict (id) do update set
  name = excluded.name, short_name = excluded.short_name, domains = excluded.domains, city = excluded.city,
  latitude = excluded.latitude, longitude = excluded.longitude, time_zone = excluded.time_zone,
  dorm_word = excluded.dorm_word, dorm_image = excluded.dorm_image, dorm_image_credit = excluded.dorm_image_credit;

insert into public.college_houses (school_id, name, short_name, first_year, years, address, latitude, longitude) values
  ('wm', 'Alpha Chi Omega', 'Alpha Chi Omega', false, 'upperclass', '127A Richmond Road, Williamsburg, VA', 37.271919, -76.708183),
  ('wm', 'Alpha Epsilon Pi', 'Alpha Epsilon Pi', false, 'upperclass', '620 Ukrop Way, Williamsburg, VA', 37.27200849, -76.71891538),
  ('wm', 'Alpha Kappa Alpha', 'Alpha Kappa Alpha', false, 'upperclass', '205 Richmond Road, Williamsburg, VA', 37.272243, -76.709366),
  ('wm', 'Alpha Tau Omega', 'Alpha Tau Omega', false, 'upperclass', '640 Ukrop Way, Williamsburg, VA', 37.27239985, -76.7187043),
  ('wm', 'Barrett Hall', 'Barrett', true, 'first-year', '313 Jamestown Road, Williamsburg, VA', 37.269262, -76.711298),
  ('wm', 'Bryan Hall', 'Bryan', false, 'upperclass', '300A Richmond Rd, Williamsburg, VA', 37.272924, -76.712481),
  ('wm', 'Camm Hall', 'Camm', false, 'upperclass', '300E Richmond Rd, Williamsburg, VA', 37.273289, -76.712967),
  ('wm', 'Cedar Hall', 'Cedar', true, 'first-year', '800 Landrum Drive, Williamsburg, VA', 37.26917, -76.7114),
  ('wm', 'Chandler Hall', 'Chandler', true, 'first-year', '701 Landrum Dr, Williamsburg, VA', 37.269591, -76.71234),
  ('wm', 'Chi Omega', 'Chi Omega', false, 'upperclass', '127B Richmond Road, Williamsburg, VA', 37.272048, -76.708087),
  ('wm', 'Dawson Hall', 'Dawson', false, 'upperclass', '300D Richmond Rd, Williamsburg, VA', 37.273161, -76.712725),
  ('wm', 'Delta Chi', 'Delta Chi', false, 'upperclass', '660 Ukrop Way, Williamsburg, VA', 37.27286816, -76.71787109),
  ('wm', 'Delta Delta Delta', 'Delta Delta Delta', false, 'upperclass', '127C Richmond Road, Williamsburg, VA', 37.272286, -76.708115),
  ('wm', 'Delta Gamma', 'Delta Gamma', false, 'upperclass', '129 Richmond Road, Williamsburg, VA', 37.271861, -76.708588),
  ('wm', 'Dinwiddie Hall', 'Dinwiddie', true, 'first-year', '100E Wake Dr, Williamsburg, VA', 37.270382, -76.721527),
  ('wm', 'DuPont Hall', 'DuPont', false, 'four-year', '101 Wake Drive, Williamsburg, VA', 37.269858, -76.719702),
  ('wm', 'Fauquier Hall', 'Fauquier', true, 'first-year', '100B Wake Dr, Williamsburg, VA', 37.270448, -76.720757),
  ('wm', 'Gamma Phi Beta', 'Gamma Phi Beta', false, 'upperclass', '131 Richmond Road, Williamsburg, VA', 37.271938, -76.70873),
  ('wm', 'Gooch Hall', 'Gooch', true, 'first-year', '100C Wake Dr, Williamsburg, VA', 37.270142, -76.721139),
  ('wm', 'Hardy Hall', 'Hardy', false, 'upperclass', '700A Landrum Drive, Williamsburg, VA', 37.269251, -76.713055),
  ('wm', 'Independent House 720', 'Independent House 720', false, 'upperclass', '720 Ukrop Way, Williamsburg, VA', 37.27452486, -76.71852059),
  ('wm', 'Jefferson Hall', 'Jefferson', false, 'upperclass', '231 Jamestown Road, Williamsburg, VA', 37.269581, -76.710269),
  ('wm', 'Kappa Alpha', 'Kappa Alpha', false, 'upperclass', '630 Ukrop Way, Williamsburg, VA', 37.27218552, -76.71878735),
  ('wm', 'Kappa Alpha Theta', 'Kappa Alpha Theta', false, 'upperclass', '155 Richmond Road, Williamsburg, VA', 37.272084, -76.70898),
  ('wm', 'Kappa Delta', 'Kappa Delta', false, 'upperclass', '127E Richmond Road, Williamsburg, VA', 37.272079, -76.708496),
  ('wm', 'Kappa Delta Rho', 'Kappa Delta Rho', false, 'upperclass', '750 Ukrop Way, Williamsburg, VA', 37.27508388, -76.71817942),
  ('wm', 'Kappa Kappa Gamma', 'Kappa Kappa Gamma', false, 'upperclass', '111 Richmond Road, Williamsburg, VA', 37.271443, -76.70789),
  ('wm', 'Landrum Hall', 'Landrum', false, 'upperclass', '601 Landrum Dr, Williamsburg, VA', 37.270009, -76.713374),
  ('wm', 'Lemon Hall', 'Lemon', true, 'first-year', '700B Landrum Drive, Williamsburg, VA', 37.268567, -76.713064),
  ('wm', 'Lettie Pate Whitehead Evans Residences', 'Evans Residences', false, 'upperclass', '713 S. Henry Street, Williamsburg, VA', 37.263935, -76.704521),
  ('wm', 'Ludwell Apartments', 'Ludwell Apartments', false, 'upperclass', '100-700 Rolfe Rd, Williamsburg, VA', 37.263923, -76.718979),
  ('wm', 'Madison Hall', 'Madison', false, 'upperclass', '300B Richmond Rd, Williamsburg, VA', 37.27256, -76.712969),
  ('wm', 'Maple Hall', 'Maple', false, 'upperclass', '615 Ukrop Way, Williamsburg, VA', 37.27277, -76.71884),
  ('wm', 'Monroe Hall', 'Monroe', true, 'first-year', '226 Richmond Rd, Williamsburg, VA', 37.272127, -76.710379),
  ('wm', 'Nicholson Hall', 'Nicholson', true, 'first-year', '100D Wake Dr, Williamsburg, VA', 37.269884, -76.721431),
  ('wm', 'Oak Hall', 'Oak', false, 'upperclass', '601 Ukrop Way, Williamsburg, VA', 37.27146, -76.72005),
  ('wm', 'Old Dominion Hall', 'Old Dominion', false, 'upperclass', '201 James Blair Drive, Williamsburg, VA', 37.272143, -76.712203),
  ('wm', 'One Tribe Place', 'One Tribe Place', false, 'upperclass', '415 Richmond Road, Williamsburg, VA', 37.27461878, -76.71273962),
  ('wm', 'Phi Gamma Delta', 'Phi Gamma Delta', false, 'upperclass', '670 Ukrop Way, Williamsburg, VA', 37.2728218, -76.71758252),
  ('wm', 'Phi Mu', 'Phi Mu', false, 'upperclass', '195 Armistead Avenue, Williamsburg, VA', 37.272341, -76.708821),
  ('wm', 'Pi Beta Phi', 'Pi Beta Phi', false, 'upperclass', '127D Richmond Road, Williamsburg, VA', 37.272209, -76.708396),
  ('wm', 'Pine Hall', 'Pine', false, 'four-year', '610 Ukrop Way, Williamsburg, VA', 37.27239, -76.71911),
  ('wm', 'Poplar Hall', 'Poplar', true, 'first-year', '645 Ukrop Way, Williamsburg, VA', 37.27295, -76.71882),
  ('wm', 'Richmond Hall', 'Richmond', false, 'upperclass', '902 Richmond Road, Williamsburg, VA', 37.27854, -76.716887),
  ('wm', 'Sigma Alpha Epsilon', 'Sigma Alpha Epsilon', false, 'upperclass', '710 Ukrop Way, Williamsburg, VA', 37.27432114, -76.71839626),
  ('wm', 'Sigma Chi', 'Sigma Chi', false, 'upperclass', '740 Ukrop Way, Williamsburg, VA', 37.27497919, -76.71844617),
  ('wm', 'Sigma Phi Epsilon', 'Sigma Phi Epsilon', false, 'upperclass', '760 Ukrop Way, Williamsburg, VA', 37.27517821, -76.71796106),
  ('wm', 'Sigma Pi', 'Sigma Pi', false, 'upperclass', '730 Ukrop Way, Williamsburg, VA', 37.27475013, -76.71853102),
  ('wm', 'Spotswood Hall', 'Spotswood', true, 'first-year', '100A Wake Dr, Williamsburg, VA', 37.270709, -76.720481),
  ('wm', 'Stith Hall', 'Stith', false, 'upperclass', '300C Richmond Rd, Williamsburg, VA', 37.272688, -76.712728),
  ('wm', 'Tribe Square', 'Tribe Square', false, 'upperclass', '249 Richmond Road, Williamsburg, VA', 37.2731384, -76.71100344),
  ('wm', 'Willis Hall', 'Willis', true, 'first-year', '112 Jamestown Road, Williamsburg, VA', 37.26972, -76.707581)
on conflict (school_id, name) do update set
  short_name = excluded.short_name, first_year = excluded.first_year, years = excluded.years,
  address = excluded.address, latitude = excluded.latitude, longitude = excluded.longitude;

insert into public.spots (school_id, name, short_name, about, address, building, latitude, longitude,
  opens_at, closes_at, weekly_hours, hours_known, features, image_url, image_credit)
select 'wm', v.* from (values
  ('Earl Gregg Swem Library', 'Swem',
   'The main library has individual seating and reservable group study rooms. Hours follow the regular semester schedule.',
   '400 Landrum Drive', 'Earl Gregg Swem Library', 37.269849, -76.716144, '07:30'::time, '00:00'::time,
   '{"fri": ["07:30", "20:00"], "sat": ["10:00", "20:00"], "sun": ["10:00", "00:00"]}'::jsonb, true, array['wifi', 'group_rooms', 'open_seating', 'quiet'],
   '/campuses/wm/swem.jpg', 'Swem Library. Smash the Iron Cage, CC BY-SA 4.0, via Wikimedia Commons'),
  ('Read & Relax', 'Read & Relax',
   'A first-floor space in Swem with individual study cubes and ambient conversation.',
   '400 Landrum Drive', 'Earl Gregg Swem Library', 37.269849, -76.716144, '07:30'::time, '00:00'::time,
   '{"fri": ["07:30", "20:00"], "sat": ["10:00", "20:00"], "sun": ["10:00", "00:00"]}'::jsonb, true, array['wifi', 'open_seating'],
   '/campuses/wm/swem.jpg', 'Swem Library. Smash the Iron Cage, CC BY-SA 4.0, via Wikimedia Commons'),
  ('Swem Third Floor', 'Swem Third Floor',
   'The quiet floor at Swem has individual seating for reading and focused study.',
   '400 Landrum Drive', 'Earl Gregg Swem Library', 37.269849, -76.716144, '07:30'::time, '00:00'::time,
   '{"fri": ["07:30", "20:00"], "sat": ["10:00", "20:00"], "sun": ["10:00", "00:00"]}'::jsonb, true, array['quiet', 'wifi', 'open_seating'],
   '/campuses/wm/swem.jpg', 'Swem Library. Smash the Iron Cage, CC BY-SA 4.0, via Wikimedia Commons'),
  ('Sadler Atrium', 'Sadler Atrium',
   'The atrium in the Sadler Center has open seating for studying between classes.',
   '200 Stadium Drive', 'Sadler Center', 37.27174, -76.714253, '07:00'::time, '00:30'::time,
   null::jsonb, true, array['wifi', 'open_seating'],
   '/campuses/wm/sadler.jpg', 'Sadler Center. Smash the Iron Cage, CC BY-SA 4.0, via Wikimedia Commons'),
  ('The Slice', 'The Slice',
   'A student gathering and study space in the Sadler Center near the dining hall.',
   '200 Stadium Drive', 'Sadler Center', 37.27174, -76.714253, '07:00'::time, '00:30'::time,
   null::jsonb, true, array['wifi', 'open_seating'],
   '/campuses/wm/sadler.jpg', 'Sadler Center. Smash the Iron Cage, CC BY-SA 4.0, via Wikimedia Commons'),
  ('Integrated Science Center Atrium', 'ISC Atrium',
   'The first-floor atrium between ISC 2 and ISC 3 has tables and a lively atmosphere.',
   '540 Landrum Drive', 'Integrated Science Center', 37.269597, -76.714536, null::time, null::time,
   null::jsonb, false, array['wifi', 'open_seating'],
   '/campuses/wm/isc.jpg', 'Integrated Science Center. Smash the Iron Cage, CC BY-SA 4.0, via Wikimedia Commons'),
  ('Chemistry Library', 'Chemistry Library',
   'A study space on the first floor of ISC 1 open to students of any major.',
   '540 Landrum Drive', 'Integrated Science Center', 37.269597, -76.714536, null::time, null::time,
   null::jsonb, false, array['wifi', 'open_seating'],
   '/campuses/wm/isc.jpg', 'Integrated Science Center. Smash the Iron Cage, CC BY-SA 4.0, via Wikimedia Commons'),
  ('Alan B. Miller Hall', 'Miller Hall',
   'The Mason School of Business on Ukrop Way is a campus-designated study location.',
   '101 Ukrop Way', 'Alan B. Miller Hall', 37.266292, -76.718576, null::time, null::time,
   null::jsonb, false, array['wifi', 'open_seating'],
   '/campuses/wm/miller.jpg', 'Alan B. Miller Hall. Ser Amantio di Nicolao, CC BY-SA 4.0, via Wikimedia Commons'),
  ('Henry C. Wolf Law Library', 'Wolf Law Library',
   'The law library on South Henry Street has study seating. Bring your W&M ID for evening access.',
   '613 South Henry Street', 'William & Mary Law School', 37.264998, -76.704992, '07:30'::time, '22:00'::time,
   '{"fri": ["07:30", "18:00"], "sat": ["09:00", "18:00"], "sun": ["10:00", "22:00"]}'::jsonb, true, array['wifi', 'quiet', 'open_seating'],
   '/campuses/wm/wolf.jpg', 'Wolf Law Library. Jrcla2, Public domain, via Wikimedia Commons')
) as v(name, short_name, about, address, building, latitude, longitude, opens_at, closes_at, weekly_hours,
       hours_known, features, image_url, image_credit)
where not exists (select 1 from public.spots s where s.school_id = 'wm' and s.is_public and lower(s.name) = lower(v.name));
