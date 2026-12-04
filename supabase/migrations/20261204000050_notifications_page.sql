-- Notifications get their own page (the bell on Home), like Instagram's:
--   - friend requests are in it too: a request to you ("Ryan sent you a friend request", with
--     Accept), which becomes "You're now friends" once you accept, and your requests being accepted
--   - opening the page marks everything read, so the one-by-one read marks from 20261204000049
--     go away again
-- Kinds now: comment, reply, also, comment_like, reaction, friend_request, now_friends, friend_accepted.

-- when a request was accepted (older friendships don't know, so they don't show up as news)
alter table public.friendships add column if not exists accepted_at timestamptz;

create or replace function public.friendships_accepted_at()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if new.status = 'accepted' and old.status is distinct from 'accepted' then
    new.accepted_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists friendships_accepted_at on public.friendships;
create trigger friendships_accepted_at before update on public.friendships
  for each row execute function public.friendships_accepted_at();

drop function if exists public.mark_notification_read(text);
drop table if exists public.notification_reads;

create or replace function public.mark_notifications_read()
returns void
language sql security definer set search_path = ''
as $$
  insert into public.comment_reads (user_id, read_at)
  values ((select auth.uid()), now())
  on conflict (user_id) do update set read_at = excluded.read_at;
$$;

-- live: a request arriving or being accepted shows up straight away (RLS: only your own)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'friendships') then
    alter publication supabase_realtime add table public.friendships;
  end if;
end $$;

-- Friend requests added. Otherwise the same as 20261204000047.
create or replace function public.my_notifications(max_rows integer default 40)
returns table (
  id text, kind text, session_id uuid, comment_id uuid, body text, emoji text, created_at timestamptz, unread boolean,
  actor_id uuid, actor_name text, actor_avatar_url text, post_owner_id uuid, post_owner_name text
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
    select 'c:' || n.id as id, n.kind, n.session_id, n.id as comment_id, n.body, null::text as emoji, n.created_at, n.actor_id, n.owner_id
      from comment_notes n where n.kind is not null
    union all
    select 'l:' || l.comment_id || ':' || l.user_id, 'comment_like', c.session_id, c.id, c.body, null, l.created_at, l.user_id, s.user_id
      from public.comment_likes l
      join public.post_comments c on c.id = l.comment_id
      join public.study_sessions s on s.id = c.session_id
     where c.user_id = (select id from me) and l.user_id <> (select id from me)
    union all
    select 'r:' || r.session_id || ':' || r.user_id || ':' || r.emoji, 'reaction', r.session_id, null, null, r.emoji, r.created_at, r.user_id, s.user_id
      from public.post_reactions r
      join public.study_sessions s on s.id = r.session_id
     where s.user_id = (select id from me) and r.user_id <> (select id from me)
    union all
    -- friend requests to you: waiting for you, or you accepted (then "You're now friends")
    select 'f:' || f.user_id || ':' || f.friend_id,
           case when f.status = 'pending' then 'friend_request' else 'now_friends' end,
           null, null, null, null, coalesce(case when f.status = 'accepted' then f.accepted_at end, f.created_at), f.user_id, null
      from public.friendships f
     where f.friend_id = (select id from me)
    union all
    -- your requests that were accepted
    select 'a:' || f.user_id || ':' || f.friend_id, 'friend_accepted', null, null, null, null, f.accepted_at, f.friend_id, null
      from public.friendships f
     where f.user_id = (select id from me) and f.status = 'accepted' and f.accepted_at is not null
  )
  select n.id, n.kind, n.session_id, n.comment_id, n.body, n.emoji, n.created_at,
         n.kind <> 'now_friends' and n.created_at > (select at from seen),
         n.actor_id, a.full_name, a.avatar_url, n.owner_id, o.full_name
    from notes n
    left join public.profiles a on a.id = n.actor_id
    left join public.profiles o on o.id = n.owner_id
   order by n.created_at desc
   limit least(greatest(coalesce(max_rows, 40), 1), 100);
$$;

