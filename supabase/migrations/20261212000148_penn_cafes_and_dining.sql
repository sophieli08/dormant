-- Penn cafés and dining, operator schedules checked 2026-12-12.
-- Accenture, Hill, Joe's, McClelland and 1920 Starbucks: Penn Dining publishes
-- academic-year service ranges and separate winter schedules on one page.
-- https://dining.business-services.upenn.edu/locations-hours-menus/locations
-- Café seating and meal descriptions: the five individual Penn Dining pages below.
-- Hill entry: https://collegehouses.upenn.edu/hill/living-with-us/policies
-- AirPennNet covers academic buildings and residence halls: https://isc.upenn.edu/using-wireless-penn
-- Towne lobby study tables: https://static1.squarespace.com/static/58a0d4d93a0411d59c6a8fb3/t/58e1b2e8db29d6c9b32419e2/1491186408798/study-spaces-pamphlet.pdf
--
-- Independent shops and the Walnut Starbucks: each row links the branch operator.
-- Seating was also checked against the existing venue photos. Additional sources:
-- Caphe, Wi-Fi and power: https://www.phillymag.com/restaurants/wfh-coffee-shops-wifi/
-- KYN, owner interview: https://www.inquirer.com/food/kyn-korean-concept-cafe-matcha-einspanner-mugwort-20261102.html
-- Madis Lancaster Avenue, Wi-Fi: https://www.cafeography.com/united-states/philadelphia/wifi
-- MOTW official branch listing and Philadelphia franchise interview:
-- https://motw.coffee/location/ and https://whatnow.com/philadelphia/restaurants/motw-coffee-pastries-brings-community-focus-to-philadelphia/
-- MOTW guest Wi-Fi and seating with outlets: https://restaurantguru.com/MOTW-Coffee-and-Pastries-Philadelphia
-- Starbucks' locator returns store 14716 with café seating and Wi-Fi. Shop Penn's
-- older directory and its pandemic-era reopening list disagree with its present schedule.
-- The Mark operator's study guidance confirms resident-only rooms and lounge Wi-Fi:
-- https://www.themarkphiladelphia.com/study-spots-and-coffee-shops-near-the-mark-philadelphia-and-upenn/
-- https://www.themarkphiladelphia.com/frequently-asked-questions-living-at-the-mark-philadelphia/
-- It publishes hours for the office and 24/7 fitness access, but no lounge timetable.

with venues(name, about, features, opens, closes, weekly, hours_known, hours_url) as (
  values
    ('Accenture Café',
      'Coffee and lunch at the counter in the Towne Building lobby, with round tables for working between classes. The hours shown are for counter service.',
      '{wifi,open_seating}'::text[], '08:00'::time, '17:00'::time,
      '{"fri":["08:00","13:30"],"sat":null,"sun":null}'::jsonb, true, 'https://dining.business-services.upenn.edu/locations-hours-menus/locations/accenture-cafe'),
    ('Blank Street',
      'The University City branch on Walnut Street serves espresso and matcha. There are seats beside the counter.',
      '{open_seating}'::text[], '06:30'::time, '20:00'::time,
      null::jsonb, true, 'https://www.blankstreet.com/en-US/locations/philadelphia/221-university-city'),
    ('Caphe Roasters',
      'A Vietnamese coffee roastery and café in Kensington, with tables by the windows. The kitchen closes at 3:20 p.m., ahead of the coffee counter.',
      '{wifi,outlets,open_seating}'::text[], '08:00'::time, '16:00'::time,
      '{"tue":null}'::jsonb, true, 'https://capheroasters.com/pages/visit-us'),
    ('Hill Dining Hall',
      'An all-you-care-to-eat dining hall inside Hill College House. Bring your PennCard for building entry. The hours shown are the separate meal periods.',
      '{wifi,open_seating}'::text[], null::time, null::time,
      '{"mon":[["07:00","10:30"],["11:00","14:00"],["17:00","21:30"]],"tue":[["07:00","10:30"],["11:00","14:00"],["17:00","21:30"]],"wed":[["07:00","10:30"],["11:00","14:00"],["17:00","21:30"]],"thu":[["07:00","10:30"],["11:00","14:00"],["17:00","21:30"]],"fri":[["07:30","10:30"],["11:00","14:00"],["17:00","20:00"]],"sat":[["10:00","15:00"],["17:00","20:00"]],"sun":[["10:00","15:00"],["17:00","21:30"]]}'::jsonb, true, 'https://dining.business-services.upenn.edu/locations-hours-menus/locations/hill-house'),
    ('Joe''s Café',
      'A coffee and lunch counter in Steinberg-Dietrich Hall. Tables along the tall windows face Woodland Walk. The hours shown are for counter service.',
      '{wifi,open_seating}'::text[], '08:00'::time, '17:00'::time,
      '{"fri":["08:00","13:30"],"sat":null,"sun":null}'::jsonb, true, 'https://dining.business-services.upenn.edu/locations-hours-menus/locations/joes-cafe'),
    ('Kiwi',
      'A self-serve frozen yogurt shop on Chestnut Street with a toppings bar and seats for customers.',
      '{open_seating}'::text[], '12:00'::time, '23:00'::time,
      null::jsonb, true, 'https://kiwifrozenyogurt.com/location/university-city/'),
    ('KYN Matcha',
      'A Korean-inspired café in Rittenhouse serving hand-whisked matcha and cream-topped coffee. Small tables line one wall.',
      '{open_seating}'::text[], '08:30'::time, '18:30'::time,
      null::jsonb, true, 'https://www.instagram.com/kyn_concept/'),
    ('Madis Coffee Roasters',
      'The Lancaster Avenue café near Drexel serves locally roasted coffee. There are tables for laptop work and longer visits.',
      '{wifi,open_seating}'::text[], '07:00'::time, '18:00'::time,
      null::jsonb, true, 'https://madiscoffee.com/pages/university-city-cafe'),
    ('McClelland Café',
      'A counter inside Ware College House in the Quad serving sushi and rice bowls. Tables face the lawn through arched windows. The hours shown are for food service.',
      '{wifi,open_seating}'::text[], '11:00'::time, '20:00'::time,
      '{"fri":["11:00","19:00"],"sat":["11:00","17:00"],"sun":["11:00","17:00"]}'::jsonb, true, 'https://dining.business-services.upenn.edu/locations-hours-menus/locations/mcclelland-cafe'),
    ('MOTW Coffee and Pastries',
      'A Market Street café with window tables, espresso drinks, Yemeni chai, and pastries. It stays open until midnight on Fridays and Saturdays.',
      '{wifi,outlets,open_seating}'::text[], '06:30'::time, '22:00'::time,
      '{"fri":["06:30","00:00"],"sat":["07:30","00:00"],"sun":["07:30","22:00"]}'::jsonb, true, 'https://linktr.ee/motwphilly'),
    ('Starbucks @ 1920 Commons',
      'The Starbucks downstairs in 1920 Commons has study tables, fireplace seating, and an outdoor patio. The hours shown are for the coffee counter.',
      '{wifi,open_seating}'::text[], '08:00'::time, '23:00'::time,
      '{"fri":["08:00","21:00"],"sat":["11:00","18:00"],"sun":["11:00","23:00"]}'::jsonb, true, 'https://dining.business-services.upenn.edu/locations-hours-menus/locations/starbucks'),
    ('Starbucks @ Walnut & 34th',
      'A street-level Starbucks at 34th and Walnut with café seating, customer Wi-Fi, and mobile pickup.',
      '{wifi,open_seating}'::text[], '05:00'::time, '20:00'::time,
      null::jsonb, true, 'https://www.starbucks.com/store-locator/store/14716/walnut-34th'),
    ('The Mark',
      'Residents can work in the academic lounge or use private study rooms with screens for group projects. Building access is controlled.',
      '{wifi,open_seating,quiet,group_rooms}'::text[], null::time, null::time,
      null::jsonb, false, 'https://www.themarkphiladelphia.com/amenities/')
)
update public.spots s
set about = v.about, features = v.features, opens_at = v.opens, closes_at = v.closes,
    weekly_hours = v.weekly, hours_known = v.hours_known, hours_url = v.hours_url
from venues v
where s.school_id = 'penn' and s.is_public and s.name = v.name;

-- Include the student housing building's address, not its leasing office hours.
update public.spots set address = '3615–35 Chestnut Street'
where school_id = 'penn' and is_public and name = 'The Mark';

-- Winter 2026–27: changes refer to the counter/meal schedule. The dining operator's
-- closures don't determine whether another part of the building can be entered.
with service(venue, first_day, last_day, hours) as (
  values
    ('Accenture Café', date '2026-12-16', date '2026-12-16', '["08:30","13:30"]'::jsonb),
    ('Accenture Café', date '2026-12-17', date '2027-01-19', 'null'::jsonb),
    ('Joe''s Café', date '2026-12-16', date '2026-12-16', '["08:30","13:30"]'::jsonb),
    ('Joe''s Café', date '2026-12-17', date '2027-01-19', 'null'::jsonb),
    ('Hill Dining Hall', date '2026-12-17', date '2027-01-18', 'null'::jsonb),
    ('Hill Dining Hall', date '2027-01-19', date '2027-01-19', '[["10:00","14:00"],["17:00","19:00"]]'::jsonb),
    ('McClelland Café', date '2026-12-17', date '2026-12-17', '["11:00","14:00"]'::jsonb),
    ('McClelland Café', date '2026-12-18', date '2027-01-18', 'null'::jsonb),
    ('Starbucks @ 1920 Commons', date '2026-12-17', date '2026-12-17', '["08:00","15:00"]'::jsonb),
    ('Starbucks @ 1920 Commons', date '2026-12-18', date '2027-01-18', 'null'::jsonb),
    ('Starbucks @ 1920 Commons', date '2027-01-19', date '2027-01-19', '["14:30","21:00"]'::jsonb)
)
insert into public.spot_hours_exceptions (spot_id, day, hours)
select s.id, w.first_day + d.offset_days, w.hours
from service w
join public.spots s on s.school_id = 'penn' and s.is_public and s.name = w.venue
cross join lateral generate_series(0, w.last_day - w.first_day) as d(offset_days)
on conflict (spot_id, day) do update set hours = excluded.hours;
