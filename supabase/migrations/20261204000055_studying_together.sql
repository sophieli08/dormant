-- Studying together: tag the friends you're working with on a session ("with Shaurya"), with or
-- without a study plan.
--
--   - You tag friends on your running session, or on a finished one afterwards (set_session_mates).
--   - Tagging works both ways: if the friend has a session at the same time, you show up on theirs
--     too ("mirror" tags), so both posts say who they were with.
--   - Plans tag by themselves: when a session starts or ends, everyone on a plan with you (going or
--     maybe) who was studying in the same place at the same time is tagged.
--   - Hours stay with your own timer. A tag is only a label; it never adds time to anyone by itself.
--     A friend who was tagged but wasn't timing themselves (they were in the video but never locked
--     in) can add the session to their own hours once it's over: join_tagged_session() copies its
--     times onto a session of theirs. They choose to; it doesn't happen on its own. Only within a
--     week, and only if they weren't timing anything of their own then, so nobody counts twice.

-- ---------- table ----------

create table if not exists public.session_mates (
  id uuid primary key default gen_random_uuid(), -- its own id, not (session_id, user_id): see 20261204000048
  session_id uuid not null references public.study_sessions on delete cascade,
  user_id uuid not null references public.profiles on delete cascade, -- the friend who was there
  mirror_of uuid references public.session_mates on delete cascade,   -- set on the friend's own session: the tag it mirrors
  created_at timestamptz not null default now(),
  constraint session_mates_once unique (session_id, user_id)
);
create index if not exists session_mates_user on public.session_mates (user_id, created_at desc);
create index if not exists session_mates_mirror on public.session_mates (mirror_of);

alter table public.session_mates enable row level security;

-- You see the tags on sessions you can see (your own and your friends'), and every tag of you.
drop policy if exists "Tags on sessions you can see" on public.session_mates;
create policy "Tags on sessions you can see"
  on public.session_mates for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.study_sessions s where s.id = session_id)
  );

-- Take a tag off your own session, or take yourself off someone else's.
drop policy if exists "Untag on your session, or untag yourself" on public.session_mates;
create policy "Untag on your session, or untag yourself"
  on public.session_mates for delete to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.study_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
  );

-- Tags are only added through set_session_mates() and the triggers below.
revoke all on public.session_mates from anon, authenticated;
grant select, delete on public.session_mates to authenticated;

-- ---------- helpers ----------

-- Two sessions overlap in time. A running one counts up to now (a forgotten one, up to 12 hours).
create or replace function public.sessions_overlap(a public.study_sessions, b public.study_sessions)
returns boolean
language sql stable set search_path = ''
as $$
  select a.started_at < coalesce(b.ended_at, least(now(), b.started_at + interval '12 hours'))
     and b.started_at < coalesce(a.ended_at, least(now(), a.started_at + interval '12 hours'));
$$;

-- Same place: the same spot, or two spots in the same building (Van Pelt's 6th floor and Moelis)
create or replace function public.same_place(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select a = b or exists (
    select 1 from public.spots x join public.spots y on y.building = x.building
     where x.id = a and y.id = b and x.building is not null
  );
$$;

revoke execute on function public.sessions_overlap(public.study_sessions, public.study_sessions) from public, anon;
revoke execute on function public.same_place(uuid, uuid) from public, anon;
grant execute on function public.sessions_overlap(public.study_sessions, public.study_sessions) to authenticated;
grant execute on function public.same_place(uuid, uuid) to authenticated;

-- ---------- mirror tags ----------

-- You tagged a friend: if they have a session at the same time, you're on theirs too.
create or replace function public.mirror_session_mate()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.session_mates (session_id, user_id, mirror_of)
  select theirs.id, mine.user_id, new.id
    from public.study_sessions mine
    join public.study_sessions theirs on theirs.user_id = new.user_id and theirs.id <> mine.id
   where mine.id = new.session_id
     and public.sessions_overlap(mine, theirs)
  on conflict (session_id, user_id) do nothing;
  return null;
end;
$$;

drop trigger if exists mirror_session_mate on public.session_mates;
create trigger mirror_session_mate after insert on public.session_mates
  for each row when (new.mirror_of is null) execute function public.mirror_session_mate();

-- ---------- plans tag by themselves ----------

-- Everyone on a plan with you (going or maybe) who studied in the same place while you did, around
-- the plan's time (the recap's hour either side), and is your friend.
create or replace function public.tag_plan_mates(s public.study_sessions)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.session_mates (session_id, user_id)
  select distinct s.id, other.user_id
    from public.plan_guests me
    join public.plans p on p.id = me.plan_id
    join public.plan_guests g on g.plan_id = p.id and g.user_id <> s.user_id and g.status in ('going', 'maybe')
    join public.study_sessions other on other.user_id = g.user_id
   where me.user_id = s.user_id
     and me.status in ('going', 'maybe')
     and p.starts_at < coalesce(s.ended_at, now()) + interval '1 hour'
     and p.ends_at > s.started_at - interval '1 hour'
     and public.sessions_overlap(s, other)
     and public.same_place(s.spot_id, other.spot_id)
     and public.are_friends(s.user_id, g.user_id)
  on conflict (session_id, user_id) do nothing;
$$;

revoke execute on function public.tag_plan_mates(public.study_sessions) from public, anon, authenticated;

-- A session starts (or is added from a tag): pick up tags already waiting for it (a friend tagged
-- you before you locked in), and plan mates. A session ends: plan mates again (more may have come).
create or replace function public.session_mates_on_session()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.session_mates (session_id, user_id, mirror_of)
    select new.id, theirs.user_id, m.id
      from public.session_mates m
      join public.study_sessions theirs on theirs.id = m.session_id
     where m.user_id = new.user_id
       and m.mirror_of is null
       and theirs.user_id <> new.user_id
       and public.sessions_overlap(new, theirs)
    on conflict (session_id, user_id) do nothing;
  end if;
  perform public.tag_plan_mates(new);
  return null;
end;
$$;

revoke execute on function public.mirror_session_mate() from public, anon, authenticated;
revoke execute on function public.session_mates_on_session() from public, anon, authenticated;

drop trigger if exists session_mates_on_start on public.study_sessions;
create trigger session_mates_on_start after insert on public.study_sessions
  for each row execute function public.session_mates_on_session();

drop trigger if exists session_mates_on_end on public.study_sessions;
create trigger session_mates_on_end after update of ended_at on public.study_sessions
  for each row when (old.ended_at is null and new.ended_at is not null)
  execute function public.session_mates_on_session();

-- ---------- tagging ----------

-- Who you were with on one of your sessions (running or finished): replaces the list. Friends
-- only, at most 10. Someone already on it because they tagged you stays if they're in the list.
create or replace function public.set_session_mates(session_id uuid, user_ids uuid[])
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  ids uuid[] := array(select distinct u from unnest(coalesce(set_session_mates.user_ids, '{}')) u where u is not null and u <> me);
begin
  if not exists (select 1 from public.study_sessions s where s.id = set_session_mates.session_id and s.user_id = me) then
    raise exception 'Session not found';
  end if;
  if cardinality(ids) > 10 then
    raise exception 'Tag at most 10 friends';
  end if;

  delete from public.session_mates m
   where m.session_id = set_session_mates.session_id and m.user_id <> all (ids);

  insert into public.session_mates (session_id, user_id)
  select set_session_mates.session_id, u from unnest(ids) u
   where public.are_friends(me, u)
  on conflict on constraint session_mates_once do nothing; -- not (session_id, …): that's also this function's argument
end;
$$;

revoke execute on function public.set_session_mates(uuid, uuid[]) from public, anon;
grant execute on function public.set_session_mates(uuid, uuid[]) to authenticated;

-- ---------- adding a tagged session to your hours ----------

-- You were tagged on a friend's session but weren't timing yourself: count it for you too. Copies
-- its spot, start, end and pauses onto a new finished session of yours (no timelapse, no topics).
-- Only once it's over, within a week, and only if you had no session of your own then.
create or replace function public.join_tagged_session(tag_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  theirs public.study_sessions;
  mine uuid;
begin
  select s.* into theirs
    from public.session_mates m
    join public.study_sessions s on s.id = m.session_id
   where m.id = join_tagged_session.tag_id and m.user_id = me and m.mirror_of is null and s.user_id <> me;
  if not found then
    raise exception 'That tag is gone';
  end if;
  if theirs.ended_at is null then
    raise exception 'You can add it once they end the session';
  end if;
  if theirs.ended_at < now() - interval '7 days' then
    raise exception 'That was more than a week ago';
  end if;
  if exists (select 1 from public.study_sessions o where o.user_id = me and public.sessions_overlap(o, theirs)) then
    raise exception 'That time is already in your hours';
  end if;

  insert into public.study_sessions (user_id, spot_id, started_at, ended_at, paused_seconds, mode)
  values (me, theirs.spot_id, theirs.started_at, theirs.ended_at, theirs.paused_seconds, 'open')
  returning id into mine;
  return mine;
end;
$$;

revoke execute on function public.join_tagged_session(uuid) from public, anon;
grant execute on function public.join_tagged_session(uuid) to authenticated;

-- ---------- live ----------

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'session_mates') then
    alter publication supabase_realtime add table public.session_mates;
  end if;
end $$;

-- ---------- notifications ----------
-- New kind 'tagged': "Sophie tagged you at Van Pelt". The notification's id is 'm:' + the tag's id
-- (for join_tagged_session), session_id is set only when the session is a post you can open, body
-- is the spot, and two new columns: minutes (the session's length once it's over) and claim:
--   'running'  they're still going and you aren't timing: you can add it once they end
--   'can_add'  it's over and you weren't timing: "Add to my hours"
--   'counted'  you were timing too, or already added it
--   null       too long ago to add
-- And 'joined', for the Dormant team only (profiles.is_developer): "Maya joined Dormant" for every
-- new account. The team is auto-friended with everyone (befriend_developers), and those friendships
-- start accepted, so no friend notification ever covered them.
-- Otherwise the same as 20261204000050.
drop function if exists public.my_notifications(integer);
create function public.my_notifications(max_rows integer default 40)
returns table (
  id text, kind text, session_id uuid, comment_id uuid, body text, emoji text, created_at timestamptz, unread boolean,
  actor_id uuid, actor_name text, actor_avatar_url text, post_owner_id uuid, post_owner_name text,
  minutes integer, claim text
)
language sql stable security invoker set search_path = ''
as $$
  with me as (select (select auth.uid()) as id),
  seen as (
    select coalesce((select r.read_at from public.comment_reads r where r.user_id = (select id from me)), '-infinity'::timestamptz) as at
  ),
  comment_notes as (
    select c.id, c.session_id, c.body, c.created_at, c.user_id as actor_id, s.user_id as owner_id,
           case
             when exists (select 1 from public.post_comments t
                           where t.id in (c.reply_to_id, c.parent_id) and t.user_id = (select id from me)) then 'reply'
             when s.user_id = (select id from me) then 'comment'
             when c.parent_id is null and exists (
               select 1 from public.post_comments mine
                where mine.session_id = c.session_id and mine.user_id = (select id from me) and mine.created_at < c.created_at
             ) then 'also'
           end as kind
      from public.post_comments c
      join public.study_sessions s on s.id = c.session_id
     where c.user_id <> (select id from me)
  ),
  notes as (
    select 'c:' || n.id as id, n.kind, n.session_id, n.id as comment_id, n.body, null::text as emoji, n.created_at, n.actor_id, n.owner_id,
           null::integer as minutes, null::text as claim
      from comment_notes n where n.kind is not null
    union all
    select 'l:' || l.comment_id || ':' || l.user_id, 'comment_like', c.session_id, c.id, c.body, null, l.created_at, l.user_id, s.user_id, null, null
      from public.comment_likes l
      join public.post_comments c on c.id = l.comment_id
      join public.study_sessions s on s.id = c.session_id
     where c.user_id = (select id from me) and l.user_id <> (select id from me)
    union all
    select 'r:' || r.session_id || ':' || r.user_id || ':' || r.emoji, 'reaction', r.session_id, null, null, r.emoji, r.created_at, r.user_id, s.user_id, null, null
      from public.post_reactions r
      join public.study_sessions s on s.id = r.session_id
     where s.user_id = (select id from me) and r.user_id <> (select id from me)
    union all
    -- friend requests to you: waiting for you, or you accepted (then "You're now friends")
    select 'f:' || f.user_id || ':' || f.friend_id,
           case when f.status = 'pending' then 'friend_request' else 'now_friends' end,
           null, null, null, null, coalesce(case when f.status = 'accepted' then f.accepted_at end, f.created_at), f.user_id, null, null, null
      from public.friendships f
     where f.friend_id = (select id from me)
    union all
    -- your requests that were accepted
    select 'a:' || f.user_id || ':' || f.friend_id, 'friend_accepted', null, null, null, null, f.accepted_at, f.friend_id, null, null, null
      from public.friendships f
     where f.user_id = (select id from me) and f.status = 'accepted' and f.accepted_at is not null
    union all
    -- a friend tagged you on their session (not the mirror copies on your own sessions)
    select 'm:' || m.id, 'tagged',
           case when s.timelapse_frames is not null and s.ended_at is not null then s.id end,
           null, sp.name, null, m.created_at, s.user_id, s.user_id,
           case when s.ended_at is not null then round(public.session_hours(s) * 60)::integer end,
           case
             when exists (select 1 from public.study_sessions o
                           where o.user_id = (select id from me) and public.sessions_overlap(o, s)) then 'counted'
             when s.ended_at is null then 'running'
             when s.ended_at >= now() - interval '7 days' then 'can_add'
           end
      from public.session_mates m
      join public.study_sessions s on s.id = m.session_id
      left join public.spots sp on sp.id = s.spot_id
     where m.user_id = (select id from me) and m.mirror_of is null and s.user_id <> (select id from me)
    union all
    -- the team hears about everyone who signs up after them
    select 'j:' || p.id, 'joined', null, null, null, null, p.created_at, p.id, null, null, null
      from public.profiles p
      join public.profiles mine on mine.id = (select id from me) and mine.is_developer
     where p.id <> mine.id and p.created_at > mine.created_at
  )
  select n.id, n.kind, n.session_id, n.comment_id, n.body, n.emoji, n.created_at,
         n.kind <> 'now_friends' and n.created_at > (select at from seen),
         n.actor_id, a.full_name, a.avatar_url, n.owner_id, o.full_name, n.minutes, n.claim
    from notes n
    left join public.profiles a on a.id = n.actor_id
    left join public.profiles o on o.id = n.owner_id
   order by n.created_at desc
   limit least(greatest(coalesce(max_rows, 40), 1), 100);
$$;

revoke execute on function public.my_notifications(integer) from public, anon;
grant execute on function public.my_notifications(integer) to authenticated;
