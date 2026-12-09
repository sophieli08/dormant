-- A day can have more than one opening, for places that close between meals (dining halls).
--
-- spots.weekly_hours days (20261201000018_weekly_hours.sql) now take either form:
--   "sat": ["10:00", "18:00"]                          one opening, as before
--   "mon": [["07:00", "14:00"], ["17:00", "21:30"]]   several: open 7 AM-2 PM and 5-9:30 PM
--   "sun": null                                        closed
-- opens_at / closes_at (the usual hours) stay one opening; a spot whose usual day has breaks
-- lists every day in weekly_hours. An opening can still run past midnight ("17:00", "02:00").

-- Is one day's value in weekly_hours well formed? (null, one [opens, closes], or up to 6 of them)
create or replace function public.valid_day_hours(v jsonb)
returns boolean
language sql immutable set search_path = ''
as $$
  select case
    when v is null or jsonb_typeof(v) = 'null' then true
    when jsonb_typeof(v) <> 'array' then false
    when jsonb_array_length(v) = 2 and jsonb_typeof(v -> 0) = 'string' and jsonb_typeof(v -> 1) = 'string' then true
    else jsonb_array_length(v) between 1 and 6
         and not exists (
           select 1 from jsonb_array_elements(v) r
            where jsonb_typeof(r) <> 'array' or jsonb_array_length(r) <> 2
               or jsonb_typeof(r -> 0) <> 'string' or jsonb_typeof(r -> 1) <> 'string')
  end
$$;

-- A spot's openings on one day: no rows = closed, one row with nulls = open 24 hours
create or replace function public.spot_day_ranges(s public.spots, d date)
returns table (opens time, closes time)
language plpgsql stable set search_path = ''
as $$
declare
  k text := (array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'])[extract(isodow from d)::int];
  v jsonb;
begin
  if s.weekly_hours is not null and s.weekly_hours ? k then
    v := s.weekly_hours -> k;
    if jsonb_typeof(v) = 'null' then return; end if;
    if jsonb_typeof(v -> 0) = 'array' then
      return query select (r ->> 0)::time, (r ->> 1)::time from jsonb_array_elements(v) r;
    else
      opens := (v ->> 0)::time;
      closes := (v ->> 1)::time;
      return next;
    end if;
  else
    opens := s.opens_at;
    closes := s.closes_at;
    return next;
  end if;
end;
$$;

-- Is the spot open right now (Philadelphia time)? Any of today's openings, or one of yesterday's
-- that ran past midnight.
create or replace function public.spot_is_open(s public.spots)
returns boolean
language plpgsql stable set search_path = ''
as $$
declare
  now_local timestamp := now() at time zone 'America/New_York';
  t time := now_local::time;
begin
  return exists (
           select 1 from public.spot_day_ranges(s, now_local::date) r
            where r.opens is null or r.closes is null                         -- 24 hours
               or (r.opens < r.closes and t >= r.opens and t < r.closes)
               or (r.opens >= r.closes and t >= r.opens))                     -- open past midnight
      or exists (
           select 1 from public.spot_day_ranges(s, now_local::date - 1) r
            where r.opens is not null and r.closes is not null
              and r.opens >= r.closes and t < r.closes);                      -- yesterday's, past midnight
end;
$$;

-- Replaced by spot_day_ranges (nothing else calls it)
drop function if exists public.spot_day_hours(public.spots, date);

revoke execute on function public.valid_day_hours(jsonb) from public, anon;
revoke execute on function public.spot_day_ranges(public.spots, date) from public, anon;
grant execute on function public.valid_day_hours(jsonb) to authenticated;
grant execute on function public.spot_day_ranges(public.spots, date) to authenticated;

-- public.approve_spot_pitch (from 20261207000084_public_spots_flag.sql): days can have several openings
create or replace function public.approve_spot_pitch(
  pitch uuid,
  spot_name text,
  short_name text,
  about text,
  address text,
  lat double precision,
  lng double precision,
  opens_at time,
  closes_at time,
  weekly_hours jsonb,
  features text[],
  image_url text,
  building text default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  target uuid;
  clean text := btrim(regexp_replace(coalesce(spot_name, ''), '\s+', ' ', 'g'));
  short text := btrim(regexp_replace(coalesce(short_name, ''), '\s+', ' ', 'g'));
  day text;
begin
  if not public.am_developer() then raise exception 'Only the dormant team can review pitches'; end if;
  select sp.spot_id into target
    from public.spot_pitches sp join public.spots s on s.id = sp.spot_id
   where sp.id = pitch and sp.status = 'pending' and s.created_by is not null and not s.is_dorm;
  if target is null then raise exception 'That pitch was already reviewed'; end if;

  if clean = '' then raise exception 'Give the spot a name'; end if;
  if length(clean) > 40 then raise exception 'Spot names are at most 40 characters'; end if;
  if short = '' then short := clean; end if;
  if length(short) > 24 then raise exception 'Short names are at most 24 characters'; end if;
  if exists (select 1 from public.spots where is_public and lower(name) = lower(clean) and id <> target) then
    raise exception '% is already on the list', clean;
  end if;
  if coalesce(btrim(image_url), '') = '' then raise exception 'Add a photo'; end if;
  if (opens_at is null) <> (closes_at is null) then raise exception 'Give both an opening and a closing time'; end if;
  if weekly_hours is not null then
    if jsonb_typeof(weekly_hours) <> 'object' then raise exception 'Those hours don''t look right'; end if;
    for day in select jsonb_object_keys(weekly_hours) loop
      if day not in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun') or not public.valid_day_hours(weekly_hours -> day) then
        raise exception 'Those hours don''t look right';
      end if;
    end loop;
  end if;
  if building is not null and not exists (select 1 from public.spots s where s.building = approve_spot_pitch.building and s.is_public) then
    raise exception 'That building isn''t in dormant yet';
  end if;

  update public.spots s set
    created_by = null, archived = false,
    name = clean, short_name = short,
    about = nullif(btrim(coalesce(approve_spot_pitch.about, '')), ''),
    address = nullif(btrim(coalesce(approve_spot_pitch.address, '')), ''),
    latitude = lat, longitude = lng,
    opens_at = approve_spot_pitch.opens_at, closes_at = approve_spot_pitch.closes_at,
    weekly_hours = nullif(approve_spot_pitch.weekly_hours, '{}'::jsonb),
    features = coalesce(approve_spot_pitch.features, '{}'),
    image_url = btrim(approve_spot_pitch.image_url),
    building = approve_spot_pitch.building
  where s.id = target;

  update public.spot_pitches set status = 'approved', reviewed_at = now(), reviewed_by = (select auth.uid())
   where spot_id = target and status = 'pending';
  return target;
end;
$$;

-- Hill Dining Hall, with its breaks between meals (schedule in 20261209000100_hill_dining_hall_hours.sql):
-- Mon-Fri breakfast 7-10:30, lunch 11-2, dinner 5-9:30 (Fri 5-8); Sat-Sun brunch 10-3, dinner 5-8 (Sun 5-9:30).
update public.spots set
  opens_at = null, closes_at = null,
  weekly_hours = '{
    "mon": [["07:00", "10:30"], ["11:00", "14:00"], ["17:00", "21:30"]],
    "tue": [["07:00", "10:30"], ["11:00", "14:00"], ["17:00", "21:30"]],
    "wed": [["07:00", "10:30"], ["11:00", "14:00"], ["17:00", "21:30"]],
    "thu": [["07:00", "10:30"], ["11:00", "14:00"], ["17:00", "21:30"]],
    "fri": [["07:00", "10:30"], ["11:00", "14:00"], ["17:00", "20:00"]],
    "sat": [["10:00", "15:00"], ["17:00", "20:00"]],
    "sun": [["10:00", "15:00"], ["17:00", "21:30"]]
  }'::jsonb
where id = 'e7d02281-d446-40d2-a5e7-6595170cdc5e';
