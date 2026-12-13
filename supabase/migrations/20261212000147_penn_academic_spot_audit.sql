-- Room amenities, maps, and access for 18 Penn academic locations, checked December 2026.
-- Pins identify the university's mapped building. Interior rooms retain their building pin.
-- Sources are given next to each location. A general building socket or campus-wide
-- wireless service alone does not establish a student-accessible outlet or coverage in a room.
with venues(name, address, latitude, longitude, features, about, hours_url) as (values
  -- https://operations.wharton.upenn.edu/academic-research-building/
  -- https://facilities.upenn.edu/maps/locations/academic-research-building
  -- https://alumni.wharton.upenn.edu/campus/academic-research-building/
  -- https://support.wharton.upenn.edu/help/203173957-airpennnet-wireless-setup
  ('Academic Research Building', '265 S. 37th Street', 39.951356, -75.196744,
   array['wifi', 'open_seating', 'group_rooms']::text[],
   'The first-floor student lounge has seating beside a living wall. Group study rooms are also available in the building.',
   'https://operations.wharton.upenn.edu/academic-research-building/'),
  -- https://facilities.upenn.edu/maps/locations/amygutmannhall
  -- https://penntoday.upenn.edu/news/dedication-penn-amy-gutmann-hall-celebrated
  -- https://facilities.upenn.edu/sites/default/files/pdfs/10-2025_PennAllGenderRestroomMap.pdf
  ('Amy Gutmann Hall', '3333 Chestnut Street', 39.954478, -75.191193,
   array['open_seating', 'quiet']::text[],
   'The ground floor of Penn Engineering’s data science building has a student commons and a quiet reading room. Bring your PennCard.',
   'https://facilities.upenn.edu/maps/locations/amygutmannhall'),
  -- https://www.library.upenn.edu/holman/hours
  -- https://facilities.upenn.edu/maps/locations/biotech-commons
  -- https://www.library.upenn.edu/holman/biomeditations/welcomehbc
  -- https://www.library.upenn.edu/holman
  -- https://www.library.upenn.edu/holman/access-and-visitor-information
  -- https://www.library.upenn.edu/spaces/access-and-visitor-information
  ('Biotech Commons', '3610 Hamilton Walk', 39.94961, -75.196009,
   array['wifi', 'open_seating', 'group_rooms', 'quiet']::text[],
   'Use the Hamilton Walk entrance at Johnson Pavilion and bring your PennCard. Use a first-floor study alcove, reserve a group room, or work quietly in the lower-level carrels.',
   'https://www.library.upenn.edu/holman/hours'),
  -- https://www.library.upenn.edu/finearts/hours
  -- https://facilities.upenn.edu/maps/locations/fisher-fine-arts-library-anne-and-jerome
  -- https://www.library.upenn.edu/spaces/fisher-reading
  -- https://www.library.upenn.edu/page/service-alerts
  -- https://www.library.upenn.edu/spaces/access-and-visitor-information
  ('Fisher Fine Arts Library', '220 S. 34th Street', 39.951698, -75.192703,
   array['wifi', 'open_seating', 'quiet']::text[],
   'The first-floor reading room has shared tables and lounge seating for quiet study. Bring your PennCard during reading days and finals.',
   'https://www.library.upenn.edu/finearts/hours'),
  -- https://operations.wharton.upenn.edu/huntsman-hall/
  -- https://facilities.upenn.edu/maps/locations/huntsman-hall-jon-m
  -- https://technology.wharton.upenn.edu/facilities/group-study-rooms/
  -- https://weingartencenter.universitylife.upenn.edu/study-spots-the-wharton-school/
  -- https://support.wharton.upenn.edu/help/203173957-airpennnet-wireless-setup
  ('Huntsman Hall', '3730 Walnut Street', 39.952999, -75.198196,
   array['wifi', 'open_seating', 'group_rooms']::text[],
   'Study in the student lounges or meet in a group study room on the first four floors. During reading days and finals, the building stays open overnight.',
   'https://operations.wharton.upenn.edu/huntsman-hall/'),
  -- https://facilities.upenn.edu/sites/default/files/pennaccess/PA0293-Levine.pdf
  -- https://facilities.upenn.edu/maps/locations/levine-hall-melvin-and-claire-weiss-tech-house
  -- https://facilities.upenn.edu/sites/default/files/pennaccess/PA0570-Towne.pdf
  -- https://magazine.seas.upenn.edu/wp-content/uploads/2022/12/Penn-Engineering-Magazine-Fall-2016.pdf
  ('Levine Hall', '3330 Walnut St', 39.952259, -75.191121,
   array['open_seating']::text[],
   'Meet at the tables in Levine Hall’s lobby. You can enter the Engineering complex from Walnut Street or Chancellor Walk with PennCard access.',
   'https://facilities.upenn.edu/sites/default/files/pennaccess/PA0293-Levine.pdf'),
  -- https://computing.sas.upenn.edu/pcpse-study-rooms
  -- https://facilities.upenn.edu/maps/locations/perelman-center-political-science-and-economics
  -- https://computing.sas.upenn.edu/faculty_staff/pcpse/forum
  -- https://weingartencenter.universitylife.upenn.edu/study-spots-perelman-center-for-political-science-and-economics-pcpse/
  ('Perelman Center', '133 South 36th Street', 39.953368, -75.194596,
   array['open_seating', 'group_rooms']::text[],
   'Bring your PennCard to the Perelman Center for Political Science and Economics. Student lounges flank the lobby escalators, and groups can reserve study rooms.',
   'https://computing.sas.upenn.edu/pcpse-study-rooms'),
  -- https://facilities.upenn.edu/sites/default/files/pennaccess/PA0246-Nano.pdf
  -- https://facilities.upenn.edu/maps/locations/singh-center-nanotechnology-krishna-p
  -- https://www.weissmanfredi.com/projects/443-krishna-p-singh-center-for-nanotechnology
  ('Singh Center for Nanotechnology', '3205 Walnut Street', 39.952801, -75.188797,
   array['open_seating']::text[],
   'Enter from Walnut Street for the public galleria and seating along the stairs. The hours shown are for visitors without research access.',
   'https://facilities.upenn.edu/sites/default/files/pennaccess/PA0246-Nano.pdf'),
  -- https://operations.wharton.upenn.edu/steinberg-hall-dietrich-hall/
  -- https://facilities.upenn.edu/maps/locations/steinberg-hall-dietrich-hall
  -- https://support.wharton.upenn.edu/help/211673223-using-wharton-public-computers
  -- https://dining.business-services.upenn.edu/locations-hours-menus/locations/joes-cafe
  -- https://support.wharton.upenn.edu/help/203173957-airpennnet-wireless-setup
  ('Steinberg-Dietrich Hall', '3620 Locust Walk', 39.9519, -75.196098,
   array['wifi', 'open_seating']::text[],
   'Wharton has shared computer workstations here. Joe’s Café has ground-floor seating by the windows and keeps its own hours.',
   'https://operations.wharton.upenn.edu/steinberg-hall-dietrich-hall/'),
  -- https://venturelab.upenn.edu/building-policies
  -- https://facilities.upenn.edu/maps/locations/tangen-hall
  -- https://venturelab.upenn.edu/tangen-hall
  ('Tangen Hall', '115 S. 40th Street', 39.955066, -75.202051,
   array['wifi', 'open_seating', 'group_rooms']::text[],
   'Swipe in with your PennCard during weekday business hours. Venture Lab members can reserve team rooms and have extended access.',
   'https://venturelab.upenn.edu/building-policies'),
  -- https://spaceandevents.universitylife.upenn.edu/arch-hours-of-operation/
  -- https://facilities.upenn.edu/maps/locations/arch
  -- https://weingartencenter.universitylife.upenn.edu/study-spots-the-arch/
  -- https://tech.universitylife.upenn.edu/wireless-and-mobile-devices/
  ('The ARCH', '3601 Locust Walk', 39.952301, -75.195198,
   array['wifi', 'open_seating']::text[],
   'The Arts, Research, and Culture House has student lounges. AirPennNet covers the first floor and Memorial Hall. Weekend access is for reservations.',
   'https://spaceandevents.universitylife.upenn.edu/arch-hours-of-operation/'),
  -- https://facilities.upenn.edu/sites/default/files/pennaccess/PA0570-Towne.pdf
  -- https://facilities.upenn.edu/maps/locations/towne-building
  -- https://magazine.seas.upenn.edu/wp-content/uploads/2022/12/Penn-Engineering-Magazine-Spring-2017.pdf
  ('Towne Building', '220 S. 33rd Street', 39.951698, -75.191002,
   array['open_seating']::text[],
   'Use the benches between classes in the Towne Building. PennCard access applies in the Engineering complex. Visitors can check in at the west Towne entrance during the day.',
   'https://facilities.upenn.edu/sites/default/files/pennaccess/PA0570-Towne.pdf'),
  -- https://www.library.upenn.edu/vanpelt/hours
  -- https://facilities.upenn.edu/maps/locations/van-pelt-dietrich-library-center
  -- https://www.library.upenn.edu/floor-plans/van-pelt/second-floor
  -- https://www.library.upenn.edu/spaces/ford-alcove
  -- https://www.library.upenn.edu/spaces/access-and-visitor-information
  ('Van Pelt 2nd floor', '3420 Walnut Street', 39.952599, -75.193901,
   array['wifi', 'open_seating', 'group_rooms', 'quiet']::text[],
   'The Ford Alcove offers quiet study on the second floor. This floor also has student lounges, group study rooms, and public computers.',
   'https://www.library.upenn.edu/vanpelt/hours'),
  -- https://www.library.upenn.edu/vanpelt/hours
  -- https://facilities.upenn.edu/maps/locations/van-pelt-dietrich-library-center
  -- https://www.library.upenn.edu/floor-plans/van-pelt/fourth-floor
  -- https://www.library.upenn.edu/spaces/marian-anderson-music-study
  -- https://www.library.upenn.edu/spaces/access-and-visitor-information
  ('Van Pelt 4th Floor', '3420 Walnut Street', 39.952599, -75.193901,
   array['wifi', 'open_seating', 'group_rooms', 'quiet']::text[],
   'Use the tables in the Marian Anderson Music Study Center for quiet work. For group work, reserve one of the fourth-floor study rooms.',
   'https://www.library.upenn.edu/vanpelt/hours'),
  -- https://www.library.upenn.edu/vanpelt/hours
  -- https://facilities.upenn.edu/maps/locations/van-pelt-dietrich-library-center
  -- https://www.library.upenn.edu/floor-plans/van-pelt/sixth-floor
  -- https://www.library.upenn.edu/spaces/snyder-granader-study-alcove
  -- https://www.library.upenn.edu/spaces/access-and-visitor-information
  ('Van Pelt 6th Floor', '3420 Walnut Street', 39.952599, -75.193901,
   array['wifi', 'open_seating']::text[],
   'The Snyder-Granader Study Alcove has open seating on the sixth floor. The Kislak special collections reading room has separate access and hours.',
   'https://www.library.upenn.edu/vanpelt/hours'),
  -- https://www.library.upenn.edu/vanpelt/access-and-visitor-information
  -- https://facilities.upenn.edu/maps/locations/van-pelt-dietrich-library-center
  -- https://www.library.upenn.edu/floor-plans/van-pelt/ground-floor
  -- https://www.library.upenn.edu/spaces/rosengarten-quiet-study-area
  -- https://www.library.upenn.edu/spaces/access-and-visitor-information
  ('Van Pelt Basement', '3420 Walnut Street', 39.952599, -75.193901,
   array['wifi', 'outlets', 'open_seating', 'group_rooms', 'quiet']::text[],
   'Goldstein has group rooms and quiet desks with outlets on the ground floor. After 11 p.m., only current Penn students, faculty and staff may study here. Use the ground-floor entrance when the main doors close.',
   'https://www.library.upenn.edu/vanpelt/access-and-visitor-information'),
  -- https://www.library.upenn.edu/vanpelt/hours
  -- https://facilities.upenn.edu/maps/locations/van-pelt-dietrich-library-center
  -- https://www.library.upenn.edu/spaces/moelis-family-grand-reading
  -- https://almanac.upenn.edu/articles/moelis-family-grand-reading-room
  -- https://mdaiaawards.secure-platform.com/a/gallery/rounds/29/details/22113
  -- https://www.library.upenn.edu/spaces/access-and-visitor-information
  ('Van Pelt Moelis Reading Room', '3420 Walnut Street', 39.952599, -75.193901,
   array['wifi', 'outlets', 'open_seating', 'quiet']::text[],
   'The Moelis Family Grand Reading Room is at the east end of the first floor. Its communal tables have power for quiet individual study.',
   'https://www.library.upenn.edu/vanpelt/hours'),
  -- https://events.engineering.upenn.edu/venue/wu-and-chen-auditorium-room-101-levine-hall/
  -- https://facilities.upenn.edu/maps/locations/levine-hall-melvin-and-claire-weiss-tech-house
  -- https://esac.squarespace.com/s/ESAC-Student_Organization_Manual.pdf
  ('Wu & Chen Auditorium', '3330 Walnut St', 39.952259, -75.191121,
   array[]::text[],
   'Room 101 in Levine Hall hosts classes, talks, and other scheduled events. Check the event listing for access.',
   'https://events.engineering.upenn.edu/venue/wu-and-chen-auditorium-room-101-levine-hall/')
)
update public.spots s
   set address = v.address, latitude = v.latitude, longitude = v.longitude,
       features = v.features, about = v.about, hours_url = v.hours_url
  from venues v
 where s.school_id = 'penn' and s.is_public and s.name = v.name;

-- No general drop-in hours are published for these Engineering building spaces.
-- In particular, scheduled classes or events do not establish an auditorium's opening hours.
update public.spots
   set hours_known = false, opens_at = null, closes_at = null, weekly_hours = null
 where school_id = 'penn' and is_public and name in
   ('Amy Gutmann Hall','Levine Hall','Towne Building','Wu & Chen Auditorium');

with regular(name, opens_at, closes_at, weekly_hours) as (values
  ('Singh Center for Nanotechnology', '07:00'::time, '21:00'::time, '{"fri":["07:00","19:00"],"sat":null,"sun":null}'::jsonb),
  ('The ARCH', '08:00'::time, '16:00'::time, '{"fri":["08:00","17:00"],"sat":null,"sun":null}'::jsonb)
)
update public.spots s set hours_known = true, opens_at = r.opens_at, closes_at = r.closes_at, weekly_hours = r.weekly_hours
  from regular r where s.school_id = 'penn' and s.is_public and s.name = r.name;

-- Wharton publishes separate fall/spring and summer schedules. Huntsman opens all day
-- throughout the reading and examination periods. The winter intersession has no published
-- building timetable. Specific holiday closures take precedence over season or intersession.
-- https://operations.wharton.upenn.edu/huntsman-hall/
-- https://operations.wharton.upenn.edu/academic-research-building/
-- https://operations.wharton.upenn.edu/steinberg-hall-dietrich-hall/
-- https://almanac.upenn.edu/penn-academic-calendar
-- https://almanac.upenn.edu/articles/recognized-university-holidays-for-fiscal-year-2027
-- https://venturelab.upenn.edu/building-policies
-- https://facilities.upenn.edu/sites/default/files/pennaccess/PA0246-Nano.pdf
with venues as (
  select id, name from public.spots where school_id = 'penn' and is_public and name in
  ('Huntsman Hall','Academic Research Building','Steinberg-Dietrich Hall','Tangen Hall','Singh Center for Nanotechnology')
), dates as (
  select date '2026-12-08' + d as day from generate_series(0, date '2027-08-13' - date '2026-12-08') d
), special as (
  select v.id, d.day, case
    when d.day in (date '2026-12-25', date '2027-01-01', date '2027-01-18',
                   date '2027-05-31', date '2027-06-18', date '2027-07-05')
      then case when v.name = 'Huntsman Hall' then '"unknown"'::jsonb else 'null'::jsonb end
    when d.day between date '2026-12-28' and date '2026-12-31'
      then '"unknown"'::jsonb
    when v.name in ('Huntsman Hall','Academic Research Building','Steinberg-Dietrich Hall') then case
      when v.name = 'Huntsman Hall' and
           (d.day between date '2026-12-08' and date '2026-12-17' or
            d.day between date '2027-05-05' and date '2027-05-17') then '["00:00","00:00"]'::jsonb
      when d.day between date '2026-12-18' and date '2027-01-19' then '"unknown"'::jsonb
      when d.day between date '2027-06-01' and date '2027-08-13' then case
        when v.name = 'Huntsman Hall' then '["07:00","22:00"]'::jsonb
        when extract(isodow from d.day) <= 5 then '["07:00","19:00"]'::jsonb
      end
    end
  end as hours
  from dates d cross join venues v
)
insert into public.spot_hours_exceptions (spot_id, day, hours)
select id, day, hours from special where hours is not null
on conflict (spot_id, day) do update set hours = excluded.hours;
