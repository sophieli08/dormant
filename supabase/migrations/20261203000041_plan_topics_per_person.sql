-- Plans: everyone picks their own topics. Studying together doesn't mean studying the same thing:
-- you're on CIS 1200 while your friend does Econ. Each person on a plan has up to 5 topics for
-- it, shown under their name, and their timer starts with them when they lock in from the plan.
--
--   plan_topics   (plan, person, topic): one row per topic each person picked for the plan
--
-- Replaces plans.topic_id (one topic, the host's), which is copied over as the host's and dropped.
-- People on a plan can see each other's topics for it, even when they aren't friends with each
-- other (they're all the host's friends): naming a topic on a shared plan shares that topic's name.

-- ---------- table ----------

create table if not exists public.plan_topics (
  plan_id uuid not null,
  user_id uuid not null,
  topic_id uuid not null references public.topics on delete cascade,
  primary key (plan_id, user_id, topic_id),
  -- only people on the plan, and gone with them (uninvited, or the plan cancelled)
  foreign key (plan_id, user_id) references public.plan_guests (plan_id, user_id) on delete cascade
);
create index if not exists plan_topics_topic on public.plan_topics (topic_id);

alter table public.plan_topics enable row level security;
create policy "People on a plan can see everyone's topics for it"
  on public.plan_topics for select to authenticated
  using (public.can_see_plan(plan_id));
-- changed only through set_my_plan_topics() and create_plan()
revoke all on public.plan_topics from anon, authenticated;
grant select on public.plan_topics to authenticated;

-- a topic named on a plan you're on can be read (its name and color), like a friend's
create policy "Topics on plans you can see"
  on public.topics for select to authenticated
  using (exists (select 1 from public.plan_topics pt where pt.topic_id = topics.id and public.can_see_plan(pt.plan_id)));

-- the host's topic on existing plans becomes their own pick
insert into public.plan_topics (plan_id, user_id, topic_id)
select p.id, p.host_id, p.topic_id
  from public.plans p
 where p.topic_id is not null
   and exists (select 1 from public.plan_guests g where g.plan_id = p.id and g.user_id = p.host_id)
on conflict do nothing;

-- ---------- picking your topics for a plan ----------

-- Replaces your topics for this plan (empty = none). Yours only, at most 5, and you have to be on it.
create or replace function public.set_my_plan_topics(plan_id uuid, topic_ids uuid[])
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  picked uuid[] := array(select distinct t from unnest(coalesce(topic_ids, '{}')) t);
begin
  if me is null then raise exception 'You are logged out'; end if;
  if not exists (select 1 from public.plan_guests g where g.plan_id = set_my_plan_topics.plan_id and g.user_id = me) then
    raise exception 'Plan not found';
  end if;
  if cardinality(picked) > 5 then raise exception 'Pick at most 5 topics'; end if;
  if exists (select 1 from unnest(picked) t where not exists (select 1 from public.topics x where x.id = t and x.user_id = me)) then
    raise exception 'That topic isn''t yours';
  end if;

  delete from public.plan_topics pt where pt.plan_id = set_my_plan_topics.plan_id and pt.user_id = me;
  insert into public.plan_topics (plan_id, user_id, topic_id) select set_my_plan_topics.plan_id, me, t from unnest(picked) t;
  update public.topics set last_used_at = now() where id = any (picked);
end;
$$;

revoke execute on function public.set_my_plan_topics(uuid, uuid[]) from public, anon;
grant execute on function public.set_my_plan_topics(uuid, uuid[]) to authenticated;

-- ---------- making a plan: the host's topics (several) ----------

drop function if exists public.create_plan(uuid, text, timestamptz, timestamptz, uuid, uuid[], boolean);

create or replace function public.create_plan(
  spot_id uuid,
  title text,
  starts_at timestamptz,
  ends_at timestamptz,
  topic_ids uuid[] default '{}',
  guest_ids uuid[] default '{}',
  repeats_weekly boolean default false
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  guests uuid[] := array(select distinct g from unnest(coalesce(guest_ids, '{}')) g where g <> me);
  picked uuid[] := array(select distinct t from unnest(coalesce(topic_ids, '{}')) t);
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
  if cardinality(picked) > 5 then
    raise exception 'Pick at most 5 topics';
  end if;
  if exists (select 1 from unnest(picked) t where not exists (select 1 from public.topics x where x.id = t and x.user_id = me)) then
    raise exception 'That topic isn''t yours';
  end if;
  if exists (select 1 from unnest(guests) g where not public.are_friends(me, g)) then
    raise exception 'You can only invite friends';
  end if;

  insert into public.plans (host_id, spot_id, title, starts_at, ends_at, repeats_weekly)
  values (me, create_plan.spot_id, btrim(create_plan.title),
          create_plan.starts_at, create_plan.ends_at, coalesce(create_plan.repeats_weekly, false))
  returning id into new_id;

  insert into public.plan_guests (plan_id, user_id, status, responded_at) values (new_id, me, 'going', now());
  insert into public.plan_guests (plan_id, user_id) select new_id, g from unnest(guests) g;

  insert into public.plan_topics (plan_id, user_id, topic_id) select new_id, me, t from unnest(picked) t;
  update public.topics set last_used_at = now() where id = any (picked);
  return new_id;
end;
$$;

revoke execute on function public.create_plan(uuid, text, timestamptz, timestamptz, uuid[], uuid[], boolean) from public, anon;
grant execute on function public.create_plan(uuid, text, timestamptz, timestamptz, uuid[], uuid[], boolean) to authenticated;

-- ---------- next week's plan: everyone keeps their topics ----------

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

  insert into public.plans (host_id, spot_id, title, starts_at, ends_at, repeats_weekly, repeated_from)
  values (old.host_id, old.spot_id, old.title,
          old.starts_at + make_interval(weeks => n), old.ends_at + make_interval(weeks => n),
          old.repeats_weekly, old.id)
  returning id into new_id;

  insert into public.plan_guests (plan_id, user_id, status, responded_at) values (new_id, old.host_id, 'going', now());
  insert into public.plan_guests (plan_id, user_id)
  select new_id, g.user_id
    from public.plan_guests g
   where g.plan_id = old.id and g.user_id <> old.host_id and g.status <> 'declined'
     and public.are_friends(old.host_id, g.user_id); -- still friends

  -- the same topics for everyone who's on next week's plan too
  insert into public.plan_topics (plan_id, user_id, topic_id)
  select new_id, pt.user_id, pt.topic_id
    from public.plan_topics pt
   where pt.plan_id = old.id
     and exists (select 1 from public.plan_guests g where g.plan_id = new_id and g.user_id = pt.user_id);
  return new_id;
end;
$$;

revoke execute on function public.next_week_plan(public.plans) from public, anon, authenticated;

alter table public.plans drop column if exists topic_id;
