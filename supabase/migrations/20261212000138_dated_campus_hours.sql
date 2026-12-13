-- Each date is the local day on which an opening starts. A JSON null means closed,
-- including for a spot with no published recurring schedule.
create table public.spot_hours_exceptions (
  spot_id uuid not null references public.spots on delete cascade,
  day date not null,
  hours jsonb not null check (hours = '"unknown"'::jsonb or (public.valid_day_hours(hours) and
    not jsonb_path_exists(hours, '$.** ? (@.type() == "string" && !(@ like_regex "^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$"))'))),
  primary key (spot_id, day)
);
alter table public.spot_hours_exceptions enable row level security;
revoke all on public.spot_hours_exceptions from public, anon, authenticated;
grant select on public.spot_hours_exceptions to authenticated;
create policy "Read published campus schedules" on public.spot_hours_exceptions
  for select to authenticated using (
    exists (select 1 from public.spots s where s.id = spot_id and s.is_public)
  );

create or replace function public.spot_day_ranges(s public.spots, d date)
returns table (opens time, closes time)
language plpgsql stable set search_path = '' as $$
declare
  k text := (array['mon','tue','wed','thu','fri','sat','sun'])[extract(isodow from d)::int];
  v jsonb;
begin
  select e.hours into v from public.spot_hours_exceptions e where e.spot_id = s.id and e.day = d;
  if not found then
    if not s.hours_known then return; end if;
    v := s.weekly_hours -> k;
  end if;
  if v is null then
    return query select s.opens_at, s.closes_at;
  elsif jsonb_typeof(v) = 'array' then
    if jsonb_typeof(v -> 0) = 'array' then
      return query select (r ->> 0)::time, (r ->> 1)::time from jsonb_array_elements(v) r;
    else
      return query select (v ->> 0)::time, (v ->> 1)::time;
    end if;
  end if;
end;
$$;

create or replace function public.spot_is_open(s public.spots)
returns boolean language plpgsql stable set search_path = '' as $$
declare
  local_now timestamp := now() at time zone public.school_tz(s.school_id);
  d date := local_now::date;
  t time := local_now::time;
begin
  if exists (select 1 from public.spot_day_ranges(s,d) r
              where r.opens is null or r.closes is null
                 or (t >= r.opens and (t < r.closes or r.closes <= r.opens)))
    or exists (select 1 from public.spot_day_ranges(s,d - 1) r
                where r.closes <= r.opens and t < r.closes) then
    return true;
  end if;
  if coalesce((select e.hours <> '"unknown"'::jsonb from public.spot_hours_exceptions e
                where e.spot_id=s.id and e.day=d), s.hours_known) then
    return false;
  end if;
  return null;
end;
$$;

create or replace view public.spot_status with (security_invoker = true) as
select s.id as spot_id, public.studying_count(s.id) as studying_count,
       public.spot_is_open(s) as is_open, s.school_id,
       (select jsonb_object_agg((array['mon','tue','wed','thu','fri','sat','sun'])[extract(isodow from e.day)::int], e.hours)
          from public.spot_hours_exceptions e
         where e.spot_id = s.id and e.day between w.monday and w.monday + 6) as week_exceptions
from public.spots s
cross join lateral (select date_trunc('week', now() at time zone public.school_tz(s.school_id))::date as monday) w;
