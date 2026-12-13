-- Rebuilding from migrations should respect the completed rollout.
update public.schools set launched = true where not launched
  and id in ('wm', 'vt', 'psu', 'pitt', 'cmu', 'cornell', 'rice', 'harvard');

-- A private room or personal spot has no verified schedule when a student adds it.
update public.spots set hours_known = false
 where created_by is not null and not is_dorm and not is_public and hours_known
   and opens_at is null and closes_at is null and weekly_hours is null;

create or replace function public.spot_is_public()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.is_public := new.created_by is null;
    if not new.is_public and not new.is_dorm and new.opens_at is null
       and new.closes_at is null and new.weekly_hours is null then
      new.hours_known := false;
    end if;
  elsif old.created_by is not null and new.created_by is null then
    if exists (select 1 from public.profiles p where p.id = old.created_by) then
      new.is_public := true;
      -- approve_spot_pitch supplies the team's reviewed schedule, including all-day schedules.
      new.hours_known := true;
    else
      new.is_public := false;
      new.archived := true;
    end if;
  elsif new.created_by is not null then
    new.is_public := false;
  end if;
  return new;
end;
$$;
