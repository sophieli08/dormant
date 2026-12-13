-- Cornell University, Ithaca campus. Staged for individual launch.
-- Housing and Cornell NetIDs:
-- https://fcs.cornell.edu/sites/default/files/2026-04/DAT_2026_NY5417686_LSLI.pdf
-- https://fcs.cornell.edu/sites/default/files/2024-10/NY5417686_LSLIforWebsite.pdf
-- https://findfacilities-prod.fcs.cornell.edu/facilitypage/3012
-- https://courses.cs.cornell.edu/cs4780/2021fa/CornellWellnessResourcesGuide.pdf
-- https://scl.cornell.edu/residential-life/housing/facilities
-- https://scl.cornell.edu/sub/residential-life/housing/campus-housing/first-year-undergraduates-campus-housing
-- https://scl.cornell.edu/sub/sub/residential-life/housing/campus-housing/upperlevel-undergraduate-campus-housing
-- https://scl.cornell.edu/residential-life/housing/campus-housing/new-transfer-undergraduates/cooperative-housing
-- https://scl.cornell.edu/sites/scl/files/documents/2025-27_FindYourHome_Brochure_ADA.pdf
-- https://scl.cornell.edu/residential-life/housing/campus-housing/upper-level-undergraduates/program-houses/sober-living-community
-- https://it.cornell.edu/email-cornell/what-my-email-address
-- Includes undergraduate residence halls, West Campus Gothic buildings, program
-- houses and all eight university co-ops (eligible after the first semester).
-- Regular term library hours, building and study space directories:
-- https://api3.libcal.com/api_hours_grid.php?iid=973&format=json&weeks=1&date=2026-10-18
-- https://www.library.cornell.edu/libraries/ | https://www.library.cornell.edu/spaces/
-- https://www.library.cornell.edu/wp-json/wp/v2/unit_libraries?per_page=100
-- https://asia.library.cornell.edu/full-hours/
-- https://www.library.cornell.edu/libraries/spaces/uris-ad-white/
-- https://www.library.cornell.edu/libraries/spaces/uris-cocktail-lounge/
-- https://www.library.cornell.edu/libraries/spaces/catherwood-1st-floor/
-- https://guides.library.cornell.edu/easgrads/study-spaces
-- https://admissions.cornell.edu/community/blog/my-day-arts-and-sciences-student
-- https://facilities.research.cornell.edu/physical-sciences-complex-facilities-services/about-physical-sciences-building/
-- https://news.cornell.edu/sites/default/files/ezra-pdfs/spring16.pdf
-- Student recommendations:
-- https://www.reddit.com/r/Cornell/comments/1smdik8/where_are_you_guys_hiding_out_to_write/
-- https://www.reddit.com/r/Cornell/comments/1jqt4an/
-- Building locations: © OpenStreetMap contributors, https://www.openstreetmap.org/copyright
-- Each Commons photograph and its license: /campuses/cornell/credits.txt

insert into public.schools
  (id, name, short_name, domains, city, latitude, longitude, time_zone, dorm_word, dorm_image, dorm_image_credit, launched)
values ('cornell', 'Cornell University', 'Cornell', '{cornell.edu}', 'Ithaca, NY', 42.4478, -76.4831, 'America/New_York', 'residence hall', '/campuses/cornell/dorm.jpg', 'Kenneth C. Zirkel, CC BY-SA 4.0', false)
on conflict (id) do nothing;

insert into public.college_houses
  (school_id, name, short_name, first_year, years, address, latitude, longitude)
values
  ('cornell', '1 Forest Park Lane', '1 Forest Park Lane', false, 'upperclass', '1 Forest Park Lane', 42.446003, -76.488544),
  ('cornell', '104 Mary Ann Wood Drive', '104 Mary Ann Wood Drive', false, 'upperclass', '104 Mary Ann Wood Drive', 42.445421, -76.489032),
  ('cornell', '109 McGraw Place', '109 McGraw Place', false, 'upperclass', '109 McGraw Pl', 42.450125, -76.48883),
  ('cornell', '112 Edgemoor', '112 Edgemoor', false, 'upperclass', '112 Edgemoor Lane', 42.444122, -76.488439),
  ('cornell', '301 College Avenue', '301 College Avenue', false, 'upperclass', '301 College Avenue', 42.440417, -76.484829),
  ('cornell', 'Akwe:kon', 'Akwe:kon', false, 'four-year', '125 Triphammer Road', 42.456144, -76.480433),
  ('cornell', 'Alice Cook House', 'Alice Cook', false, 'upperclass', '709 University Avenue', 42.448874, -76.489702),
  ('cornell', 'Balch Hall', 'Balch', false, 'four-year', '600 Thurston Avenue', 42.453389, -76.479682),
  ('cornell', 'Barbara McClintock Hall', 'McClintock', true, 'first-year', '224 Cradit Farm Dr', 42.454105, -76.474996),
  ('cornell', 'Carl Becker House', 'Becker', false, 'upperclass', '647 Stewart Avenue', 42.448263, -76.48954),
  ('cornell', 'Cascadilla Hall', 'Cascadilla', false, 'upperclass', '115 Cascadilla Place', 42.442467, -76.486809),
  ('cornell', 'Clara Dickson Hall', 'Dickson', false, 'four-year', '21 Northcross Rd', 42.454562, -76.479112),
  ('cornell', 'Court-Kay-Bauer Hall', 'Court-Kay-Bauer', true, 'first-year', '148 Cradit Farm Drive', 42.45414, -76.477997),
  ('cornell', 'Ecology House', 'Ecology House', false, 'four-year', '111 Country Club Road', 42.457974, -76.483998),
  ('cornell', 'Equity & Engagement Community (EEC)', 'EEC', false, 'upperclass', '2 Forest Park Ln', 42.446464, -76.488746),
  ('cornell', 'Flora Rose House', 'Flora Rose', false, 'upperclass', '134 Gothics Way', 42.447928, -76.488872),
  ('cornell', 'Ganędagǫ: Hall', 'Ganędagǫ:', false, 'upperclass', '121 Triphammer Rd', 42.45615, -76.479871),
  ('cornell', 'Hans Bethe House', 'Hans Bethe', false, 'upperclass', '314 West Avenue', 42.447033, -76.488575),
  ('cornell', 'High Rise #5', 'High Rise 5', true, 'first-year', '225 Jessup Road', 42.456134, -76.476788),
  ('cornell', 'Holland International Living Center (HILC)', 'HILC', false, 'four-year', '128 Program House Drive', 42.455694, -76.475943),
  ('cornell', 'Hu Shih Hall', 'Hu Shih', true, 'first-year', '141 Program House Dr', 42.45513, -76.475013),
  ('cornell', 'Jameson Hall', 'Jameson', true, 'first-year', '128 Northcross Rd', 42.455676, -76.478212),
  ('cornell', 'Just About Music (JAM)', 'JAM', false, 'four-year', '142 Program House Drive', 42.455133, -76.476139),
  ('cornell', 'Language House', 'Language House', false, 'upperclass', '38 Sisson Pl', 42.455609, -76.479369),
  ('cornell', 'Latino Living Center (LLC)', 'Latino Living Center', false, 'four-year', '520 Thurston Avenue', 42.45391, -76.482624),
  ('cornell', 'Loving House', 'Loving House', false, 'four-year', '172 Cradit Farm Drive', 42.454408, -76.47687),
  ('cornell', 'Low Rise #6', 'Low Rise 6', true, 'first-year', '237 Jessup Road', 42.456326, -76.476103),
  ('cornell', 'Low Rise #7', 'Low Rise 7', true, 'first-year', '116 Program House Drive', 42.456155, -76.475361),
  ('cornell', 'Mary Donlon Hall', 'Mary Donlon', true, 'first-year', '115 Northcross Road', 42.45502, -76.477787),
  ('cornell', 'Mews Hall', 'Mews', true, 'first-year', '172 Cradit Farm Drive', 42.454408, -76.47687),
  ('cornell', 'Multicultural Living Learning Unit (McLLU)', 'McLLU', false, 'four-year', '21 Northcross Road', 42.454562, -76.479112),
  ('cornell', 'Risley Residential College', 'Risley', false, 'four-year', '535 Thurston Avenue', 42.453054, -76.481919),
  ('cornell', 'Ruth Bader Ginsburg Hall', 'RBG', true, 'first-year', '155 Program House Dr', 42.454561, -76.475587),
  ('cornell', 'Schuyler House', 'Schuyler', false, 'upperclass', '512 East State Street', 42.440018, -76.491851),
  ('cornell', 'Sheldon Court', 'Sheldon Court', false, 'upperclass', '420 College Avenue', 42.442162, -76.485575),
  ('cornell', 'Toni Morrison Hall', 'Morrison', false, 'upperclass', '18 Sisson Pl', 42.455609, -76.479369),
  ('cornell', 'Townhouse Apartments', 'Townhouse Apartments', false, 'upperclass', '224 Jessup Road', 42.457314, -76.476896),
  ('cornell', 'Ujamaa Residential College', 'Ujamaa', false, 'four-year', '106 Northcross Road', 42.455426, -76.476688),
  ('cornell', 'Veterans House', 'Veterans House', false, 'upperclass', '625 University Ave', 42.448971, -76.490614),
  ('cornell', 'William Keeton House', 'Keeton', false, 'upperclass', '4 Forest Park Lane', 42.446696, -76.489545),
  ('cornell', 'Prospect of Whitby', 'Whitby', false, 'four-year', '228 Wait Avenue', 42.454875, -76.482082),
  ('cornell', '660 Stewart Avenue Cooperative', '660 Stewart', false, 'four-year', '660 Stewart Avenue', 42.448475, -76.49117),
  ('cornell', 'Triphammer Cooperative', 'Triphammer', false, 'four-year', '150 Triphammer Road', 42.455987, -76.481567),
  ('cornell', 'Redbud Cooperative in Von Cramm Hall', 'Redbud', false, 'four-year', '623 University Avenue', 42.448951, -76.491344),
  ('cornell', 'Wait Avenue Cooperative', 'Wait Avenue', false, 'four-year', '302 Wait Avenue', 42.454585, -76.481086),
  ('cornell', 'Wait Terrace', 'Wait Terrace', false, 'four-year', '308 Wait Avenue', 42.454299, -76.480541),
  ('cornell', 'Wari Cooperative', 'Wari', false, 'four-year', '208 Dearborn Place', 42.45639, -76.482434),
  ('cornell', 'Watermargin', 'Watermargin', false, 'four-year', '103 McGraw Place', 42.450135, -76.488214),
  ('cornell', 'Baker Tower', 'Baker Tower', false, 'upperclass', '356 West Avenue', 42.448881, -76.488153),
  ('cornell', 'Boldt Hall', 'Boldt', false, 'upperclass', '727 University Avenue', 42.449007, -76.488786),
  ('cornell', 'Boldt Tower', 'Boldt Tower', false, 'upperclass', '727 University Avenue', 42.448998, -76.488968),
  ('cornell', 'North Baker Hall', 'North Baker', false, 'upperclass', '117 Gothics Way', 42.448716, -76.488666),
  ('cornell', 'Founders Hall', 'Founders', false, 'upperclass', '352 West Avenue', 42.448445, -76.487972),
  ('cornell', 'Lyon Hall', 'Lyon', false, 'upperclass', '336 West Avenue', 42.447525, -76.48803),
  ('cornell', 'Mennen Hall', 'Mennen', false, 'upperclass', '342 West Avenue', 42.448003, -76.48806),
  ('cornell', 'South Baker Hall', 'South Baker', false, 'upperclass', '123 Gothics Way', 42.4485, -76.488354),
  ('cornell', 'McFaddin Hall', 'McFaddin', false, 'upperclass', '324 West Avenue', 42.446438, -76.487793),
  ('cornell', 'Sober Living Community', 'Sober Living', false, 'four-year', '148 Cradit Farm Drive', 42.453747, -76.478462)
on conflict (school_id, name) do nothing;

insert into public.spots
  (school_id, name, short_name, building, address, latitude, longitude,
   about, hours_known, opens_at, closes_at, weekly_hours, features, image_url, image_credit)
values
  ('cornell', 'Olin Library', 'Olin', 'Olin Library', '161 Ho Plaza', 42.447849, -76.484282,
   'The library on the Arts Quad has open study tables on the first floor and carrels upstairs.', true, '08:00', '00:00', '{"sun":["10:00","00:00"],"fri":["08:00","18:00"],"sat":["10:00","18:00"]}', '{wifi,quiet,group_rooms}', '/campuses/cornell/olin.jpg', 'P. Hughes, CC BY-SA 4.0'),
  ('cornell', 'Uris Library', 'Uris', 'Uris Library', '160 Ho Plaza', 42.447749, -76.485286,
   'Study in the library beside McGraw Tower. The tower entrance has separate card-access hours.', true, '08:00', '23:00', '{"sun":["12:00","23:00"],"fri":["08:00","17:00"],"sat":["12:00","17:00"]}', '{wifi,quiet}', '/campuses/cornell/uris.jpg', 'P. Hughes, CC BY-SA 4.0'),
  ('cornell', 'A. D. White Library', 'A. D. White', 'Uris Library', '160 Ho Plaza', 42.447749, -76.485286,
   'The book-lined reading room inside Uris Library is an open-study space.', false, null, null, null, '{wifi,quiet}', '/campuses/cornell/white.jpg', 'LBM1948, CC BY-SA 4.0'),
  ('cornell', 'Uris Cocktail Lounge', 'Cocktail Lounge', 'Uris Library', '160 Ho Plaza', 42.447749, -76.485286,
   'The lower-level study lounge overlooks Libe Slope. Use your Cornell ID for after-hours access.', true, null, null, null, '{wifi,open_seating,group_rooms}', '/campuses/cornell/uris.jpg', 'P. Hughes, CC BY-SA 4.0'),
  ('cornell', 'Mann Library', 'Mann', 'Mann Library', '237 Mann Drive', 42.448834, -76.476076,
   'Study tables, reading areas and reservable rooms anchor the east end of the Ag Quad.', true, '08:00', '22:00', '{"sun":["12:00","22:00"],"fri":["08:00","18:00"],"sat":["12:00","18:00"]}', '{wifi,group_rooms,open_seating}', '/campuses/cornell/mann.jpg', 'P. Hughes, CC BY-SA 4.0'),
  ('cornell', 'Duffield Hall Atrium', 'Duffield Atrium', 'Duffield Hall', '343 Campus Road', 42.444535, -76.482571,
   'The Engineering Quad atrium is open around the clock for individual and group work.', true, null, null, null, '{wifi,open_seating}', '/campuses/cornell/duffield.jpg', 'P. Hughes, CC BY 4.0'),
  ('cornell', 'Baker Portico Atrium', 'PSB Atrium', 'Physical Sciences Building', '245 East Avenue', 42.449844, -76.481795,
   'The glass atrium in the Physical Sciences Building has shared tables near the café.', false, null, null, null, '{wifi,open_seating}', '/campuses/cornell/physical-sciences.jpg', 'P. Hughes, CC BY 4.0'),
  ('cornell', 'Mui Ho Fine Arts Library', 'Mui Ho', 'Rand Hall', '947 University Avenue', 42.451173, -76.482897,
   'The library above Rand Hall’s fabrication shops has open study space alongside the suspended stacks.', true, '09:00', '22:00', '{"sun":["14:00","22:00"],"fri":["09:00","17:00"],"sat":["12:00","17:00"]}', '{wifi,quiet}', '/campuses/cornell/rand.jpg', 'Cornellrockey, CC BY-SA 4.0'),
  ('cornell', 'Nestlé Library', 'Nestlé Library', 'Statler Hall', 'G80 Statler Hall', 42.44575, -76.482061,
   'The hospitality library has reading and study space on the ground level of Statler Hall.', true, '08:00', '23:30', '{"sun":["12:00","23:30"],"fri":["08:00","18:30"],"sat":["12:00","18:30"]}', '{wifi,open_seating}', '/campuses/cornell/statler.jpg', 'Kenneth C. Zirkel, CC BY-SA 4.0'),
  ('cornell', 'Management Library', 'Management Library', 'Sage Hall', '101 Sage Hall', 42.445907, -76.483231,
   'The Johnson School library has study space on the first floor of Sage Hall.', true, '07:00', '20:00', '{"sun":["07:00","17:00"],"sat":["07:00","17:00"]}', '{wifi,open_seating}', '/campuses/cornell/sage.jpg', 'Kenneth C. Zirkel, CC BY-SA 4.0'),
  ('cornell', 'Catherwood First Floor Study Space', 'Catherwood', 'Ives Hall', '121 Tower Road', 42.446996, -76.481045,
   'The ILR library’s first-floor study space has tables and bookable group study rooms. Bring your Cornell ID after hours.', true, null, null, null, '{wifi,open_seating,group_rooms}', '/campuses/cornell/ives.jpg', 'Kenneth C. Zirkel, CC BY-SA 4.0'),
  ('cornell', 'Sidney Cox Library of Music and Dance', 'Cox Music Library', 'Lincoln Hall', '220 Lincoln Hall', 42.450165, -76.483477,
   'Read and study among the music and dance collections on Lincoln Hall’s second floor.', true, '09:00', '22:00', '{"sun":["14:00","22:00"],"fri":["09:00","17:00"],"sat":["12:00","17:00"]}', '{wifi,quiet}', '/campuses/cornell/lincoln.jpg', 'Kenneth C. Zirkel, CC BY-SA 4.0'),
  ('cornell', 'Mathematics Library', 'Math Library', 'Malott Hall', '420 Malott Hall', 42.447903, -76.480068,
   'A quiet library on the fourth floor of Malott Hall.', true, '09:00', '20:00', '{"sun":["12:00","20:00"],"fri":["09:00","17:00"],"sat":null}', '{wifi,quiet}', '/campuses/cornell/malott.jpg', 'Notyourbroom, CC BY 3.0'),
  ('cornell', 'Kroch Library Asia Collections', 'Kroch Asia', 'Kroch Library', '180 Kroch Library', 42.447767, -76.484007,
   'Enter through Olin to reach the East, South and Southeast Asian collections in Kroch.', true, '08:00', '00:00', '{"sun":["10:00","00:00"],"fri":["08:00","18:00"],"sat":["10:00","18:00"]}', '{wifi,quiet}', '/campuses/cornell/kroch.jpg', 'Kenneth C. Zirkel, CC BY-SA 4.0'),
  ('cornell', 'Engineering Library', 'Engineering Library', 'Carpenter Hall', 'Carpenter Hall', 42.444729, -76.484153,
   'Cornell ID holders can use the first-floor study area and group rooms around the clock during the term.', true, null, null, null, '{wifi,open_seating,group_rooms}', '/campuses/cornell/carpenter.jpg', 'Kenneth C. Zirkel, CC BY-SA 4.0'),
  ('cornell', 'Groos Family Atrium', 'Klarman Atrium', 'Klarman Hall', '232 East Avenue', 42.449064, -76.483168,
   'The glass-roofed atrium in Klarman Hall has tables by Temple of Zeus.', false, null, null, null, '{wifi,open_seating}', '/campuses/cornell/klarman.jpg', 'P. Hughes, CC BY 4.0')
on conflict (school_id, lower(name)) where is_public do nothing;
