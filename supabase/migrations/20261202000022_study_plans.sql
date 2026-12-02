-- Study plans: "Van Pelt, Thu 8 PM, CIS 1200 midterm, with Kevin and Carol".
-- The host picks a spot, a time, a topic and friends; friends answer Going / Maybe / Can't;
-- everyone can leave short notes on the plan; afterwards a recap adds up the time studied there.
--
--   plans        one per plan (and one per week for a plan that repeats)
--   plan_guests  who's invited and what they answered (the host is in it too, always 'going')
--   plan_notes   the short notes thread on a plan
--
-- You can see a plan if you host it or are invited. Plans are made with create_plan() (it checks
-- that everyone invited is your friend) and answered with respond_to_plan().

-- ---------- tables ----------

create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null default auth.uid() references public.profiles on delete cascade,
  spot_id uuid not null references public.spots on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  topic_id uuid references public.topics on delete set null, -- the host's topic ("CIS 1200 midterm")
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  repeats_weekly boolean not null default false,
  repeated_from uuid references public.plans on delete set null, -- last week's plan this one repeats
  created_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '12 hours')
);
create index if not exists plans_host on public.plans (host_id);
create index if not exists plans_starts on public.plans (starts_at);
-- a plan is repeated at most once (so "Same time next week" and the weekly repeat never make two)
create unique index if not exists plans_one_repeat on public.plans (repeated_from);

create table if not exists public.plan_guests (
  plan_id uuid not null references public.plans on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  status text not null default 'invited' check (status in ('invited', 'going', 'maybe', 'declined')),
  invited_at timestamptz not null default now(),
  responded_at timestamptz,
  primary key (plan_id, user_id)
);
create index if not exists plan_guests_user on public.plan_guests (user_id);

create table if not exists public.plan_notes (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 280),
  created_at timestamptz not null default now()
);
create index if not exists plan_notes_plan on public.plan_notes (plan_id, created_at);

-- ---------- who can see a plan ----------

-- You host it or you're invited. security definer so the policies below don't loop through each other.
create or replace function public.can_see_plan(p uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.plans where id = p and host_id = (select auth.uid()))
      or exists (select 1 from public.plan_guests where plan_id = p and user_id = (select auth.uid()));
$$;

revoke execute on function public.can_see_plan(uuid) from public, anon;
grant execute on function public.can_see_plan(uuid) to authenticated;

alter table public.plans enable row level security;
alter table public.plan_guests enable row level security;
alter table public.plan_notes enable row level security;

drop policy if exists "Hosts and guests can see a plan" on public.plans;
create policy "Hosts and guests can see a plan"
  on public.plans for select to authenticated
  using (public.can_see_plan(id));

drop policy if exists "Hosts can change their plans" on public.plans;
create policy "Hosts can change their plans"
  on public.plans for update to authenticated
  using (host_id = (select auth.uid()))
  with check (host_id = (select auth.uid()));

drop policy if exists "Hosts can cancel their plans" on public.plans;
create policy "Hosts can cancel their plans"
  on public.plans for delete to authenticated
  using (host_id = (select auth.uid()));

drop policy if exists "Hosts and guests can see who's going" on public.plan_guests;
create policy "Hosts and guests can see who's going"
  on public.plan_guests for select to authenticated
  using (public.can_see_plan(plan_id));

drop policy if exists "Hosts and guests can read notes" on public.plan_notes;
create policy "Hosts and guests can read notes"
  on public.plan_notes for select to authenticated
  using (public.can_see_plan(plan_id));

drop policy if exists "Hosts and guests can write notes" on public.plan_notes;
create policy "Hosts and guests can write notes"
  on public.plan_notes for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_see_plan(plan_id));

drop policy if exists "You can delete your own notes" on public.plan_notes;
create policy "You can delete your own notes"
  on public.plan_notes for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, delete on public.plans to authenticated;
grant update (title, repeats_weekly) on public.plans to authenticated;
grant select on public.plan_guests to authenticated;
grant select, delete on public.plan_notes to authenticated;
grant insert (plan_id, body) on public.plan_notes to authenticated;
-- no insert on plans / plan_guests for the app: create_plan() and respond_to_plan() below

-- ---------- making a plan ----------

-- Makes a plan hosted by you and invites friends. Returns its id.
create or replace function public.create_plan(
  spot_id uuid,
  title text,
  starts_at timestamptz,
  ends_at timestamptz,
  topic_id uuid default null,
  guest_ids uuid[] default '{}',
  repeats_weekly boolean default false
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  guests uuid[] := array(select distinct g from unnest(coalesce(guest_ids, '{}')) g where g <> me);
  new_id uuid;
begin
  if me is null then
    raise exception 'You are logged out';
  end if;
  if not exists (select 1 from public.spots s where s.id = create_plan.spot_id) then
    raise exception 'Pick a spot';
  end if;
  if create_plan.ends_at <= create_plan.starts_at then
    raise exception 'A plan has to end after it starts';
  end if;
  if create_plan.ends_at > create_plan.starts_at + interval '12 hours' then
    raise exception 'A plan can be at most 12 hours long';
  end if;
  if create_plan.ends_at < now() then
    raise exception 'That time has already passed';
  end if;
  if cardinality(guests) > 20 then
    raise exception 'Invite at most 20 friends';
  end if;
  if create_plan.topic_id is not null
     and not exists (select 1 from public.topics t where t.id = create_plan.topic_id and t.user_id = me) then
    raise exception 'That topic isn''t yours';
  end if;
  if exists (select 1 from unnest(guests) g where not public.are_friends(me, g)) then
    raise exception 'You can only invite friends';
  end if;

  insert into public.plans (host_id, spot_id, title, topic_id, starts_at, ends_at, repeats_weekly)
  values (me, create_plan.spot_id, btrim(create_plan.title), create_plan.topic_id,
          create_plan.starts_at, create_plan.ends_at, coalesce(create_plan.repeats_weekly, false))
  returning id into new_id;

  insert into public.plan_guests (plan_id, user_id, status, responded_at) values (new_id, me, 'going', now());
  insert into public.plan_guests (plan_id, user_id) select new_id, g from unnest(guests) g;

  if create_plan.topic_id is not null then
    update public.topics set last_used_at = now() where id = create_plan.topic_id;
  end if;
  return new_id;
end;
$$;

revoke execute on function public.create_plan(uuid, text, timestamptz, timestamptz, uuid, uuid[], boolean) from public, anon;
grant execute on function public.create_plan(uuid, text, timestamptz, timestamptz, uuid, uuid[], boolean) to authenticated;

-- Going / Maybe / Can't. The host is always going (to call it off, cancel the plan).
create or replace function public.respond_to_plan(plan_id uuid, status text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if status not in ('going', 'maybe', 'declined') then
    raise exception 'Answer going, maybe or declined';
  end if;
  if exists (select 1 from public.plans p where p.id = respond_to_plan.plan_id and p.host_id = me) then
    raise exception 'You''re hosting this plan';
  end if;
  update public.plan_guests g
     set status = respond_to_plan.status, responded_at = now()
   where g.plan_id = respond_to_plan.plan_id and g.user_id = me;
  if not found then
    raise exception 'Plan not found';
  end if;
end;
$$;

revoke execute on function public.respond_to_plan(uuid, text) from public, anon;
grant execute on function public.respond_to_plan(uuid, text) to authenticated;

-- ---------- repeating a plan ----------

-- The same plan a week later (or the first week that's still ahead), with the same people invited
-- again (everyone but those who said Can't). Returns the new plan, or the one already made.
-- Internal: repeat_plan() and roll_my_weekly_plans() call it after checking you're the host.
create or replace function public.next_week_plan(old public.plans)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  n int := 1;
  new_id uuid;
begin
  select id into new_id from public.plans where repeated_from = old.id;
  if new_id is not null then
    return new_id;
  end if;
  -- skip weeks that are already over
  while old.ends_at + make_interval(weeks => n) < now() loop
    n := n + 1;
  end loop;

  insert into public.plans (host_id, spot_id, title, topic_id, starts_at, ends_at, repeats_weekly, repeated_from)
  values (old.host_id, old.spot_id, old.title, old.topic_id,
          old.starts_at + make_interval(weeks => n), old.ends_at + make_interval(weeks => n),
          old.repeats_weekly, old.id)
  returning id into new_id;

  insert into public.plan_guests (plan_id, user_id, status, responded_at) values (new_id, old.host_id, 'going', now());
  insert into public.plan_guests (plan_id, user_id)
  select new_id, g.user_id
    from public.plan_guests g
   where g.plan_id = old.id and g.user_id <> old.host_id and g.status <> 'declined'
     and public.are_friends(old.host_id, g.user_id); -- still friends
  return new_id;
end;
$$;

revoke execute on function public.next_week_plan(public.plans) from public, anon, authenticated;

-- "Same time next Thu" on the recap (hosts only)
create or replace function public.repeat_plan(plan_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  p public.plans;
begin
  select * into p from public.plans where id = repeat_plan.plan_id and host_id = (select auth.uid());
  if p.id is null then
    raise exception 'Only the host can repeat this plan';
  end if;
  return public.next_week_plan(p);
end;
$$;

revoke execute on function public.repeat_plan(uuid) from public, anon;
grant execute on function public.repeat_plan(uuid) to authenticated;

-- Weekly plans you host: once one is over, make next week's. The app calls this when it loads your plans.
create or replace function public.roll_my_weekly_plans()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  p public.plans;
begin
  for p in
    select * from public.plans pl
     where pl.host_id = (select auth.uid()) and pl.repeats_weekly and pl.ends_at < now()
       and not exists (select 1 from public.plans n where n.repeated_from = pl.id)
  loop
    perform public.next_week_plan(p);
  end loop;
end;
$$;

revoke execute on function public.roll_my_weekly_plans() from public, anon;
grant execute on function public.roll_my_weekly_plans() to authenticated;

-- ---------- how busy a spot usually is ----------

-- About how many people are usually studying at a spot at this weekday and hour: the average over
-- the past 8 weeks of sessions there that overlapped the same hour. Only a number, never who
-- (the same idea as spot_status's counts).
create or replace function public.spot_usual_count(spot_id uuid, at_time timestamptz)
returns numeric
language sql stable security definer set search_path = ''
as $$
  select round(avg(c), 1)
    from (
      select (select count(*)
                from public.study_sessions s
               where s.spot_id = spot_usual_count.spot_id
                 and s.started_at < at_time - make_interval(weeks => k) + interval '1 hour'
                 and coalesce(s.ended_at, s.started_at + interval '12 hours') > at_time - make_interval(weeks => k)) as c
        from generate_series(1, 8) k
    ) weeks;
$$;

revoke execute on function public.spot_usual_count(uuid, timestamptz) from public, anon;
grant execute on function public.spot_usual_count(uuid, timestamptz) to authenticated;

-- ---------- the recap ----------

-- Time each person who said Going or Maybe (and the host) studied at the plan's spot around the
-- plan (finished sessions that overlap it, give or take an hour), most first, with their focus
-- blocks and any timelapse they shared. Only for people who can see the plan.
create or replace function public.get_plan_recap(plan_id uuid)
returns json
language plpgsql stable security definer set search_path = ''
as $$
declare
  p public.plans;
begin
  if not public.can_see_plan(get_plan_recap.plan_id) then
    raise exception 'Plan not found';
  end if;
  select * into p from public.plans where id = get_plan_recap.plan_id;

  return coalesce((
    select json_agg(person order by (person->>'minutes')::int desc)
      from (
        select json_build_object(
                 'id', g.user_id,
                 'name', pr.full_name,
                 'avatar_url', pr.avatar_url,
                 'minutes', coalesce(round(sum(public.session_hours(s)) * 60), 0)::int,
                 'focus_blocks', coalesce(sum(case when s.mode = 'focus'
                   then floor(public.session_hours(s) * 60 / greatest(s.focus_minutes + s.break_minutes, 1)) else 0 end), 0)::int,
                 'timelapses', coalesce(json_agg(json_build_object('session_id', s.id, 'frames', s.timelapse_frames))
                   filter (where s.timelapse_frames is not null), '[]'::json)
               ) as person
          from public.plan_guests g
          join public.profiles pr on pr.id = g.user_id
          left join public.study_sessions s
            on s.user_id = g.user_id and s.spot_id = p.spot_id and s.ended_at is not null
           and s.started_at < p.ends_at + interval '1 hour'
           and s.ended_at > p.starts_at - interval '1 hour'
         where g.plan_id = p.id and g.status in ('going', 'maybe')
         group by g.user_id, pr.full_name, pr.avatar_url
      ) people
  ), '[]'::json);
end;
$$;

revoke execute on function public.get_plan_recap(uuid) from public, anon;
grant execute on function public.get_plan_recap(uuid) to authenticated;
