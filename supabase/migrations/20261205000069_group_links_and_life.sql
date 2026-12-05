-- Groups, part two: a way in, a reason to open them every day, and the chat catching up.
--
--   1. Invite link + QR code (like WhatsApp group links): /join/<code>. The owner chooses whether
--      people with it join straight away ('open') or ask and wait for a yes ('approve', the
--      default: joining shares your hours with everyone in it). Asking = group_members.status
--      'requested'. Whoever can invite can let people in; the owner can reset the link.
--   2. Owner controls: hand the group to someone else, delete it, and "only the owner can invite".
--   3. A group photo (the "group-photos" bucket). Anyone in the group can change it, like the name.
--   4. The chat: replies to one message, a reaction per person per message, "Seen by" (members can
--      read each other's read markers), sharing your timelapse into the chat (a 'post' card; people
--      in the group who aren't your friends can watch that one timelapse).
--   5. Activity lines ("Ryan locked in at Van Pelt", "Carol finished 2h 10m"), which each person can
--      mute per group, a weekly recap posted every Monday ("Last week: 41h together. Ryan won with
--      9h 20m 👑, Carol’s up 3h."), and the group streak (days in a row someone in it studied).
--   6. A group plan tags everyone in the group who was there, friends or not. Group-mates come first
--      in "People at Penn" ("In bome with you"), and profiles show the groups you share.
--   7. Live updates for everyone in the group: a session starting or ending (and someone reading the
--      chat) is announced on a private Realtime channel per group, "group-live:<group id>", that
--      only members can hear. Before, only friends' sessions arrived live.

-- ---------- 1. groups: link, join mode, owner-only invites, photo ----------

alter table public.groups add column if not exists invite_code text;
alter table public.groups add column if not exists join_mode text not null default 'approve';
alter table public.groups add column if not exists owner_only_invites boolean not null default false;
alter table public.groups add column if not exists photo_url text;
alter table public.groups drop constraint if exists groups_join_mode_check;
alter table public.groups add constraint groups_join_mode_check check (join_mode in ('open', 'approve'));
create unique index if not exists groups_invite_code on public.groups (invite_code) where invite_code is not null;

-- the link's code is only handed out by group_link() below, to people who can invite
revoke select on public.groups from anon, authenticated;
grant select (id, name, owner_id, created_at, join_mode, owner_only_invites, photo_url) on public.groups to authenticated;

alter table public.group_members drop constraint if exists group_members_status_check;
alter table public.group_members add constraint group_members_status_check check (status in ('invited', 'member', 'requested'));
-- hide "Ryan locked in at Van Pelt" lines in this group's chat (for you only)
alter table public.group_members add column if not exists mute_activity boolean not null default false;

-- You can invite people (and share the link, and let people in): you're in it, and either anyone
-- in it can invite or you're the owner.
create or replace function public.can_invite_to_group(g uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
      from public.groups x
      join public.group_members m on m.group_id = x.id and m.user_id = (select auth.uid()) and m.status = 'member'
     where x.id = g and (not x.owner_only_invites or x.owner_id = (select auth.uid()))
  );
$$;

revoke execute on function public.can_invite_to_group(uuid) from public, anon;
grant execute on function public.can_invite_to_group(uuid) to authenticated;

-- why you can't invite, in words
create or replace function public.check_can_invite(g uuid)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.in_group(g) then
    raise exception 'Join the group to invite people';
  end if;
  if not public.can_invite_to_group(g) then
    raise exception 'Only the group''s owner can invite people to it';
  end if;
end;
$$;

revoke execute on function public.check_can_invite(uuid) from public, anon, authenticated;

-- Just joined (an invite, the link, or a request let in): what was said before isn't unread, and
-- you're invited to the group's plans that haven't ended.
create or replace function public.welcome_to_group(g uuid, who uuid)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.group_reads (group_id, user_id, read_at) values (g, who, now())
  on conflict on constraint group_reads_pkey do update set read_at = excluded.read_at;
  insert into public.plan_guests (plan_id, user_id)
  select p.id, who from public.plans p where p.group_id = g and p.ends_at > now()
  on conflict do nothing;
$$;

revoke execute on function public.welcome_to_group(uuid, uuid) from public, anon, authenticated;

-- invite_to_group: only the owner when the owner says so. Asking to join and then being invited
-- by a friend lets you in. Otherwise the same as 20261205000068_groups.sql.
create or replace function public.invite_to_group(group_id uuid, user_ids uuid[])
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  invitees uuid[];
  asked uuid[];
  added int;
begin
  perform public.check_can_invite(invite_to_group.group_id);
  asked := array(
    select m.user_id from public.group_members m
     where m.group_id = invite_to_group.group_id and m.status = 'requested' and m.user_id = any (coalesce(user_ids, '{}'))
  );
  if cardinality(asked) > 0 then
    update public.group_members m set status = 'member', joined_at = now(), invited_by = me
     where m.group_id = invite_to_group.group_id and m.user_id = any (asked);
    perform public.group_event(invite_to_group.group_id, me, 'let ' || public.first_names(asked) || ' in');
    perform public.welcome_to_group(invite_to_group.group_id, a) from unnest(asked) a;
  end if;

  invitees := array(
    select distinct u from unnest(coalesce(user_ids, '{}')) u
     where u is not null and u <> me
       and not exists (select 1 from public.group_members m where m.group_id = invite_to_group.group_id and m.user_id = u)
  );
  if cardinality(invitees) = 0 then
    return cardinality(asked);
  end if;
  if exists (select 1 from unnest(invitees) u where not public.are_friends(me, u)) then
    raise exception 'You can only invite friends';
  end if;
  if (select count(*) from public.group_members m where m.group_id = invite_to_group.group_id) + cardinality(invitees) > 50 then
    raise exception 'A group can have at most 50 people';
  end if;

  insert into public.group_members (group_id, user_id, invited_by)
  select invite_to_group.group_id, u, me from unnest(invitees) u;
  get diagnostics added = row_count;
  perform public.group_event(invite_to_group.group_id, me, 'invited ' || public.first_names(invitees));
  return added + cardinality(asked);
end;
$$;

-- ---------- the invite link ----------

create or replace function public.new_group_code()
returns text
language sql volatile set search_path = ''
as $$
  select substr(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 14);
$$;

revoke execute on function public.new_group_code() from public, anon, authenticated;

-- The group's link code (made the first time someone asks), for people who can invite.
create or replace function public.group_link(group_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  code text;
begin
  perform public.check_can_invite(group_link.group_id);
  select g.invite_code into code from public.groups g where g.id = group_link.group_id;
  if code is null then
    update public.groups g set invite_code = public.new_group_code()
     where g.id = group_link.group_id and g.invite_code is null;
    select g.invite_code into code from public.groups g where g.id = group_link.group_id;
  end if;
  return code;
end;
$$;

revoke execute on function public.group_link(uuid) from public, anon;
grant execute on function public.group_link(uuid) to authenticated;

-- The owner makes a new link; the old one stops working. Returns the new code.
create or replace function public.reset_group_link(group_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  code text := public.new_group_code();
begin
  if not exists (select 1 from public.groups g where g.id = reset_group_link.group_id and g.owner_id = me) then
    raise exception 'Only the group''s owner can reset its link';
  end if;
  update public.groups g set invite_code = code where g.id = reset_group_link.group_id;
  perform public.group_event(reset_group_link.group_id, me, 'reset the invite link');
  return code;
end;
$$;

revoke execute on function public.reset_group_link(uuid) from public, anon;
grant execute on function public.reset_group_link(uuid) to authenticated;

-- What the link shows before you join: the group's name and photo, how many are in it, a few of
-- them (your friends first), which of your friends are in it, and whether you're already in it,
-- invited or waiting. Null if the link doesn't work (reset, or the group is gone).
create or replace function public.group_by_code(code text)
returns json
language sql stable security definer set search_path = ''
as $$
  select json_build_object(
           'id', g.id,
           'name', g.name,
           'photo_url', g.photo_url,
           'join_mode', g.join_mode,
           'member_count', (select count(*) from public.group_members m where m.group_id = g.id and m.status = 'member'),
           'members', coalesce((
             select json_agg(json_build_object('id', x.id, 'full_name', x.full_name, 'avatar_url', x.avatar_url) order by x.friend desc, x.joined_at)
               from (
                 select p.id, p.full_name, p.avatar_url, m.joined_at, public.are_friends((select auth.uid()), p.id) as friend
                   from public.group_members m
                   join public.profiles p on p.id = m.user_id
                  where m.group_id = g.id and m.status = 'member'
                  order by public.are_friends((select auth.uid()), p.id) desc, m.joined_at
                  limit 6
               ) x
           ), '[]'::json),
           'friend_names', coalesce((
             select json_agg(split_part(coalesce(nullif(btrim(p.full_name), ''), 'A friend'), ' ', 1) order by m.joined_at)
               from public.group_members m
               join public.profiles p on p.id = m.user_id
              where m.group_id = g.id and m.status = 'member' and public.are_friends((select auth.uid()), p.id)
           ), '[]'::json),
           'my_status', (select m.status from public.group_members m where m.group_id = g.id and m.user_id = (select auth.uid()))
         )
    from public.groups g
   where (select auth.uid()) is not null
     and g.invite_code = lower(btrim(group_by_code.code));
$$;

revoke execute on function public.group_by_code(text) from public, anon;
grant execute on function public.group_by_code(text) to authenticated;

-- Join with the link: straight in ('open', or you were invited anyway), or ask ('approve').
-- Returns {group_id, status}: 'member' or 'requested'.
create or replace function public.join_group_by_code(code text)
returns json
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  g public.groups;
  mine public.group_members;
begin
  if me is null then
    raise exception 'You are logged out';
  end if;
  select * into g from public.groups x where x.invite_code = lower(btrim(join_group_by_code.code));
  if g.id is null then
    raise exception 'This invite link doesn''t work anymore. Ask for a new one.';
  end if;
  select * into mine from public.group_members m where m.group_id = g.id and m.user_id = me;

  if mine.status = 'member' then
    return json_build_object('group_id', g.id, 'status', 'member');
  end if;
  if mine.user_id is null and (select count(*) from public.group_members m where m.group_id = g.id) >= 50 then
    raise exception 'This group is full: a group can have at most 50 people';
  end if;

  if g.join_mode = 'open' or mine.status = 'invited' then
    insert into public.group_members (group_id, user_id, status, joined_at)
    values (g.id, me, 'member', now())
    on conflict (group_id, user_id) do update set status = 'member', joined_at = now();
    perform public.group_event(g.id, me, case when mine.status = 'invited' then 'joined' else 'joined with the invite link' end);
    perform public.welcome_to_group(g.id, me);
    return json_build_object('group_id', g.id, 'status', 'member');
  end if;

  insert into public.group_members (group_id, user_id, status, invited_at)
  values (g.id, me, 'requested', now())
  on conflict (group_id, user_id) do nothing;
  return json_build_object('group_id', g.id, 'status', 'requested');
end;
$$;

revoke execute on function public.join_group_by_code(text) from public, anon;
grant execute on function public.join_group_by_code(text) to authenticated;

-- Let someone who asked in, or say no. (Taking back your own request: leave_group.)
create or replace function public.answer_join_request(group_id uuid, user_id uuid, accept boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  perform public.check_can_invite(answer_join_request.group_id);
  if not exists (
    select 1 from public.group_members m
     where m.group_id = answer_join_request.group_id and m.user_id = answer_join_request.user_id and m.status = 'requested'
  ) then
    raise exception 'This request is gone';
  end if;
  if not accept then
    delete from public.group_members m
     where m.group_id = answer_join_request.group_id and m.user_id = answer_join_request.user_id;
    return;
  end if;
  update public.group_members m
     set status = 'member', joined_at = now(), invited_by = me
   where m.group_id = answer_join_request.group_id and m.user_id = answer_join_request.user_id;
  perform public.group_event(answer_join_request.group_id, me, 'let ' || public.first_names(array[answer_join_request.user_id]) || ' in');
  perform public.welcome_to_group(answer_join_request.group_id, answer_join_request.user_id);
end;
$$;

revoke execute on function public.answer_join_request(uuid, uuid, boolean) from public, anon;
grant execute on function public.answer_join_request(uuid, uuid, boolean) to authenticated;

-- ---------- 2. owner controls ----------

-- The owner's settings: how the link works, and who can invite. Null leaves one as it is.
create or replace function public.update_group_settings(group_id uuid, join_mode text default null, owner_only_invites boolean default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.groups g where g.id = update_group_settings.group_id and g.owner_id = (select auth.uid())) then
    raise exception 'Only the group''s owner can change this';
  end if;
  if update_group_settings.join_mode is not null and update_group_settings.join_mode not in ('open', 'approve') then
    raise exception 'Unknown setting';
  end if;
  update public.groups g
     set join_mode = coalesce(update_group_settings.join_mode, g.join_mode),
         owner_only_invites = coalesce(update_group_settings.owner_only_invites, g.owner_only_invites)
   where g.id = update_group_settings.group_id;
end;
$$;

revoke execute on function public.update_group_settings(uuid, text, boolean) from public, anon;
grant execute on function public.update_group_settings(uuid, text, boolean) to authenticated;

-- "Make Ryan the owner"
create or replace function public.transfer_group(group_id uuid, user_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if not exists (select 1 from public.groups g where g.id = transfer_group.group_id and g.owner_id = me) then
    raise exception 'Only the group''s owner can do this';
  end if;
  if transfer_group.user_id = me then
    return;
  end if;
  if not exists (
    select 1 from public.group_members m
     where m.group_id = transfer_group.group_id and m.user_id = transfer_group.user_id and m.status = 'member'
  ) then
    raise exception 'They have to be in the group';
  end if;
  update public.groups g set owner_id = transfer_group.user_id where g.id = transfer_group.group_id;
  perform public.group_event(transfer_group.group_id, me, 'made ' || public.first_names(array[transfer_group.user_id]) || ' the owner');
end;
$$;

revoke execute on function public.transfer_group(uuid, uuid) from public, anon;
grant execute on function public.transfer_group(uuid, uuid) to authenticated;

-- The owner deletes the group: its chat, members and photo go; its plans stay as ordinary plans.
create or replace function public.delete_group(group_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.groups g where g.id = delete_group.group_id and g.owner_id = (select auth.uid())) then
    raise exception 'Only the group''s owner can delete it';
  end if;
  delete from public.groups g where g.id = delete_group.group_id;
end;
$$;

revoke execute on function public.delete_group(uuid) from public, anon;
grant execute on function public.delete_group(uuid) to authenticated;

-- Mute (or unmute) the "locked in" / "finished" lines in one of your groups, for you.
create or replace function public.mute_group_activity(group_id uuid, mute boolean)
returns void
language sql security definer set search_path = ''
as $$
  update public.group_members m set mute_activity = mute_group_activity.mute
   where m.group_id = mute_group_activity.group_id and m.user_id = (select auth.uid());
$$;

revoke execute on function public.mute_group_activity(uuid, boolean) from public, anon;
grant execute on function public.mute_group_activity(uuid, boolean) to authenticated;

-- ---------- 3. the group photo ----------
-- Files live in the public "group-photos" bucket at <group id>/<timestamp>.jpg. Anyone in the
-- group can add, replace and remove them.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('group-photos', 'group-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create or replace function public.can_edit_group_folder(folder text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
begin
  if folder is null or folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.in_group(folder::uuid);
end;
$$;

revoke execute on function public.can_edit_group_folder(text) from public, anon;
grant execute on function public.can_edit_group_folder(text) to authenticated;

drop policy if exists "group-photos: members upload" on storage.objects;
create policy "group-photos: members upload"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'group-photos' and public.can_edit_group_folder((storage.foldername(name))[1]));

drop policy if exists "group-photos: members update" on storage.objects;
create policy "group-photos: members update"
  on storage.objects for update to authenticated
  using (bucket_id = 'group-photos' and public.can_edit_group_folder((storage.foldername(name))[1]));

drop policy if exists "group-photos: members delete" on storage.objects;
create policy "group-photos: members delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'group-photos' and public.can_edit_group_folder((storage.foldername(name))[1]));

drop policy if exists "group-photos: members list" on storage.objects;
create policy "group-photos: members list"
  on storage.objects for select to authenticated
  using (bucket_id = 'group-photos' and public.can_edit_group_folder((storage.foldername(name))[1]));

-- Point the group at its new photo (one in its own folder), or none.
create or replace function public.set_group_photo(group_id uuid, url text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if not public.in_group(set_group_photo.group_id) then
    raise exception 'Join the group to change its photo';
  end if;
  if set_group_photo.url is not null
     and set_group_photo.url !~ ('^https://[^/]+/storage/v1/object/public/group-photos/' || set_group_photo.group_id::text || '/[0-9]+\.jpg$') then
    raise exception 'That photo isn''t this group''s';
  end if;
  update public.groups g set photo_url = set_group_photo.url where g.id = set_group_photo.group_id;
  perform public.group_event(set_group_photo.group_id, me,
    case when set_group_photo.url is null then 'removed the group photo' else 'changed the group photo' end);
end;
$$;

revoke execute on function public.set_group_photo(uuid, text) from public, anon;
grant execute on function public.set_group_photo(uuid, text) to authenticated;

-- ---------- 4. the chat ----------

-- 'post': a timelapse someone shared into the chat. 'activity': "locked in at Van Pelt",
-- "finished 2h 10m" (session_id: that session). 'recap': Monday's recap, from nobody.
alter table public.group_messages alter column sender_id drop not null;
alter table public.group_messages add column if not exists reply_to_id uuid references public.group_messages on delete set null;
alter table public.group_messages add column if not exists session_id uuid references public.study_sessions on delete cascade;

alter table public.group_messages drop constraint if exists group_messages_kind_check;
alter table public.group_messages add constraint group_messages_kind_check
  check (kind in ('text', 'gif', 'plan', 'event', 'post', 'activity', 'recap'));

alter table public.group_messages drop constraint if exists group_messages_content;
alter table public.group_messages add constraint group_messages_content check (
  (sender_id is not null or kind = 'recap')
  and (
    (unsent_at is not null and kind in ('text', 'gif') and body is null and gif is null)
    or (unsent_at is null and (
      (kind = 'text' and body is not null and gif is null)
      or (kind = 'gif' and gif is not null and body is null
          and gif->>'url' ~ '^https://media[0-9]*\.giphy\.com/')
      or (kind = 'plan' and body is null and gif is null)
      or (kind = 'event' and body is not null and gif is null)
      or (kind = 'post' and body is null and gif is null and session_id is not null)
      or (kind in ('activity', 'recap') and body is not null and gif is null)
    ))
  )
);

create unique index if not exists group_messages_one_post on public.group_messages (group_id, session_id) where kind = 'post';
create index if not exists group_messages_session on public.group_messages (session_id) where session_id is not null;

-- the message is in that group (for replies and reactions)
create or replace function public.group_message_in(message_id uuid, g uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.group_messages x where x.id = message_id and x.group_id = g);
$$;

revoke execute on function public.group_message_in(uuid, uuid) from public, anon;
grant execute on function public.group_message_in(uuid, uuid) to authenticated;

drop policy if exists "Members write in the group chat" on public.group_messages;
create policy "Members write in the group chat"
  on public.group_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and kind in ('text', 'gif')
    and public.in_group(group_id)
    and (reply_to_id is null or public.group_message_in(reply_to_id, group_id))
  );

grant insert (reply_to_id) on public.group_messages to authenticated;

-- Reactions: one per person per message (pick another to change it), like Instagram's DMs.
create table if not exists public.group_message_reactions (
  message_id uuid not null references public.group_messages on delete cascade,
  group_id uuid not null references public.groups on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index if not exists group_message_reactions_group on public.group_message_reactions (group_id);

alter table public.group_message_reactions enable row level security;

drop policy if exists "Members see reactions" on public.group_message_reactions;
create policy "Members see reactions"
  on public.group_message_reactions for select to authenticated
  using (public.in_group(group_id));

drop policy if exists "Members react" on public.group_message_reactions;
create policy "Members react"
  on public.group_message_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and public.in_group(group_id) and public.group_message_in(message_id, group_id));

drop policy if exists "Change your reaction" on public.group_message_reactions;
create policy "Change your reaction"
  on public.group_message_reactions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.in_group(group_id) and public.group_message_in(message_id, group_id));

drop policy if exists "Take back your reaction" on public.group_message_reactions;
create policy "Take back your reaction"
  on public.group_message_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.group_message_reactions from anon, authenticated;
grant select, insert, delete on public.group_message_reactions to authenticated;
grant update (emoji, created_at) on public.group_message_reactions to authenticated;

-- unsending takes its reactions with it. Otherwise the same as 20261205000068_groups.sql.
create or replace function public.unsend_group_message(message_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.group_messages
     set unsent_at = now(), body = null, gif = null
   where id = message_id
     and sender_id = (select auth.uid())
     and kind in ('text', 'gif')
     and unsent_at is null;
  if not found and not exists (
    select 1 from public.group_messages
     where id = message_id and sender_id = (select auth.uid()) and unsent_at is not null
  ) then
    raise exception 'You can only unsend your own messages';
  end if;
  delete from public.group_message_reactions r where r.message_id = unsend_group_message.message_id;
end;
$$;

-- "Seen by Ryan, Carol": everyone in a group can see when the others last read its chat
drop policy if exists "See when your group read the chat" on public.group_reads;
create policy "See when your group read the chat"
  on public.group_reads for select to authenticated
  using (public.in_group(group_id));

-- Share your posted timelapse into group chats. Returns how many chats it went to.
create or replace function public.share_post_to_groups(session_id uuid, group_ids uuid[])
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  sent int;
begin
  if not exists (
    select 1 from public.study_sessions s
     where s.id = share_post_to_groups.session_id and s.user_id = me
       and s.ended_at is not null and s.timelapse_frames is not null
  ) then
    raise exception 'You can only share your own posted timelapses';
  end if;
  if exists (select 1 from unnest(coalesce(group_ids, '{}')) g where not public.in_group(g)) then
    raise exception 'Join the group to share in it';
  end if;
  insert into public.group_messages (group_id, sender_id, kind, session_id)
  select distinct g, me, 'post', share_post_to_groups.session_id from unnest(coalesce(group_ids, '{}')) g
  on conflict (group_id, session_id) where kind = 'post' do nothing;
  get diagnostics sent = row_count;
  return sent;
end;
$$;

revoke execute on function public.share_post_to_groups(uuid, uuid[]) from public, anon;
grant execute on function public.share_post_to_groups(uuid, uuid[]) to authenticated;

-- Taking a timelapse off the feed takes it out of the group chats too.
create or replace function public.group_posts_on_unshare()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.group_messages c where c.kind = 'post' and c.session_id = new.id;
  return null;
end;
$$;

revoke execute on function public.group_posts_on_unshare() from public, anon, authenticated;

drop trigger if exists group_posts_on_unshare on public.study_sessions;
create trigger group_posts_on_unshare after update of timelapse_frames on public.study_sessions
  for each row when (old.timelapse_frames is not null and new.timelapse_frames is null)
  execute function public.group_posts_on_unshare();

-- You can watch a session's timelapse: yours, a friend's, or one shared into a group you're in.
create or replace function public.can_watch_session(session_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.study_sessions s
     where s.id = can_watch_session.session_id
       and s.timelapse_frames is not null
       and (s.user_id = (select auth.uid())
            or public.are_friends((select auth.uid()), s.user_id)
            or exists (select 1 from public.group_messages gm
                        where gm.session_id = s.id and gm.kind = 'post' and public.in_group(gm.group_id)))
  );
$$;

revoke execute on function public.can_watch_session(uuid) from public, anon;
grant execute on function public.can_watch_session(uuid) to authenticated;

-- the files of a timelapse shared into one of your groups (<owner>/<session>/<file>)
create or replace function public.can_watch_group_timelapse_file(path text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  parts text[] := string_to_array(path, '/');
  sid uuid;
begin
  if cardinality(parts) < 3 or parts[2] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  sid := parts[2]::uuid;
  return exists (
    select 1 from public.study_sessions s
     where s.id = sid and s.user_id::text = parts[1] and s.timelapse_frames is not null
       and exists (select 1 from public.group_messages gm
                    where gm.session_id = s.id and gm.kind = 'post' and public.in_group(gm.group_id))
  );
end;
$$;

revoke execute on function public.can_watch_group_timelapse_file(text) from public, anon;
grant execute on function public.can_watch_group_timelapse_file(text) to authenticated;

drop policy if exists "timelapses: shared into your groups" on storage.objects;
create policy "timelapses: shared into your groups"
  on storage.objects for select to authenticated
  using (bucket_id = 'timelapses' and public.can_watch_group_timelapse_file(name));

-- A timelapse you can watch, with what its card and player show. Null if you can't.
create or replace function public.shared_timelapse(session_id uuid)
returns json
language sql stable security definer set search_path = ''
as $$
  select json_build_object(
           'session_id', s.id,
           'user_id', s.user_id,
           'full_name', p.full_name,
           'avatar_url', p.avatar_url,
           'spot_name', public.group_spot_name(s.spot_id),
           'started_at', s.started_at,
           'ended_at', s.ended_at,
           'paused_seconds', s.paused_seconds,
           'frames', s.timelapse_frames,
           'video', s.timelapse_video,
           'topics', coalesce((
             select json_agg(json_build_object('id', t.id, 'name', t.name, 'color', t.color) order by t.name)
               from public.session_topics st join public.topics t on t.id = st.topic_id
              where st.session_id = s.id), '[]'::json),
           'friend', s.user_id = (select auth.uid()) or public.are_friends((select auth.uid()), s.user_id)
         )
    from public.study_sessions s
    join public.profiles p on p.id = s.user_id
   where s.id = shared_timelapse.session_id
     and public.can_watch_session(s.id);
$$;

revoke execute on function public.shared_timelapse(uuid) from public, anon;
grant execute on function public.shared_timelapse(uuid) to authenticated;

-- ---------- 5. activity lines, the weekly recap, the streak ----------

-- "45m", "2h", "2h 10m"
create or replace function public.short_duration(minutes integer)
returns text
language sql immutable set search_path = ''
as $$
  select case
           when minutes < 60 then minutes || 'm'
           when minutes % 60 = 0 then (minutes / 60) || 'h'
           else (minutes / 60) || 'h ' || (minutes % 60) || 'm'
         end;
$$;

-- A session started or ended: tell the group pages (live), and say so in the group chats.
--   - "locked in at Van Pelt": only if they share where they study; a spot someone added for
--     themselves (a dorm) isn't named.
--   - "finished 2h 10m": sessions of 10 minutes or more. A shorter one takes its "locked in" back.
create or replace function public.group_session_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  who uuid := coalesce(new.user_id, old.user_id);
  g uuid;
  place text;
  minutes int;
begin
  begin
    for g in select m.group_id from public.group_members m where m.user_id = who and m.status = 'member' loop
      perform realtime.send(jsonb_build_object('user_id', who), 'session', 'group-live:' || g::text, true);
    end loop;

    if tg_op = 'INSERT' and new.ended_at is null
       and exists (select 1 from public.profiles p where p.id = new.user_id and p.share_studying) then
      select case when s.created_by is null then s.name end into place from public.spots s where s.id = new.spot_id;
      insert into public.group_messages (group_id, sender_id, kind, body, session_id)
      select m.group_id, new.user_id, 'activity', case when place is null then 'locked in' else 'locked in at ' || place end, new.id
        from public.group_members m
       where m.user_id = new.user_id and m.status = 'member';
    elsif tg_op = 'UPDATE' and old.ended_at is null and new.ended_at is not null then
      minutes := round(public.session_hours(new) * 60);
      if minutes >= 10 then
        insert into public.group_messages (group_id, sender_id, kind, body, session_id)
        select m.group_id, new.user_id, 'activity', 'finished ' || public.short_duration(minutes), new.id
          from public.group_members m
         where m.user_id = new.user_id and m.status = 'member';
      else
        delete from public.group_messages x where x.session_id = new.id and x.kind = 'activity';
      end if;
    end if;
  exception when others then
    null; -- a chat line is a nice-to-have: never let it stop a session from saving
  end;
  return null;
end;
$$;

revoke execute on function public.group_session_activity() from public, anon, authenticated;

drop trigger if exists group_session_activity on public.study_sessions;
create trigger group_session_activity
after insert or delete or update of ended_at, paused_at, spot_id on public.study_sessions
for each row execute function public.group_session_activity();

-- someone read the chat: "Seen by" updates live
create or replace function public.group_read_live()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  begin
    perform realtime.send(jsonb_build_object('user_id', new.user_id), 'read', 'group-live:' || new.group_id::text, true);
  exception when others then
    null;
  end;
  return null;
end;
$$;

revoke execute on function public.group_read_live() from public, anon, authenticated;

drop trigger if exists group_read_live on public.group_reads;
create trigger group_read_live after insert or update on public.group_reads
  for each row execute function public.group_read_live();

-- the group's live channel: members only
create or replace function public.can_hear_group_topic(topic text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  g uuid;
begin
  if topic is null or topic !~ '^group-(typing|live):[0-9a-f-]{36}$' then
    return false;
  end if;
  begin
    g := split_part(topic, ':', 2)::uuid;
  exception when others then
    return false;
  end;
  return public.in_group(g);
end;
$$;

revoke execute on function public.can_hear_group_topic(text) from public, anon;
grant execute on function public.can_hear_group_topic(text) to authenticated;

drop policy if exists "Hear typing in your groups" on realtime.messages;
create policy "Hear typing in your groups"
  on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and public.can_hear_group_topic((select realtime.topic())));

-- Each member's finished minutes between two local (Philadelphia) times, by session start
create or replace function public.group_minutes_between(g uuid, from_local timestamp, to_local timestamp)
returns table (user_id uuid, minutes integer)
language sql stable security definer set search_path = ''
as $$
  select m.user_id, coalesce(round(sum(public.session_hours(s)) * 60), 0)::int
    from public.group_members m
    left join public.study_sessions s
      on s.user_id = m.user_id
     and s.ended_at is not null
     and (s.started_at at time zone 'America/New_York') >= group_minutes_between.from_local
     and (s.started_at at time zone 'America/New_York') < group_minutes_between.to_local
   where m.group_id = group_minutes_between.g and m.status = 'member'
   group by m.user_id;
$$;

revoke execute on function public.group_minutes_between(uuid, timestamp, timestamp) from public, anon, authenticated;

-- Days in a row someone in the group studied, up to today (or yesterday, if nobody has yet today).
create or replace function public.group_streak_of(g uuid)
returns json
language plpgsql stable security definer set search_path = ''
as $$
declare
  today date := (now() at time zone 'America/New_York')::date;
  days date[];
  d date;
  n int := 0;
  studied_today boolean;
begin
  select coalesce(array_agg(distinct (s.started_at at time zone 'America/New_York')::date), '{}')
    into days
    from public.group_members m
    join public.study_sessions s on s.user_id = m.user_id
   where m.group_id = g and m.status = 'member'
     and s.started_at > now() - interval '400 days'
     and (s.ended_at is not null or s.started_at > now() - interval '12 hours');
  studied_today := today = any (days);
  d := case when studied_today then today else today - 1 end;
  while d = any (days) loop
    n := n + 1;
    d := d - 1;
  end loop;
  return json_build_object('days', n, 'today', studied_today);
end;
$$;

revoke execute on function public.group_streak_of(uuid) from public, anon, authenticated;

create or replace function public.group_streak(group_id uuid)
returns json
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.in_group(group_streak.group_id) then
    raise exception 'Join the group to see its streak';
  end if;
  return public.group_streak_of(group_streak.group_id);
end;
$$;

revoke execute on function public.group_streak(uuid) from public, anon;
grant execute on function public.group_streak(uuid) to authenticated;

-- Monday's recap in every group of two or more that studied last week, once a week:
-- "Last week: 41h together. Ryan won with 9h 20m 👑, Carol’s up 3h. 🔥 12-day streak"
create or replace function public.post_weekly_recaps()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  this_week timestamp := date_trunc('week', now() at time zone 'America/New_York'); -- Monday
  g uuid;
  total int;
  winner record;
  riser record;
  streak int;
  line text;
  posted int := 0;
begin
  for g in
    select x.id from public.groups x
     where (select count(*) from public.group_members m where m.group_id = x.id and m.status = 'member') >= 2
       and not exists (
         select 1 from public.group_messages r
          where r.group_id = x.id and r.kind = 'recap' and r.created_at >= (this_week at time zone 'America/New_York'))
  loop
    select coalesce(sum(h.minutes), 0) into total from public.group_minutes_between(g, this_week - interval '7 days', this_week) h;
    continue when total = 0;

    select h.user_id, h.minutes into winner
      from public.group_minutes_between(g, this_week - interval '7 days', this_week) h
     order by h.minutes desc, h.user_id limit 1;

    select a.user_id, a.minutes - coalesce(b.minutes, 0) as up into riser
      from public.group_minutes_between(g, this_week - interval '7 days', this_week) a
      left join public.group_minutes_between(g, this_week - interval '14 days', this_week - interval '7 days') b on b.user_id = a.user_id
     where a.user_id <> winner.user_id and a.minutes - coalesce(b.minutes, 0) >= 30
     order by up desc, a.user_id limit 1;

    streak := (public.group_streak_of(g)->>'days')::int;

    line := 'Last week: '
         || case when total >= 600 then round(total / 60.0) || 'h' else public.short_duration(total) end
         || ' together. ' || public.first_names(array[winner.user_id]) || ' won with ' || public.short_duration(winner.minutes) || ' 👑'
         || coalesce(', ' || public.first_names(array[riser.user_id]) || '’s up ' || public.short_duration(riser.up), '')
         || '.'
         || case when streak >= 2 then ' 🔥 ' || streak || '-day streak' else '' end;

    insert into public.group_messages (group_id, sender_id, kind, body) values (g, null, 'recap', line);
    posted := posted + 1;
  end loop;
  return posted;
end;
$$;

revoke execute on function public.post_weekly_recaps() from public, anon, authenticated;

-- every Monday at 13:00 UTC (8 or 9 in the morning in Philadelphia)
do $$
begin
  create extension if not exists pg_cron;
exception when others then
  raise notice 'pg_cron is not available: %', sqlerrm;
end;
$$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('group-weekly-recaps', '0 13 * * 1', 'select public.post_weekly_recaps()');
  end if;
end;
$$;

-- ---------- your groups ----------

-- my_groups gains the photo, the owner's settings, whether you can invite, your activity mute,
-- people asking to join, and each person's friendship with you ('friends', 'sent' = you asked
-- them, 'received' = they asked you, 'none'), for "Add friend". "Locked in" lines don't count as
-- unread, and don't show as the last message to someone who muted them.
-- Otherwise the same as 20261205000068_groups.sql.
create or replace function public.my_groups()
returns json
language sql stable security invoker set search_path = ''
as $$
  with me as (select (select auth.uid()) as id),
  mine as (
    select m.group_id, m.status, m.invited_by, m.invited_at, m.joined_at, m.mute_activity
      from public.group_members m
     where m.user_id = (select id from me)
  )
  select coalesce(json_agg(t.item order by t.sort_at desc), '[]'::json)
    from (
      select json_build_object(
               'id', g.id,
               'name', g.name,
               'owner_id', g.owner_id,
               'photo_url', g.photo_url,
               'join_mode', g.join_mode,
               'owner_only_invites', g.owner_only_invites,
               'can_invite', mine.status = 'member' and (not g.owner_only_invites or g.owner_id = (select id from me)),
               'mute_activity', mine.mute_activity,
               'status', mine.status,
               'invited_at', mine.invited_at,
               'invited_by', mine.invited_by,
               'invited_by_name', ib.full_name,
               'members', (
                 select json_agg(json_build_object(
                          'id', p.id, 'full_name', p.full_name, 'username', p.username, 'avatar_url', p.avatar_url,
                          'status', m.status, 'invited_by', m.invited_by, 'asked_at', case when m.status = 'requested' then m.invited_at end,
                          'friend', case
                            when p.id = (select id from me) then null
                            when exists (select 1 from public.friendships f
                                          where f.status = 'accepted'
                                            and ((f.user_id = p.id and f.friend_id = (select id from me)) or (f.friend_id = p.id and f.user_id = (select id from me))))
                              then 'friends'
                            when exists (select 1 from public.friendships f where f.user_id = (select id from me) and f.friend_id = p.id) then 'sent'
                            when exists (select 1 from public.friendships f where f.user_id = p.id and f.friend_id = (select id from me)) then 'received'
                            else 'none'
                          end)
                          order by (m.status = 'member') desc, m.joined_at nulls last, p.full_name)
                   from public.group_members m
                   join public.profiles p on p.id = m.user_id
                  where m.group_id = g.id),
               'last', (
                 select json_build_object(
                          'kind', x.kind, 'body', x.body, 'sender_id', x.sender_id, 'sender_name', sp.full_name,
                          'at', x.created_at, 'unsent', x.unsent_at is not null)
                   from public.group_messages x
                   left join public.profiles sp on sp.id = x.sender_id
                  where x.group_id = g.id
                    and not (x.kind = 'activity' and mine.mute_activity)
                  order by x.created_at desc
                  limit 1),
               'unread', (
                 select count(*)
                   from public.group_messages x
                  where x.group_id = g.id
                    and x.sender_id is distinct from (select id from me)
                    and x.unsent_at is null
                    and x.kind not in ('event', 'activity')
                    and x.created_at > coalesce(
                      (select r.read_at from public.group_reads r where r.group_id = g.id and r.user_id = (select id from me)),
                      mine.joined_at,
                      '-infinity'::timestamptz))
             ) as item,
             greatest(
               coalesce((select max(x.created_at) from public.group_messages x
                          where x.group_id = g.id and not (x.kind = 'activity' and mine.mute_activity)), g.created_at),
               case when mine.status <> 'member' then mine.invited_at end
             ) as sort_at
        from mine
        join public.groups g on g.id = mine.group_id
        left join public.profiles ib on ib.id = mine.invited_by
    ) t;
$$;

-- The groups you and someone else are both in ("In bome with you").
create or replace function public.shared_groups(user_id uuid)
returns json
language sql stable security invoker set search_path = ''
as $$
  select coalesce(json_agg(json_build_object('id', g.id, 'name', g.name) order by g.name), '[]'::json)
    from public.group_members a
    join public.group_members b on b.group_id = a.group_id and b.user_id = shared_groups.user_id and b.status = 'member'
    join public.groups g on g.id = a.group_id
   where a.user_id = (select auth.uid()) and a.status = 'member' and shared_groups.user_id <> (select auth.uid());
$$;

revoke execute on function public.shared_groups(uuid) from public, anon;
grant execute on function public.shared_groups(uuid) to authenticated;

-- ---------- 6. group plans tag the group; group-mates come first in People at Penn ----------

-- A group's plan tags everyone in the group who was there, friends or not. Otherwise the same as
-- 20261204000066_no_guessing.sql.
create or replace function public.tag_plan_mates(s public.study_sessions)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.session_mates (session_id, user_id)
  select distinct s.id, other.user_id
    from public.plan_guests me
    join public.plans p on p.id = me.plan_id
    join public.plan_guests g on g.plan_id = p.id and g.user_id <> s.user_id and g.status in ('going', 'maybe')
    join public.study_sessions other on other.user_id = g.user_id
   where me.user_id = s.user_id
     and me.status in ('going', 'maybe')
     and public.same_place(p.spot_id, s.spot_id)
     and public.same_place(p.spot_id, other.spot_id)
     and p.starts_at < coalesce(s.ended_at, now()) + interval '2 hours'
     and p.ends_at > s.started_at - interval '2 hours'
     and public.sessions_overlap(s, other)
     and (
       public.are_friends(s.user_id, g.user_id)
       or (p.group_id is not null
           and exists (select 1 from public.group_members a where a.group_id = p.group_id and a.user_id = s.user_id and a.status = 'member')
           and exists (select 1 from public.group_members b where b.group_id = p.group_id and b.user_id = g.user_id and b.status = 'member'))
     )
  on conflict (session_id, user_id) do nothing;
$$;

-- Tagged-in-a-timelapse cards go to friends only: someone tagged by a group plan who isn't the
-- poster's friend can't open the post. Otherwise the same as 20261204000058_tagged_posts_in_dms.sql.
create or replace function public.send_post_cards(session_id uuid, tag_id uuid default null)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.messages (sender_id, recipient_id, kind, session_id)
  select s.user_id, m.user_id, 'post', s.id
    from public.session_mates m
    join public.study_sessions s on s.id = m.session_id
   where m.session_id = send_post_cards.session_id
     and (send_post_cards.tag_id is null or m.id = send_post_cards.tag_id)
     and s.timelapse_frames is not null
     and s.ended_at is not null
     and m.user_id <> s.user_id
     and public.are_friends(s.user_id, m.user_id)
  on conflict (session_id, recipient_id) where kind = 'post' do nothing;
$$;

-- people_to_add: people in your groups come first, with the groups ("In bome with you").
-- Otherwise the same as 20261204000064_people_to_add.sql.
create or replace function public.people_to_add(page_offset int default 0, page_size int default 30)
returns json
language sql stable security definer set search_path = ''
as $$
  with me as (
    select (select auth.uid()) as id
  ),
  mine as (
    select case when f.user_id = me.id then f.friend_id else f.user_id end as id
      from public.friendships f, me
     where f.status = 'accepted' and me.id in (f.user_id, f.friend_id)
  ),
  linked as (
    select case when f.user_id = me.id then f.friend_id else f.user_id end as id
      from public.friendships f, me
     where me.id in (f.user_id, f.friend_id)
  ),
  together as ( -- people in groups with you, and which
    select b.user_id as id, array_agg(distinct g.name order by g.name) as group_names
      from public.group_members a
      join public.group_members b on b.group_id = a.group_id and b.status = 'member'
      join public.groups g on g.id = a.group_id
      cross join me
     where a.user_id = me.id and a.status = 'member' and b.user_id <> me.id
     group by b.user_id
  ),
  people as (
    select p.id, p.full_name, p.avatar_url, p.username,
           coalesce(array_agg(q.full_name order by q.full_name) filter (where q.id is not null), '{}') as mutual_names
      from public.profiles p
      cross join me
      left join public.friendships f
        on f.status = 'accepted' and p.id in (f.user_id, f.friend_id)
       and (case when f.user_id = p.id then f.friend_id else f.user_id end) in (select id from mine)
      left join public.profiles q
        on q.id = case when f.user_id = p.id then f.friend_id else f.user_id end
     where me.id is not null
       and p.id <> me.id
       and p.id not in (select id from linked)
     group by p.id
  ),
  ranked as (
    select x.*, coalesce(t.group_names, '{}') as group_names
      from people x left join together t on t.id = x.id
  )
  select json_build_object(
    'total', (select count(*) from ranked),
    'people', coalesce((
      select json_agg(json_build_object(
               'id', x.id, 'full_name', x.full_name, 'avatar_url', x.avatar_url, 'username', x.username,
               'mutuals', cardinality(x.mutual_names), 'mutual_names', x.mutual_names[1:2],
               'group_names', x.group_names[1:2])
             order by cardinality(x.group_names) > 0 desc, cardinality(x.mutual_names) desc, lower(x.full_name), x.id)
        from (
          select * from ranked
           order by cardinality(group_names) > 0 desc, cardinality(mutual_names) desc, lower(full_name), id
          offset greatest(people_to_add.page_offset, 0)
           limit least(greatest(people_to_add.page_size, 1), 100)
        ) x
    ), '[]'::json)
  );
$$;

-- ---------- live updates ----------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'group_message_reactions'
  ) then
    alter publication supabase_realtime add table public.group_message_reactions;
  end if;
end;
$$;

-- ---------- notifications ----------

-- my_notifications gains 'group_request' for a group's owner: someone asked to join with the link
-- (body = the group's name, id = 'q:' + the group's id + ':' + theirs). Otherwise the same as
-- 20261205000068_groups.sql.
create or replace function public.my_notifications(max_rows integer default 40)
returns table (
  id text, kind text, session_id uuid, comment_id uuid, body text, emoji text, created_at timestamptz, unread boolean,
  actor_id uuid, actor_name text, actor_avatar_url text, post_owner_id uuid, post_owner_name text,
  minutes integer, claim text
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
    select 'c:' || n.id as id, n.kind, n.session_id, n.id as comment_id, n.body, null::text as emoji, n.created_at, n.actor_id, n.owner_id,
           null::integer as minutes, null::text as claim
      from comment_notes n where n.kind is not null
    union all
    select 'l:' || l.comment_id || ':' || l.user_id, 'comment_like', c.session_id, c.id, c.body, null, l.created_at, l.user_id, s.user_id, null, null
      from public.comment_likes l
      join public.post_comments c on c.id = l.comment_id
      join public.study_sessions s on s.id = c.session_id
     where c.user_id = (select id from me) and l.user_id <> (select id from me)
    union all
    select 'r:' || r.session_id || ':' || r.user_id || ':' || r.emoji, 'reaction', r.session_id, null, null, r.emoji, r.created_at, r.user_id, s.user_id, null, null
      from public.post_reactions r
      join public.study_sessions s on s.id = r.session_id
     where s.user_id = (select id from me) and r.user_id <> (select id from me)
    union all
    -- friend requests to you: waiting for you, or you accepted (then "You're now friends")
    select 'f:' || f.user_id || ':' || f.friend_id,
           case when f.status = 'pending' then 'friend_request' else 'now_friends' end,
           null, null, null, null, coalesce(case when f.status = 'accepted' then f.accepted_at end, f.created_at), f.user_id, null, null, null
      from public.friendships f
     where f.friend_id = (select id from me)
    union all
    -- your requests that were accepted
    select 'a:' || f.user_id || ':' || f.friend_id, 'friend_accepted', null, null, null, null, f.accepted_at, f.friend_id, null, null, null
      from public.friendships f
     where f.user_id = (select id from me) and f.status = 'accepted' and f.accepted_at is not null
    union all
    -- a friend tagged you on their session (not the mirror copies on your own sessions)
    select 'm:' || m.id, 'tagged',
           case when s.timelapse_frames is not null and s.ended_at is not null then s.id end,
           null, sp.name, null, m.created_at, s.user_id, s.user_id,
           case when s.ended_at is not null then round(public.session_hours(s) * 60)::integer end,
           case
             -- you timed yourself there too: it's in your hours
             when exists (select 1 from public.study_sessions o
                           where o.user_id = (select id from me) and public.sessions_overlap(o, s)
                             and public.same_place(o.spot_id, s.spot_id)) then 'counted'
             -- you were timing yourself somewhere else then: adding theirs would count it twice
             when exists (select 1 from public.study_sessions o
                           where o.user_id = (select id from me) and public.sessions_overlap(o, s)) then 'elsewhere'
             when s.ended_at is null then 'running'
             when s.ended_at >= now() - interval '7 days' then 'can_add'
           end
      from public.session_mates m
      join public.study_sessions s on s.id = m.session_id
      left join public.spots sp on sp.id = s.spot_id
     where m.user_id = (select id from me) and m.mirror_of is null and s.user_id <> (select id from me)
    union all
    -- the team hears about everyone who signs up after them
    select 'j:' || p.id, 'joined', null, null, null, null, p.created_at, p.id, null, null, null
      from public.profiles p
      join public.profiles mine on mine.id = (select id from me) and mine.is_developer
     where p.id <> mine.id and p.created_at > mine.created_at
    union all
    -- someone invited you to a group (still waiting: Join / Decline)
    select 'g:' || gm.group_id, 'group_invite', null, null, g.name, null, gm.invited_at, gm.invited_by, null, null, null
      from public.group_members gm
      join public.groups g on g.id = gm.group_id
     where gm.user_id = (select id from me) and gm.status = 'invited' and gm.invited_by is not null
    union all
    -- someone asked to join your group with its link (Let in / No)
    select 'q:' || gm.group_id || ':' || gm.user_id, 'group_request', null, null, g.name, null, gm.invited_at, gm.user_id, null, null, null
      from public.group_members gm
      join public.groups g on g.id = gm.group_id
     where gm.status = 'requested' and g.owner_id = (select id from me)
  )
  select n.id, n.kind, n.session_id, n.comment_id, n.body, n.emoji, n.created_at,
         n.kind <> 'now_friends' and n.created_at > (select at from seen),
         n.actor_id, a.full_name, a.avatar_url, n.owner_id, o.full_name, n.minutes, n.claim
    from notes n
    left join public.profiles a on a.id = n.actor_id
    left join public.profiles o on o.id = n.owner_id
   order by n.created_at desc
   limit least(greatest(coalesce(max_rows, 40), 1), 100);
$$;
