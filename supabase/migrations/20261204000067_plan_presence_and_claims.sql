-- Two fixes:
--   1. Who's at a plan. The plan page and Home's "Happening now" read the guests' running sessions
--      straight from study_sessions. The rules there show a friend's running session only if they
--      share where they study and you're friends, so a host with "Share where I study" off (or a
--      guest who isn't your friend) showed as "not here yet" while sitting there. plan_presence()
--      tells the plan's own people who from the plan is at the plan's place right now. It only
--      covers people who said Going or Maybe (the host is always Going), only at the plan's place
--      (its spot, or another room of its building), and only around the plan's time (from 2 hours
--      before it starts to when it ends). That much they shared by saying they'd come. Where they
--      are any other time stays private.
--   2. "In your hours too" on a tag. It showed whenever any session of yours overlapped theirs at
--      all, even a few minutes somewhere else. Now it shows only when your session overlapping
--      theirs was in the same place ('counted'). A session of yours somewhere else gets 'elsewhere'
--      ("You were timing yourself somewhere else then"), not an "Add to my hours" button, which
--      would count those minutes twice. my_notifications is otherwise the same as 20261204000055.

-- ---------- 1. who's at a plan ----------

create or replace function public.plan_presence(plan_id uuid)
returns table (user_id uuid, full_name text, avatar_url text, minutes integer, paused boolean)
language sql stable security definer set search_path = ''
as $$
  select s.user_id, pr.full_name, pr.avatar_url,
         greatest(floor(extract(epoch from coalesce(s.paused_at, now()) - s.started_at) / 60 - s.paused_seconds / 60.0), 0)::int,
         s.paused_at is not null
    from public.plans p
    join public.plan_guests g on g.plan_id = p.id and g.status in ('going', 'maybe')
    join public.study_sessions s on s.user_id = g.user_id
    join public.profiles pr on pr.id = s.user_id
   where p.id = plan_presence.plan_id
     and public.can_see_plan(p.id)
     and now() between p.starts_at - interval '2 hours' and p.ends_at
     and s.ended_at is null
     and s.started_at > now() - interval '12 hours'
     and public.same_place(p.spot_id, s.spot_id);
$$;

revoke execute on function public.plan_presence(uuid) from public, anon;
grant execute on function public.plan_presence(uuid) to authenticated;

-- ---------- 2. "In your hours too" only for the same place ----------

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
             -- you timed yourself there too: it's in your hours
             when exists (select 1 from public.study_sessions o
                           where o.user_id = (select id from me) and public.sessions_overlap(o, s)
                             and public.same_place(o.spot_id, s.spot_id)) then 'counted'
             -- you were timing yourself somewhere else then: adding theirs would count it twice
             when exists (select 1 from public.study_sessions o
                           where o.user_id = (select id from me) and public.sessions_overlap(o, s)) then 'elsewhere'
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
