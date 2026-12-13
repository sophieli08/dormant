-- Undergraduate residences, December 2026, including the new Chao and Lovett buildings.
-- https://studentlife.rice.edu/dou/departments/residential-colleges
-- https://delivery.rice.edu/overview/rices-addresses-for-mailing-and-shipping-services/
-- https://news.rice.edu/news/2026/lovett-college-carries-its-community-new-home
-- Study locations, including student suggestions and the library's access rules:
-- https://admission.rice.edu/blog/in-the-know/on-campus-study-spots
-- https://www.reddit.com/r/riceuniversity/comments/1jh1msq/
-- https://library.rice.edu/maps
-- https://library.rice.edu/services/study-room-reservations
-- https://library.rice.edu/hours (Fondren hours vary for exams and breaks)
-- https://library.rice.edu/features/night-owls
-- https://brc.rice.edu/about/information-guide
-- https://campusevents.rice.edu/campus-event-spaces/rice-memorial-center-student-center
-- https://campusevents.rice.edu/campus-event-spaces/anne-and-charles-duncan-hall
-- https://business.rice.edu/department/business-information-center
-- https://hermannpark.org/place/lake-plaza/
-- https://hermannpark.org/faqs/
-- Building positions: © OpenStreetMap contributors, https://www.openstreetmap.org/copyright.
-- brc.jpg (resized): BioScience Research Collaborative.jpg by Dsazer25, CC BY-SA 4.0
-- https://commons.wikimedia.org/wiki/File:BioScience_Research_Collaborative.jpg
-- https://creativecommons.org/licenses/by-sa/4.0
-- fondren.jpg (resized): Fondren Library, Rice University.JPG by Leonard Lane, CC BY 4.0
-- https://commons.wikimedia.org/wiki/File:Fondren_Library,_Rice_University.JPG
-- https://creativecommons.org/licenses/by/4.0
-- memorial.jpg (resized): Rice Memorial Center west wing.jpg by Brendansoloughlin, CC0
-- https://commons.wikimedia.org/wiki/File:Rice_Memorial_Center_west_wing.jpg
-- http://creativecommons.org/publicdomain/zero/1.0/deed.en
-- brown.jpg (resized): BrownCollege.jpg by AniRaptor2001, Public domain
-- https://commons.wikimedia.org/wiki/File:BrownCollege.jpg
-- https://creativecommons.org/publicdomain/mark/1.0/
-- brochstein.jpg (resized): View outside Brochstein Pavilion.png by IJXB27, CC BY-SA 4.0
-- https://commons.wikimedia.org/wiki/File:View_outside_Brochstein_Pavilion.png
-- https://creativecommons.org/licenses/by-sa/4.0
-- duncan.jpg (resized): Duncan Hall, Rice University, Houston, Texas.jpg by Kenneth C. Zirkel, CC BY 4.0
-- https://commons.wikimedia.org/wiki/File:Duncan_Hall,_Rice_University,_Houston,_Texas.jpg
-- https://creativecommons.org/licenses/by/4.0

-- mcnair.jpg (resized): Rice Univ Campus DSCF0944.jpg by euthman, CC BY 2.0
-- https://commons.wikimedia.org/wiki/File:Rice_Univ_Campus_DSCF0944.jpg
-- https://creativecommons.org/licenses/by/2.0
-- lake.jpg (resized): Hermann Park, Houston, McGovern Lake in 2012.JPG by Another Believer, CC BY-SA 3.0
-- https://commons.wikimedia.org/wiki/File:Hermann_Park,_Houston,_McGovern_Lake_in_2012.JPG
-- https://creativecommons.org/licenses/by-sa/3.0
insert into public.schools (id, name, short_name, domains, city, latitude, longitude, time_zone, dorm_word, launched, dorm_image, dorm_image_credit) values
  ('rice', 'Rice University', 'Rice', '{rice.edu}', 'Houston, TX', 29.71811, -95.40013, 'America/Chicago', 'residential college', false, '/campuses/rice/brown.jpg', 'Brown College. AniRaptor2001, Public domain, via Wikimedia Commons')
on conflict (id) do nothing;

insert into public.college_houses (school_id, name, short_name, first_year, years, address, latitude, longitude) values
  ('rice', 'Baker College', 'Baker', false, 'four-year', '6320 Main Street, Houston, TX', 29.71676, -95.39846),
  ('rice', 'Brown College', 'Brown', false, 'four-year', '9 Sunset Boulevard, Houston, TX', 29.72143, -95.39587),
  ('rice', 'Chao College', 'Chao', false, 'four-year', '6380 Main Street, Houston, TX', 29.71476, -95.39957),
  ('rice', 'Duncan College', 'Duncan', false, 'four-year', '1601 Rice Boulevard, Houston, TX', 29.72178, -95.39848),
  ('rice', 'Hanszen College', 'Hanszen', false, 'four-year', '6350 Main Street, Houston, TX', 29.71577, -95.40024),
  ('rice', 'Jones College', 'Jones', false, 'four-year', '23 Sunset Boulevard, Houston, TX', 29.72181, -95.39716),
  ('rice', 'Lovett College', 'Lovett', false, 'four-year', '6370 Main Street, Houston, TX', 29.71504, -95.39885),
  ('rice', 'Main Street Residence', 'Main Street Residence', false, 'upperclass', '6310 Main Street, Houston, TX', 29.71655, -95.39807),
  ('rice', 'Martel College', 'Martel', false, 'four-year', '99 Sunset Boulevard, Houston, TX', 29.72209, -95.39771),
  ('rice', 'McMurtry College', 'McMurtry', false, 'four-year', '1605 Rice Boulevard, Houston, TX', 29.72056, -95.39784),
  ('rice', 'Sid Richardson College', 'Sid Richardson', false, 'four-year', '6360 Main Street, Houston, TX', 29.71561, -95.39871),
  ('rice', 'Wiess College', 'Wiess', false, 'four-year', '6340 Main Street, Houston, TX', 29.71486, -95.40068),
  ('rice', 'Will Rice College', 'Will Rice', false, 'four-year', '6330 Main Street, Houston, TX', 29.71623, -95.39905)
on conflict (school_id, name) do nothing;

insert into public.spots (school_id, is_public, name, short_name, building, about, address, latitude, longitude, hours_known, features, image_url, image_credit) values
  ('rice', true, 'Fondren Library', 'Fondren', 'Fondren Library', 'The first floor has space for group work. Head upstairs for quieter study.', null, 29.71811, -95.40013, false, '{wifi,group_rooms,quiet}', '/campuses/rice/fondren.jpg', 'Fondren Library. Leonard Lane, CC BY 4.0, via Wikimedia Commons'),
  ('rice', true, 'Fondren Sixth Floor', 'Fondren Sixth Floor', 'Fondren Library', 'Bring your Rice ID for the quiet reading room on the sixth floor.', null, 29.71811, -95.40013, false, '{quiet}', '/campuses/rice/fondren.jpg', 'Fondren Library. Leonard Lane, CC BY 4.0, via Wikimedia Commons'),
  ('rice', true, 'Fondren Study Rooms', 'Fondren Study Rooms', 'Fondren Library', 'Reserve a room through Fondren and pick up the key at the first-floor service desk.', null, 29.71811, -95.40013, false, '{group_rooms}', '/campuses/rice/fondren.jpg', 'Fondren Library. Leonard Lane, CC BY 4.0, via Wikimedia Commons'),
  ('rice', true, 'Brown Fine Arts Library', 'Brown Fine Arts', 'Fondren Library', 'Study among the music, architecture and art collections on the third floor of Fondren.', null, 29.71811, -95.40013, false, '{open_seating}', '/campuses/rice/fondren.jpg', 'Fondren Library. Leonard Lane, CC BY 4.0, via Wikimedia Commons'),
  ('rice', true, 'Rice Memorial Center', 'RMC', 'Rice Memorial Center', 'A central meeting place for group work between classes.', null, 29.71796, -95.40193, false, '{open_seating}', '/campuses/rice/memorial.jpg', 'Rice Memorial Center. Brendansoloughlin, CC0, via Wikimedia Commons'),
  ('rice', true, 'Rice Coffeehouse', 'Chaus', 'Rice Memorial Center', 'The student-run coffeehouse inside the RMC has a lively atmosphere for studying with friends.', null, 29.71796, -95.40193, false, '{open_seating}', '/campuses/rice/memorial.jpg', 'Rice Memorial Center. Brendansoloughlin, CC0, via Wikimedia Commons'),
  ('rice', true, 'Brochstein Pavilion', 'Brochstein', 'Brochstein Pavilion', 'Meet at the café between Fondren and the student center, or work at a table outside.', null, 29.71783, -95.40083, false, '{open_seating}', '/campuses/rice/brochstein.jpg', 'View from Brochstein Pavilion. IJXB27, CC BY-SA 4.0, via Wikimedia Commons'),
  ('rice', true, 'Martel Hall', 'Martel Hall', 'Duncan Hall', 'The central atrium inside Duncan Hall has space to meet between classes.', null, 29.72015, -95.39876, false, '{open_seating}', '/campuses/rice/duncan.jpg', 'Duncan Hall. Kenneth C. Zirkel, CC BY 4.0, via Wikimedia Commons'),
  ('rice', true, 'Brown Commons', 'Brown Commons', 'Brown College', 'The commons at Brown College is a social place for residents to study together.', '9 Sunset Boulevard, Houston, TX', 29.72143, -95.39587, false, '{open_seating}', '/campuses/rice/brown.jpg', 'Brown College. AniRaptor2001, Public domain, via Wikimedia Commons'),
  ('rice', true, 'Brown College Study Rooms', 'Brown Study Rooms', 'Brown College', 'Small rooms in Brown College for one or two students. Residential college access applies.', '9 Sunset Boulevard, Houston, TX', 29.72143, -95.39587, false, '{quiet}', '/campuses/rice/brown.jpg', 'Brown College. AniRaptor2001, Public domain, via Wikimedia Commons'),
  ('rice', true, 'BioScience Research Collaborative', 'BRC', 'BioScience Research Collaborative', 'Fondren lists the BRC as a late-night study option with a Rice ID. Public building hours are weekdays from 7 am to 6 pm.', '6500 Main Street, Houston, TX', 29.711116, -95.402021, true, '{open_seating}', '/campuses/rice/brc.jpg', 'BioScience Research Collaborative. Dsazer25, CC BY-SA 4.0, via Wikimedia Commons'),
  ('rice', true, 'Whitaker Business Information Center', 'Whitaker BIC', 'McNair Hall', 'The reading room is in suite 210 on the second floor of McNair Hall.', null, 29.71740, -95.40358, false, '{open_seating,quiet}', '/campuses/rice/mcnair.jpg', 'McNair Hall. euthman, CC BY 2.0, via Wikimedia Commons')
on conflict (school_id, lower(name)) where is_public do nothing;

insert into public.spots (school_id, name, short_name, about, address, latitude, longitude, hours_known, opens_at, closes_at, features, image_url, image_credit) values
  ('rice', 'Hermann Park Lake Plaza', 'Lake Plaza', 'Outdoor seating beside McGovern Lake, near Kinder Station. Bring a hotspot if you need internet.', '6102 Hermann Park Drive, Houston, TX', 29.71696, -95.38960, true, '06:00', '23:00', '{open_seating}', '/campuses/rice/lake.jpg', 'McGovern Lake. Another Believer, CC BY-SA 3.0, via Wikimedia Commons')
on conflict (school_id, lower(name)) where is_public do nothing;
