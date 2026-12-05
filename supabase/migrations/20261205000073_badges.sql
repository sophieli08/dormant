-- Badges, like GitHub's profile achievements: Hill explorer, Library tour, Night owl...
--
-- badges_for(person) works out every badge for you or a friend from your sessions, on the fly
-- (nothing is stored). One row per badge:
--   key        which badge (the app has its name, description, emoji and tier thresholds, in
--              src/lib/badges.ts: keep the thresholds here the same as there)
--   tier       how many of its thresholds you've passed (0 = not earned yet)
--   progress   where you are: spots, sessions, days or hours, depending on the badge
--   next_at    the next threshold to reach (null once you have them all)
--   earned_on  the day you first earned it (Philadelphia time)
--   tier_on    the day you reached the tier you're on
--
-- Only sessions with 15+ minutes studied count. Places count public spots only (not dorms or
-- spots people added for themselves). Days are Philadelphia days.
--
-- How it works: every badge turns into a list of "events", each with a running value and a day
-- ("your 3rd Hill spot, on Nov 4", "a 4.5 hour session, on Nov 9", "day 7 of a streak, on Nov 12").
-- A tier is reached on the first day an event's value hits its threshold.

create or replace function public.badges_for(person uuid default null)
returns table (key text, tier int, progress numeric, next_at int, earned_on date, tier_on date)
language sql stable security definer set search_path = ''
as $$
  with who as (
    select public.stats_person(person) as id -- you or a friend; anyone else gets an error
  ),
  s as ( -- the sessions that count: over, with 15+ minutes studied
    select s.id, s.spot_id, s.started_at, s.ended_at,
           (s.started_at at time zone 'America/New_York') as local_start,
           (s.ended_at at time zone 'America/New_York') as local_end,
           extract(epoch from s.ended_at - s.started_at) - coalesce(s.paused_seconds, 0) as secs,
           (coalesce(s.timelapse_frames, 0) > 0 or s.timelapse_video is not null) as timelapse
      from public.study_sessions s
     where s.user_id = (select id from who)
       and s.ended_at is not null
       and extract(epoch from s.ended_at - s.started_at) - coalesce(s.paused_seconds, 0) >= 900
  ),
  first_visit as ( -- each public spot, and when you first studied there
    select sp.id, sp.name, sp.building, min(s.started_at) as at
      from s join public.spots sp on sp.id = s.spot_id
     where sp.created_by is null and not sp.is_dorm
     group by sp.id, sp.name, sp.building
  ),
  days as ( -- the days you studied
    select distinct s.local_start::date as d from s
  ),
  my_plans as ( -- plans you made or said you're going to
    select p.id, p.spot_id, p.starts_at, p.ends_at
      from public.plans p where p.host_id = (select id from who)
    union
    select p.id, p.spot_id, p.starts_at, p.ends_at
      from public.plan_guests g join public.plans p on p.id = g.plan_id
     where g.user_id = (select id from who) and g.status = 'going'
  ),
  events (key, value, on_day) as (
    -- Hill explorer: different Hill spots
    select 'hill_explorer', row_number() over (order by f.at)::numeric, (f.at at time zone 'America/New_York')::date
      from first_visit f where f.building = 'Hill College House'
    union all
    -- Library tour: Van Pelt (any floor) and Fisher Fine Arts
    select 'library_tour', row_number() over (order by l.at)::numeric, (l.at at time zone 'America/New_York')::date
      from (select coalesce(f.building, f.name) as library, min(f.at) as at
              from first_visit f
             where coalesce(f.building, f.name) in ('Van Pelt Library', 'Fisher Fine Arts Library')
             group by 1) l
    union all
    -- Rooftops: the high rise rooftops
    select 'rooftops', row_number() over (order by f.at)::numeric, (f.at at time zone 'America/New_York')::date
      from first_visit f where f.name ilike '%rooftop%'
    union all
    -- Campus explorer: different spots
    select 'explorer', row_number() over (order by f.at)::numeric, (f.at at time zone 'America/New_York')::date
      from first_visit f
    union all
    -- Night owl: sessions that run past midnight (or start between midnight and 4am)
    select 'night_owl', row_number() over (order by s.started_at)::numeric, s.local_end::date
      from s where s.local_end::date > s.local_start::date or s.local_start::time < time '04:00'
    union all
    -- Early bird: sessions started between 4 and 7am
    select 'early_bird', row_number() over (order by s.started_at)::numeric, s.local_start::date
      from s where s.local_start::time >= time '04:00' and s.local_start::time < time '07:00'
    union all
    -- Marathon: one session's hours
    select 'marathon', (s.secs / 3600)::numeric, s.local_end::date from s
    union all
    -- Bookworm: hours in all, adding up session by session
    select 'bookworm', (sum(s.secs) over (order by s.ended_at, s.id) / 3600)::numeric, s.local_end::date from s
    union all
    -- Streak: day n of a run of days in a row
    select 'streak', row_number() over (partition by r.grp order by r.d)::numeric, r.d
      from (select days.d, days.d - (row_number() over (order by days.d))::int as grp from days) r
    union all
    -- Weekend warrior: weekends with both Saturday and Sunday
    select 'weekend', row_number() over (order by w.sat)::numeric, w.sat + 1
      from (select days.d - (extract(dow from days.d) = 0)::int as sat
              from days where extract(dow from days.d) in (0, 6)
             group by 1 having count(*) = 2) w
    union all
    -- Study buddy: sessions with a friend tagged
    select 'study_buddy', row_number() over (order by s.started_at)::numeric, s.local_start::date
      from s where exists (select 1 from public.session_mates m where m.session_id = s.id)
    union all
    -- Showed up: plans you studied at (same spot, during the plan)
    select 'showed_up', row_number() over (order by mp.starts_at)::numeric, (mp.starts_at at time zone 'America/New_York')::date
      from my_plans mp
     where exists (select 1 from s
                    where s.spot_id = mp.spot_id and s.started_at < mp.ends_at and s.ended_at > mp.starts_at)
    union all
    -- Filmmaker: sessions with a timelapse
    select 'filmmaker', row_number() over (order by s.started_at)::numeric, s.local_start::date
      from s where s.timelapse
  ),
  defs (key, thresholds, ord) as ( -- the same thresholds as src/lib/badges.ts
    values ('hill_explorer', array[3, 5], 1),
           ('library_tour', array[2], 2),
           ('rooftops', array[1, 3], 3),
           ('explorer', array[5, 10, 20], 4),
           ('streak', array[7, 30, 100], 5),
           ('bookworm', array[10, 50, 100, 250], 6),
           ('marathon', array[4, 6, 8], 7),
           ('night_owl', array[1, 10, 25], 8),
           ('early_bird', array[1, 10, 25], 9),
           ('weekend', array[1, 5, 10], 10),
           ('study_buddy', array[1, 10, 25], 11),
           ('showed_up', array[1, 5, 20], 12),
           ('filmmaker', array[1, 10, 25], 13)
  ),
  best as (
    select e.key, max(e.value) as value from events e group by e.key
  ),
  tiers as (
    select d.key, d.thresholds, d.ord, coalesce(b.value, 0) as value,
           (select count(*) from unnest(d.thresholds) t where t <= coalesce(b.value, 0))::int as tier
      from defs d left join best b on b.key = d.key
  )
  select t.key,
         t.tier,
         round(t.value, 2) as progress,
         (select min(x) from unnest(t.thresholds) x where x > t.value)::int as next_at,
         (select min(e.on_day) from events e where e.key = t.key and e.value >= t.thresholds[1]) as earned_on,
         (select min(e.on_day) from events e where e.key = t.key and e.value >= t.thresholds[greatest(t.tier, 1)]) as tier_on
    from tiers t
   order by t.ord;
$$;

revoke execute on function public.badges_for(uuid) from public, anon;
grant execute on function public.badges_for(uuid) to authenticated;
