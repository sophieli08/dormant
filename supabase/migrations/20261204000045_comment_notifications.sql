-- Comment notifications: the Comments card on the Friends tab, and the red count on its tab icon.
-- You hear about:
--   - comments on your own timelapse posts
--   - comments after yours on someone else's post (a reply to the conversation you're in)
-- but never your own comments. Which comments you can see at all is still post_comments' own rule
-- (posts you can see: 20261203000028_feed.sql), since the function runs with your access.
--
--   comment_reads             when you last looked at the card: comments after it are unread
--   my_comment_notifications  the newest ones (at most 100), each marked unread or not
--   mark_comments_read        you've seen them (opening the Friends tab)

create table if not exists public.comment_reads (
  user_id uuid primary key default auth.uid() references public.profiles on delete cascade,
  read_at timestamptz not null default now()
);
alter table public.comment_reads enable row level security;

drop policy if exists "Your own comment read marker" on public.comment_reads;
create policy "Your own comment read marker"
  on public.comment_reads for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.comment_reads to authenticated;

-- "comments after yours on this post"
create index if not exists post_comments_user_session on public.post_comments (user_id, session_id, created_at);

create or replace function public.my_comment_notifications(max_rows integer default 30)
returns table (
  id uuid, session_id uuid, body text, created_at timestamptz, unread boolean,
  commenter_id uuid, commenter_name text, commenter_avatar_url text,
  post_owner_id uuid, post_owner_name text
)
language sql stable security invoker set search_path = ''
as $$
  select c.id, c.session_id, c.body, c.created_at,
         c.created_at > coalesce(
           (select r.read_at from public.comment_reads r where r.user_id = (select auth.uid())),
           '-infinity'::timestamptz),
         c.user_id, p.full_name, p.avatar_url,
         s.user_id, o.full_name
    from public.post_comments c
    join public.study_sessions s on s.id = c.session_id
    left join public.profiles p on p.id = c.user_id
    left join public.profiles o on o.id = s.user_id
   where c.user_id <> (select auth.uid())
     and (
       s.user_id = (select auth.uid())
       or exists (
         select 1 from public.post_comments mine
          where mine.session_id = c.session_id
            and mine.user_id = (select auth.uid())
            and mine.created_at < c.created_at
       )
     )
   order by c.created_at desc
   limit least(greatest(coalesce(max_rows, 30), 1), 100);
$$;

create or replace function public.mark_comments_read()
returns void
language sql security definer set search_path = ''
as $$
  insert into public.comment_reads (user_id, read_at)
  values ((select auth.uid()), now())
  on conflict (user_id) do update set read_at = excluded.read_at;
$$;

revoke execute on function public.my_comment_notifications(integer) from public, anon;
grant execute on function public.my_comment_notifications(integer) to authenticated;
revoke execute on function public.mark_comments_read() from public, anon;
grant execute on function public.mark_comments_read() to authenticated;

-- live: a new comment you can see → the card and the count update straight away (RLS decides which)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'post_comments'
  ) then
    alter publication supabase_realtime add table public.post_comments;
  end if;
end $$;
