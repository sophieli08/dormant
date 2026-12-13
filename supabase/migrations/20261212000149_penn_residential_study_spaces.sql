-- Penn residential study spaces, checked December 12, 2026. These records are
-- shared campus destinations. Personal dorms and privately created spots are separate.
-- All College Houses have AirPennNet: https://residential-services.business-services.upenn.edu/internet-cable
-- Residential access: https://residential-services.business-services.upenn.edu/building-access
with catalog(name, about, features, hours_url) as (values
  -- Each Quad house has a resident kitchen and lounge available around the clock.
  -- https://penntoday.upenn.edu/news/after-multiphase-renovation-project-historic-quad-made-whole-again
  -- https://collegehouses.upenn.edu/fisher-hassenfeld/living-with-us/policies
  ('Fisher Hassenfeld College House',
   'Near the Quad gate at 37th and Spruce, Fisher Hassenfeld residents can use the shared kitchen and lounge around the clock during the term. For quiet study, head to the third-floor Craig Library. Several other lounges can be reserved for group study.',
   array['wifi','open_seating','group_rooms','quiet'],
   'https://collegehouses.upenn.edu/fisher-hassenfeld/living-with-us/policies'),
  -- https://collegehouses.upenn.edu/riepe/rooms/provost-tower-library
  -- https://collegehouses.upenn.edu/riepe/rooms/thomas-penn-111
  -- https://collegehouses.upenn.edu/riepe/living-with-us/policies
  ('Riepe College House',
   'At the east end of the Quad, Riepe residents can use the shared kitchen and lounge around the clock during the term. The Provost Tower Library has charging stations, and Thomas Penn 111 seats five around a whiteboard.',
   array['wifi','outlets','open_seating','group_rooms'],
   'https://penntoday.upenn.edu/news/after-multiphase-renovation-project-historic-quad-made-whole-again'),
  -- https://collegehouses.upenn.edu/ware/spaces-at-ware
  -- https://collegehouses.upenn.edu/ware/rooms/study-room-bodine-312
  -- https://collegehouses.upenn.edu/ware/living-with-us/policies
  ('Ware College House',
   'In the middle of the Quad, Ware residents can use the shared kitchen and lounge around the clock during the term. Bodine 312 has outlets for group study. Ware gives groups priority for room reservations.',
   array['wifi','outlets','open_seating','group_rooms'],
   'https://penntoday.upenn.edu/news/after-multiphase-renovation-project-historic-quad-made-whole-again'),
  -- The exterior photo and original name identify the tower. Direct students to
  -- the documented study destination inside rather than assigning the whole tower hours.
  -- https://collegehouses.upenn.edu/ware/rooms/memorial-tower-lounge-memorial-tower-500
  ('Memorial Tower',
   'Enter through the Quad and head to room 500 for the Memorial Tower Lounge. The room has sofas and power outlets. Ware handles reservations, and residential entry rules apply.',
   array['wifi','outlets','open_seating'],
   'https://collegehouses.upenn.edu/ware/living-with-us/policies'),

  -- Rooftop event booking windows are not daily walk-in opening hours.
  -- https://collegehouses.upenn.edu/harnwell/rooms/rooftop-lounge
  ('Harnwell Rooftop',
   'Take the elevator to the 25th floor for tables, sofas and views of West Philadelphia. College House residents have building access. Harnwell residents can request the lounge for up to two hours between 7 am and 11 pm.',
   array['wifi','outlets','open_seating'],
   'https://collegehouses.upenn.edu/harnwell/living-with-us/policies'),
  -- https://collegehouses.upenn.edu/harrison/rooms/heyer-sky-lounge
  ('Harrison Rooftop',
   'Take the elevator to RL for the Heyer Sky Lounge. It has sofas, outlets and skyline views. Harrison uses it for quiet study in the evenings and during exams. House staff coordinate events here.',
   array['wifi','outlets','open_seating','quiet'],
   'https://collegehouses.upenn.edu/harrison/house-policies'),
  -- https://collegehouses.upenn.edu/rodin/living-with-us/policies
  ('Rodin Rooftop',
   'Rodin’s top-floor lounge has couches, study tables and floor-to-ceiling windows. It serves as a quiet study space between house events. Rodin residents can request Friday or Saturday night events with House Office approval.',
   array['wifi','outlets','open_seating','quiet'],
   'https://collegehouses.upenn.edu/rodin/rooms/rooftop-lounge'),

  -- https://collegehouses.upenn.edu/hill/rooms/atrium
  -- https://facilities.upenn.edu/maps/locations/hill-college-house
  -- Public spot photos and the original 39 and 52 seeds document seating and the
  -- social and quieter lounge uses. Penn distinguishes the Study Lounge from
  -- reservable Club Lounge A303; those reservation rules do not describe these rooms.
  -- https://penntoday.upenn.edu/spotlights/designed-promote-socialization-among-students-hill-house-gets-stunning-refresh
  -- https://collegehouses.upenn.edu/hill/spaces-at-hill
  -- https://thepennpost.com/2026/05/21/kyle-cortes-freshman-advice-column-dorm-reviews-and-advice/
  ('Hill Atrium',
   'The bright gathering space just inside Hill overlooks the dining hall. It can get lively during the day. During the term, visiting PennCard holders can enter from 6 am to 2 am. Hill residents have round-the-clock entry.',
   array['wifi','open_seating'],
   'https://collegehouses.upenn.edu/hill/living-with-us/policies'),
  ('Hill Basement',
   'The lower level of Hill College House is below the entrance atrium. Hill Dining Hall has its own listing and meal schedule. For directions to a study space on this level, ask at the entrance Information Center.',
   array['wifi'],
   'https://collegehouses.upenn.edu/hill/living-with-us/policies'),
  ('Hill Closed Lounge',
   'An enclosed residents’ lounge with window seating overlooking Hill’s atrium. The door makes it a quieter choice than the open floor lounge.',
   array['wifi','open_seating','quiet'],
   'https://collegehouses.upenn.edu/hill/living-with-us/policies'),
  ('Hill Open Lounge',
   'A shared floor lounge for Hill residents, with a long table and a cluster of lounge chairs. The open layout suits conversation and studying with neighbors.',
   array['wifi','open_seating'],
   'https://collegehouses.upenn.edu/hill/living-with-us/policies'),
  ('Hill Study Lounge',
   'A residents’ study area overlooking the atrium, with long tables, upholstered chairs and nearby group study rooms. Use the main seating area for individual work.',
   array['wifi','open_seating','group_rooms','quiet'],
   'https://collegehouses.upenn.edu/hill/living-with-us/policies'),

  -- Whole-house listing: the dated 24-hour schedule below is specifically for
  -- the academic-year computer lab, not for the cafe, roof or every house room.
  -- https://residential-services.business-services.upenn.edu/house/kings-court-english-house
  -- https://collegehouses.upenn.edu/kings-court-english/rooms/blue-lounge
  ('Kings Court English College House',
   'Enter on Sansom Street for this pair of connected residences. The house has a quiet library, and residents can use the computer lab one floor above ground around the clock during the academic year. The hours shown are for that lab.',
   array['wifi','outlets','open_seating','quiet'],
   'https://collegehouses.upenn.edu/kings-court-english/rooms/computer-lab'),
  -- The original photo shows the building exterior and does not identify a
  -- particular interior. Offer the Blue Lounge as a documented option.
  ('Kings Court English House Study Lounge',
   'For shared study space in Kings Court English, the Blue Lounge has sofas and power outlets. Residents also use it for meetings and events. The house library is a quieter option.',
   array['wifi','outlets','open_seating'],
   'https://collegehouses.upenn.edu/kings-court-english/rooms/blue-lounge')
)
update public.spots s
   set about = c.about, features = c.features, hours_url = c.hours_url,
       hours_known = false, opens_at = null, closes_at = null, weekly_hours = null
  from catalog c
 where s.school_id = 'penn' and s.is_public and s.name = c.name;

-- The catalog's Hill Basement and Hill Closed Lounge share a picture looking
-- down onto the atrium. Identify what it depicts while preserving the asset.
update public.spots
   set image_credit = 'Hill College House lounge overlooking the atrium'
 where school_id = 'penn' and is_public and name = 'Hill Basement'
   and image_url = 'hillclosedlounge.jpg' and image_credit is null;

-- Hours shown for Hill Atrium are for visiting PennCard holders. For the Quad
-- and KCECH they are resident hours of the shared lounge/lab named above.
-- Bound these schedules to the verified housing terms, through spring finals.
-- Other rooms have no published walk-in clock times. They are closed on full
-- days when the parent building is locked. Keep partial days unknown for them.
-- Harnwell, Harrison and Rodin have winter housing for registered residents,
-- but Penn does not publish promises about the venues inside.
-- https://residential-services.business-services.upenn.edu/semester-breaks
-- https://almanac.upenn.edu/penn-academic-calendar
with locations(name, term_hours) as (values
  ('Fisher Hassenfeld College House','["00:00","00:00"]'::jsonb),
  ('Riepe College House','["00:00","00:00"]'::jsonb),
  ('Ware College House','["00:00","00:00"]'::jsonb),
  ('Kings Court English College House','["00:00","00:00"]'::jsonb),
  ('Hill Atrium','["06:00","02:00"]'::jsonb),
  ('Memorial Tower',null::jsonb),
  ('Hill Basement',null::jsonb),
  ('Hill Closed Lounge',null::jsonb),
  ('Hill Open Lounge',null::jsonb),
  ('Hill Study Lounge',null::jsonb),
  ('Kings Court English House Study Lounge',null::jsonb)
), days as (
  select date '2026-12-07' + offset_days as day
    from generate_series(0, date '2027-05-17' - date '2026-12-07') as g(offset_days)
), hours as (
  select l.name, d.day,
         case
           when d.day between date '2026-12-19' and date '2027-01-15' then 'null'::jsonb
           when l.term_hours is null then null
           when d.day = date '2026-12-18' then jsonb_build_array(l.term_hours ->> 0, '12:00'::text)
           when d.day = date '2027-01-16' then jsonb_build_array('09:00'::text, l.term_hours ->> 1)
           else l.term_hours
         end as hours
    from locations l cross join days d
)
insert into public.spot_hours_exceptions (spot_id, day, hours)
select s.id, h.day, h.hours from hours h join public.spots s
  on s.school_id = 'penn' and s.is_public and s.name = h.name
 where h.hours is not null
on conflict (spot_id, day) do update set hours = excluded.hours;
