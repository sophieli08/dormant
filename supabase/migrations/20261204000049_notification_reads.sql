-- Notifications are read one at a time: each keeps its red dot until you open it, and "Mark all
-- read" clears the rest. (Before, opening the Friends tab marked everything read.)
--
--   notification_reads          the ones you've opened, by notification id ('c:<comment>', 'r:…')
--   comment_reads.read_at       still "everything before this is read" (Mark all read moves it)
--   mark_notification_read(id) opened one
--   mark_notifications_read()   Mark all read (and forgets the one-by-one marks it covers)

create table if not exists public.notification_reads (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  note_id text not null check (char_length(note_id) < 200),
  read_at timestamptz not null default now(),
  primary key (user_id, note_id)
);
alter table public.notification_reads enable row level security;
drop policy if exists "Your own read marks" on public.notification_reads;
create policy "Your own read marks"
  on public.notification_reads for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.notification_reads to authenticated;

create or replace function public.mark_notification_read(note_id text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notification_reads (user_id, note_id)
  values ((select auth.uid()), mark_notification_read.note_id)
  on conflict do nothing;
$$;
revoke execute on function public.mark_notification_read(text) from public, anon;
grant execute on function public.mark_notification_read(text) to authenticated;

create or replace function public.mark_notifications_read()
returns void
language sql security definer set search_path = ''
as $$
  insert into public.comment_reads (user_id, read_at)
  values ((select auth.uid()), now())
  on conflict (user_id) do update set read_at = excluded.read_at;
  delete from public.notification_reads where user_id = (select auth.uid());
$$;

-- Unread now also means "not opened". Otherwise the same as 20261204000047.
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
  )
  select n.id, n.kind, n.session_id, n.comment_id, n.body, n.emoji, n.created_at,
         n.created_at > (select at from seen)
           and not exists (select 1 from public.notification_reads nr where nr.user_id = (select id from me) and nr.note_id = n.id),
         n.actor_id, a.full_name, a.avatar_url, n.owner_id, o.full_name
    from notes n
    left join public.profiles a on a.id = n.actor_id
    left join public.profiles o on o.id = n.owner_id
   order by n.created_at desc
   limit least(greatest(coalesce(max_rows, 40), 1), 100);
$$;

