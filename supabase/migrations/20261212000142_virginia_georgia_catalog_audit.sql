-- Calendar audit, 12 Dec 2026. Dates are local to the campus. Semester defaults remain in place.
-- During the 2026–27 academic year Honors houses both first-year and returning students in all
-- three Eighth Street apartments. Explore houses first-year and transfer students in Freeman
-- and Montag. Woodruff North houses the first-year Design Bloc and upperclass I-Lead programs.
-- https://honors.gatech.edu/index.php/about/faqs
-- https://housing.gatech.edu/explore-housing/first-year-and-transfer-living-learning-communities/explore-llc
-- https://oci.oie.gatech.edu/ilead/buildings
-- https://housing.gatech.edu/rates-fees
update public.college_houses set years = 'four-year', first_year = false
where school_id = 'gatech' and name in (
  'Eighth Street East Apartments', 'Eighth Street South Apartments', 'Eighth Street West Apartments',
  'Freeman Hall', 'Montag Hall', 'Woodruff North'
);

-- Georgia Tech's Housing directory often lists the same mailing address for separate halls.
-- Use the official building footprint or the named wing for the map pin, keeping its mailing address.
-- https://www.arcgis.com/home/item.html?id=fba50a07bf444b7882e93e65e4849554 (2026 basemap, layer 1)
-- https://www.arcgis.com/home/item.html?id=e92f54c6ff90460191c443ecc9d1626f (Center Street and North Avenue wings)
-- Named Eighth Street, Woodruff, Maulding, Zbar and Fourth Street house footprints:
-- https://www.openstreetmap.org/copyright ; way IDs 42822023, 42822497, 42822878, 178717765,
-- 178717766, 42872533, 42825900, 42706775 and relation 3249305 (outer way 42706773).
with corrected(name, latitude, longitude) as (values
  ('Armstrong Hall', 33.779151, -84.403587),
  ('Bud and Val Peterson Residence Hall', 33.780049, -84.406758),
  ('Center Street North Apartments', 33.780325, -84.402384),
  ('Center Street South Apartments', 33.77981, -84.401734),
  ('Crecine Apartments', 33.780012, -84.403483),
  ('Eighth Street East Apartments', 33.780239, -84.404554),
  ('Eighth Street South Apartments', 33.779893, -84.405149),
  ('Eighth Street West Apartments', 33.780265, -84.405662),
  ('Field Hall', 33.774216, -84.391655),
  ('Goldin House', 33.775303, -84.39159),
  ('Graduate Living Center', 33.78191, -84.396545),
  ('Gray House', 33.774857, -84.391585),
  ('Hanson Hall', 33.774201, -84.39094),
  ('Harrison Hall', 33.772767, -84.390956),
  ('Hayes House', 33.774857, -84.391585),
  ('Hefner Hall', 33.779155, -84.403948),
  ('Hopkins Hall', 33.774069, -84.391301),
  ('Howell Hall', 33.77214, -84.390965),
  ('Matheson Hall', 33.774539, -84.391553),
  ('Maulding Apartments', 33.776952, -84.405622),
  ('North Avenue East Apartments', 33.769486, -84.390947),
  ('North Avenue North Apartments', 33.770704, -84.391074),
  ('North Avenue South Apartments', 33.769334, -84.391696),
  ('North Avenue West Apartments', 33.770588, -84.391824),
  ('Perry Hall', 33.774527, -84.391069),
  ('Stein House', 33.775303, -84.39159),
  ('Woodruff North', 33.779353, -84.406525),
  ('Woodruff South', 33.778864, -84.406517),
  ('Zbar Apartments', 33.777543, -84.404803)
), prior as (
  select h.name, h.latitude as old_lat, h.longitude as old_lon, c.latitude, c.longitude
  from public.college_houses h join corrected c on c.name = h.name
  where h.school_id = 'gatech'
), updated as (
  update public.college_houses h set latitude = p.latitude, longitude = p.longitude
  from prior p where h.school_id = 'gatech' and h.name = p.name
)
update public.spots s set latitude = p.latitude, longitude = p.longitude
from prior p where s.school_id = 'gatech' and s.building = p.name
  and s.latitude is not distinct from p.old_lat and s.longitude is not distinct from p.old_lon;

-- The current GT hours page embeds the physical library calendar for Crosland and Price Gilbert.
-- Virtual service events do not describe building access; Clough has a separate schedule.
-- https://library.gatech.edu/about/hours
-- https://tockify.com/api/ngevent?calname=gtlibrary&startms=1796083200000&endms=1799971200000
-- https://library.gatech.edu/about/locations
-- https://dining.gatech.edu/breaks
-- https://calendar.gatech.edu/event/2026/12/25/winter-break-campus-closed
-- Virginia Tech and W&M LibCal opening times (parent libraries, not desks or reservable rooms):
-- https://api3.libcal.com/api_hours_grid.php?iid=3029&format=json&weeks=12&date=2026-12-07
-- https://api3.libcal.com/api_hours_grid.php?iid=1081&lid=443&format=json&weeks=12&date=2026-12-07
-- VT student centers: each day's UnitsOpenOnDay endpoint lists the centers that open on that date.
-- https://apps.students.vt.edu/schours/Api/NonRestricted/UnitsOpenOnDay/Date/2026-12-12
-- Wolf's dated calendar supersedes the previous winter's static page. Unpublished January
-- intersession dates remain unknown until the law school's posted spring term begins.
-- https://api3.libcal.com/api_hours_grid.php?iid=1081&lid=3909&format=json&weeks=12&date=2026-12-07
-- https://law.wm.edu/library/about/hours/
-- Sadler publishes recurring hours with an explicit break exception, without winter opening times.
-- https://www.wm.edu/offices/sue/about/
-- https://www.wm.edu/offices/residencelife/resident-resources/moving/
with venues(schedule, school_id, names) as (values
  ('newman', 'vt', array['Carol M. Newman Library', 'Newman Learning Commons', 'Newman Third Floor', 'Newman Fifth Floor']),
  ('cowgill', 'vt', array['Art & Architecture Library']),
  ('squires', 'vt', array['Squires Student Center']),
  ('johnston', 'vt', array['Johnston Third Floor']),
  ('swem', 'wm', array['Earl Gregg Swem Library', 'Read & Relax', 'Swem Third Floor']),
  ('wolf', 'wm', array['Henry C. Wolf Law Library']),
  ('sadler', 'wm', array['Sadler Atrium', 'The Slice']),
  ('gtlibrary', 'gatech', array['Crosland Tower', 'Price Gilbert Memorial Library']),
  ('terrace', 'gatech', array['Crosland Terrace']),
  ('clough', 'gatech', array['Clough Undergraduate Learning Commons', 'Clough Rooftop']),
  ('gtfood', 'gatech', array['Kaldi''s Coffee at Clough', 'Kaldi''s Coffee at Tech Square', 'Dancing Goats Coffee Bar'])
), calendar(schedule, starts, ends, hours) as (values
  ('newman', date '2026-12-11', date '2026-12-13', '["00:00","00:00"]'::jsonb),
  ('newman', date '2026-12-16', date '2026-12-16', '["00:00","18:00"]'::jsonb),
  ('newman', date '2026-12-17', date '2026-12-18', '["07:30","18:00"]'::jsonb),
  ('newman', date '2026-12-19', date '2026-12-20', '["09:00","18:00"]'::jsonb),
  ('newman', date '2026-12-21', date '2026-12-23', '["07:30","18:00"]'::jsonb),
  ('newman', date '2026-12-24', date '2027-01-01', 'null'::jsonb),
  ('newman', date '2027-01-02', date '2027-01-02', '["09:00","18:00"]'::jsonb),
  ('newman', date '2027-01-03', date '2027-01-03', '["09:00","20:00"]'::jsonb),
  ('newman', date '2027-01-04', date '2027-01-07', '["07:30","20:00"]'::jsonb),
  ('newman', date '2027-01-08', date '2027-01-08', '["07:30","18:00"]'::jsonb),
  ('newman', date '2027-01-09', date '2027-01-09', '["09:00","18:00"]'::jsonb),
  ('newman', date '2027-01-10', date '2027-01-10', '["09:00","20:00"]'::jsonb),
  ('newman', date '2027-01-11', date '2027-01-14', '["07:30","20:00"]'::jsonb),
  ('newman', date '2027-01-15', date '2027-01-15', '["07:30","18:00"]'::jsonb),
  ('newman', date '2027-01-16', date '2027-01-17', '["09:00","18:00"]'::jsonb),
  ('newman', date '2027-01-18', date '2027-01-18', '"unknown"'::jsonb),
  ('cowgill', date '2026-12-16', date '2026-12-17', '["09:00","17:00"]'::jsonb),
  ('cowgill', date '2026-12-20', date '2026-12-25', 'null'::jsonb),
  ('cowgill', date '2026-12-27', date '2027-01-01', 'null'::jsonb),
  ('cowgill', date '2027-01-03', date '2027-01-03', 'null'::jsonb),
  ('cowgill', date '2027-01-04', date '2027-01-07', '["09:00","17:00"]'::jsonb),
  ('cowgill', date '2027-01-10', date '2027-01-10', 'null'::jsonb),
  ('cowgill', date '2027-01-11', date '2027-01-14', '["09:00","17:00"]'::jsonb),
  ('cowgill', date '2027-01-17', date '2027-01-18', 'null'::jsonb),
  ('squires', date '2026-12-18', date '2026-12-18', '["07:00","18:00"]'::jsonb),
  ('squires', date '2026-12-19', date '2027-01-04', 'null'::jsonb),
  ('squires', date '2027-01-05', date '2027-01-08', '["08:00","17:00"]'::jsonb),
  ('squires', date '2027-01-09', date '2027-01-10', 'null'::jsonb),
  ('squires', date '2027-01-11', date '2027-01-14', '["08:00","17:00"]'::jsonb),
  ('squires', date '2027-01-15', date '2027-01-15', '["08:00","06:00"]'::jsonb),
  ('squires', date '2027-01-16', date '2027-01-16', '["09:00","21:00"]'::jsonb),
  ('squires', date '2027-01-18', date '2027-01-18', '["10:00","10:00"]'::jsonb),
  ('johnston', date '2026-12-17', date '2026-12-18', 'null'::jsonb),
  ('johnston', date '2026-12-21', date '2026-12-25', 'null'::jsonb),
  ('johnston', date '2026-12-28', date '2027-01-01', 'null'::jsonb),
  ('johnston', date '2027-01-04', date '2027-01-08', 'null'::jsonb),
  ('johnston', date '2027-01-11', date '2027-01-15', 'null'::jsonb),
  ('johnston', date '2027-01-18', date '2027-01-18', 'null'::jsonb),
  ('swem', date '2026-12-06', date '2026-12-06', '["08:00","02:00"]'::jsonb),
  ('swem', date '2026-12-07', date '2026-12-10', '["07:30","02:00"]'::jsonb),
  ('swem', date '2026-12-11', date '2026-12-11', '["07:30","00:00"]'::jsonb),
  ('swem', date '2026-12-12', date '2026-12-12', '["08:00","00:00"]'::jsonb),
  ('swem', date '2026-12-13', date '2026-12-13', '["08:00","02:00"]'::jsonb),
  ('swem', date '2026-12-14', date '2026-12-14', '["07:30","02:00"]'::jsonb),
  ('swem', date '2026-12-15', date '2026-12-15', '["07:30","21:00"]'::jsonb),
  ('swem', date '2026-12-16', date '2026-12-18', '["08:00","17:00"]'::jsonb),
  ('swem', date '2026-12-19', date '2027-01-03', 'null'::jsonb),
  ('swem', date '2027-01-04', date '2027-01-08', '["08:00","17:00"]'::jsonb),
  ('swem', date '2027-01-09', date '2027-01-10', 'null'::jsonb),
  ('swem', date '2027-01-11', date '2027-01-15', '["08:00","17:00"]'::jsonb),
  ('swem', date '2027-01-16', date '2027-01-18', 'null'::jsonb),
  ('swem', date '2027-01-19', date '2027-01-22', '["08:00","17:00"]'::jsonb),
  ('swem', date '2027-01-23', date '2027-01-24', '["10:00","17:00"]'::jsonb),
  ('wolf', date '2026-12-18', date '2026-12-18', '["07:30","18:00"]'::jsonb),
  ('wolf', date '2026-12-19', date '2026-12-19', '["09:00","18:00"]'::jsonb),
  ('wolf', date '2026-12-20', date '2027-01-03', 'null'::jsonb),
  ('wolf', date '2027-01-04', date '2027-01-08', '["08:00","17:00"]'::jsonb),
  ('wolf', date '2027-01-09', date '2027-01-09', '["10:00","14:00"]'::jsonb),
  ('wolf', date '2027-01-10', date '2027-01-10', '["13:00","17:00"]'::jsonb),
  ('wolf', date '2027-01-11', date '2027-01-17', '"unknown"'::jsonb),
  ('sadler', date '2026-12-17', date '2027-01-21', '"unknown"'::jsonb),
  ('gtlibrary', date '2026-12-19', date '2026-12-19', '["00:00","18:00"]'::jsonb),
  ('gtlibrary', date '2026-12-20', date '2026-12-20', 'null'::jsonb),
  ('gtlibrary', date '2026-12-21', date '2026-12-22', '["07:30","18:00"]'::jsonb),
  ('gtlibrary', date '2026-12-23', date '2027-01-03', 'null'::jsonb),
  ('gtlibrary', date '2027-01-04', date '2027-01-08', '["07:30","18:00"]'::jsonb),
  ('gtlibrary', date '2027-01-09', date '2027-01-09', 'null'::jsonb),
  ('gtlibrary', date '2027-01-10', date '2027-01-10', '["08:00","00:00"]'::jsonb),
  ('terrace', date '2026-12-19', date '2026-12-19', '["07:00","18:00"]'::jsonb),
  ('terrace', date '2026-12-20', date '2026-12-20', 'null'::jsonb),
  ('terrace', date '2026-12-21', date '2026-12-22', '["07:30","18:00"]'::jsonb),
  ('terrace', date '2026-12-23', date '2027-01-03', 'null'::jsonb),
  ('terrace', date '2027-01-04', date '2027-01-08', '["07:30","18:00"]'::jsonb),
  ('terrace', date '2027-01-09', date '2027-01-09', 'null'::jsonb),
  ('terrace', date '2027-01-10', date '2027-01-10', '["08:00","21:00"]'::jsonb),
  ('clough', date '2026-12-19', date '2027-01-10', '"unknown"'::jsonb),
  ('gtfood', date '2026-12-19', date '2026-12-24', '"unknown"'::jsonb),
  ('gtfood', date '2026-12-25', date '2027-01-01', 'null'::jsonb),
  ('gtfood', date '2027-01-02', date '2027-01-10', '"unknown"'::jsonb)
)
insert into public.spot_hours_exceptions (spot_id, day, hours)
select s.id, c.starts + d.offset_days, c.hours
from calendar c join venues v using (schedule)
join public.spots s on s.school_id = v.school_id and s.name = any(v.names) and s.is_public
cross join lateral generate_series(0, c.ends - c.starts) as d(offset_days)
on conflict (spot_id, day) do update set hours = excluded.hours;

-- The Tech Square cafe is in the new towers at 55 Fifth Street. The old image depicts the
-- College of Business on the other side of the street. Source and license: /campuses/gatech/credits.txt
-- https://dining.gatech.edu/location/kaldis-coffee-tech-square
-- https://www.scheller.gatech.edu/about-scheller/visit-campus.html
-- Georgia Tech identifies the cafe in the towers' shared lobby: https://facilities.gatech.edu/projects/george-tower-scheller-tower
update public.spots set building = 'George Tower | Scheller Tower', image_url = '/campuses/gatech/tech-square-towers.jpg',
  image_credit = 'George and Scheller towers in 2025. Jack145945, CC BY-SA 4.0, via Wikimedia Commons'
where school_id = 'gatech' and is_public and name = 'Kaldi''s Coffee at Tech Square';

-- The licensed Student Center image predates its 2022 renovation.
-- https://commons.wikimedia.org/wiki/File:Georgia_Tech_Student_Center_and_Campanile.jpg
-- https://news.gatech.edu/features/2022/10/john-lewis-student-center
update public.spots set image_credit = 'Student Center and Campanile in 2007, before renovation. Disavian, CC BY-SA 3.0, via Wikimedia Commons'
where school_id = 'gatech' and is_public and name in ('John Lewis Student Center', 'Dancing Goats Coffee Bar')
  and image_url = 'gt-student-center.jpg';
