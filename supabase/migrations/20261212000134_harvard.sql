-- Harvard College, Cambridge. Staged for individual launch.
-- Housing and College email:
-- https://www.ehs.harvard.edu/resource/building-evacuation-plans
-- https://firstyear.college.harvard.edu/residential-life
-- https://college.harvard.edu/student-life/residential-life
-- https://migration.college.harvard.edu/
-- The Yard dormitories and twelve residential Houses are selectable. Dudley serves
-- nonresident students. Eliot residents occupy several swing buildings until fall 2027.
-- https://news.harvard.edu/gazette/story/2024/05/next-harvard-undergraduate-residence-up-for-renovation-eliot-house/
-- Library rooms, access and regular term hours:
-- https://library.harvard.edu/libraries
-- https://libcal.library.harvard.edu/api_hours_grid.php?iid=4167&format=json&weeks=1&date=2026-10-18
-- https://library.harvard.edu/libraries/widener | https://library.harvard.edu/libraries/lamont
-- https://library.harvard.edu/libraries/poetryroom | https://library.harvard.edu/libraries/cabot
-- https://library.harvard.edu/libraries/fine-arts | https://library.harvard.edu/libraries/loeb-music
-- https://library.harvard.edu/libraries/yenching | https://library.harvard.edu/libraries/tozzer
-- https://www.gsd.harvard.edu/frances-loeb-library/ | https://hls.harvard.edu/library/
-- https://www.gse.harvard.edu/community/library | https://operations.gse.harvard.edu/campus-info/building-hours
-- https://college.harvard.edu/guides/navigating-campus-day-day
-- Student recommendations:
-- https://www.reddit.com/r/Harvard/comments/1rhxn6m/best_inside_study_spots_on_campus/
-- https://www.reddit.com/r/Harvard/comments/1iorz4j/
-- Building locations: © OpenStreetMap contributors, https://www.openstreetmap.org/copyright
-- Each Commons photograph and its license: /campuses/harvard/credits.txt

insert into public.schools
  (id, name, short_name, domains, city, latitude, longitude, time_zone, dorm_word, dorm_image, dorm_image_credit, launched)
values ('harvard', 'Harvard College', 'Harvard', '{college.harvard.edu}', 'Cambridge, MA', 42.3743, -71.1168, 'America/New_York', 'dorm', '/campuses/harvard/dorm.jpg', 'Nick Allen, CC BY-SA 4.0', false)
on conflict (id) do nothing;

insert into public.college_houses
  (school_id, name, short_name, first_year, years, address, latitude, longitude)
values
  ('harvard', 'Apley Court', 'Apley Court', true, 'first-year', '16 Holyoke Street', 42.372359, -71.118162),
  ('harvard', 'Canaday Hall', 'Canaday', true, 'first-year', '22 Harvard Yard', 42.375445, -71.115991),
  ('harvard', 'Grays Hall', 'Grays', true, 'first-year', '7 Harvard Yard', 42.37366, -71.117807),
  ('harvard', 'Greenough Hall', 'Greenough', true, 'first-year', '10–12 Prescott Street', 42.372905, -71.113826),
  ('harvard', 'Hollis Hall', 'Hollis', true, 'first-year', '13 Harvard Yard', 42.375029, -71.117867),
  ('harvard', 'Holworthy Hall', 'Holworthy', true, 'first-year', '19 Harvard Yard', 42.375524, -71.117234),
  ('harvard', 'Hurlbut Hall', 'Hurlbut', true, 'first-year', '391 Harvard Street', 42.372148, -71.113937),
  ('harvard', 'Lionel Hall', 'Lionel', true, 'first-year', '14 Harvard Yard', 42.375115, -71.118362),
  ('harvard', 'Massachusetts Hall', 'Mass Hall', true, 'first-year', '11 Harvard Yard', 42.374449, -71.118288),
  ('harvard', 'Matthews Hall', 'Matthews', true, 'first-year', '9 Harvard Yard', 42.374068, -71.118174),
  ('harvard', 'Mower Hall', 'Mower', true, 'first-year', '16 Harvard Yard', 42.375491, -71.118248),
  ('harvard', 'Pennypacker Hall', 'Pennypacker', true, 'first-year', '387 Harvard Street', 42.372077, -71.113564),
  ('harvard', 'Stoughton Hall', 'Stoughton', true, 'first-year', '17 Harvard Yard', 42.3754, -71.117751),
  ('harvard', 'Straus Hall', 'Straus', true, 'first-year', '10 Harvard Yard', 42.374142, -71.118605),
  ('harvard', 'Thayer Hall', 'Thayer', true, 'first-year', '21 Harvard Yard', 42.375034, -71.116754),
  ('harvard', 'Weld Hall', 'Weld', true, 'first-year', '3 Harvard Yard', 42.373922, -71.117129),
  ('harvard', 'Wigglesworth Hall', 'Wigglesworth', true, 'first-year', '6 Harvard Yard', 42.373075, -71.117165),
  ('harvard', 'Adams House', 'Adams', false, 'upperclass', '26 Plympton Street', 42.371717, -71.116696),
  ('harvard', 'Cabot House', 'Cabot', false, 'upperclass', '60 Linnaean Street', 42.381238, -71.12473),
  ('harvard', 'Currier House', 'Currier', false, 'upperclass', '64 Linnaean Street', 42.381798, -71.125551),
  ('harvard', 'Dunster House', 'Dunster', false, 'upperclass', '945 Memorial Drive', 42.368737, -71.115925),
  ('harvard', 'Eliot House', 'Eliot', false, 'upperclass', null, null, null),
  ('harvard', 'Kirkland House', 'Kirkland', false, 'upperclass', '95 Dunster Street', 42.370814, -71.120457),
  ('harvard', 'Leverett House', 'Leverett', false, 'upperclass', '28 DeWolfe Street', 42.369342, -71.116825),
  ('harvard', 'Lowell House', 'Lowell', false, 'upperclass', '10 Holyoke Place', 42.37118, -71.118294),
  ('harvard', 'Mather House', 'Mather', false, 'upperclass', '10 Cowperthwaite Street', 42.368247, -71.11582),
  ('harvard', 'Pforzheimer House', 'Pforzheimer', false, 'upperclass', '56 Linnaean Street', 42.382153, -71.124842),
  ('harvard', 'Quincy House', 'Quincy', false, 'upperclass', '58 Plympton Street', 42.370614, -71.117381),
  ('harvard', 'Winthrop House', 'Winthrop', false, 'upperclass', '32 Mill Street', 42.370356, -71.118646)
on conflict (school_id, name) do nothing;

insert into public.spots
  (school_id, name, short_name, building, address, latitude, longitude,
   about, hours_known, opens_at, closes_at, weekly_hours, features, image_url, image_credit)
values
  ('harvard', 'Widener Library', 'Widener', 'Widener Library', '31 Harvard Yard', 42.373464, -71.11649,
   'The main library on Harvard Yard has reading rooms and study desks in the stacks. Bring your Harvard ID.', true, '09:00', '22:00', '{"sun":["12:00","20:00"],"fri":["09:00","19:00"],"sat":["09:00","17:00"]}', '{wifi,quiet}', '/campuses/harvard/widener.jpg', 'Kenneth C. Zirkel, CC BY 4.0'),
  ('harvard', 'Loker Reading Room', 'Loker Reading Room', 'Widener Library', '31 Harvard Yard', 42.373464, -71.11649,
   'The skylit reading room on Widener’s second floor has long tables for quiet study.', false, null, null, null, '{wifi,quiet}', '/campuses/harvard/loker.jpg', 'jerem43, CC BY-SA 3.0'),
  ('harvard', 'Lamont Library', 'Lamont', 'Lamont Library', '11 Quincy Street', 42.372769, -71.115478,
   'Harvard College’s undergraduate library has quiet floors, group study rooms and a café. Bring your Harvard ID.', true, null, null, '{"sun":["10:00","00:00"],"fri":["00:00","22:00"],"sat":["11:00","22:00"]}', '{wifi,quiet,group_rooms}', '/campuses/harvard/lamont.jpg', 'John Phelan, CC BY 3.0'),
  ('harvard', 'Woodberry Poetry Room', 'Woodberry Poetry Room', 'Lamont Library', '11 Quincy Street', 42.372769, -71.115478,
   'Read or listen to recordings in the poetry collection on Lamont’s fourth floor.', true, '10:00', '22:00', '{"sun":null,"sat":null}', '{wifi,quiet}', '/campuses/harvard/lamont.jpg', 'John Phelan, CC BY 3.0'),
  ('harvard', 'Cabot Science Library', 'Cabot', 'Science Center', '1 Oxford Street', 42.376164, -71.116313,
   'The Science Center library has collaborative tables, booths and group study rooms. Bring your Harvard ID for late-night access.', true, null, null, '{"sun":["10:00","00:00"],"fri":["00:00","22:00"],"sat":["12:00","22:00"]}', '{wifi,group_rooms,open_seating}', '/campuses/harvard/science-center.jpg', 'ajay_suresh, CC BY 4.0'),
  ('harvard', 'Smith Campus Center', 'Smith Campus Center', 'Smith Campus Center', '1350 Massachusetts Avenue', 42.372613, -71.118609,
   'Study in Harvard Commons above the Arcade. Bring your Harvard ID for the university-only spaces.', false, null, null, null, '{wifi,open_seating}', '/campuses/harvard/smith.jpg', 'ajay_suresh, CC BY 4.0'),
  ('harvard', 'Fine Arts Library', 'Fine Arts Library', 'Littauer Center', '1805 Cambridge Street', 42.376427, -71.118258,
   'Art and architecture collections and a reading room on the lower level of the Littauer Center.', true, '09:00', '20:00', '{"sun":["12:00","17:00"],"fri":["09:00","17:00"],"sat":["12:00","17:00"]}', '{wifi,quiet}', '/campuses/harvard/fine-arts.jpg', 'ajay_suresh, CC BY 4.0'),
  ('harvard', 'Frances Loeb Library', 'Frances Loeb', 'Gund Hall', '48 Quincy Street', 42.375894, -71.11386,
   'The Graduate School of Design library in Gund Hall has tables for reading and design research.', true, '09:00', '22:00', '{"sun":["12:00","17:00"],"fri":["09:00","18:00"],"sat":["12:00","17:00"]}', '{wifi,open_seating}', '/campuses/harvard/gund.jpg', 'Shilpa Ahuja, CC BY 3.0'),
  ('harvard', 'Harvard Law School Library', 'Langdell Library', 'Langdell Hall', '1545 Massachusetts Avenue', 42.377974, -71.118508,
   'Read in Langdell Hall with a Harvard ID. The listed hours apply to Harvard College students during the term.', true, '08:30', '19:00', '{"sat":["11:00","19:00"],"sun":["11:00","19:00"]}', '{wifi,quiet}', '/campuses/harvard/langdell.jpg', 'Kenneth C. Zirkel, CC BY 4.0'),
  ('harvard', 'Eda Kuhn Loeb Music Library', 'Loeb Music', 'Music Building', '3 Oxford Street', 42.376964, -71.117015,
   'Study alongside the scores and recordings in the Music Building, just north of the Science Center.', true, '09:00', '20:00', '{"sun":["12:00","17:00"],"fri":["09:00","17:00"],"sat":["12:00","17:00"]}', '{wifi,quiet}', '/campuses/harvard/music.jpg', 'Mike W, CC BY 2.0'),
  ('harvard', 'Gutman Library', 'Gutman', 'Gutman Library', '6 Appian Way', 42.374896, -71.121741,
   'The Graduate School of Education’s second-floor library has reading and study space. Bring your Harvard ID.', true, '09:00', '21:00', '{"sun":["13:00","21:00"],"fri":["09:00","17:00"],"sat":null}', '{wifi,open_seating}', '/campuses/harvard/gutman.jpg', 'John Phelan, CC BY 3.0'),
  ('harvard', 'Harvard-Yenching Library', 'Harvard-Yenching', 'Harvard-Yenching Library', '2 Divinity Avenue', 42.377697, -71.113736,
   'Read and study in the East Asian library on Divinity Avenue.', true, '09:00', '20:00', '{"sun":["12:00","17:00"],"fri":["09:00","17:00"],"sat":["12:00","17:00"]}', '{wifi,quiet}', '/campuses/harvard/yenching.jpg', 'Shelley Zatsky, Harvard Library of Harvard University, CC BY-SA 4.0'),
  ('harvard', 'Tozzer Library', 'Tozzer', 'Tozzer Anthropology Building', '21 Divinity Avenue', 42.378553, -71.114805,
   'The anthropology library has a reading area in the Tozzer Anthropology Building.', true, '09:00', '17:00', '{"sun":null,"sat":null}', '{wifi,quiet}', '/campuses/harvard/tozzer.jpg', 'Shelley Zatsky, Harvard University, CC BY-SA 3.0')
on conflict (school_id, lower(name)) where is_public do nothing;
