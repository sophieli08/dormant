-- Instagram-style comments and reactions on timelapse posts, and one Notifications list for all of it.
--
--   post_comments.parent_id    a reply belongs to a top-level comment (threads are one level deep:
--                              replying to a reply joins the same thread)
--   post_comments.reply_to_id  the comment it answers ("@Ryan"), when it's a reply
--   comment_likes              a heart on a comment (one per person per comment)
--   post_reactions             an emoji on a timelapse post (one per person per post; double tap = ❤️)
--   my_notifications()         comments, replies, comment likes and reactions for you, newest first
--   mark_notifications_read()  you've seen them (comment_reads.read_at, from 20261204000045)
--
-- Who can see what follows the posts: anything on a post you can see (yours, or an accepted
-- friend's shared timelapse), the same as comments (20261203000028_feed.sql).
-- No new foreign key from post_comments to profiles, so `profile:profiles(...)` embeds stay unambiguous.

-- ---------- Replies ----------
alter table public.post_comments add column if not exists parent_id uuid references public.post_comments on delete cascade;
alter table public.post_comments add column if not exists reply_to_id uuid references public.post_comments on delete set null;
create index if not exists post_comments_parent on public.post_comments (parent_id) where parent_id is not null;
create index if not exists post_comments_reply_to on public.post_comments (reply_to_id) where reply_to_id is not null;
grant insert (session_id, body, parent_id, reply_to_id) on public.post_comments to authenticated;

-- A reply goes in its thread: same post, and under the top-level comment (replying to a reply
-- attaches to that reply's thread).
create or replace function public.post_comments_thread()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
declare answered public.post_comments;
begin
  if new.reply_to_id is null then
    new.parent_id := null;
    return new;
  end if;
  select * into answered from public.post_comments where id = new.reply_to_id;
  if not found or answered.session_id <> new.session_id then
    raise exception 'That comment is gone';
  end if;
  new.parent_id := coalesce(answered.parent_id, answered.id);
  return new;
end;
$$;

drop trigger if exists post_comments_thread on public.post_comments;
create trigger post_comments_thread before insert on public.post_comments
  for each row execute function public.post_comments_thread();

-- ---------- Comment likes ----------
create table if not exists public.comment_likes (
  comment_id uuid not null references public.post_comments on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists comment_likes_user on public.comment_likes (user_id);
alter table public.comment_likes enable row level security;

-- (the subquery on post_comments runs with your access: only comments on posts you can see)
drop policy if exists "Likes on comments you can see" on public.comment_likes;
create policy "Likes on comments you can see"
  on public.comment_likes for select to authenticated
  using (exists (select 1 from public.post_comments c where c.id = comment_id));

drop policy if exists "Like comments you can see" on public.comment_likes;
create policy "Like comments you can see"
  on public.comment_likes for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.post_comments c where c.id = comment_id));

drop policy if exists "Unlike your likes" on public.comment_likes;
create policy "Unlike your likes"
  on public.comment_likes for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, delete on public.comment_likes to authenticated;
grant insert (comment_id) on public.comment_likes to authenticated;

-- ---------- Reactions on posts ----------
create table if not exists public.post_reactions (
  session_id uuid not null references public.study_sessions on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  -- one emoji (a family or flag emoji is several characters); no letters, digits or spaces
  emoji text not null check (char_length(emoji) between 1 and 16 and emoji !~ '[[:alnum:][:space:]<>]'),
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
alter table public.post_reactions enable row level security;

drop policy if exists "Reactions on posts you can see" on public.post_reactions;
create policy "Reactions on posts you can see"
  on public.post_reactions for select to authenticated
  using (exists (select 1 from public.study_sessions s where s.id = session_id and s.timelapse_frames is not null));

drop policy if exists "React to posts you can see" on public.post_reactions;
create policy "React to posts you can see"
  on public.post_reactions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.study_sessions s where s.id = session_id and s.timelapse_frames is not null)
  );

drop policy if exists "Change your reaction" on public.post_reactions;
create policy "Change your reaction"
  on public.post_reactions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Take back your reaction" on public.post_reactions;
create policy "Take back your reaction"
  on public.post_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, delete on public.post_reactions to authenticated;
grant insert (session_id, emoji) on public.post_reactions to authenticated;
grant update (emoji, created_at) on public.post_reactions to authenticated;

-- React (or change your reaction) to a post. Runs with your access, so the rules above apply.
create or replace function public.react_to_post(session_id uuid, emoji text)
returns void
language sql security invoker set search_path = ''
as $$
  insert into public.post_reactions (session_id, emoji)
  values (react_to_post.session_id, btrim(react_to_post.emoji))
  on conflict (session_id, user_id) do update set emoji = excluded.emoji, created_at = now();
$$;
revoke execute on function public.react_to_post(uuid, text) from public, anon;
grant execute on function public.react_to_post(uuid, text) to authenticated;

-- ---------- Notifications ----------
-- kind:
--   comment        someone commented on your timelapse (or replied to someone else under it)
--   reply          someone replied to your comment (or in a thread you started)
--   also           someone commented after you on someone else's post (top-level comments only)
--   comment_like   someone liked your comment (body = your comment)
--   reaction       someone reacted to your timelapse with an emoji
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
    select 'r:' || r.session_id || ':' || r.user_id, 'reaction', r.session_id, null, null, r.emoji, r.created_at, r.user_id, s.user_id
      from public.post_reactions r
      join public.study_sessions s on s.id = r.session_id
     where s.user_id = (select id from me) and r.user_id <> (select id from me)
  )
  select n.id, n.kind, n.session_id, n.comment_id, n.body, n.emoji, n.created_at, n.created_at > (select at from seen),
         n.actor_id, a.full_name, a.avatar_url, n.owner_id, o.full_name
    from notes n
    left join public.profiles a on a.id = n.actor_id
    left join public.profiles o on o.id = n.owner_id
   order by n.created_at desc
   limit least(greatest(coalesce(max_rows, 40), 1), 100);
$$;

create or replace function public.mark_notifications_read()
returns void
language sql security definer set search_path = ''
as $$
  insert into public.comment_reads (user_id, read_at)
  values ((select auth.uid()), now())
  on conflict (user_id) do update set read_at = excluded.read_at;
$$;

revoke execute on function public.my_notifications(integer) from public, anon;
grant execute on function public.my_notifications(integer) to authenticated;
revoke execute on function public.mark_notifications_read() from public, anon;
grant execute on function public.mark_notifications_read() to authenticated;

-- live: new likes and reactions update the Notifications card and its count straight away
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'comment_likes') then
    alter publication supabase_realtime add table public.comment_likes;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'post_reactions') then
    alter publication supabase_realtime add table public.post_reactions;
  end if;
end $$;
