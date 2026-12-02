-- Tasks 5 & 7: spot photos bucket, "N studying here" counts, and open/closed status

-- Public bucket for spot photos. Upload files from the dashboard (Storage → spot-photos);
-- spots.image_url holds the file name (e.g. 'tangen.jpg') and the app builds the URL.
insert into storage.buckets (id, name, public)
values ('spot-photos', 'spot-photos', true)
on conflict (id) do nothing;

-- One row per spot: how many people are studying there right now, and whether it's open
-- (in Philadelphia time). This view deliberately bypasses RLS on study_sessions so anyone
-- logged in can see the COUNT at every spot; it never exposes who is studying.
create view public.spot_status with (security_invoker = false) as
select
  s.id as spot_id,
  (select count(*)::int
     from public.study_sessions ss
    where ss.spot_id = s.id and ss.ended_at is null) as studying_count,
  case
    when s.opens_at is null or s.closes_at is null then true                  -- open 24 hours
    when s.opens_at < s.closes_at then t.now_local >= s.opens_at and t.now_local < s.closes_at
    else t.now_local >= s.opens_at or t.now_local < s.closes_at               -- closes after midnight
  end as is_open
from public.spots s
cross join lateral (select (now() at time zone 'America/New_York')::time as now_local) t;

revoke all on public.spot_status from anon, authenticated;
grant select on public.spot_status to authenticated;
