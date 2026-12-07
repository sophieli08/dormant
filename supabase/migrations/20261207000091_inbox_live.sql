-- Live notifications go only to the people they're for. The app used to hear every change to
-- comments, likes, reactions, friendships, tags and group members that it could see, and Realtime
-- sends deletes to everyone (it can't check who may see a row that's gone), so one person taking
-- back a reaction or unfriending someone made every open app reload its notifications.
--
-- Now the database announces "something changed" on a private channel per person,
-- inbox:<user id>, that only that person can hear, and only to the people a change is about:
--   a comment: the post's owner, and the person it replies to
--   a like on a comment: the comment's author
--   a reaction: the post's owner
--   a friend request or friendship: both people
--   a tag: the person tagged, and the session's owner
--   joining, leaving or being invited to a group: everyone in the group (names and counts change)
-- The announcement carries nothing; the app reloads its notifications.

create or replace function public.announce_to_inbox()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  actor uuid := nullif(r ->> 'user_id', '')::uuid;
  people uuid[] := '{}';
  person uuid;
begin
  begin
    if tg_table_name = 'post_comments' then
      people := array[
        (select s.user_id from public.study_sessions s where s.id = (r ->> 'session_id')::uuid),
        (select c.user_id from public.post_comments c where c.id = nullif(r ->> 'parent_id', '')::uuid),
        (select c.user_id from public.post_comments c where c.id = nullif(r ->> 'reply_to_id', '')::uuid)
      ];
    elsif tg_table_name = 'comment_likes' then
      people := array[(select c.user_id from public.post_comments c where c.id = (r ->> 'comment_id')::uuid)];
    elsif tg_table_name = 'post_reactions' then
      people := array[(select s.user_id from public.study_sessions s where s.id = (r ->> 'session_id')::uuid)];
    elsif tg_table_name = 'friendships' then
      people := array[(r ->> 'user_id')::uuid, (r ->> 'friend_id')::uuid];
      actor := null; -- both people's lists change
    elsif tg_table_name = 'session_mates' then
      people := array[(r ->> 'user_id')::uuid,
                      (select s.user_id from public.study_sessions s where s.id = (r ->> 'session_id')::uuid)];
      actor := null;
    elsif tg_table_name = 'group_members' then
      people := array(select m.user_id from public.group_members m where m.group_id = (r ->> 'group_id')::uuid)
                || (r ->> 'user_id')::uuid;
      actor := null;
    end if;

    for person in select distinct p from unnest(people) p where p is not null and p is distinct from actor loop
      perform realtime.send('{}'::jsonb, 'changed', 'inbox:' || person::text, true);
    end loop;
  exception when others then
    null; -- a live update is a nice-to-have: never let it stop the change itself
  end;
  return null;
end;
$$;

revoke execute on function public.announce_to_inbox() from public, anon, authenticated;

drop trigger if exists announce_to_inbox on public.post_comments;
create trigger announce_to_inbox after insert or delete on public.post_comments
  for each row execute function public.announce_to_inbox();

drop trigger if exists announce_to_inbox on public.comment_likes;
create trigger announce_to_inbox after insert or delete on public.comment_likes
  for each row execute function public.announce_to_inbox();

drop trigger if exists announce_to_inbox on public.post_reactions;
create trigger announce_to_inbox after insert or update or delete on public.post_reactions
  for each row execute function public.announce_to_inbox();

drop trigger if exists announce_to_inbox on public.friendships;
create trigger announce_to_inbox after insert or update or delete on public.friendships
  for each row execute function public.announce_to_inbox();

drop trigger if exists announce_to_inbox on public.session_mates;
create trigger announce_to_inbox after insert or update or delete on public.session_mates
  for each row execute function public.announce_to_inbox();

drop trigger if exists announce_to_inbox on public.group_members;
create trigger announce_to_inbox after insert or update or delete on public.group_members
  for each row execute function public.announce_to_inbox();

drop policy if exists "Hear your own notifications" on realtime.messages;
create policy "Hear your own notifications"
  on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and (select realtime.topic()) = 'inbox:' || (select auth.uid())::text);

-- The app no longer listens to these tables' row changes (each one cost a permission check per
-- listener). Messages, sessions and reads still go out that way.
do $$
declare
  t text;
begin
  foreach t in array array['post_comments', 'comment_likes', 'post_reactions', 'friendships', 'session_mates', 'group_members'] loop
    if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime drop table public.%I', t);
    end if;
  end loop;
end;
$$;
