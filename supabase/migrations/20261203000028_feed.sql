-- The Feed (bottom of Home): your friends' timelapses, newest first, with comments.
-- A post is a finished session with a shared timelapse (study_sessions.timelapse_frames, see
-- 20261201000015_timelapse_sharing.sql). Timelapses are now posted automatically when you finish a
-- session; the person who posted can take it down, which takes the post off the feed.
--
--   post_comments   comments on a post
--
-- You can read and write comments on a post you can see: your own, or an accepted friend's. That
-- check uses study_sessions' own rules, so it's exactly the posts the feed shows you. You can
-- delete your comments, and the person who posted can delete any comment on their post.

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.study_sessions on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 280),
  created_at timestamptz not null default now()
);
create index if not exists post_comments_session on public.post_comments (session_id, created_at);

alter table public.post_comments enable row level security;

-- (the subqueries on study_sessions run with your own access, so they only find posts you can see)
drop policy if exists "Comments on posts you can see" on public.post_comments;
create policy "Comments on posts you can see"
  on public.post_comments for select to authenticated
  using (exists (select 1 from public.study_sessions s where s.id = session_id and s.timelapse_frames is not null));

drop policy if exists "Comment on posts you can see" on public.post_comments;
create policy "Comment on posts you can see"
  on public.post_comments for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.study_sessions s where s.id = session_id and s.timelapse_frames is not null)
  );

drop policy if exists "Delete your comments, or any on your post" on public.post_comments;
create policy "Delete your comments, or any on your post"
  on public.post_comments for delete to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.study_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
  );

grant select, delete on public.post_comments to authenticated;
grant insert (session_id, body) on public.post_comments to authenticated;
