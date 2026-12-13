-- Virginia Tech, Blacksburg. Staged for the school's individual launch.
-- Residential Experience lists the undergraduate halls, mailing addresses and student populations:
-- https://housing.vt.edu/experience/YourResidenceHall/HallListing.html
-- https://housing.vt.edu/experience/oak_lane1.html
-- https://mailservices.vt.edu/student-mail/residential-address-formats.html
-- https://space.facilities.vt.edu/maps/Map_32.pdf
-- Transfer House (SPEH) and Slusher sections: https://police.vt.edu/content/dam/police_vt_edu/clery-reports/2026%20Virginia%20Tech%20Annual%20Security%20Report.pdf#page=62
-- Oak Lane uses permanent building letters because chapter assignments can change. The graduate-only
-- Donaldson Brown building is excluded. Unverified class-year assignments are null.
-- Residential address points (shared entrances where sections share an address):
-- https://vginmaps.vdem.virginia.gov/arcgis/rest/services/VA_Base_Layers/VA_Address_Points/FeatureServer/0
-- Campus center: https://www.openstreetmap.org/way/43586074
-- Student email: https://nowwhat.vt.edu/need_to_knows/new_student_checklist.html
-- Study locations: https://lib.vt.edu/study-learn/study-spaces.html
-- https://lib.vt.edu/about-us/libraries/artarch-library.html
-- https://campuslife.vt.edu/student_centers/Johnston.html
-- https://campuslife.vt.edu/student_centers/Squires.html
-- https://www.vt.edu/about/locations/buildings.html
-- https://www.reddit.com/r/VirginiaTech/comments/q3d6gf/
-- https://www.reddit.com/r/VirginiaTech/comments/prg7y7/
-- https://www.reddit.com/r/VirginiaTech/comments/y8mxqi/
-- Regular teaching-week schedules (holidays and breaks vary):
-- https://apps.students.vt.edu/schours/
-- https://ask.lib.vt.edu/faq/403416
-- https://api3.libcal.com/api_hours_grid.php?iid=3029&format=json&weeks=1&date=2026-10-19
-- Photographs, license terms and original source links: /campuses/vt/credits.txt.

insert into public.schools (id, name, short_name, domains, city, latitude, longitude, time_zone,
  launched, dorm_word, dorm_image, dorm_image_credit)
values ('vt', 'Virginia Tech', 'Virginia Tech', '{vt.edu}', 'Blacksburg, VA', 37.22778, -80.42199, 'America/New_York', false, 'residence hall', '/campuses/vt/dorm.jpg', 'Pritchard Hall. Eric T Gunther, CC BY 3.0, via Wikimedia Commons')
on conflict (id) do update set
  name = excluded.name, short_name = excluded.short_name, domains = excluded.domains, city = excluded.city,
  latitude = excluded.latitude, longitude = excluded.longitude, time_zone = excluded.time_zone,
  dorm_word = excluded.dorm_word, dorm_image = excluded.dorm_image, dorm_image_credit = excluded.dorm_image_credit;

insert into public.college_houses (school_id, name, short_name, first_year, years, address, latitude, longitude) values
  ('vt', 'East Ambler Johnston Hall', 'East Ambler Johnston', false, 'four-year', '700 Washington Street SW, Blacksburg, VA', 37.223164, -80.420707),
  ('vt', 'West Ambler Johnston Hall', 'West Ambler Johnston', false, 'four-year', '720 Washington Street SW, Blacksburg, VA', 37.222895, -80.421045),
  ('vt', 'Main Campbell Hall', 'Main Campbell', true, 'first-year', '300 Drillfield Drive, Blacksburg, VA', 37.226128, -80.421847),
  ('vt', 'East Campbell Hall', 'East Campbell', true, 'first-year', '320 Drillfield Drive, Blacksburg, VA', 37.22628, -80.421539),
  ('vt', 'Cochrane Hall', 'Cochrane', true, 'first-year', '770 Washington Street, Blacksburg, VA', 37.222655, -80.421894),
  ('vt', 'Creativity and Innovation District Residence Hall', 'CID', false, 'four-year', '185 Kent Street, Blacksburg, VA', 37.227478, -80.416752),
  ('vt', 'East Eggleston Hall', 'East Eggleston', false, 'four-year', '500 Drillfield Drive, Blacksburg, VA', 37.227688, -80.419416),
  ('vt', 'Main Eggleston Hall', 'Main Eggleston', false, 'four-year', '440 Drillfield Drive, Blacksburg, VA', 37.227535, -80.419978),
  ('vt', 'West Eggleston Hall', 'West Eggleston', false, 'four-year', '410 Drillfield Drive, Blacksburg, VA', 37.226797, -80.420091),
  ('vt', 'Harper Hall', 'Harper', false, 'four-year', '240 West Campus Drive, Blacksburg, VA', 37.22248, -80.423064),
  ('vt', 'Hillcrest Hall', 'Hillcrest', false, 'four-year', '385 West Campus Drive, Blacksburg, VA', 37.223907, -80.425017),
  ('vt', 'Hoge Hall', 'Hoge', false, 'four-year', '570 Washington Street SW, Blacksburg, VA', 37.224545, -80.41846),
  ('vt', 'Johnson Hall', 'Johnson', true, 'first-year', '500 Washington Street SW, Blacksburg, VA', 37.225551, -80.417729),
  ('vt', 'Miles Hall', 'Miles', true, 'first-year', '410 Washington Street SW, Blacksburg, VA', 37.225512, -80.416965),
  ('vt', 'New Hall West', 'New Hall West', false, 'four-year', '190 West Campus Drive, Blacksburg, VA', 37.222114, -80.422747),
  ('vt', 'New Residence Hall East', 'New Residence Hall East', false, 'four-year', '590 Washington Street SW, Blacksburg, VA', 37.225545, -80.419182),
  ('vt', 'Newman Hall', 'Newman', false, 'four-year', '200 Kent Street, Blacksburg, VA', 37.226132, -80.417874),
  ('vt', 'O''Shaughnessy Hall', 'O''Shaughnessy', false, 'four-year', '530 Washington Street SW, Blacksburg, VA', 37.225389, -80.418321),
  ('vt', 'Payne Hall', 'Payne', false, 'four-year', '600 Washington Street SW, Blacksburg, VA', 37.225828, -80.420005),
  ('vt', 'Pearson Hall East', 'Pearson East', null, null, '260 Alumni Mall, Blacksburg, VA', 37.230886, -80.418772),
  ('vt', 'Pearson Hall West', 'Pearson West', null, null, '310 Alumni Mall, Blacksburg, VA', 37.230137, -80.419936),
  ('vt', 'Peddrew-Yates Hall', 'Peddrew-Yates', false, 'four-year', '610 Washington Street SW, Blacksburg, VA', 37.225039, -80.419912),
  ('vt', 'Pritchard Hall', 'Pritchard', false, 'four-year', '630 Washington Street SW, Blacksburg, VA', 37.224202, -80.4198),
  ('vt', 'Slusher Tower', 'Slusher Tower', true, 'first-year', '201 Ag Quad Lane, Blacksburg, VA', 37.22529, -80.421598),
  ('vt', 'Slusher Wing', 'Slusher Wing', true, 'first-year', '201 Ag Quad Lane, Blacksburg, VA', 37.22529, -80.421598),
  ('vt', 'Upper Quad Hall North', 'Upper Quad Hall North', null, null, '280 Stanger Street, Blacksburg, VA', 37.231211, -80.42138),
  ('vt', 'Vawter Hall', 'Vawter', false, 'four-year', '180 Kent Street, Blacksburg, VA', 37.226844, -80.417656),
  ('vt', 'Whitehurst Hall', 'Whitehurst', true, 'first-year', '240 Kent Street, Blacksburg, VA', 37.226194, -80.416803),
  ('vt', 'Oak Lane House A', 'Oak Lane A', null, null, '2750 Oak Lane, Blacksburg, VA', 37.22759, -80.438846),
  ('vt', 'Oak Lane House B', 'Oak Lane B', null, null, '2740 Oak Lane, Blacksburg, VA', 37.228015, -80.438541),
  ('vt', 'Oak Lane House C', 'Oak Lane C', null, null, '2720 Oak Lane, Blacksburg, VA', 37.227274, -80.438124),
  ('vt', 'Oak Lane House D', 'Oak Lane D', null, null, '2805 Oak Lane, Blacksburg, VA', 37.226153, -80.438788),
  ('vt', 'Oak Lane House E', 'Oak Lane E', null, null, '2705 Oak Lane, Blacksburg, VA', 37.22604, -80.438207),
  ('vt', 'Oak Lane House F', 'Oak Lane F', null, null, '2615 Oak Lane, Blacksburg, VA', 37.2258, -80.437775),
  ('vt', 'Oak Lane House G', 'Oak Lane G', null, null, '2575 Oak Lane, Blacksburg, VA', 37.225305, -80.43749),
  ('vt', 'Oak Lane House H', 'Oak Lane H', null, null, '3205 Oak Lane, Blacksburg, VA', 37.224523, -80.437263),
  ('vt', 'Oak Lane House I', 'Oak Lane I', null, null, '3160 Oak Lane, Blacksburg, VA', 37.223955, -80.436641),
  ('vt', 'Oak Lane House J', 'Oak Lane J', null, null, '3170 Oak Lane, Blacksburg, VA', 37.224042, -80.435987),
  ('vt', 'Oak Lane House K', 'Oak Lane K', null, null, '3115 Oak Lane, Blacksburg, VA', 37.224169, -80.437689),
  ('vt', 'Oak Lane House L', 'Oak Lane L', null, null, '3115 Oak Lane, Blacksburg, VA', 37.224169, -80.437689),
  ('vt', 'Oak Lane House M', 'Oak Lane M', null, null, '3025 Oak Lane, Blacksburg, VA', 37.224268, -80.438704),
  ('vt', 'Oak Lane House N', 'Oak Lane N', null, null, '3025 Oak Lane, Blacksburg, VA', 37.224268, -80.438704),
  ('vt', 'Oak Lane House O', 'Oak Lane O', null, null, '2965 Oak Lane, Blacksburg, VA', 37.224774, -80.439007),
  ('vt', 'Oak Lane House P', 'Oak Lane P', null, null, '2965 Oak Lane, Blacksburg, VA', 37.224774, -80.439007),
  ('vt', 'Oak Lane House Q', 'Oak Lane Q', null, null, '2875 Oak Lane, Blacksburg, VA', 37.225384, -80.43841),
  ('vt', 'Oak Lane House R', 'Oak Lane R', null, null, '2875 Oak Lane, Blacksburg, VA', 37.225384, -80.43841),
  ('vt', 'Transfer House', 'Transfer House', null, null, '2475 Oak Lane, Blacksburg, VA', 37.225119, -80.435667)
on conflict (school_id, name) do update set
  short_name = excluded.short_name, first_year = excluded.first_year, years = excluded.years,
  address = excluded.address, latitude = excluded.latitude, longitude = excluded.longitude;

insert into public.spots (school_id, name, short_name, about, address, building, latitude, longitude,
  opens_at, closes_at, weekly_hours, hours_known, features, image_url, image_credit)
select 'vt', v.* from (values
  ('Carol M. Newman Library', 'Newman Library',
   'The main campus library on the Drillfield has quiet floors, group study rooms and collaborative workspaces. Hours follow the regular teaching week.',
   '560 Drillfield Drive', 'Carol M. Newman Library', 37.22876, -80.41924, null::time, null::time,
   '{"fri": ["00:00", "22:00"], "sat": ["09:00", "22:00"], "sun": ["09:00", "00:00"]}'::jsonb, true, array['wifi', 'quiet', 'group_rooms', 'open_seating'],
   '/campuses/vt/newman.jpg', 'Newman Library. Eric T Gunther, CC BY 3.0, via Wikimedia Commons'),
  ('Newman Learning Commons', 'Learning Commons',
   'Work with a group on the second or fourth floor. The commons have whiteboards, portable power outlets and public computers.',
   '560 Drillfield Drive', 'Carol M. Newman Library', 37.22876, -80.41924, null::time, null::time,
   '{"fri": ["00:00", "22:00"], "sat": ["09:00", "22:00"], "sun": ["09:00", "00:00"]}'::jsonb, true, array['wifi', 'outlets', 'open_seating'],
   '/campuses/vt/newman.jpg', 'Newman Library. Eric T Gunther, CC BY 3.0, via Wikimedia Commons'),
  ('Newman Third Floor', 'Newman Third Floor',
   'Quiet individual study on the third floor, with cubicles and public computers.',
   '560 Drillfield Drive', 'Carol M. Newman Library', 37.22876, -80.41924, null::time, null::time,
   '{"fri": ["00:00", "22:00"], "sat": ["09:00", "22:00"], "sun": ["09:00", "00:00"]}'::jsonb, true, array['wifi', 'quiet', 'open_seating'],
   '/campuses/vt/newman.jpg', 'Newman Library. Eric T Gunther, CC BY 3.0, via Wikimedia Commons'),
  ('Newman Fifth Floor', 'Newman Fifth Floor',
   'The fifth floor is a quiet study floor. Individual cubicles are available on a first-come basis.',
   '560 Drillfield Drive', 'Carol M. Newman Library', 37.22876, -80.41924, null::time, null::time,
   '{"fri": ["00:00", "22:00"], "sat": ["09:00", "22:00"], "sun": ["09:00", "00:00"]}'::jsonb, true, array['wifi', 'quiet', 'open_seating'],
   '/campuses/vt/newman.jpg', 'Newman Library. Eric T Gunther, CC BY 3.0, via Wikimedia Commons'),
  ('Torgersen Bridge', 'Torg Bridge',
   'Study on the enclosed bridge over Alumni Mall. Enter from the third floor of Torgersen Hall. A Hokie Passport provides after-hours access through the Drillfield entrance.',
   '620 Drillfield Drive', 'Torgersen Hall', 37.22978, -80.41997, '07:30'::time, '22:00'::time,
   '{"sat": ["08:00", "20:00"], "sun": ["08:00", "20:00"]}'::jsonb, true, array['wifi', 'open_seating'],
   '/campuses/vt/torgersen.jpg', 'Torgersen Bridge. PumpkinSky, CC BY-SA 3.0, via Wikimedia Commons'),
  ('Art & Architecture Library', 'Art & Architecture',
   'The architecture library on the first floor of Cowgill Hall has tables for reading and studying.',
   '1325 Perry Street', 'Cowgill Hall', 37.22992, -80.42474, '09:00'::time, '21:00'::time,
   '{"fri": ["09:00", "17:00"], "sat": null, "sun": ["14:00", "21:00"]}'::jsonb, true, array['wifi', 'open_seating'],
   '/campuses/vt/cowgill.jpg', 'Cowgill Hall. Eric T Gunther, CC BY 3.0, via Wikimedia Commons'),
  ('Johnston Third Floor', 'Johnston',
   'The third floor of the student center has space to relax and study, one floor above the market.',
   '920 West Campus Drive', 'G. Burke Johnston Student Center', 37.22922, -80.42458, '07:30'::time, '21:00'::time,
   '{"fri": ["07:30", "17:30"], "sat": null, "sun": null}'::jsonb, true, array['wifi', 'open_seating'],
   '/campuses/vt/johnston.jpg', 'Johnston Student Center. Eric T Gunther, CC BY 3.0, via Wikimedia Commons'),
  ('Squires Student Center', 'Squires',
   'Student center lounges offer seating for individual work and for larger groups.',
   '290 College Avenue', 'Squires Student Center', 37.22962, -80.41796, '07:00'::time, '22:00'::time,
   '{"fri": ["07:00", "23:00"], "sat": ["09:00", "23:00"], "sun": ["09:00", "21:00"]}'::jsonb, true, array['wifi', 'open_seating'],
   '/campuses/vt/squires.jpg', 'Squires Student Center. Smash the Iron Cage, CC BY-SA 4.0, via Wikimedia Commons')
) as v(name, short_name, about, address, building, latitude, longitude, opens_at, closes_at, weekly_hours,
       hours_known, features, image_url, image_credit)
where not exists (select 1 from public.spots s where s.school_id = 'vt' and s.is_public and lower(s.name) = lower(v.name));
