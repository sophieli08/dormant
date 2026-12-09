-- Push notifications in the iOS app: direct and group messages, comments and replies, reactions,
-- friend requests (and accepted ones) and group invites arrive on your phone even when dormant is
-- closed. The app saves its push token (push_tokens); triggers here send each push through Expo's
-- push service (which hands them to Apple) with pg_net, so there's no server to run.
-- Nothing is sent between people where either blocked the other (blocked_between). A failed push
-- never stops the message or comment itself from saving.

create extension if not exists pg_net with schema extensions;

create table if not exists public.push_tokens (
  token text primary key,                 -- "ExponentPushToken[...]"
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  platform text not null default 'ios',
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;

drop policy if exists "push tokens: your own" on public.push_tokens;
create policy "push tokens: your own" on public.push_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

/** Saves this phone's token for you (a phone that changed accounts moves to the new one). */
create or replace function public.save_push_token(push_token text, device_platform text default 'ios')
returns void language sql security definer set search_path = '' as $$
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (push_token, (select auth.uid()), device_platform, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
$$;
revoke execute on function public.save_push_token(text, text) from public, anon;
grant execute on function public.save_push_token(text, text) to authenticated;

-- Sends one push to every phone of these people (up to 100 a request, Expo's limit).
create or replace function public.send_push(recipients uuid[], title text, body text, data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  batch jsonb;
begin
  for batch in
    select jsonb_agg(jsonb_build_object(
             'to', t.token, 'title', title, 'body', left(coalesce(body, ''), 180),
             'data', data, 'sound', 'default'))
      from (select token, (row_number() over ()) - 1 as n
              from public.push_tokens where user_id = any(recipients)) t
     group by t.n / 100
  loop
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := batch,
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb
    );
  end loop;
exception when others then
  null; -- pushes are an extra
end;
$$;
revoke execute on function public.send_push(uuid[], text, text, jsonb) from public, anon, authenticated;

create or replace function public.first_name(person uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(split_part(full_name, ' ', 1), ''), username, 'Someone') from public.profiles where id = person;
$$;
revoke execute on function public.first_name(uuid) from public, anon;

-- ---------- direct messages ----------
create or replace function public.push_direct_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.recipient_id = new.sender_id or public.blocked_between(new.sender_id, new.recipient_id) then return new; end if;
  perform public.send_push(
    array[new.recipient_id],
    public.first_name(new.sender_id),
    case new.kind
      when 'gif' then 'Sent a GIF'
      when 'post' then 'Shared a timelapse'
      when 'plan' then 'Sent a study plan'
      else coalesce(new.body, 'Sent a message')
    end,
    jsonb_build_object('url', '/messages/' || new.sender_id));
  return new;
exception when others then return new;
end;
$$;
drop trigger if exists push_direct_message on public.messages;
create trigger push_direct_message after insert on public.messages
  for each row execute function public.push_direct_message();

-- ---------- group messages (people's own: not the automatic activity and event lines) ----------
create or replace function public.push_group_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  group_name text;
  people uuid[];
begin
  if new.kind not in ('text', 'gif', 'plan', 'recap', 'post') or new.sender_id is null then return new; end if;
  select name into group_name from public.groups where id = new.group_id;
  select array_agg(m.user_id) into people
    from public.group_members m
   where m.group_id = new.group_id and m.status = 'member' and m.user_id <> new.sender_id
     and not public.blocked_between(new.sender_id, m.user_id);
  if people is null then return new; end if;
  perform public.send_push(
    people,
    coalesce(group_name, 'Your group'),
    public.first_name(new.sender_id) || ': ' || case new.kind
      when 'gif' then 'sent a GIF'
      when 'plan' then 'sent a study plan'
      when 'recap' then 'shared their recap'
      when 'post' then 'shared a timelapse'
      else coalesce(new.body, 'sent a message')
    end,
    jsonb_build_object('url', '/messages/group/' || new.group_id));
  return new;
exception when others then return new;
end;
$$;
drop trigger if exists push_group_message on public.group_messages;
create trigger push_group_message after insert on public.group_messages
  for each row execute function public.push_group_message();

-- ---------- comments: to the post's owner, and to whoever it replies to ----------
create or replace function public.push_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  replied uuid;
  link jsonb := jsonb_build_object('url', '/post/' || new.session_id || '?comment=' || new.id);
begin
  select user_id into owner from public.study_sessions where id = new.session_id;
  select user_id into replied from public.post_comments where id = coalesce(new.reply_to_id, new.parent_id);
  if replied is not null and replied <> new.user_id and not public.blocked_between(new.user_id, replied) then
    perform public.send_push(array[replied], public.first_name(new.user_id) || ' replied to your comment', new.body, link);
  end if;
  if owner is not null and owner <> new.user_id and owner is distinct from replied and not public.blocked_between(new.user_id, owner) then
    perform public.send_push(array[owner], public.first_name(new.user_id) || ' commented on your timelapse', new.body, link);
  end if;
  return new;
exception when others then return new;
end;
$$;
drop trigger if exists push_comment on public.post_comments;
create trigger push_comment after insert on public.post_comments
  for each row execute function public.push_comment();

-- ---------- reactions to your timelapse ----------
create or replace function public.push_reaction() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
begin
  select user_id into owner from public.study_sessions where id = new.session_id;
  if owner is null or owner = new.user_id or public.blocked_between(new.user_id, owner) then return new; end if;
  perform public.send_push(array[owner], public.first_name(new.user_id) || ' reacted ' || new.emoji || ' to your timelapse', null,
    jsonb_build_object('url', '/post/' || new.session_id));
  return new;
exception when others then return new;
end;
$$;
drop trigger if exists push_reaction on public.post_reactions;
create trigger push_reaction after insert on public.post_reactions
  for each row execute function public.push_reaction();

-- ---------- friend requests, and requests accepted ----------
create or replace function public.push_friendship() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform public.send_push(array[new.friend_id], public.first_name(new.user_id) || ' wants to be friends', 'Tap to add them back.',
      jsonb_build_object('url', '/notifications'));
  elsif tg_op = 'UPDATE' and new.status = 'accepted' and old.status is distinct from 'accepted' then
    perform public.send_push(array[new.user_id], public.first_name(new.friend_id) || ' accepted your friend request', 'You can see when they’re studying now.',
      jsonb_build_object('url', '/person/' || new.friend_id));
  end if;
  return new;
exception when others then return new;
end;
$$;
drop trigger if exists push_friendship on public.friendships;
create trigger push_friendship after insert or update of status on public.friendships
  for each row execute function public.push_friendship();

-- ---------- group invites ----------
create or replace function public.push_group_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  group_name text;
begin
  if new.status <> 'invited' or new.invited_by is null or (tg_op = 'UPDATE' and old.status = 'invited') then return new; end if;
  if public.blocked_between(new.invited_by, new.user_id) then return new; end if;
  select name into group_name from public.groups where id = new.group_id;
  perform public.send_push(array[new.user_id], public.first_name(new.invited_by) || ' invited you to ' || coalesce(group_name, 'a group'), null,
    jsonb_build_object('url', '/notifications'));
  return new;
exception when others then return new;
end;
$$;
drop trigger if exists push_group_invite on public.group_members;
create trigger push_group_invite after insert or update of status on public.group_members
  for each row execute function public.push_group_invite();
