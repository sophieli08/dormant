-- Clears the Security Advisor error "Security Definer View: public.spot_status".
-- The view now runs with the caller's permissions (normal RLS on spots). Only the count
-- itself comes from a small locked-down function, which returns a number and never
-- shows who is studying.

create or replace function public.studying_count(spot uuid)
returns int
language sql stable security definer set search_path = ''
as $$
  select count(*)::int
    from public.study_sessions ss
   where ss.spot_id = spot
     and ss.ended_at is null
     and ss.started_at > now() - interval '12 hours';
$$;

revoke execute on function public.studying_count(uuid) from public, anon;
grant execute on function public.studying_count(uuid) to authenticated;

create or replace view public.spot_status with (security_invoker = true) as
select
  s.id as spot_id,
  public.studying_count(s.id) as studying_count,
  case
    when s.opens_at is null or s.closes_at is null then true
    when s.opens_at < s.closes_at then t.now_local >= s.opens_at and t.now_local < s.closes_at
    else t.now_local >= s.opens_at or t.now_local < s.closes_at
  end as is_open
from public.spots s
cross join lateral (select (now() at time zone 'America/New_York')::time as now_local) t;
