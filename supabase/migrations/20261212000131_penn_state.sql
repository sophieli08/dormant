-- Pennsylvania State University — University Park. Staged for a separate campus launch.
-- Undergraduate housing and year eligibility: https://liveon.psu.edu/university-park/housing-options
-- Addresses and campus coordinates: https://www.arcgis.com/home/item.html?id=3ad96faf5e534658bb58301af22cb76f
-- Hiester and Shulze are listed as under renovation; White Course graduate/family-only units are excluded.
-- Nittany Apartments includes both the garden and townhouse layouts. Its map point is the center of the housing complex.
-- Libraries and regular fall-term hours: https://libraries.psu.edu/hours-and-locations
-- https://libraries.psu.edu/architecture and https://libraries.psu.edu/pams
-- https://www.psu.edu/news/campus-life/story/university-libraries-expansion-now-open
-- https://studentaffairs.psu.edu/get-involved/student-organizations/advisor-resources/handbook
-- https://ist.psu.edu/sites/default/files/facilities/Westgate-Self-Guided-Tour-2024.pdf
-- https://www.schlowlibrary.org/contact/hours-and-location (Sunday hours are September–June)
-- Student recommendations: https://www.reddit.com/r/PennStateUniversity/comments/199coqa/
-- https://www.reddit.com/r/PennStateUniversity/comments/1vwssbd/your_favorite_up_campus_study_alone_spot/
-- Mapped buildings: © OpenStreetMap contributors, https://www.openstreetmap.org/copyright
-- Original photos, authors and license URLs: /campuses/psu/credits.txt

insert into public.schools (id, name, short_name, domains, city, latitude, longitude, time_zone, launched, dorm_word, dorm_image, dorm_image_credit) values
  ('psu', 'Pennsylvania State University', 'Penn State', '{psu.edu}', 'University Park, PA', 40.7982, -77.8599, 'America/New_York', false, 'residence hall', '/campuses/psu/housing.webp', 'Stilfehler · CC BY-SA 4.0')
on conflict (id) do update set
  name = excluded.name, short_name = excluded.short_name, domains = excluded.domains, city = excluded.city,
  latitude = excluded.latitude, longitude = excluded.longitude, time_zone = excluded.time_zone,
  dorm_word = excluded.dorm_word, dorm_image = excluded.dorm_image, dorm_image_credit = excluded.dorm_image_credit;

insert into public.college_houses (school_id, name, short_name, first_year, address, latitude, longitude, years) values
  ('psu', 'Atherton Hall', 'Atherton', true, '333 E College Ave, University Park, PA', 40.79783, -77.858402, 'four-year'),
  ('psu', 'Beam Hall', 'Beam', true, '228 E Park Ave, University Park, PA', 40.801693, -77.867697, 'four-year'),
  ('psu', 'Beaver Hall', 'Beaver', true, '161 Mifflin Rd, University Park, PA', 40.800242, -77.857058, 'four-year'),
  ('psu', 'Bigler Hall', 'Bigler', true, '413 Bigler Rd, University Park, PA', 40.804858, -77.86162, 'first-year'),
  ('psu', 'Brill Hall', 'Brill', false, '534 Mckean Rd, University Park, PA', 40.801232, -77.854843, 'upperclass'),
  ('psu', 'Brumbaugh Hall', 'Brumbaugh', true, '620 E Park Ave, University Park, PA', 40.806442, -77.863213, 'first-year'),
  ('psu', 'Chace Hall', 'Chace', false, '418 Mckean Rd, University Park, PA', 40.798762, -77.85738, 'upperclass'),
  ('psu', 'Cooper Hall', 'Cooper', false, '507 E College Ave, University Park, PA', 40.800053, -77.854965, 'upperclass'),
  ('psu', 'Cross Hall', 'Cross', false, '508 Mckean Rd, University Park, PA', 40.800349, -77.85561, 'upperclass'),
  ('psu', 'Curry Hall', 'Curry', false, '594 Linden Rd, University Park, PA', 40.801744, -77.854317, 'upperclass'),
  ('psu', 'Curtin Hall', 'Curtin', true, '615 Curtin Rd, University Park, PA', 40.805139, -77.861163, 'first-year'),
  ('psu', 'Dunham Hall', 'Dunham', false, '132 Semester Dr, University Park, PA', 40.790341, -77.872107, 'upperclass'),
  ('psu', 'Earle Hall', 'Earle', true, '626 E Park Ave, University Park, PA', 40.806952, -77.863325, 'first-year'),
  ('psu', 'Ewing Hall', 'Ewing', false, '486 Mckean Rd, University Park, PA', 40.80012, -77.855971, 'upperclass'),
  ('psu', 'Garban Hall', 'Garban', false, '125 Power Station Rd, University Park, PA', 40.790071, -77.871801, 'upperclass'),
  ('psu', 'Geary Hall', 'Geary', true, '449 Bigler Rd, University Park, PA', 40.805555, -77.862228, 'first-year'),
  ('psu', 'Grubb Hall', 'Grubb', false, '213 Duff Dr, University Park, PA', 40.789635, -77.872215, 'upperclass'),
  ('psu', 'Haller Hall', 'Haller', false, '444 Mckean Rd, University Park, PA', 40.799159, -77.856808, 'upperclass'),
  ('psu', 'Hamilton Hall', 'Hamilton', true, '351 N Burrowes Rd, University Park, PA', 40.79578, -77.86685, 'four-year'),
  ('psu', 'Harris Hall', 'Harris', false, '626 Linden Rd, University Park, PA', 40.802122, -77.853612, 'upperclass'),
  ('psu', 'Hartranft Hall', 'Hartranft', true, '219 Mifflin Rd, University Park, PA', 40.800168, -77.857857, 'first-year'),
  ('psu', 'Hastings Hall', 'Hastings', true, '132 Softball Stadium Dr, University Park, PA', 40.807591, -77.862592, 'first-year'),
  ('psu', 'Hibbs Hall', 'Hibbs', false, '417 E College Ave, University Park, PA', 40.798565, -77.856951, 'upperclass'),
  ('psu', 'Holmes Hall', 'Holmes', true, '260 E Park Ave, University Park, PA', 40.802154, -77.867098, 'four-year'),
  ('psu', 'Hoyt Hall', 'Hoyt', false, '523 E College Ave, University Park, PA', 40.800244, -77.854566, 'upperclass'),
  ('psu', 'Irvin Hall', 'Irvin', true, '72 Curtin Rd, University Park, PA', 40.797003, -77.867555, 'four-year'),
  ('psu', 'Jordan Hall', 'Jordan', false, '394 Fraser Rd, University Park, PA', 40.796834, -77.866925, 'upperclass'),
  ('psu', 'Leete Hall', 'Leete', true, '488 Shortlidge Rd, University Park, PA', 40.802756, -77.86678, 'four-year'),
  ('psu', 'Lyons Hall', 'Lyons', false, '454 Mckean Rd, University Park, PA', 40.799484, -77.85661, 'upperclass'),
  ('psu', 'Martin Hall', 'Martin', true, '625 Curtin Rd, University Park, PA', 40.805626, -77.860757, 'first-year'),
  ('psu', 'McElwain Hall', 'McElwain', true, '269 Shortlidge Rd, University Park, PA', 40.80006, -77.859244, 'four-year'),
  ('psu', 'McKean Hall', 'McKean', true, '210 Softball Stadium Dr, University Park, PA', 40.806455, -77.861005, 'first-year'),
  ('psu', 'McKee Hall', 'McKee', true, '381 N Burrowes Rd, University Park, PA', 40.796388, -77.86793, 'four-year'),
  ('psu', 'Mifflin Hall', 'Mifflin', true, '251 Mifflin Rd, University Park, PA', 40.800493, -77.858417, 'first-year'),
  ('psu', 'Miller Hall', 'Miller', false, '644 Linden Rd, University Park, PA', 40.802179, -77.85285, 'upperclass'),
  ('psu', 'Nelson Hall', 'Nelson', false, '648 Linden Rd, University Park, PA', 40.801599, -77.853078, 'upperclass'),
  ('psu', 'Nittany Apartments', 'Nittany Apartments', false, '600 Pollock Road, University Park, PA', 40.8036, -77.857181, 'upperclass'),
  ('psu', 'Nittany Hall', 'Nittany', false, '60 Pollock Road, University Park, PA', 40.803136, -77.856052, 'upperclass'),
  ('psu', 'Packer Hall', 'Packer', true, '435 Bigler Rd, University Park, PA', 40.805105, -77.862294, 'first-year'),
  ('psu', 'Panofsky Hall', 'Panofsky', false, '698 Elm Rd, University Park, PA', 40.800973, -77.853899, 'upperclass'),
  ('psu', 'Pennypacker Hall', 'Pennypacker', true, '224 Softball Stadium Dr, University Park, PA', 40.806165, -77.860484, 'first-year'),
  ('psu', 'Pinchot Hall', 'Pinchot', true, '467 Bigler Rd, University Park, PA', 40.805726, -77.863347, 'first-year'),
  ('psu', 'Porter Hall', 'Porter', true, '499 Mckean Rd, University Park, PA', 40.80084, -77.856605, 'first-year'),
  ('psu', 'Ritner Hall', 'Ritner', true, '582 Pollock Rd, University Park, PA', 40.802005, -77.857458, 'first-year'),
  ('psu', 'Robinson Hall', 'Robinson', true, '127 Ag Hill Dr, University Park, PA', 40.801919, -77.866569, 'first-year'),
  ('psu', 'Runkle Hall', 'Runkle', true, '458 Shortlidge Rd, University Park, PA', 40.80233, -77.865936, 'four-year'),
  ('psu', 'Shunk Hall', 'Shunk', true, '155 Bluestar Way, University Park, PA', 40.801259, -77.856192, 'first-year'),
  ('psu', 'Simmons Hall', 'Simmons', true, '187 Shortlidge Rd, University Park, PA', 40.799304, -77.858107, 'four-year'),
  ('psu', 'Snyder Hall', 'Snyder', true, '154 Softball Stadium Dr, University Park, PA', 40.807555, -77.861634, 'first-year'),
  ('psu', 'Sproul Hall', 'Sproul', true, '463 Bigler Rd, University Park, PA', 40.805903, -77.862783, 'first-year'),
  ('psu', 'Stephens Hall', 'Stephens', false, '441 E College Ave, University Park, PA', 40.798755, -77.856552, 'upperclass'),
  ('psu', 'Stone Hall', 'Stone', true, '162 Softball Stadium Dr, University Park, PA', 40.807082, -77.861668, 'first-year'),
  ('psu', 'Stuart Hall', 'Stuart', true, '634 E Park Ave, University Park, PA', 40.807117, -77.862627, 'first-year'),
  ('psu', 'Tener Hall', 'Tener', true, '485 Bigler Rd, University Park, PA', 40.806267, -77.86378, 'first-year'),
  ('psu', 'Thompson Hall', 'Thompson', true, '372 Fraser Rd, University Park, PA', 40.79645, -77.86612, 'four-year'),
  ('psu', 'Watts Hall', 'Watts', true, '379 N Burrowes Rd, University Park, PA', 40.796522, -77.867343, 'four-year'),
  ('psu', 'Wolf Hall', 'Wolf', true, '556 Pollock Rd, University Park, PA', 40.801657, -77.857808, 'first-year'),
  ('psu', 'Young Hall', 'Young', false, '532 Mckean Rd, University Park, PA', 40.800804, -77.854789, 'upperclass')
on conflict (school_id, name) do update set
  short_name = excluded.short_name, first_year = excluded.first_year, address = excluded.address,
  latitude = excluded.latitude, longitude = excluded.longitude, years = excluded.years;

insert into public.spots (school_id, name, short_name, about, building, address, latitude, longitude, image_url, image_credit, hours_known, weekly_hours, features) values
  ('psu', 'Pattee Library Stacks', 'Pattee Stacks', 'Individual desks among the shelves in central Pattee.', 'Pattee Library', '96 Curtin Road, University Park, PA', 40.797785, -77.866233, '/campuses/psu/pattee.webp', 'George Chriss · CC BY 2.5', true, '{"sun":["11:00","00:00"],"mon":["07:45","00:00"],"tue":["07:45","00:00"],"wed":["07:45","00:00"],"thu":["07:45","00:00"],"fri":["07:45","19:00"],"sat":["11:00","19:00"]}', '{open_seating,quiet}'),
  ('psu', 'Paterno Library', 'Paterno', 'Study tables on the upper floors of the main library complex.', 'Paterno Library', '140 Curtin Road, University Park, PA', 40.798478, -77.865336, '/campuses/psu/paterno.webp', 'JohnDziak · CC0', true, '{"sun":["11:00","00:00"],"mon":["07:45","00:00"],"tue":["07:45","00:00"],"wed":["07:45","00:00"],"thu":["07:45","00:00"],"fri":["07:45","19:00"],"sat":["11:00","19:00"]}', '{open_seating}'),
  ('psu', 'Collaboration Commons', 'Collaboration Commons', 'Group study rooms and shared tables on the ground floor of West Pattee.', 'Pattee Library', '96 Curtin Road, University Park, PA', 40.797785, -77.866233, '/campuses/psu/commons.webp', 'George Chriss · CC BY 2.5', false, null, '{open_seating,group_rooms}'),
  ('psu', 'HUB-Robeson Center', 'The HUB', 'The student union on Pollock Road has lounge seating overlooking the HUB Lawn.', 'HUB-Robeson Center', '288 Pollock Road, University Park, PA', 40.798226, -77.861188, '/campuses/psu/hub.webp', 'JohnDziak · CC0', true, null, '{open_seating}'),
  ('psu', 'Architecture and Landscape Architecture Library', 'Architecture Library', 'Art and design collections and reading tables in room 111 of the Stuckeman Family Building.', 'Stuckeman Family Building', '148 Ag Hill Drive, University Park, PA', 40.801088, -77.866735, '/campuses/psu/stuckeman.webp', 'Stilfehler · CC BY-SA 4.0', true, '{"sun":["13:00","21:00"],"mon":["09:00","21:00"],"tue":["09:00","21:00"],"wed":["09:00","21:00"],"thu":["09:00","21:00"],"fri":["09:00","18:00"],"sat":null}', '{open_seating}'),
  ('psu', 'Physical and Mathematical Sciences Library', 'Davey Library', 'Quiet study space and group tables in room 201 of Davey Lab.', 'Davey Laboratory', '251 Pollock Road, University Park, PA', 40.79817, -77.862864, '/campuses/psu/davey.webp', 'JohnDziak · CC0', true, '{"sun":["13:00","21:00"],"mon":["09:00","22:00"],"tue":["09:00","22:00"],"wed":["09:00","22:00"],"thu":["09:00","22:00"],"fri":["09:00","17:00"],"sat":null}', '{open_seating,quiet}'),
  ('psu', 'Westgate Building', 'Westgate', 'Study seating in the building that bridges North Atherton Street.', 'Westgate Building', '288 N Burrowes Road, University Park, PA', 40.793641, -77.868338, '/campuses/psu/westgate.webp', 'George Chriss · CC BY 2.5', false, null, '{open_seating}'),
  ('psu', 'Schlow Centre Region Library', 'Schlow Library', 'Public library downtown on the corner of South Allen and Beaver. Sunday hours are seasonal.', 'Schlow Centre Region Library', '211 South Allen Street, State College, PA', 40.793337, -77.859725, '/campuses/psu/schlow.webp', 'Aerra Carnicom · CC BY-SA 4.0', true, '{"mon":["09:00","20:00"],"tue":["09:00","20:00"],"wed":["09:00","20:00"],"thu":["12:00","20:00"],"fri":["09:00","18:00"],"sat":["09:00","17:00"],"sun":["13:00","17:00"]}', '{open_seating}')
on conflict (school_id, lower(name)) where is_public do update set
  short_name = excluded.short_name, about = excluded.about, building = excluded.building, address = excluded.address,
  latitude = excluded.latitude, longitude = excluded.longitude, image_url = excluded.image_url, image_credit = excluded.image_credit,
  opens_at = null, closes_at = null, hours_known = excluded.hours_known, weekly_hours = excluded.weekly_hours, features = excluded.features;
