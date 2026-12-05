-- Speed (the app's speed check):
--   1. The feed and friend activity sort finished sessions by ended_at, newest first, 9-20 at a time.
--      With no index on ended_at, Postgres read every session in the app to find them.
--   2. Notifications read every comment, like and reaction ever made on your posts, then kept 40.
--      Now only the last 60 days (older ones were never going to be in the 40 shown anyway, and the
--      bell only counts new ones). Indexes let it jump straight to them.

create index if not exists study_sessions_ended on public.study_sessions (ended_at desc) where ended_at is not null;
create index if not exists study_sessions_user_ended on public.study_sessions (user_id, ended_at desc) where ended_at is not null;
create index if not exists post_comments_created on public.post_comments (created_at desc);
create index if not exists comment_likes_created on public.comment_likes (created_at desc);
create index if not exists post_reactions_session_created on public.post_reactions (session_id, created_at desc);

create or replace function public.my_notifications(max_rows integer default 40)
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
       and c.created_at > now() - interval '60 days'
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
       and l.created_at > now() - interval '60 days'
    union all
    select 'r:' || r.session_id || ':' || r.user_id || ':' || r.emoji, 'reaction', r.session_id, null, null, r.emoji, r.created_at, r.user_id, s.user_id, null, null
      from public.post_reactions r
      join public.study_sessions s on s.id = r.session_id
     where s.user_id = (select id from me) and r.user_id <> (select id from me)
       and r.created_at > now() - interval '60 days'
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
    union all
    -- someone invited you to a group (still waiting: Join / Decline)
    select 'g:' || gm.group_id, 'group_invite', null, null, g.name, null, gm.invited_at, gm.invited_by, null, null, null
      from public.group_members gm
      join public.groups g on g.id = gm.group_id
     where gm.user_id = (select id from me) and gm.status = 'invited' and gm.invited_by is not null
    union all
    -- someone asked to join your group with its link (Let in / No)
    select 'q:' || gm.group_id || ':' || gm.user_id, 'group_request', null, null, g.name, null, gm.invited_at, gm.user_id, null, null, null
      from public.group_members gm
      join public.groups g on g.id = gm.group_id
     where gm.status = 'requested' and g.owner_id = (select id from me)
    union all
    -- someone pitched one of their own spots for everyone's list: Sophie reviews them
    select 'p:' || sp.id, 'spot_pitch', null, null, s.name, null, sp.created_at, sp.user_id, null, null, null
      from public.spot_pitches sp
      left join public.spots s on s.id = sp.spot_id
      join public.profiles mine on mine.id = (select id from me) and mine.is_developer and mine.username = 'sophie'
     where sp.user_id <> mine.id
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

