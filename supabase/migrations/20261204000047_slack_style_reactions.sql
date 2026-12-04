-- Reactions work like Slack's: anyone can put several emojis on a timelapse, one of each kind.
-- Each emoji shows as a chip with its count; tapping a chip adds or takes back your reaction with
-- that emoji. (20261204000046 had one reaction per person; nobody had reacted yet.)

alter table public.post_reactions drop constraint if exists post_reactions_pkey;
alter table public.post_reactions add primary key (session_id, user_id, emoji);

-- no changing a reaction any more: you add one or take it back
drop policy if exists "Change your reaction" on public.post_reactions;
revoke update on public.post_reactions from authenticated;
drop function if exists public.react_to_post(uuid, text);

-- at most 20 different emojis from one person on one post
create or replace function public.post_reactions_limit()
returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if (select count(*) from public.post_reactions r where r.session_id = new.session_id and r.user_id = new.user_id) >= 20 then
    raise exception 'That''s a lot of reactions';
  end if;
  return new;
end;
$$;
drop trigger if exists post_reactions_limit on public.post_reactions;
create trigger post_reactions_limit before insert on public.post_reactions
  for each row execute function public.post_reactions_limit();

-- Notifications: one per emoji (the id includes it). Otherwise the same as 20261204000046.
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
  select n.id, n.kind, n.session_id, n.comment_id, n.body, n.emoji, n.created_at, n.created_at > (select at from seen),
         n.actor_id, a.full_name, a.avatar_url, n.owner_id, o.full_name
    from notes n
    left join public.profiles a on a.id = n.actor_id
    left join public.profiles o on o.id = n.owner_id
   order by n.created_at desc
   limit least(greatest(coalesce(max_rows, 40), 1), 100);
$$;

