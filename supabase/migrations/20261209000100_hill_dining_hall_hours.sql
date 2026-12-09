-- Hill Dining Hall's weekly schedule (from Penn Dining, Dec 9 2026):
--   Breakfast  Mon-Fri 7:00 AM-10:30 AM, closed Sat-Sun
--   Brunch     Sat-Sun 10:00 AM-3:00 PM
--   Lunch      Mon-Fri 11:00 AM-2:00 PM, closed Sat-Sun
--   Dinner     Mon-Thu and Sun 5:00 PM-9:30 PM, Fri-Sat 5:00 PM-8:00 PM
-- A spot has one opening per day, so each day runs from the first meal to the end of the last:
-- Mon-Thu 7 AM-9:30 PM, Fri 7 AM-8 PM, Sat 10 AM-8 PM, Sun 10 AM-9:30 PM.
update public.spots set
  opens_at = '07:00', closes_at = '21:30',
  weekly_hours = '{"fri": ["07:00", "20:00"], "sat": ["10:00", "20:00"], "sun": ["10:00", "21:30"]}'::jsonb
where id = 'e7d02281-d446-40d2-a5e7-6595170cdc5e';
