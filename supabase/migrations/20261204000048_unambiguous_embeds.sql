-- Fix: 20261204000046/047 broke `profile:profiles(...)` embeds on study_sessions and post_comments.
-- PostgREST treats a table whose primary key is made of foreign keys to two tables as a link
-- between them (many-to-many), so post_reactions (session, person) and comment_likes (comment,
-- person) made "the person on this session / comment" ambiguous and those requests failed (PGRST201).
-- With their own id as the primary key and the old key as a unique constraint, they're plain
-- tables again: the same rules, and the same "already reacted / liked" error (23505).

alter table public.comment_likes drop constraint if exists comment_likes_pkey;
alter table public.comment_likes add column if not exists id uuid not null default gen_random_uuid();
alter table public.comment_likes add primary key (id);
alter table public.comment_likes add constraint comment_likes_once unique (comment_id, user_id);

alter table public.post_reactions drop constraint if exists post_reactions_pkey;
alter table public.post_reactions add column if not exists id uuid not null default gen_random_uuid();
alter table public.post_reactions add primary key (id);
alter table public.post_reactions add constraint post_reactions_once unique (session_id, user_id, emoji);

notify pgrst, 'reload schema';
