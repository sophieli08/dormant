-- Public spots' hours, checked against the official pages on 5 Dec 2026.
--
-- These are the regular Fall 2026 hours (Penn's weeks of classes). weekly_hours has no dates, so
-- it can't hold reading days / finals (Dec 8-17) or winter break (from Dec 18). Those differences
-- are noted per spot below.
--
-- Same shape as before (20261201000018_weekly_hours.sql): opens_at / closes_at are the usual
-- hours, weekly_hours lists only the days that differ ("day": [opens, closes], or null = closed),
-- and a closing time at or before the opening time runs past midnight ("00:00" = midnight).
-- Spots not listed here were either right or couldn't be checked.

-- Biotech Commons (Holman Biotech Commons)
-- https://www.library.upenn.edu/holman/hours (also https://libcal.library.upenn.edu/hours)
-- Was 8 AM-midnight every day. Official: Mon-Thu 8 AM-midnight, Fri 8 AM-10 PM, Sat-Sun 12-8 PM.
-- (Same through finals; winter break Dec 18-24 9 AM-5 PM weekdays, closed weekends and Dec 25-31.)
update public.spots set
  opens_at = '08:00', closes_at = '00:00',
  weekly_hours = '{"fri": ["08:00", "22:00"], "sat": ["12:00", "20:00"], "sun": ["12:00", "20:00"]}'::jsonb
where id = 'f7f10de3-b002-4baa-9f44-b4ea4950b8e8';

-- Fisher Fine Arts Library
-- https://www.library.upenn.edu/finearts/hours (also https://libcal.library.upenn.edu/hours)
-- Was 9 AM-11 PM every day. Official: Mon-Thu 9 AM-midnight, Fri 9 AM-6 PM, Sat 10 AM-6 PM,
-- Sun 12 PM-midnight. (Finals are the same except Thu Dec 17 9-5; PennCard only Dec 8-17;
-- winter break 9 AM-5 PM weekdays Dec 18-24, closed weekends and Dec 25-31.)
update public.spots set
  opens_at = '09:00', closes_at = '00:00',
  weekly_hours = '{"fri": ["09:00", "18:00"], "sat": ["10:00", "18:00"], "sun": ["12:00", "00:00"]}'::jsonb
where id = 'c08f8898-f721-4dd7-b77d-3cf4d6fa3ef4';

-- Singh Center for Nanotechnology
-- https://www.nano.upenn.edu/about/hours-of-operation/
-- Was Mon-Fri 9 AM-5 PM, closed weekends. Official: Mon-Fri 8 AM-7 PM (no weekend hours listed;
-- 24/7 only for trained lab users).
update public.spots set
  opens_at = '08:00', closes_at = '19:00',
  weekly_hours = '{"sat": null, "sun": null}'::jsonb
where id = '3fc349a0-1c62-4d05-a292-7cff6df2e957';

-- Starbucks @ 1920 Commons
-- https://university-of-pennsylvania.cafebonappetit.com/cafe/1920-starbucks/ (Penn Dining's
-- partner page, linked from https://dining.business-services.upenn.edu/locations-hours-menus/locations/starbucks)
-- Was Mon-Thu 8 AM-midnight, Sun 11 AM-midnight. Official: Mon-Thu 8 AM-11 PM, Fri 8 AM-9 PM,
-- Sat 11 AM-6 PM, Sun 11 AM-11 PM.
update public.spots set
  opens_at = '08:00', closes_at = '23:00',
  weekly_hours = '{"fri": ["08:00", "21:00"], "sat": ["11:00", "18:00"], "sun": ["11:00", "23:00"]}'::jsonb
where id = 'b0386bc6-4bd9-4233-9f09-3c845583be64';

-- Tangen Hall
-- https://venturelab.upenn.edu/tangen-hall (FAQ)
-- Was 7 AM-10 PM every day. Official: business hours (any PennCard) Mon-Fri 7 AM-10 PM; after
-- hours (weeknights 10 PM-2 AM, weekends 7 AM-2 AM) only Venture Lab members / IPD students. So
-- closed on weekends for most students.
update public.spots set
  opens_at = '07:00', closes_at = '22:00',
  weekly_hours = '{"sat": null, "sun": null}'::jsonb
where id = 'f317f7d6-8579-466b-a5f9-a10849fcc939';

-- Van Pelt Moelis Reading Room and Van Pelt 6th Floor: Van Pelt-Dietrich Library Center's hours
-- (Penn Libraries lists no separate hours for either)
-- https://www.library.upenn.edu/vanpelt/hours (also https://libcal.library.upenn.edu/hours)
-- Were 8:30 AM-midnight every day. Official: Mon-Thu 8:30 AM-midnight, Fri 8:30 AM-9 PM,
-- Sat 10 AM-6 PM, Sun 10 AM-midnight. (Finals Dec 10-17: Fri 8:30 AM-midnight, Sat 10 AM-midnight;
-- PennCard only Dec 8-17. Winter break: 8:30 AM-6 PM weekdays, 10 AM-6 PM weekends Dec 18-24 and
-- Dec 28-31, closed Dec 25-27; 5th floor mostly closed for construction.)
update public.spots set
  opens_at = '08:30', closes_at = '00:00',
  weekly_hours = '{"fri": ["08:30", "21:00"], "sat": ["10:00", "18:00"], "sun": ["10:00", "00:00"]}'::jsonb
where id = 'bbbe88ec-1084-4150-b8cc-cb59361f02e5';

update public.spots set
  opens_at = '08:30', closes_at = '00:00',
  weekly_hours = '{"fri": ["08:30", "21:00"], "sat": ["10:00", "18:00"], "sun": ["10:00", "00:00"]}'::jsonb
where id = 'cab971e3-546d-4cdc-80a7-1bccb8c0910f';

-- Van Pelt Basement (Goldstein Undergraduate Study Center)
-- https://libcal.library.upenn.edu/hours ("Van Pelt - Undergrad Study Center")
-- Was open 24 hours every day. Official: opens Sun 10 AM, then 24 hours through Thursday night,
-- closes Fri 9 PM; Sat 10 AM-6 PM. Stored as: usual = 24 hours (Mon-Thu), Fri midnight-9 PM,
-- Sat 10-6, Sun 10 AM-midnight (then Monday's 24 hours carry on). (Finals week: Fri closes
-- midnight and Sat 10 AM-midnight.)
update public.spots set
  opens_at = null, closes_at = null,
  weekly_hours = '{"fri": ["00:00", "21:00"], "sat": ["10:00", "18:00"], "sun": ["10:00", "00:00"]}'::jsonb
where id = 'b703eb9a-7d7b-4942-8579-028a41a4b4b5';
