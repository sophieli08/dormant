-- University of Pittsburgh — Pittsburgh. Staged for a separate campus launch.
-- Housing directory and year eligibility: https://www.pc.pitt.edu/housing-services/university-affiliated-housing
-- All four pages reviewed, including https://www.pc.pitt.edu/housing-services/university-affiliated-housing?page=3
-- Physical coordinates: https://www.arcgis.com/home/item.html?id=6c12e9adca0844baa60bdec2e30a82ea
-- https://www.arcgis.com/home/item.html?id=626854df63a84eeaa2b3fca9b0a3b911
-- https://www.pc.pitt.edu/housing-services/university-owned-leased-apartments
-- https://www.logistics.pitt.edu/residence-hall-addresses-15213/
-- https://www.safety.pitt.edu/sites/default/files/2026%20Pittsburgh%20FSS_Aug19.pdf (physical Quad and Towers addresses)
-- https://www.pc.pitt.edu/sites/default/files/On-Campus%20Housing%20at%20a%20Glance%20for%20First-Year%20Students.pdf
-- College Garden uses the building named in Housing’s directory; each Litchfield Tower uses its own mapped footprint.
-- The Fraternity Complex is one housing choice spanning the two addresses in Pitt’s directory.
-- Darragh Street is graduate-only: https://www.ocl.pitt.edu/resources/faq
-- Library locations and regular fall-term hours: https://library.pitt.edu/hours
-- https://library.pitt.edu/frick-fine-arts-library and https://library.pitt.edu/science-engineering-library
-- https://www.law.pitt.edu/barco-law-library/hours-policies
-- https://www.undergradstudies.pitt.edu/academics/study-spaces (Cathedral after hours requires Pitt ID)
-- https://www.studentaffairs.pitt.edu/student-unions/student-union-services and https://studentaffairs.pitt.edu/student-unions
-- https://carnegielibrary.libcal.com/hours/ (CLP Main)
-- Student recommendations: https://www.reddit.com/r/Pitt/comments/1fcgmq2/ and https://www.reddit.com/r/Pitt/comments/12qw3uy/
-- Finney Music Library is temporarily closed: https://library.pitt.edu/music-library
-- Mapped buildings: © OpenStreetMap contributors, https://www.openstreetmap.org/copyright
-- Original photos, authors and license URLs: /campuses/pitt/credits.txt

insert into public.schools (id, name, short_name, domains, city, latitude, longitude, time_zone, launched, dorm_word, dorm_image, dorm_image_credit) values
  ('pitt', 'University of Pittsburgh', 'Pitt', '{pitt.edu}', 'Pittsburgh, PA', 40.4444, -79.9532, 'America/New_York', false, 'residence hall', '/campuses/pitt/housing.webp', 'Dllu · CC BY-SA 4.0')
on conflict (id) do update set
  name = excluded.name, short_name = excluded.short_name, domains = excluded.domains, city = excluded.city,
  latitude = excluded.latitude, longitude = excluded.longitude, time_zone = excluded.time_zone,
  dorm_word = excluded.dorm_word, dorm_image = excluded.dorm_image, dorm_image_credit = excluded.dorm_image_credit;

insert into public.college_houses (school_id, name, short_name, first_year, address, latitude, longitude, years) values
  ('pitt', 'Amos Hall', 'Amos', false, '3959 Fifth Avenue, Pittsburgh, PA', 40.443516, -79.955701, 'upperclass'),
  ('pitt', 'Bouquet Gardens Building A', 'Bouquet A', false, '300 S. Bouquet Street, Pittsburgh, PA', 40.440464, -79.954448, 'upperclass'),
  ('pitt', 'Bouquet Gardens Building B', 'Bouquet B', false, '260 S. Bouquet Street, Pittsburgh, PA', 40.440739, -79.954662, 'upperclass'),
  ('pitt', 'Bouquet Gardens Building C', 'Bouquet C', false, '265 Oakland Avenue, Pittsburgh, PA', 40.440331, -79.954997, 'upperclass'),
  ('pitt', 'Bouquet Gardens Building D', 'Bouquet D', false, '307 Oakland Avenue, Pittsburgh, PA', 40.440086, -79.954697, 'upperclass'),
  ('pitt', 'Bouquet Gardens Building E', 'Bouquet E', false, '250 S. Bouquet Street, Pittsburgh, PA', 40.440917, -79.955009, 'upperclass'),
  ('pitt', 'Bouquet Gardens Building F', 'Bouquet F', false, '240 S. Bouquet Street, Pittsburgh, PA', 40.441116, -79.95536, 'upperclass'),
  ('pitt', 'Bouquet Gardens Building G', 'Bouquet G', false, '235 Oakland Avenue, Pittsburgh, PA', 40.440993, -79.955819, 'upperclass'),
  ('pitt', 'Bouquet Gardens Building H', 'Bouquet H', false, '249 Oakland Avenue, Pittsburgh, PA', 40.44076, -79.955532, 'upperclass'),
  ('pitt', 'Bouquet Gardens Building J', 'Bouquet J', false, '315 Oakland Avenue, Pittsburgh, PA', 40.439954, -79.954165, 'upperclass'),
  ('pitt', 'Brackenridge Hall', 'Brackenridge', true, '3959 Fifth Avenue, Pittsburgh, PA', 40.442752, -79.95557, 'four-year'),
  ('pitt', 'Bruce Hall', 'Bruce', true, '3959 Fifth Avenue, Pittsburgh, PA', 40.442961, -79.955104, 'four-year'),
  ('pitt', 'Centre Plaza Apartments', 'Centre Plaza Apartments', false, '5032 Centre Avenue, Pittsburgh, PA', 40.454157, -79.942643, 'upperclass'),
  ('pitt', 'College Garden Apartments', 'College Garden Apartments', false, '5841 Walnut Street, Pittsburgh, PA', 40.453542, -79.927559, 'upperclass'),
  ('pitt', 'Forbes Hall', 'Forbes', true, '3525 Forbes Ave, Pittsburgh, PA', 40.440415, -79.959048, 'first-year'),
  ('pitt', 'Forbes-Craig Apartments', 'Forbes-Craig Apartments', false, '4531 Forbes Avenue, Pittsburgh, PA', 40.444542, -79.949164, 'upperclass'),
  ('pitt', 'Franklin Apartments', 'Franklin Apartments', false, '305 Atwood Street, Pittsburgh, PA', 40.439577, -79.955588, 'upperclass'),
  ('pitt', 'Fraternity Complex', 'Fraternity Complex', false, '3731–3735 Allequippa Street, Pittsburgh, PA', 40.445817, -79.96166, 'upperclass'),
  ('pitt', 'Holland Hall', 'Holland', true, '3959 Fifth Avenue, Pittsburgh, PA', 40.443062, -79.95599, 'first-year'),
  ('pitt', 'Hyacinth Place', 'Hyacinth Place', false, '305 Ophelia Street, Pittsburgh, PA', 40.43528, -79.962916, 'upperclass'),
  ('pitt', 'Irvis Hall', 'Irvis', true, '3844 Utterback Drive, Pittsburgh, PA', 40.444974, -79.96036, 'four-year'),
  ('pitt', 'Litchfield Tower A', 'Litchfield Tower A', true, '3955 Forbes Avenue, Pittsburgh, PA', 40.4426, -79.956149, 'first-year'),
  ('pitt', 'Litchfield Tower B', 'Litchfield Tower B', true, '3955 Forbes Avenue, Pittsburgh, PA', 40.442851, -79.956549, 'first-year'),
  ('pitt', 'Litchfield Tower C', 'Litchfield Tower C', true, '3955 Forbes Avenue, Pittsburgh, PA', 40.442633, -79.956926, 'four-year'),
  ('pitt', 'Lothrop Hall', 'Lothrop', true, '190 Lothrop Street, Pittsburgh, PA', 40.44183, -79.960056, 'four-year'),
  ('pitt', 'Mayflower Apartments', 'Mayflower Apartments', false, '141 N. Dithridge Street, Pittsburgh, PA', 40.447857, -79.951497, 'upperclass'),
  ('pitt', 'McCormick Hall', 'McCormick', false, '3959 Fifth Avenue, Pittsburgh, PA', 40.443241, -79.955393, 'upperclass'),
  ('pitt', 'Nordenberg Hall', 'Nordenberg', true, '111 University Place, Pittsburgh, PA', 40.443896, -79.9563, 'first-year'),
  ('pitt', 'Oakwood Apartments', 'Oakwood Apartments', false, '234–236 Oakland Avenue, Pittsburgh, PA', 40.440589, -79.956071, 'upperclass'),
  ('pitt', 'Panther Hall', 'Panther', false, '3744 Sutherland Drive, Pittsburgh, PA', 40.445254, -79.961689, 'upperclass'),
  ('pitt', 'Pennsylvania Apartments', 'Pennsylvania Apartments', false, '300 N. Dithridge Street, Pittsburgh, PA', 40.451709, -79.953857, 'upperclass'),
  ('pitt', 'Residences on Bigelow', 'Residences on Bigelow', false, '3896 Bigelow Boulevard, Pittsburgh, PA', 40.454022, -79.954973, 'upperclass'),
  ('pitt', 'Ruskin Hall', 'Ruskin', false, '120 Ruskin Avenue, Pittsburgh, PA', 40.447026, -79.952827, 'upperclass'),
  ('pitt', 'Shirley Apartments', 'Shirley Apartments', false, '133 N. Dithridge Street, Pittsburgh, PA', 40.447686, -79.951392, 'upperclass'),
  ('pitt', 'Sutherland Hall', 'Sutherland', true, '3725 Allequippa Street, Pittsburgh, PA', 40.445911, -79.962629, 'first-year'),
  ('pitt', 'The Bridge on Forbes', 'The Bridge on Forbes', false, '3423 Forbes Avenue, Pittsburgh, PA', 40.439096, -79.960875, 'upperclass'),
  ('pitt', 'The Strand', 'The Strand', false, '3609 Forbes Avenue, Pittsburgh, PA', 40.441044, -79.958175, 'upperclass'),
  ('pitt', 'The Wellington', 'The Wellington', null, '245 Melwood Avenue, Pittsburgh, PA', 40.451299, -79.950627, null),
  ('pitt', 'University Hall', 'University', false, '116 Thackeray Avenue, Pittsburgh, PA', 40.444017, -79.956798, 'upperclass')
on conflict (school_id, name) do update set
  short_name = excluded.short_name, first_year = excluded.first_year, address = excluded.address,
  latitude = excluded.latitude, longitude = excluded.longitude, years = excluded.years;

insert into public.spots (school_id, name, short_name, about, building, address, latitude, longitude, image_url, image_credit, hours_known, weekly_hours, features) values
  ('pitt', 'Hillman Library', 'Hillman', 'Individual study seats and reservable group rooms on Forbes Avenue.', 'Hillman Library', '3960 Forbes Avenue, Pittsburgh, PA', 40.442558, -79.954096, '/campuses/pitt/hillman.webp', 'Cbaile19 · CC0', true, '{"sun":["10:00","00:00"],"fri":["00:00","22:00"],"sat":["10:00","22:00"]}', '{open_seating,quiet,group_rooms}'),
  ('pitt', 'Cathedral of Learning Commons Room', 'Cathedral Commons', 'The vaulted first-floor commons has tables for studying. Pitt students can enter the building after public hours with ID.', 'Cathedral of Learning', '4200 Fifth Avenue, Pittsburgh, PA', 40.444334, -79.953162, '/campuses/pitt/cathy.webp', 'Brian Donovan · CC BY 2.0', true, null, '{open_seating}'),
  ('pitt', 'William Pitt Union Ninth-Floor Lounge', 'Union Lounge', 'An open student lounge on the ninth floor of the Union.', 'William Pitt Union', '3959 Fifth Avenue, Pittsburgh, PA', 40.443384, -79.954835, '/campuses/pitt/union.webp', 'Cbaile19 · CC0', true, '{"mon":["08:00","23:00"],"tue":["08:00","23:00"],"wed":["08:00","23:00"],"thu":["08:00","23:00"],"fri":["08:00","00:00"],"sat":["08:00","00:00"],"sun":["08:00","23:00"]}', '{open_seating}'),
  ('pitt', 'Barco Law Library', 'Barco Law', 'Law library on Forbes Avenue. Pitt students are welcome during regular library hours.', 'Barco Law Building', '3900 Forbes Avenue, Pittsburgh, PA', 40.441882, -79.955596, '/campuses/pitt/barco.webp', 'TheZachMorrisExperience · CC BY-SA 3.0', true, '{"sun":null,"mon":["08:00","17:00"],"tue":["08:00","17:00"],"wed":["08:00","17:00"],"thu":["08:00","17:00"],"fri":["08:00","17:00"],"sat":null}', '{open_seating}'),
  ('pitt', 'Bevier Science and Engineering Library', 'Bevier Library', 'Ground-floor library in Benedum Hall with a reservable group room and individual workstations.', 'Benedum Hall', '3700 O’Hara Street, Pittsburgh, PA', 40.44381, -79.958418, '/campuses/pitt/benedum.webp', 'Daderot · Public domain', true, '{"sun":["12:00","20:00"],"mon":["08:30","22:00"],"tue":["08:30","22:00"],"wed":["08:30","22:00"],"thu":["08:30","22:00"],"fri":["08:30","17:00"],"sat":["12:00","17:00"]}', '{open_seating,wifi,group_rooms}'),
  ('pitt', 'Frick Fine Arts Library', 'Frick Library', 'A reading room and art research collections on the first floor of the Frick Fine Arts Building.', 'Frick Fine Arts Building', '650 Schenley Drive, Pittsburgh, PA', 40.441567, -79.951059, '/campuses/pitt/frick.webp', 'Daderot · Public domain', true, '{"sun":["12:00","16:00"],"mon":["09:00","19:00"],"tue":["09:00","19:00"],"wed":["09:00","19:00"],"thu":["09:00","19:00"],"fri":["09:00","17:00"],"sat":["12:00","16:00"]}', '{open_seating,quiet}'),
  ('pitt', 'Carnegie Library of Pittsburgh – Main', 'Carnegie Library', 'The public library’s Oakland branch on Forbes Avenue beside the Carnegie Museums.', 'Carnegie Library of Pittsburgh – Main', '4400 Forbes Avenue, Pittsburgh, PA', 40.442781, -79.950579, '/campuses/pitt/clp.webp', 'Dllu · CC BY-SA 4.0', true, '{"mon":["09:30","20:00"],"tue":["09:30","20:00"],"wed":["09:30","20:00"],"thu":["09:30","20:00"],"fri":["09:30","17:00"],"sat":["09:30","17:00"],"sun":["09:30","17:00"]}', '{open_seating}')
on conflict (school_id, lower(name)) where is_public do update set
  short_name = excluded.short_name, about = excluded.about, building = excluded.building, address = excluded.address,
  latitude = excluded.latitude, longitude = excluded.longitude, image_url = excluded.image_url, image_credit = excluded.image_credit,
  opens_at = null, closes_at = null, hours_known = excluded.hours_known, weekly_hours = excluded.weekly_hours, features = excluded.features;
