-- Rescheduling a plan: the host picks a new time, and everyone invited is asked again
-- ("Going / Maybe / Can't"), since an answer for the old time may not hold for the new one.
-- That includes people who said Can't: the new time might work for them.
--
--   plans.moved_from   the start time before the last reschedule, for "New time · was Thu 8 PM"
--                      (null for a plan that was never moved)

alter table public.plans add column if not exists moved_from timestamptz;

-- Hosts only, before the plan is over. Same rules as making a plan (create_plan).
create or replace function public.reschedule_plan(plan_id uuid, starts_at timestamptz, ends_at timestamptz)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  p public.plans;
begin
  select * into p from public.plans where id = reschedule_plan.plan_id;
  if p.id is null or p.host_id <> me then
    raise exception 'Only the host can change this plan';
  end if;
  if p.ends_at <= now() then
    raise exception 'This plan is over';
  end if;
  if reschedule_plan.ends_at <= reschedule_plan.starts_at then
    raise exception 'A plan has to end after it starts';
  end if;
  if reschedule_plan.ends_at > reschedule_plan.starts_at + interval '12 hours' then
    raise exception 'A plan can be at most 12 hours long';
  end if;
  if reschedule_plan.ends_at < now() then
    raise exception 'That time has already passed';
  end if;
  if reschedule_plan.starts_at = p.starts_at and reschedule_plan.ends_at = p.ends_at then
    return; -- nothing changed: don't re-ask anyone
  end if;

  update public.plans
     set starts_at = reschedule_plan.starts_at,
         ends_at = reschedule_plan.ends_at,
         moved_from = p.starts_at
   where id = p.id;

  -- everyone but the host answers again; it shows up as a new invite (invited_at = now)
  update public.plan_guests g
     set status = 'invited', responded_at = null, invited_at = now()
   where g.plan_id = p.id and g.user_id <> p.host_id;
end;
$$;

revoke execute on function public.reschedule_plan(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.reschedule_plan(uuid, timestamptz, timestamptz) to authenticated;
