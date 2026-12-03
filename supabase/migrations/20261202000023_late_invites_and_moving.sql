-- Two changes after the fact:
--   1. Invite more friends to a plan, before it starts or while it's happening ("come join us").
--   2. Move your running session to another spot: you picked the wrong one, or you moved.

-- ---------- 1. inviting more people to a plan ----------

-- Adds friends to a plan. The host can invite, and so can anyone who said Going or Maybe; you can
-- only invite your own friends, and not once the plan is over. People already on the plan are
-- skipped (someone who said Can't isn't asked again). Returns how many were added.
create or replace function public.invite_to_plan(plan_id uuid, guest_ids uuid[])
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  p public.plans;
  my_status text;
  guests uuid[];
  added int;
begin
  if me is null then
    raise exception 'You are logged out';
  end if;
  select * into p from public.plans where id = invite_to_plan.plan_id;
  select g.status into my_status from public.plan_guests g where g.plan_id = invite_to_plan.plan_id and g.user_id = me;
  if p.id is null or my_status is null then
    raise exception 'Plan not found';
  end if;
  if p.host_id <> me and my_status not in ('going', 'maybe') then
    raise exception 'Say Going or Maybe to invite friends';
  end if;
  if p.ends_at <= now() then
    raise exception 'This plan is over';
  end if;

  -- only people not on the plan yet
  guests := array(
    select distinct g from unnest(coalesce(guest_ids, '{}')) g
     where g <> me
       and not exists (select 1 from public.plan_guests pg where pg.plan_id = p.id and pg.user_id = g)
  );
  if exists (select 1 from unnest(guests) g where not public.are_friends(me, g)) then
    raise exception 'You can only invite friends';
  end if;
  if (select count(*) from public.plan_guests pg where pg.plan_id = p.id) + cardinality(guests) > 21 then
    raise exception 'A plan can have at most 20 friends invited';
  end if;

  insert into public.plan_guests (plan_id, user_id) select p.id, g from unnest(guests) g;
  get diagnostics added = row_count;
  return added;
end;
$$;

revoke execute on function public.invite_to_plan(uuid, uuid[]) from public, anon;
grant execute on function public.invite_to_plan(uuid, uuid[]) to authenticated;

-- ---------- 2. moving a running session ----------

-- Changes the spot of your running session. The time studied doesn't change (that comes from the
-- server's clock), only where it counts. The spot counts update through announce_spot_change.
create or replace function public.move_session(session_id uuid, spot_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.spots s where s.id = move_session.spot_id) then
    raise exception 'Pick a spot';
  end if;
  update public.study_sessions
     set spot_id = move_session.spot_id
   where id = move_session.session_id and user_id = (select auth.uid()) and ended_at is null;
  if not found then
    raise exception 'This session has already ended';
  end if;
end;
$$;

revoke execute on function public.move_session(uuid, uuid) from public, anon;
grant execute on function public.move_session(uuid, uuid) to authenticated;
