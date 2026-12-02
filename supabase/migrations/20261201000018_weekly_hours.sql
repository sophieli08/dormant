-- Different hours on different days (e.g. a library that closes early on Saturday).
--
-- spots.weekly_hours (optional) lists only the days that differ from opens_at / closes_at:
--   {"sat": ["10:00", "18:00"], "sun": null}
--     "sat": ["10:00", "18:00"]  → 10 AM to 6 PM on Saturdays
--     "sun": null                → closed on Sundays
--     "fri": ["08:00", "02:00"]  → closing after midnight is fine (open until 2 AM Saturday)
--   days left out → the normal opens_at / closes_at (null both = open 24 hours)
-- Days: mon tue wed thu fri sat sun. Times are Philadelphia time, 24-hour.

alter table public.spots add column if not exists weekly_hours jsonb;

alter table public.spots drop constraint if exists spots_weekly_hours_check;
alter table public.spots
  add constraint spots_weekly_hours_check
  check (weekly_hours is null or jsonb_typeof(weekly_hours) = 'object');

-- A spot's hours on one day: opens/closes (both null = 24 hours), or closed = true
create or replace function public.spot_day_hours(s public.spots, d date, out opens time, out closes time, out closed boolean)
language plpgsql stable set search_path = ''
as $$
declare
  k text := (array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])[extract(isodow from d)::int];
  v jsonb;
begin
  closed := false;
  if s.weekly_hours is not null and s.weekly_hours ? k then
    v := s.weekly_hours -> k;
    if jsonb_typeof(v) = 'null' then
      closed := true;
    else
      opens := (v ->> 0)::time;
      closes := (v ->> 1)::time;
    end if;
  else
    opens := s.opens_at;
    closes := s.closes_at;
  end if;
end;
$$;

-- Is the spot open right now (Philadelphia time)? Checks today's hours, and yesterday's in
-- case they run past midnight (Friday 8 AM – 2 AM means open at 1 AM on Saturday).
create or replace function public.spot_is_open(s public.spots)
returns boolean
language plpgsql stable set search_path = ''
as $$
declare
  now_local timestamp := now() at time zone 'America/New_York';
  t time := now_local::time;
  today record;
  yesterday record;
begin
  select * into today from public.spot_day_hours(s, now_local::date);
  if not today.closed then
    if today.opens is null or today.closes is null then return true; end if;   -- 24 hours
    if today.opens < today.closes then
      if t >= today.opens and t < today.closes then return true; end if;
    elsif t >= today.opens then
      return true;                                                             -- open past midnight
    end if;
  end if;

  select * into yesterday from public.spot_day_hours(s, now_local::date - 1);
  return not yesterday.closed
     and yesterday.opens is not null and yesterday.closes is not null
     and yesterday.opens >= yesterday.closes                                   -- ran past midnight
     and t < yesterday.closes;
end;
$$;

revoke execute on function public.spot_day_hours(public.spots, date) from public, anon;
revoke execute on function public.spot_is_open(public.spots) from public, anon;
grant execute on function public.spot_day_hours(public.spots, date) to authenticated;
grant execute on function public.spot_is_open(public.spots) to authenticated;

-- Same as in 20261201000011, but "open now" follows each day's hours
create or replace view public.spot_status with (security_invoker = true) as
select
  s.id as spot_id,
  public.studying_count(s.id) as studying_count,
  public.spot_is_open(s) as is_open
from public.spots s;
