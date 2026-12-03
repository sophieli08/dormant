-- Messages: unsend, delete for me, and "typing…" (after 20261203000033_messages.sql).
--
--   Unsend         your own text or GIF, any time. Its words or GIF are erased from the database, and
--                  both of you see "You unsent a message" / "Alex unsent a message" in its place.
--   Delete for me  any message in your chat, for you only: the other person still has it.
--                  Once both of you have deleted a message, the row itself is removed.
--   Typing         a private Realtime channel per chat, "typing:<id>:<id>" (the two ids sorted),
--                  that only the two people in the chat (who must be friends) can join.
--
-- Both go through functions below; the app still can't update messages directly.

alter table public.messages
  add column if not exists unsent_at timestamptz,
  add column if not exists deleted_by_sender boolean not null default false,
  add column if not exists deleted_by_recipient boolean not null default false;

-- An unsent message keeps its kind but has no words or GIF left. Swap the "what a message holds"
-- check from the first migration (unnamed there, so found by what it says) for one that allows that.
do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.messages'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) like '%giphy%'
       and conname <> 'messages_content'
  loop
    execute format('alter table public.messages drop constraint %I', c.conname);
  end loop;
end;
$$;

alter table public.messages drop constraint if exists messages_content;
alter table public.messages add constraint messages_content check (
  (unsent_at is not null and kind in ('text', 'gif') and body is null and gif is null)
  or (unsent_at is null and (
    (kind = 'text' and body is not null and gif is null)
    or (kind = 'gif' and gif is not null and body is null
        and gif->>'url' ~ '^https://media[0-9]*\.giphy\.com/')
    or (kind = 'plan' and body is null and gif is null)
  ))
);

-- What you've deleted for yourself is gone from every read: the chat, the chat list, unread counts
-- and Realtime all use this rule.
drop policy if exists "Read your own messages" on public.messages;
create policy "Read your own messages"
  on public.messages for select to authenticated
  using (
    (sender_id = (select auth.uid()) and not deleted_by_sender)
    or (recipient_id = (select auth.uid()) and not deleted_by_recipient)
  );

-- ---------- unsend ----------
create or replace function public.unsend_message(message_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.messages
     set unsent_at = now(), body = null, gif = null
   where id = message_id
     and sender_id = (select auth.uid())
     and kind in ('text', 'gif')
     and unsent_at is null;
  if not found and not exists (
    select 1 from public.messages
     where id = message_id and sender_id = (select auth.uid()) and unsent_at is not null
  ) then
    raise exception 'You can only unsend your own messages';
  end if;
end;
$$;

revoke execute on function public.unsend_message(uuid) from public, anon;
grant execute on function public.unsend_message(uuid) to authenticated;

-- ---------- delete for me ----------
create or replace function public.delete_message(message_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'Log in first';
  end if;
  update public.messages
     set deleted_by_sender = deleted_by_sender or sender_id = me,
         deleted_by_recipient = deleted_by_recipient or recipient_id = me
   where id = message_id and me in (sender_id, recipient_id);
  -- nobody can see it any more: drop it
  delete from public.messages
   where id = message_id and deleted_by_sender and deleted_by_recipient;
end;
$$;

revoke execute on function public.delete_message(uuid) from public, anon;
grant execute on function public.delete_message(uuid) to authenticated;

-- ---------- the chat list ----------
-- As before, plus whether the last message was unsent. Unsent messages don't count as unread.
drop function if exists public.my_conversations();
create function public.my_conversations()
returns table (friend_id uuid, last_kind text, last_body text, last_from_me boolean, last_at timestamptz, unread integer, last_unsent boolean)
language sql stable security invoker set search_path = ''
as $$
  with mine as (
    select m.*, case when m.sender_id = (select auth.uid()) then m.recipient_id else m.sender_id end as other
      from public.messages m
     where (select auth.uid()) in (m.sender_id, m.recipient_id)
  ),
  latest as (
    select distinct on (other) other, kind, body, sender_id, created_at, unsent_at
      from mine
     order by other, created_at desc
  )
  select l.other,
         l.kind,
         l.body,
         l.sender_id = (select auth.uid()),
         l.created_at,
         (select count(*)::integer
            from mine x
           where x.other = l.other
             and x.recipient_id = (select auth.uid())
             and x.unsent_at is null
             and x.created_at > coalesce(
               (select r.read_at from public.message_reads r
                 where r.user_id = (select auth.uid()) and r.friend_id = l.other),
               '-infinity'::timestamptz)),
         l.unsent_at is not null
    from latest l
   order by l.created_at desc;
$$;

revoke execute on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;

-- ---------- typing ----------
-- Who may use a Realtime topic "typing:<a>:<b>": only a or b, and only while they're friends.
create or replace function public.can_use_typing_topic(topic text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  parts text[];
  a uuid;
  b uuid;
begin
  if topic is null or topic !~ '^typing:[0-9a-f-]{36}:[0-9a-f-]{36}$' then
    return false;
  end if;
  parts := string_to_array(topic, ':');
  begin
    a := parts[2]::uuid;
    b := parts[3]::uuid;
  exception when others then
    return false;
  end;
  return a < b
     and (select auth.uid()) in (a, b)
     and public.are_friends(a, b);
end;
$$;

revoke execute on function public.can_use_typing_topic(text) from public, anon;
grant execute on function public.can_use_typing_topic(text) to authenticated;

drop policy if exists "Hear typing in your chats" on realtime.messages;
create policy "Hear typing in your chats"
  on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and public.can_use_typing_topic((select realtime.topic())));

drop policy if exists "Send typing in your chats" on realtime.messages;
create policy "Send typing in your chats"
  on realtime.messages for insert to authenticated
  with check (realtime.messages.extension = 'broadcast' and public.can_use_typing_topic((select realtime.topic())));
