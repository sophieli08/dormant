-- Campus catalog audit, 2026-12-12. The three institutions issue university-wide
-- email accounts. Their verified domains establish affiliation; a campus is separate.
-- https://security.psu.edu/services/penn-state-accts/access-resources/
-- https://services.pitt.edu/TDClient/33/Portal/KB/Article/858/Pitt-Email-and-Calendar-Outlook
-- https://www.cmu.edu/computing/services/comm-collab/email-calendar/how-to/emailalias.html
-- https://www.qatar.cmu.edu/academics/academic-support-and-resources/

-- CMU lists its FSL Quad housing and floor plans in a separate directory from the 26
-- residences. These 12 houses are upper-class chapter housing. Use the university's
-- street-based names; chapter occupants can change between years.
-- https://www.cmu.edu/housing/our-communities/greek-housing/greek-quad.html
-- Published county address points: https://www.arcgis.com/home/item.html?id=626854df63a84eeaa2b3fca9b0a3b911
insert into public.college_houses (school_id, name, short_name, first_year, years, address, latitude, longitude) values
  ('cmu', 'FSL Quad – 1055 Morewood', '1055 Morewood', false, 'upperclass', '1055 Morewood Avenue, Pittsburgh, PA', 40.445847, -79.941954),
  ('cmu', 'FSL Quad – 1057 Morewood', '1057 Morewood', false, 'upperclass', '1057 Morewood Avenue, Pittsburgh, PA', 40.445808, -79.941645),
  ('cmu', 'FSL Quad – 1063 Morewood', '1063 Morewood', false, 'upperclass', '1063 Morewood Avenue, Pittsburgh, PA', 40.445596, -79.941417),
  ('cmu', 'FSL Quad – 1065 Morewood', '1065 Morewood', false, 'upperclass', '1065 Morewood Avenue, Pittsburgh, PA', 40.44535, -79.941515),
  ('cmu', 'FSL Quad – 1069 Morewood', '1069 Morewood', false, 'upperclass', '1069 Morewood Avenue, Pittsburgh, PA', 40.445041, -79.941737),
  ('cmu', 'FSL Quad – 1071 Morewood', '1071 Morewood', false, 'upperclass', '1071 Morewood Avenue, Pittsburgh, PA', 40.445106, -79.941934),
  ('cmu', 'FSL Quad – 1077 Morewood', '1077 Morewood', false, 'upperclass', '1077 Morewood Avenue, Pittsburgh, PA', 40.445152, -79.942159),
  ('cmu', 'FSL Quad – 1079 Morewood', '1079 Morewood', false, 'upperclass', '1079 Morewood Avenue, Pittsburgh, PA', 40.445217, -79.942353),
  ('cmu', 'FSL Quad – 1085 Morewood', '1085 Morewood', false, 'upperclass', '1085 Morewood Avenue, Pittsburgh, PA', 40.444933, -79.942452),
  ('cmu', 'FSL Quad – 1091 Morewood', '1091 Morewood', false, 'upperclass', '1091 Morewood Avenue, Pittsburgh, PA', 40.444798, -79.942532),
  ('cmu', 'FSL Quad – 5031 Forbes', '5031 Forbes', false, 'upperclass', '5031 Forbes Avenue, Pittsburgh, PA', 40.444713, -79.941596),
  ('cmu', 'FSL Quad – 5033 Forbes', '5033 Forbes', false, 'upperclass', '5033 Forbes Avenue, Pittsburgh, PA', 40.444651, -79.941379)
on conflict (school_id, name) do update set
  short_name = excluded.short_name, first_year = excluded.first_year, years = excluded.years,
  address = excluded.address, latitude = excluded.latitude, longitude = excluded.longitude;

-- Pitt lists four resident chapters. Its complex page gives individual buildings on
-- Utterback and Allequippa; the previous pin covered the Allequippa end only. Keep
-- the existing complex name for residents and center it over Houses 3–6.
-- https://www.pc.pitt.edu/housing-services/university-affiliated-housing/fraternity-complex
-- https://www.safety.pitt.edu/sites/default/files/2026%20Pittsburgh%20FSS_Aug19.pdf (residential fire safety, houses 3–6)
update public.college_houses
set address = 'Utterback Drive and Allequippa Street, Pittsburgh, PA', latitude = 40.445577, longitude = -79.960756
where school_id = 'pitt' and name = 'Fraternity Complex';

-- The general building schedule at Westgate is distinct from the ID permissions of
-- individual students after hours. Kirr Commons and Skibo are both in a building
-- with 24-hour CMU ID access during the academic term.
-- https://ist.psu.edu/faculty-staff-resource-hub/facilities-information
-- https://www.cmu.edu/cohon-university-center/
-- https://www.cmu.edu/cohon-university-center/center-facilities/Skibo/index.html
-- https://library.pitt.edu/library-use-policies
update public.spots
set about = 'Study seating over North Atherton Street. Outside building hours, entry requires authorized card access.',
    hours_known = true, opens_at = '06:00', closes_at = '23:00',
    weekly_hours = '{"sat":["07:00","23:00"],"sun":["07:00","23:00"]}'::jsonb
where is_public and school_id = 'psu' and name = 'Westgate Building';

update public.spots
set about = 'Individual seats and reservable group rooms. Bring a Pitt ID to enter between 11 p.m. and 7 a.m.'
where is_public and school_id = 'pitt' and name = 'Hillman Library';

update public.spots
set about = 'Black lounge chairs in the main lobby. During the semester the public doors open at 6 a.m. and close at midnight. CMU ID holders also have overnight access.',
    hours_known = true, opens_at = null, closes_at = null, weekly_hours = null
where is_public and school_id = 'cmu' and name = 'Kirr Commons';

update public.spots
set about = 'Communal tables, booths, and outlets on the second floor. During the semester, CMU ID holders can use the seating overnight. Food service keeps separate hours.'
where is_public and school_id = 'cmu' and name = 'Skibo Café Seating Area';

-- Dated exceptions are campus-local dates. Import only published differences from
-- regular semester hours. An unset day in LibCal is unpublished. A full-day
-- closure and a full-day opening have distinct explicit values.
--
-- PSU libraries (through 2027-05-08):
-- https://libraries.psu.edu/hours-and-locations
-- https://psu.libcal.com/widget/hours/grid?iid=1746&format=json&weeks=4&date=2026-12-13
-- Schlow (winter closures, early closing, and July/August Sundays):
-- https://www.schlowlibrary.org/contact/hours-and-location
--
-- Pitt libraries (Hillman through 2027-08-22; Barco, Bevier and Frick through 2027-06-30):
-- https://library.pitt.edu/hours
-- https://pitt.libcal.com/widget/hours/grid?iid=497&format=json&weeks=4&date=2026-12-13
-- Carnegie Library of Pittsburgh Main (through 2027-12-31):
-- https://carnegielibrary.libcal.com/hours/
-- William Pitt Union (through the summer term ending 2027-08-14):
-- https://studentaffairs.pitt.edu/student-unions
-- https://www.registrar.pitt.edu/sites/default/files/assets/PDF/2026-2027_Extended_Calendar.pdf
-- The Union publishes conflicting schedules for Dec 21–23 and Jan 3, and lists
-- its March shutdown as “Friday, March 13.” The registrar confirms the Friday
-- holiday is March 12. Saturday March 13 remains uncertain.
--
-- CMU libraries (Hunt through 2027-08-22; Sorrells through 2027-05-16):
-- https://www.library.cmu.edu/visit
-- https://cmu.libcal.com/widget/hours/grid?lid=0&format=json&weeks=4&date=2026-12-14
-- Cohon uses building access hours rather than information-desk operating hours.
-- https://www.cmu.edu/cohon-university-center/
-- La Prima at Rohr: the published dining planner's 30-day window (Dec 12–Jan 10).
-- https://apps.studentaffairs.cmu.edu/dining/conceptinfo/Schedule
-- https://apps.studentaffairs.cmu.edu/dining/conceptinfo/Concept/115
with published(school_id, spot_name, hours, days) as (
  values
    ('cmu', 'Hunt Library', '["12:00","00:00"]'::jsonb,
      '{2026-12-13}'::date[]),
    ('cmu', 'Hunt Library', '["08:00","21:00"]'::jsonb,
      '{2026-12-14,2027-03-08,2027-03-09,2027-03-10,2027-03-11,2027-05-11,2027-05-17,2027-05-18,
        2027-05-19,2027-05-20,2027-05-24,2027-05-25,2027-05-26,2027-05-27,2027-06-01,2027-06-02,
        2027-06-03,2027-06-07,2027-06-08,2027-06-09,2027-06-10,2027-06-14,2027-06-15,2027-06-16,
        2027-06-17,2027-06-21,2027-06-22,2027-06-23,2027-06-24,2027-06-28,2027-06-29,2027-06-30,
        2027-07-01,2027-07-06,2027-07-07,2027-07-08,2027-07-12,2027-07-13,2027-07-14,2027-07-15,
        2027-07-19,2027-07-20,2027-07-21,2027-07-22,2027-07-26,2027-07-27,2027-07-28,2027-07-29,
        2027-08-02,2027-08-03,2027-08-04,2027-08-05}'::date[]),
    ('cmu', 'Hunt Library', '["10:00","18:00"]'::jsonb,
      '{2026-12-15,2027-01-16,2027-04-17,2027-05-15,2027-05-16,2027-05-22,2027-05-23,2027-05-29,
        2027-05-30,2027-06-05,2027-06-06,2027-06-12,2027-06-13,2027-06-19,2027-06-20,2027-06-26,
        2027-06-27,2027-07-03,2027-07-04,2027-07-10,2027-07-11,2027-07-17,2027-07-18,2027-07-24,
        2027-07-25,2027-07-31,2027-08-01,2027-08-14,2027-08-15,2027-08-21}'::date[]),
    ('cmu', 'Hunt Library', '["08:00","18:00"]'::jsonb,
      '{2026-12-16,2026-12-17,2026-12-18,2026-12-21,2026-12-22,2027-01-04,2027-01-05,2027-01-06,
        2027-01-07,2027-01-08,2027-01-11,2027-01-12,2027-01-13,2027-01-14,2027-01-15,2027-03-12,
        2027-04-15,2027-04-16,2027-05-12,2027-05-13,2027-05-14,2027-05-21,2027-05-28,2027-06-04,
        2027-06-11,2027-06-25,2027-07-02,2027-07-09,2027-07-16,2027-07-23,2027-07-30,2027-08-06,
        2027-08-09,2027-08-10,2027-08-11,2027-08-12,2027-08-13,2027-08-16,2027-08-17,2027-08-18,
        2027-08-19,2027-08-20}'::date[]),
    ('cmu', 'Hunt Library', 'null'::jsonb,
      '{2026-12-19,2026-12-20,2026-12-24,2026-12-25,2026-12-26,2026-12-27,2026-12-28,2026-12-29,
        2026-12-30,2026-12-31,2027-01-01,2027-01-02,2027-01-03,2027-01-09,2027-01-10,2027-01-18,
        2027-05-31,2027-06-18,2027-07-05,2027-08-07,2027-08-08}'::date[]),
    ('cmu', 'Hunt Library', '["08:00","14:00"]'::jsonb,
      '{2026-12-23}'::date[]),
    ('cmu', 'Hunt Library', '["12:00","20:00"]'::jsonb,
      '{2027-01-17,2027-03-07,2027-08-22}'::date[]),
    ('cmu', 'Kirr Commons', '["06:00","22:00"]'::jsonb,
      '{2026-12-12,2026-12-13}'::date[]),
    ('cmu', 'Kirr Commons', '["06:00","21:00"]'::jsonb,
      '{2026-12-14,2026-12-15}'::date[]),
    ('cmu', 'Kirr Commons', '["06:00","18:00"]'::jsonb,
      '{2026-12-16,2026-12-17,2026-12-18,2026-12-21,2026-12-22}'::date[]),
    ('cmu', 'Kirr Commons', 'null'::jsonb,
      '{2026-12-19,2026-12-20,2026-12-24,2026-12-25,2026-12-26,2026-12-27,2026-12-28,2026-12-29,
        2026-12-30,2026-12-31,2027-01-01,2027-01-02,2027-01-03}'::date[]),
    ('cmu', 'Kirr Commons', '["06:00","16:00"]'::jsonb,
      '{2026-12-23}'::date[]),
    ('cmu', 'Rohr Café', '["10:00","15:00"]'::jsonb,
      '{2026-12-12,2026-12-13}'::date[]),
    ('cmu', 'Rohr Café', '["08:00","16:00"]'::jsonb,
      '{2026-12-14,2026-12-15,2026-12-16}'::date[]),
    ('cmu', 'Rohr Café', 'null'::jsonb,
      '{2026-12-17,2026-12-18,2026-12-19,2026-12-20,2026-12-21,2026-12-22,2026-12-23,2026-12-24,
        2026-12-25,2026-12-26,2026-12-27,2026-12-28,2026-12-29,2026-12-30,2026-12-31,2027-01-01,
        2027-01-02,2027-01-03,2027-01-04,2027-01-05,2027-01-06,2027-01-07,2027-01-08,2027-01-09,
        2027-01-10}'::date[]),
    ('cmu', 'Skibo Café Seating Area', '["06:00","22:00"]'::jsonb,
      '{2026-12-12,2026-12-13}'::date[]),
    ('cmu', 'Skibo Café Seating Area', '["06:00","21:00"]'::jsonb,
      '{2026-12-14,2026-12-15}'::date[]),
    ('cmu', 'Skibo Café Seating Area', '["06:00","18:00"]'::jsonb,
      '{2026-12-16,2026-12-17,2026-12-18,2026-12-21,2026-12-22}'::date[]),
    ('cmu', 'Skibo Café Seating Area', 'null'::jsonb,
      '{2026-12-19,2026-12-20,2026-12-24,2026-12-25,2026-12-26,2026-12-27,2026-12-28,2026-12-29,
        2026-12-30,2026-12-31,2027-01-01,2027-01-02,2027-01-03}'::date[]),
    ('cmu', 'Skibo Café Seating Area', '["06:00","16:00"]'::jsonb,
      '{2026-12-23}'::date[]),
    ('cmu', 'Sorrells Engineering and Science Library', 'null'::jsonb,
      '{2026-12-13,2026-12-20,2026-12-24,2026-12-25,2026-12-27,2026-12-28,2026-12-29,2026-12-30,
        2026-12-31,2027-01-01,2027-01-03,2027-01-10,2027-01-17,2027-01-18,2027-03-07,2027-03-14,
        2027-05-16}'::date[]),
    ('cmu', 'Sorrells Engineering and Science Library', '["08:00","21:00"]'::jsonb,
      '{2026-12-14,2027-05-11}'::date[]),
    ('cmu', 'Sorrells Engineering and Science Library', '["08:00","18:00"]'::jsonb,
      '{2026-12-15,2026-12-16,2026-12-17,2026-12-21,2026-12-22,2027-01-04,2027-01-05,2027-01-06,
        2027-01-07,2027-01-11,2027-01-12,2027-01-13,2027-01-14,2027-03-08,2027-03-09,2027-03-10,
        2027-03-11,2027-04-15,2027-05-10,2027-05-12,2027-05-13}'::date[]),
    ('cmu', 'Sorrells Engineering and Science Library', '["08:00","16:00"]'::jsonb,
      '{2026-12-18,2027-01-08,2027-01-15,2027-03-12,2027-04-16,2027-05-14}'::date[]),
    ('cmu', 'Sorrells Engineering and Science Library', '["08:00","14:00"]'::jsonb,
      '{2026-12-23}'::date[]),
    ('pitt', 'Barco Law Library', '["09:00","17:00"]'::jsonb,
      '{2026-12-14,2026-12-15,2026-12-16,2026-12-17,2026-12-18,2026-12-21,2026-12-22,2027-01-04,
        2027-01-05,2027-01-06,2027-01-07,2027-01-08,2027-03-08,2027-03-09,2027-03-10}'::date[]),
    ('pitt', 'Barco Law Library', '["09:00","12:00"]'::jsonb,
      '{2026-12-23}'::date[]),
    ('pitt', 'Barco Law Library', 'null'::jsonb,
      '{2026-12-24,2026-12-25,2026-12-28,2026-12-29,2026-12-30,2026-12-31,2027-01-01,2027-01-18,
        2027-03-12,2027-06-18}'::date[]),
    ('pitt', 'Barco Law Library', '["08:00","12:00"]'::jsonb,
      '{2027-01-15,2027-03-11,2027-06-17}'::date[]),
    ('pitt', 'Bevier Science and Engineering Library', 'null'::jsonb,
      '{2026-12-12,2026-12-13,2026-12-19,2026-12-20,2026-12-24,2026-12-25,2026-12-26,2026-12-27,
        2026-12-28,2026-12-29,2026-12-30,2026-12-31,2027-01-01,2027-01-02,2027-01-03,2027-01-09,
        2027-01-10,2027-01-16,2027-01-17,2027-01-18,2027-03-06,2027-03-07,2027-03-12,2027-03-13,
        2027-03-14,2027-05-01,2027-05-02,2027-05-08,2027-05-09,2027-05-15,2027-05-16,2027-05-22,
        2027-05-23,2027-05-29,2027-05-30,2027-05-31,2027-06-05,2027-06-06,2027-06-12,2027-06-13,
        2027-06-18,2027-06-19,2027-06-20,2027-06-26,2027-06-27}'::date[]),
    ('pitt', 'Bevier Science and Engineering Library', '["09:00","17:00"]'::jsonb,
      '{2026-12-14,2026-12-15,2026-12-16,2026-12-17,2026-12-18,2026-12-21,2026-12-22,2026-12-23,
        2027-01-04,2027-01-05,2027-01-06,2027-01-07,2027-01-08,2027-03-08,2027-03-09,2027-03-10,
        2027-03-11,2027-05-03,2027-05-04,2027-05-05,2027-05-06,2027-05-07,2027-05-10,2027-05-11,
        2027-05-12,2027-05-13,2027-05-14,2027-05-17,2027-05-18,2027-05-19,2027-05-20,2027-05-21,
        2027-05-24,2027-05-25,2027-05-26,2027-05-27,2027-05-28,2027-06-01,2027-06-02,2027-06-03,
        2027-06-04,2027-06-07,2027-06-08,2027-06-09,2027-06-10,2027-06-11,2027-06-14,2027-06-15,
        2027-06-16,2027-06-17,2027-06-21,2027-06-22,2027-06-23,2027-06-24,2027-06-25,2027-06-28,
        2027-06-29,2027-06-30}'::date[]),
    ('pitt', 'Carnegie Library of Pittsburgh – Main', 'null'::jsonb,
      '{2026-12-24,2026-12-25,2027-01-01,2027-01-18,2027-02-15,2027-03-28,2027-05-31,2027-06-19,
        2027-07-04,2027-07-05,2027-09-06,2027-11-25,2027-12-24,2027-12-25}'::date[]),
    ('pitt', 'Carnegie Library of Pittsburgh – Main', '["09:30","17:00"]'::jsonb,
      '{2026-12-31,2027-11-24,2027-12-23}'::date[]),
    ('pitt', 'Frick Fine Arts Library', 'null'::jsonb,
      '{2026-12-12,2026-12-13,2026-12-19,2026-12-20,2026-12-24,2026-12-25,2026-12-26,2026-12-27,
        2026-12-28,2026-12-29,2026-12-30,2026-12-31,2027-01-01,2027-01-02,2027-01-03,2027-01-09,
        2027-01-10,2027-01-16,2027-01-17,2027-01-18,2027-03-06,2027-03-07,2027-03-12,2027-03-13,
        2027-03-14,2027-05-01,2027-05-02,2027-05-08,2027-05-09,2027-05-15,2027-05-16,2027-05-22,
        2027-05-23,2027-05-29,2027-05-30,2027-05-31,2027-06-05,2027-06-06,2027-06-12,2027-06-13,
        2027-06-18,2027-06-19,2027-06-20,2027-06-26,2027-06-27}'::date[]),
    ('pitt', 'Frick Fine Arts Library', '["09:00","17:00"]'::jsonb,
      '{2026-12-14,2026-12-15,2026-12-16,2026-12-17,2026-12-21,2026-12-22,2026-12-23,2027-01-04,
        2027-01-05,2027-01-06,2027-01-07,2027-03-08,2027-03-09,2027-03-10,2027-03-11,2027-05-03,
        2027-05-04,2027-05-05,2027-05-06,2027-05-10,2027-05-11,2027-05-12,2027-05-13,2027-05-17,
        2027-05-18,2027-05-19,2027-05-20,2027-05-24,2027-05-25,2027-05-26,2027-05-27,2027-06-01,
        2027-06-02,2027-06-03,2027-06-07,2027-06-08,2027-06-09,2027-06-10,2027-06-14,2027-06-15,
        2027-06-16,2027-06-17,2027-06-21,2027-06-22,2027-06-23,2027-06-24,2027-06-28,2027-06-29,
        2027-06-30}'::date[]),
    ('pitt', 'Hillman Library', '["00:00","18:00"]'::jsonb,
      '{2026-12-12,2027-05-01}'::date[]),
    ('pitt', 'Hillman Library', 'null'::jsonb,
      '{2026-12-13,2026-12-19,2026-12-20,2026-12-24,2026-12-25,2026-12-26,2026-12-27,2026-12-28,
        2026-12-29,2026-12-30,2026-12-31,2027-01-01,2027-01-02,2027-01-03,2027-01-09,2027-01-10,
        2027-03-12,2027-03-13,2027-05-02,2027-05-08,2027-05-09,2027-05-29,2027-05-30,2027-05-31,
        2027-06-18,2027-06-19,2027-07-04,2027-07-05}'::date[]),
    ('pitt', 'Hillman Library', '["08:30","17:00"]'::jsonb,
      '{2026-12-14,2026-12-15,2026-12-16,2026-12-17,2026-12-18,2026-12-21,2026-12-22,2026-12-23,
        2027-01-04,2027-01-05,2027-01-06,2027-01-07,2027-01-08,2027-01-18,2027-03-08,2027-03-09,
        2027-03-10,2027-03-11,2027-05-03,2027-05-04,2027-05-05,2027-05-06,2027-05-07,2027-08-16,
        2027-08-17,2027-08-18,2027-08-19,2027-08-20}'::date[]),
    ('pitt', 'Hillman Library', '["10:00","18:00"]'::jsonb,
      '{2027-01-16,2027-03-06,2027-03-07,2027-05-15,2027-05-16,2027-05-22,2027-05-23,2027-06-06,
        2027-06-12,2027-06-13,2027-06-20,2027-06-26,2027-06-27,2027-07-03,2027-07-10,2027-07-11,
        2027-07-17,2027-07-18,2027-07-24,2027-07-25,2027-07-31,2027-08-01,2027-08-07,2027-08-08,
        2027-08-14,2027-08-15,2027-08-21,2027-08-22}'::date[]),
    ('pitt', 'Hillman Library', '["10:00","22:00"]'::jsonb,
      '{2027-01-17}'::date[]),
    ('pitt', 'Hillman Library', '["00:00","00:00"]'::jsonb,
      '{2027-04-18,2027-04-23,2027-04-24,2027-04-25,2027-04-30}'::date[]),
    ('pitt', 'Hillman Library', '["08:30","22:00"]'::jsonb,
      '{2027-05-10,2027-05-11,2027-05-12,2027-05-13,2027-05-17,2027-05-18,2027-05-19,2027-05-20,
        2027-05-24,2027-05-25,2027-05-26,2027-05-27,2027-06-01,2027-06-02,2027-06-03,2027-06-07,
        2027-06-08,2027-06-09,2027-06-10,2027-06-14,2027-06-15,2027-06-16,2027-06-17,2027-06-21,
        2027-06-22,2027-06-23,2027-06-24,2027-06-28,2027-06-29,2027-06-30,2027-07-01,2027-07-06,
        2027-07-07,2027-07-08,2027-07-12,2027-07-13,2027-07-14,2027-07-15,2027-07-19,2027-07-20,
        2027-07-21,2027-07-22,2027-07-26,2027-07-27,2027-07-28,2027-07-29,2027-08-02,2027-08-03,
        2027-08-04,2027-08-05,2027-08-09,2027-08-10,2027-08-11,2027-08-12}'::date[]),
    ('pitt', 'Hillman Library', '["08:30","18:00"]'::jsonb,
      '{2027-05-14,2027-05-21,2027-05-28,2027-06-11,2027-06-25,2027-07-02,2027-07-09,2027-07-16,
        2027-07-23,2027-07-30,2027-08-06,2027-08-13}'::date[]),
    ('pitt', 'Hillman Library', '["08:30","20:00"]'::jsonb,
      '{2027-06-04}'::date[]),
    ('pitt', 'Hillman Library', '["09:30","18:00"]'::jsonb,
      '{2027-06-05}'::date[]),
    ('pitt', 'William Pitt Union Ninth-Floor Lounge', '["08:00","17:00"]'::jsonb,
      '{2026-12-12,2026-12-13,2026-12-14,2026-12-15,2026-12-16,2026-12-17,2026-12-18,2027-01-04,
        2027-01-05,2027-01-06,2027-01-07,2027-01-08,2027-01-09,2027-01-18,2027-03-08,2027-03-09,
        2027-03-10,2027-03-11,2027-03-14,2027-04-30,2027-05-01,2027-05-02,2027-05-03,2027-05-04,
        2027-05-05,2027-05-06,2027-05-07,2027-05-10,2027-05-11,2027-05-12,2027-05-13,2027-05-14,
        2027-05-17,2027-05-18,2027-05-19,2027-05-20,2027-05-21,2027-05-24,2027-05-25,2027-05-26,
        2027-05-27,2027-05-28,2027-06-01,2027-06-02,2027-06-03,2027-06-04,2027-06-07,2027-06-08,
        2027-06-09,2027-06-10,2027-06-11,2027-06-14,2027-06-15,2027-06-16,2027-06-17,2027-06-21,
        2027-06-22,2027-06-23,2027-06-24,2027-06-25,2027-06-28,2027-06-29,2027-06-30,2027-07-01,
        2027-07-02,2027-07-06,2027-07-07,2027-07-08,2027-07-09,2027-07-12,2027-07-13,2027-07-14,
        2027-07-15,2027-07-16,2027-07-19,2027-07-20,2027-07-21,2027-07-22,2027-07-23,2027-07-26,
        2027-07-27,2027-07-28,2027-07-29,2027-07-30,2027-08-02,2027-08-03,2027-08-04,2027-08-05,
        2027-08-06,2027-08-09,2027-08-10,2027-08-11,2027-08-12,2027-08-13}'::date[]),
    ('pitt', 'William Pitt Union Ninth-Floor Lounge', 'null'::jsonb,
      '{2026-12-19,2026-12-20,2026-12-24,2026-12-25,2026-12-26,2026-12-27,2026-12-28,2026-12-29,
        2026-12-30,2026-12-31,2027-01-01,2027-01-02,2027-03-12,2027-05-08,2027-05-09,2027-05-15,
        2027-05-16,2027-05-22,2027-05-23,2027-05-29,2027-05-30,2027-05-31,2027-06-05,2027-06-06,
        2027-06-12,2027-06-13,2027-06-18,2027-06-19,2027-06-20,2027-06-26,2027-06-27,2027-07-03,
        2027-07-04,2027-07-05,2027-07-10,2027-07-11,2027-07-17,2027-07-18,2027-07-24,2027-07-25,
        2027-07-31,2027-08-01,2027-08-07,2027-08-08,2027-08-14}'::date[]),
    ('pitt', 'William Pitt Union Ninth-Floor Lounge', '"unknown"'::jsonb,
      '{2026-12-21,2026-12-22,2026-12-23,2027-01-03,2027-03-13}'::date[]),
    ('psu', 'Architecture and Landscape Architecture Library', '["09:00","17:00"]'::jsonb,
      '{2026-12-18,2027-03-05}'::date[]),
    ('psu', 'Architecture and Landscape Architecture Library', 'null'::jsonb,
      '{2026-12-20,2026-12-21,2026-12-22,2026-12-23,2026-12-24,2026-12-25,2026-12-27,2026-12-28,
        2026-12-29,2026-12-30,2026-12-31,2027-01-01,2027-01-03,2027-01-10,2027-01-17,2027-01-18,
        2027-03-07,2027-03-14}'::date[]),
    ('psu', 'Architecture and Landscape Architecture Library', '["13:00","17:00"]'::jsonb,
      '{2027-01-04,2027-01-05,2027-01-06,2027-01-07,2027-01-08,2027-03-08,2027-03-09,2027-03-10,
        2027-03-11,2027-03-12}'::date[]),
    ('psu', 'Paterno Library', '["07:45","17:00"]'::jsonb,
      '{2026-12-18,2027-03-08,2027-03-09,2027-03-10,2027-03-11,2027-03-12}'::date[]),
    ('psu', 'Paterno Library', 'null'::jsonb,
      '{2026-12-19,2026-12-20,2026-12-21,2026-12-22,2026-12-23,2026-12-24,2026-12-25,2026-12-26,
        2026-12-27,2026-12-28,2026-12-29,2026-12-30,2026-12-31,2027-01-01,2027-01-02,2027-01-03,
        2027-01-09,2027-01-17,2027-01-18,2027-03-07,2027-03-13,2027-03-14}'::date[]),
    ('psu', 'Paterno Library', '["09:00","17:00"]'::jsonb,
      '{2027-01-04,2027-01-05,2027-01-06,2027-01-07,2027-01-08}'::date[]),
    ('psu', 'Paterno Library', '["11:00","17:00"]'::jsonb,
      '{2027-01-10}'::date[]),
    ('psu', 'Pattee Library Stacks', '["07:45","17:00"]'::jsonb,
      '{2026-12-18,2027-03-08,2027-03-09,2027-03-10,2027-03-11,2027-03-12}'::date[]),
    ('psu', 'Pattee Library Stacks', 'null'::jsonb,
      '{2026-12-19,2026-12-20,2026-12-21,2026-12-22,2026-12-23,2026-12-24,2026-12-25,2026-12-26,
        2026-12-27,2026-12-28,2026-12-29,2026-12-30,2026-12-31,2027-01-01,2027-01-02,2027-01-03,
        2027-01-09,2027-01-17,2027-01-18,2027-03-07,2027-03-13,2027-03-14}'::date[]),
    ('psu', 'Pattee Library Stacks', '["09:00","17:00"]'::jsonb,
      '{2027-01-04,2027-01-05,2027-01-06,2027-01-07,2027-01-08}'::date[]),
    ('psu', 'Pattee Library Stacks', '["11:00","17:00"]'::jsonb,
      '{2027-01-10}'::date[]),
    ('psu', 'Physical and Mathematical Sciences Library', 'null'::jsonb,
      '{2026-12-20,2026-12-21,2026-12-22,2026-12-23,2026-12-24,2026-12-25,2026-12-27,2026-12-28,
        2026-12-29,2026-12-30,2026-12-31,2027-01-01,2027-01-03,2027-01-10,2027-01-17,2027-01-18,
        2027-03-07,2027-03-14}'::date[]),
    ('psu', 'Physical and Mathematical Sciences Library', '["13:00","17:00"]'::jsonb,
      '{2027-01-04,2027-01-05,2027-01-06,2027-01-07,2027-01-08,2027-03-08,2027-03-09,2027-03-10,
        2027-03-11,2027-03-12}'::date[]),
    ('psu', 'Schlow Centre Region Library', '["09:00","13:00"]'::jsonb,
      '{2026-12-18}'::date[]),
    ('psu', 'Schlow Centre Region Library', 'null'::jsonb,
      '{2026-12-24,2026-12-25,2026-12-26,2027-01-01,2027-07-04,2027-07-11,2027-07-18,2027-07-25,
        2027-08-01,2027-08-08,2027-08-15,2027-08-22,2027-08-29}'::date[]),
    ('psu', 'Schlow Centre Region Library', '["09:00","17:00"]'::jsonb,
      '{2026-12-28,2026-12-29,2026-12-30}'::date[]),
    ('psu', 'Schlow Centre Region Library', '["12:00","17:00"]'::jsonb,
      '{2026-12-31}'::date[])
)
insert into public.spot_hours_exceptions (spot_id, day, hours)
select s.id, d.day, p.hours
from published p
join public.spots s on s.school_id = p.school_id and s.name = p.spot_name and s.is_public
cross join lateral unnest(p.days) as d(day)
on conflict (spot_id, day) do update set hours = excluded.hours;
