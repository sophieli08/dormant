-- Groups: a named circle of people ("bome", "CIS 1200 squad", "4th floor Harnwell") with its own
-- page and its own group chat.
--
--   groups          one per group: its name (required, 1–40 characters) and its owner
--   group_members   who's in it ('member') and who's been invited and hasn't answered ('invited')
--   group_messages  the group chat: texts, GIFs, plan cards, and small "Ryan joined" lines ('event')
--   group_reads     when you last read each group chat (unread counts)
--
-- Who can do what:
--   - Anyone in a group can invite their own friends to it, and rename it. Invites have to be
--     accepted: joining shares your hours and session history with everyone in the group, some of
--     whom may not be your friends. Until then you see only the group's name and who's in it.
--   - The owner (whoever made it; the longest-standing member if they leave) can remove people.
--     Anyone can leave. A group with nobody left in it is deleted.
--   - Members see each other's hours (the group leaderboard), finished sessions (the group's
--     history) and who's studying now, through the functions below. study_sessions' own rules
--     don't change: they still show only your own and your friends' sessions, so everything else
--     in the app (friends studying, activity, timelapses) is exactly as before. Timelapses stay
--     friends-only. Spots someone added for themselves (their dorm) show as "Their own spot" to
--     members who aren't their friends, and "studying now" respects "Who sees where I study".
--   - Only members read and write the group chat; Realtime uses the same rule.
--
-- Plans for a group (plans.group_id): everyone in the group is invited, friends or not, and the
-- invite shows up once as a card in the group chat (not as a DM to each). Inviting more people to
-- it can include anyone in the group. Someone who joins later is invited to the group's plans that
-- haven't ended yet. "Same time next week" keeps the group.

-- ---------- tables ----------

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  owner_id uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  status text not null default 'invited' check (status in ('invited', 'member')),
  invited_by uuid references public.profiles on delete set null,
  invited_at timestamptz not null default now(),
  joined_at timestamptz,
  primary key (group_id, user_id)
);
create index if not exists group_members_user on public.group_members (user_id);

create table if not exists public.group_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null default 'text' check (kind in ('text', 'gif', 'plan', 'event')),
  body text check (body is null or char_length(btrim(body)) between 1 and 1000),
  gif jsonb, -- {"url", "width", "height", "title"}
  plan_id uuid references public.plans on delete set null, -- null once the plan is cancelled
  created_at timestamptz not null default now(),
  unsent_at timestamptz,
  constraint group_messages_content check (
    (unsent_at is not null and kind in ('text', 'gif') and body is null and gif is null)
    or (unsent_at is null and (
      (kind = 'text' and body is not null and gif is null)
      or (kind = 'gif' and gif is not null and body is null
          and gif->>'url' ~ '^https://media[0-9]*\.giphy\.com/')
      or (kind = 'plan' and body is null and gif is null)
      or (kind = 'event' and body is not null and gif is null)
    ))
  )
);
create index if not exists group_messages_by_group on public.group_messages (group_id, created_at desc);

create table if not exists public.group_reads (
  group_id uuid not null references public.groups on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  read_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

alter table public.plans add column if not exists group_id uuid references public.groups on delete set null;
create index if not exists plans_group on public.plans (group_id) where group_id is not null;

-- ---------- who's in a group ----------

-- You're a member (not just invited). security definer so the policies below don't loop.
create or replace function public.in_group(g uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
     where m.group_id = g and m.user_id = (select auth.uid()) and m.status = 'member'
  );
$$;

-- You're a member, or invited (you can see its name and who's in it, to decide).
create or replace function public.can_see_group(g uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.group_members m where m.group_id = g and m.user_id = (select auth.uid()));
$$;

revoke execute on function public.in_group(uuid) from public, anon;
revoke execute on function public.can_see_group(uuid) from public, anon;
grant execute on function public.in_group(uuid) to authenticated;
grant execute on function public.can_see_group(uuid) to authenticated;

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_messages enable row level security;
alter table public.group_reads enable row level security;

drop policy if exists "See groups you're in or invited to" on public.groups;
create policy "See groups you're in or invited to"
  on public.groups for select to authenticated
  using (public.can_see_group(id));

drop policy if exists "See who's in your groups" on public.group_members;
create policy "See who's in your groups"
  on public.group_members for select to authenticated
  using (public.can_see_group(group_id));

drop policy if exists "Members read the group chat" on public.group_messages;
create policy "Members read the group chat"
  on public.group_messages for select to authenticated
  using (public.in_group(group_id));

drop policy if exists "Members write in the group chat" on public.group_messages;
create policy "Members write in the group chat"
  on public.group_messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and kind in ('text', 'gif') and public.in_group(group_id));

drop policy if exists "Your group read markers" on public.group_reads;
create policy "Your group read markers"
  on public.group_reads for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.in_group(group_id));

grant select on public.groups to authenticated;
grant select on public.group_members to authenticated;
grant select on public.group_messages to authenticated;
grant insert (group_id, kind, body, gif) on public.group_messages to authenticated;
grant select, insert, update on public.group_reads to authenticated;
-- no other writes: the functions below make, join, leave and rename groups

-- ---------- helpers ----------

-- "Ryan", "Ryan and Evan", "Ryan, Evan and Carol": first names for the chat's small lines
create or replace function public.first_names(ids uuid[])
returns text
language sql stable security definer set search_path = ''
as $$
  with n as (
    select split_part(coalesce(nullif(btrim(p.full_name), ''), 'Someone'), ' ', 1) as first,
           row_number() over (order by p.full_name, p.id) as i,
           count(*) over () as total
      from public.profiles p
     where p.id = any (ids)
  )
  select case
           when max(total) = 1 then max(first)
           else string_agg(first, ', ' order by i) filter (where i < total) || ' and ' || max(first) filter (where i = total)
         end
    from n;
$$;

-- a small line in the group chat: "<actor> <what>" ("Sophie created the group", "Ryan joined")
create or replace function public.group_event(g uuid, actor uuid, what text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.group_messages (group_id, sender_id, kind, body) values (g, actor, 'event', left(what, 1000));
$$;

revoke execute on function public.first_names(uuid[]) from public, anon, authenticated;
revoke execute on function public.group_event(uuid, uuid, text) from public, anon, authenticated;

-- names are trimmed and single-spaced; 1 to 40 characters
create or replace function public.clean_group_name(name text)
returns text
language plpgsql immutable set search_path = ''
as $$
declare
  clean text := regexp_replace(btrim(coalesce(name, '')), '\s+', ' ', 'g');
begin
  if clean = '' then
    raise exception 'Give your group a name';
  end if;
  if char_length(clean) > 40 then
    raise exception 'Group names are at most 40 characters';
  end if;
  return clean;
end;
$$;

revoke execute on function public.clean_group_name(text) from public, anon, authenticated;

-- ---------- making a group ----------

-- Makes a group with you in it and invites friends. Returns its id.
create or replace function public.create_group(name text, member_ids uuid[] default '{}')
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  clean text := public.clean_group_name(create_group.name);
  invitees uuid[] := array(select distinct m from unnest(coalesce(member_ids, '{}')) m where m is not null and m <> me);
  new_id uuid;
begin
  if me is null then
    raise exception 'You are logged out';
  end if;
  if cardinality(invitees) > 49 then
    raise exception 'A group can have at most 50 people';
  end if;
  if exists (select 1 from unnest(invitees) m where not public.are_friends(me, m)) then
    raise exception 'You can only invite friends';
  end if;
  if (select count(*) from public.groups g where g.owner_id = me) >= 30 then
    raise exception 'You can make at most 30 groups';
  end if;

  insert into public.groups (name, owner_id) values (clean, me) returning id into new_id;
  insert into public.group_members (group_id, user_id, status, invited_by, joined_at)
  values (new_id, me, 'member', me, now());
  perform public.group_event(new_id, me, 'created the group');

  if cardinality(invitees) > 0 then
    insert into public.group_members (group_id, user_id, invited_by) select new_id, m, me from unnest(invitees) m;
    perform public.group_event(new_id, me, 'invited ' || public.first_names(invitees));
  end if;
  return new_id;
end;
$$;

revoke execute on function public.create_group(text, uuid[]) from public, anon;
grant execute on function public.create_group(text, uuid[]) to authenticated;

-- Anyone in the group invites more of their own friends. Returns how many were invited.
create or replace function public.invite_to_group(group_id uuid, user_ids uuid[])
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  invitees uuid[];
  added int;
begin
  if not public.in_group(invite_to_group.group_id) then
    raise exception 'Join the group to invite people';
  end if;
  invitees := array(
    select distinct u from unnest(coalesce(user_ids, '{}')) u
     where u is not null and u <> me
       and not exists (select 1 from public.group_members m where m.group_id = invite_to_group.group_id and m.user_id = u)
  );
  if cardinality(invitees) = 0 then
    return 0;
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
  return added;
end;
$$;

revoke execute on function public.invite_to_group(uuid, uuid[]) from public, anon;
grant execute on function public.invite_to_group(uuid, uuid[]) to authenticated;

-- Join or decline an invite. Joining also invites you to the group's plans that haven't ended.
create or replace function public.respond_to_group(group_id uuid, join_group boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if not exists (
    select 1 from public.group_members m
     where m.group_id = respond_to_group.group_id and m.user_id = me and m.status = 'invited'
  ) then
    raise exception 'This invite is gone';
  end if;

  if not join_group then
    delete from public.group_members m where m.group_id = respond_to_group.group_id and m.user_id = me;
    return;
  end if;

  update public.group_members m
     set status = 'member', joined_at = now()
   where m.group_id = respond_to_group.group_id and m.user_id = me;
  perform public.group_event(respond_to_group.group_id, me, 'joined');
  -- what was said before you joined isn't unread
  insert into public.group_reads (group_id, user_id, read_at) values (respond_to_group.group_id, me, now())
  on conflict on constraint group_reads_pkey do update set read_at = excluded.read_at;
  insert into public.plan_guests (plan_id, user_id)
  select p.id, me from public.plans p
   where p.group_id = respond_to_group.group_id and p.ends_at > now()
  on conflict do nothing;
end;
$$;

revoke execute on function public.respond_to_group(uuid, boolean) from public, anon;
grant execute on function public.respond_to_group(uuid, boolean) to authenticated;

-- Leave a group (or take back an invite to you).
create or replace function public.leave_group(group_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if public.in_group(leave_group.group_id) then
    perform public.group_event(leave_group.group_id, me, 'left');
  end if;
  delete from public.group_members m where m.group_id = leave_group.group_id and m.user_id = me;
end;
$$;

revoke execute on function public.leave_group(uuid) from public, anon;
grant execute on function public.leave_group(uuid) to authenticated;

-- The owner removes someone (a member, or an invite nobody answered). Whoever sent an invite can
-- also take it back.
create or replace function public.remove_from_group(group_id uuid, user_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  target public.group_members;
  owner_of uuid := (select g.owner_id from public.groups g where g.id = remove_from_group.group_id);
begin
  select * into target from public.group_members m
   where m.group_id = remove_from_group.group_id and m.user_id = remove_from_group.user_id;
  if target.user_id is null then
    return; -- already gone
  end if;
  if not public.in_group(remove_from_group.group_id)
     or not (owner_of = me or (target.status = 'invited' and target.invited_by = me)) then
    raise exception 'Only the group''s owner can remove people';
  end if;
  if target.user_id = me then
    raise exception 'Leave the group instead';
  end if;
  if target.status = 'member' then
    perform public.group_event(remove_from_group.group_id, me, 'removed ' || public.first_names(array[target.user_id]));
  end if;
  delete from public.group_members m
   where m.group_id = remove_from_group.group_id and m.user_id = remove_from_group.user_id;
end;
$$;

revoke execute on function public.remove_from_group(uuid, uuid) from public, anon;
grant execute on function public.remove_from_group(uuid, uuid) to authenticated;

-- Anyone in the group renames it. Returns the name as saved.
create or replace function public.rename_group(group_id uuid, name text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  clean text := public.clean_group_name(rename_group.name);
begin
  if not public.in_group(rename_group.group_id) then
    raise exception 'Join the group to rename it';
  end if;
  if clean = (select g.name from public.groups g where g.id = rename_group.group_id) then
    return clean;
  end if;
  update public.groups g set name = clean where g.id = rename_group.group_id;
  perform public.group_event(rename_group.group_id, me, 'named the group “' || clean || '”');
  return clean;
end;
$$;

revoke execute on function public.rename_group(uuid, text) from public, anon;
grant execute on function public.rename_group(uuid, text) to authenticated;

-- Someone left, was removed, declined, or deleted their account: a group with nobody in it is
-- deleted, and a group whose owner left goes to whoever has been in it longest.
create or replace function public.group_member_gone()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.group_members m where m.group_id = old.group_id and m.status = 'member') then
    delete from public.groups g where g.id = old.group_id;
    return null;
  end if;
  update public.groups g
     set owner_id = (
       select m.user_id from public.group_members m
        where m.group_id = old.group_id and m.status = 'member'
        order by m.joined_at nulls last, m.user_id
        limit 1)
   where g.id = old.group_id and (g.owner_id is null or g.owner_id = old.user_id);
  return null;
end;
$$;

revoke execute on function public.group_member_gone() from public, anon, authenticated;

drop trigger if exists group_member_gone on public.group_members;
create trigger group_member_gone after delete on public.group_members
  for each row execute function public.group_member_gone();

-- ---------- the chat ----------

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
end;
$$;

revoke execute on function public.unsend_group_message(uuid) from public, anon;
grant execute on function public.unsend_group_message(uuid) to authenticated;

-- "Ryan is typing…": a private Realtime channel per group, "group-typing:<group id>", for members only
create or replace function public.can_use_group_typing_topic(topic text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  g uuid;
begin
  if topic is null or topic !~ '^group-typing:[0-9a-f-]{36}$' then
    return false;
  end if;
  begin
    g := substr(topic, 14)::uuid;
  exception when others then
    return false;
  end;
  return public.in_group(g);
end;
$$;

revoke execute on function public.can_use_group_typing_topic(text) from public, anon;
grant execute on function public.can_use_group_typing_topic(text) to authenticated;

drop policy if exists "Hear typing in your groups" on realtime.messages;
create policy "Hear typing in your groups"
  on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and public.can_use_group_typing_topic((select realtime.topic())));

drop policy if exists "Send typing in your groups" on realtime.messages;
create policy "Send typing in your groups"
  on realtime.messages for insert to authenticated
  with check (realtime.messages.extension = 'broadcast' and public.can_use_group_typing_topic((select realtime.topic())));

-- ---------- your groups ----------

-- Every group you're in or invited to, newest chat first: who's in it, the last message and how
-- many you haven't read (members only), and who invited you (invites only).
create or replace function public.my_groups()
returns json
language sql stable security invoker set search_path = ''
as $$
  with me as (select (select auth.uid()) as id),
  mine as (
    select m.group_id, m.status, m.invited_by, m.invited_at, m.joined_at
      from public.group_members m
     where m.user_id = (select id from me)
  )
  select coalesce(json_agg(t.item order by t.sort_at desc), '[]'::json)
    from (
      select json_build_object(
               'id', g.id,
               'name', g.name,
               'owner_id', g.owner_id,
               'status', mine.status,
               'invited_at', mine.invited_at,
               'invited_by', mine.invited_by,
               'invited_by_name', ib.full_name,
               'members', (
                 select json_agg(json_build_object(
                          'id', p.id, 'full_name', p.full_name, 'username', p.username, 'avatar_url', p.avatar_url,
                          'status', m.status, 'invited_by', m.invited_by)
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
                  order by x.created_at desc
                  limit 1),
               'unread', (
                 select count(*)
                   from public.group_messages x
                  where x.group_id = g.id
                    and x.sender_id <> (select id from me)
                    and x.unsent_at is null
                    and x.kind <> 'event'
                    and x.created_at > coalesce(
                      (select r.read_at from public.group_reads r where r.group_id = g.id and r.user_id = (select id from me)),
                      mine.joined_at,
                      '-infinity'::timestamptz))
             ) as item,
             greatest(
               coalesce((select max(x.created_at) from public.group_messages x where x.group_id = g.id), g.created_at),
               case when mine.status = 'invited' then mine.invited_at end
             ) as sort_at
        from mine
        join public.groups g on g.id = mine.group_id
        left join public.profiles ib on ib.id = mine.invited_by
    ) t;
$$;

revoke execute on function public.my_groups() from public, anon;
grant execute on function public.my_groups() to authenticated;

-- A spot's name as someone in your group may see it: personal spots (their dorm, spots they added
-- for themselves) only by name to you and their friends, as they are everywhere else.
create or replace function public.group_spot_name(spot uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select case
           when s.created_by is null or s.created_by = (select auth.uid()) or public.are_friends((select auth.uid()), s.created_by)
             then s.name
           else 'Their own spot'
         end
    from public.spots s
   where s.id = spot;
$$;

revoke execute on function public.group_spot_name(uuid) from public, anon, authenticated;

-- Who's in the group studying right now (members only see this): spot and minutes. Like friends,
-- only people who share where they study; on a break doesn't count.
create or replace function public.group_studying(group_id uuid)
returns table (user_id uuid, spot_id uuid, spot_name text, minutes integer)
language sql stable security definer set search_path = ''
as $$
  select s.user_id, s.spot_id, public.group_spot_name(s.spot_id),
         greatest(floor(extract(epoch from now() - s.started_at) / 60 - s.paused_seconds / 60.0), 0)::int
    from public.group_members m
    join public.profiles p on p.id = m.user_id
    join public.study_sessions s on s.user_id = m.user_id
   where m.group_id = group_studying.group_id
     and m.status = 'member'
     and public.in_group(group_studying.group_id)
     and (p.share_studying or m.user_id = (select auth.uid()))
     and s.ended_at is null
     and s.paused_at is null
     and s.started_at > now() - interval '12 hours';
$$;

revoke execute on function public.group_studying(uuid) from public, anon;
grant execute on function public.group_studying(uuid) to authenticated;

-- The group's leaderboard: each member's hours (and sessions) this week, this month or all time.
create or replace function public.group_leaderboard(group_id uuid, period text default 'week')
returns table (user_id uuid, full_name text, avatar_url text, is_you boolean, hours numeric, sessions integer)
language plpgsql stable security definer set search_path = ''
as $$
declare
  local_now timestamp := now() at time zone 'America/New_York';
  from_local timestamp := case group_leaderboard.period
                            when 'month' then date_trunc('month', local_now)
                            when 'all' then '-infinity'::timestamp
                            else date_trunc('week', local_now) -- Monday
                          end;
begin
  if not public.in_group(group_leaderboard.group_id) then
    raise exception 'Join the group to see its hours';
  end if;
  return query
  select p.id, p.full_name, p.avatar_url, p.id = (select auth.uid()),
         round(coalesce(sum(public.session_hours(s)), 0), 4),
         count(s.id)::int
    from public.group_members m
    join public.profiles p on p.id = m.user_id
    left join public.study_sessions s
      on s.user_id = m.user_id
     and s.ended_at is not null
     and (s.started_at at time zone 'America/New_York') >= from_local
   where m.group_id = group_leaderboard.group_id and m.status = 'member'
   group by p.id, p.full_name, p.avatar_url;
end;
$$;

revoke execute on function public.group_leaderboard(uuid, text) from public, anon;
grant execute on function public.group_leaderboard(uuid, text) to authenticated;

-- The group's history: finished sessions of everyone in it, newest first, a page at a time
-- (before_at = the last one's ended_at). can_watch: the timelapse is yours or a friend's (timelapses
-- stay friends-only).
create or replace function public.group_history(group_id uuid, before_at timestamptz default null, max_rows integer default 20)
returns table (
  session_id uuid, user_id uuid, full_name text, avatar_url text, spot_name text,
  started_at timestamptz, ended_at timestamptz, paused_seconds integer, topics json, timelapse boolean, can_watch boolean
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.in_group(group_history.group_id) then
    raise exception 'Join the group to see its history';
  end if;
  return query
  select s.id, s.user_id, p.full_name, p.avatar_url, public.group_spot_name(s.spot_id),
         s.started_at, s.ended_at, s.paused_seconds::int,
         coalesce((
           select json_agg(json_build_object('id', t.id, 'name', t.name, 'color', t.color) order by t.name)
             from public.session_topics st
             join public.topics t on t.id = st.topic_id
            where st.session_id = s.id), '[]'::json),
         s.timelapse_frames is not null,
         s.timelapse_frames is not null and (s.user_id = (select auth.uid()) or public.are_friends((select auth.uid()), s.user_id))
    from public.group_members m
    join public.profiles p on p.id = m.user_id
    join public.study_sessions s on s.user_id = m.user_id
   where m.group_id = group_history.group_id
     and m.status = 'member'
     and s.ended_at is not null
     and (group_history.before_at is null or s.ended_at < group_history.before_at)
   order by s.ended_at desc
   limit least(greatest(coalesce(group_history.max_rows, 20), 1), 50);
end;
$$;

revoke execute on function public.group_history(uuid, timestamptz, integer) from public, anon;
grant execute on function public.group_history(uuid, timestamptz, integer) to authenticated;

-- ---------- plans for a group ----------

-- create_plan gains group_id: you must be in the group, and anyone in it can be invited (friends
-- or not). Otherwise the same as 20261203000041_plan_topics_per_person.sql.
drop function if exists public.create_plan(uuid, text, timestamptz, timestamptz, uuid[], uuid[], boolean);
create or replace function public.create_plan(
  spot_id uuid,
  title text,
  starts_at timestamptz,
  ends_at timestamptz,
  topic_ids uuid[] default '{}',
  guest_ids uuid[] default '{}',
  repeats_weekly boolean default false,
  group_id uuid default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  guests uuid[] := array(select distinct g from unnest(coalesce(guest_ids, '{}')) g where g <> me);
  picked uuid[] := array(select distinct t from unnest(coalesce(topic_ids, '{}')) t);
  new_id uuid;
begin
  if me is null then
    raise exception 'You are logged out';
  end if;
  if not exists (select 1 from public.spots s where s.id = create_plan.spot_id) then
    raise exception 'Pick a spot';
  end if;
  if create_plan.ends_at <= create_plan.starts_at then
    raise exception 'A plan has to end after it starts';
  end if;
  if create_plan.ends_at > create_plan.starts_at + interval '12 hours' then
    raise exception 'A plan can be at most 12 hours long';
  end if;
  if create_plan.ends_at < now() then
    raise exception 'That time has already passed';
  end if;
  if create_plan.group_id is not null and not public.in_group(create_plan.group_id) then
    raise exception 'You''re not in that group';
  end if;
  if cardinality(guests) > (case when create_plan.group_id is null then 20 else 50 end) then
    raise exception 'Invite at most 20 friends';
  end if;
  if cardinality(picked) > 5 then
    raise exception 'Pick at most 5 topics';
  end if;
  if exists (select 1 from unnest(picked) t where not exists (select 1 from public.topics x where x.id = t and x.user_id = me)) then
    raise exception 'That topic isn''t yours';
  end if;
  if exists (
    select 1 from unnest(guests) g
     where not public.are_friends(me, g)
       and not (create_plan.group_id is not null and exists (
         select 1 from public.group_members m
          where m.group_id = create_plan.group_id and m.user_id = g and m.status = 'member'))
  ) then
    raise exception 'You can only invite friends';
  end if;

  insert into public.plans (host_id, spot_id, title, starts_at, ends_at, repeats_weekly, group_id)
  values (me, create_plan.spot_id, btrim(create_plan.title),
          create_plan.starts_at, create_plan.ends_at, coalesce(create_plan.repeats_weekly, false), create_plan.group_id)
  returning id into new_id;

  insert into public.plan_guests (plan_id, user_id, status, responded_at) values (new_id, me, 'going', now());
  insert into public.plan_guests (plan_id, user_id) select new_id, g from unnest(guests) g;

  insert into public.plan_topics (plan_id, user_id, topic_id) select new_id, me, t from unnest(picked) t;
  update public.topics set last_used_at = now() where id = any (picked);
  return new_id;
end;
$$;

revoke execute on function public.create_plan(uuid, text, timestamptz, timestamptz, uuid[], uuid[], boolean, uuid) from public, anon;
grant execute on function public.create_plan(uuid, text, timestamptz, timestamptz, uuid[], uuid[], boolean, uuid) to authenticated;

-- invite_to_plan: on a group's plan, anyone in the group can be invited too. Otherwise the same as
-- 20261202000023_late_invites_and_moving.sql.
create or replace function public.invite_to_plan(plan_id uuid, guest_ids uuid[])
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  p public.plans;
  my_status text;
  guests uuid[];
  added int;
begin
  if me is null then
    raise exception 'You are logged out';
  end if;
  select * into p from public.plans where id = invite_to_plan.plan_id;
  select g.status into my_status from public.plan_guests g where g.plan_id = invite_to_plan.plan_id and g.user_id = me;
  if p.id is null or my_status is null then
    raise exception 'Plan not found';
  end if;
  if p.host_id <> me and my_status not in ('going', 'maybe') then
    raise exception 'Say Going or Maybe to invite friends';
  end if;
  if p.ends_at <= now() then
    raise exception 'This plan is over';
  end if;

  -- only people not on the plan yet
  guests := array(
    select distinct g from unnest(coalesce(guest_ids, '{}')) g
     where g <> me
       and not exists (select 1 from public.plan_guests pg where pg.plan_id = p.id and pg.user_id = g)
  );
  if exists (
    select 1 from unnest(guests) g
     where not public.are_friends(me, g)
       and not (p.group_id is not null and public.in_group(p.group_id) and exists (
         select 1 from public.group_members m where m.group_id = p.group_id and m.user_id = g and m.status = 'member'))
  ) then
    raise exception 'You can only invite friends';
  end if;
  if (select count(*) from public.plan_guests pg where pg.plan_id = p.id) + cardinality(guests)
     > (case when p.group_id is null then 21 else 51 end) then
    raise exception 'A plan can have at most 20 friends invited';
  end if;

  insert into public.plan_guests (plan_id, user_id) select p.id, g from unnest(guests) g;
  get diagnostics added = row_count;
  return added;
end;
$$;

-- "Same time next week" keeps the group, and invites whoever is still a friend or still in it.
-- Otherwise the same as 20261203000041_plan_topics_per_person.sql.
create or replace function public.next_week_plan(old public.plans)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  n int := 1;
  new_id uuid;
begin
  select id into new_id from public.plans where repeated_from = old.id;
  if new_id is not null then
    return new_id;
  end if;
  -- skip weeks that are already over
  while old.ends_at + make_interval(weeks => n) < now() loop
    n := n + 1;
  end loop;

  insert into public.plans (host_id, spot_id, title, starts_at, ends_at, repeats_weekly, repeated_from, group_id)
  values (old.host_id, old.spot_id, old.title,
          old.starts_at + make_interval(weeks => n), old.ends_at + make_interval(weeks => n),
          old.repeats_weekly, old.id,
          case when exists (select 1 from public.group_members m
                             where m.group_id = old.group_id and m.user_id = old.host_id and m.status = 'member')
               then old.group_id end)
  returning id into new_id;

  insert into public.plan_guests (plan_id, user_id, status, responded_at) values (new_id, old.host_id, 'going', now());
  insert into public.plan_guests (plan_id, user_id)
  select new_id, g.user_id
    from public.plan_guests g
   where g.plan_id = old.id and g.user_id <> old.host_id and g.status <> 'declined'
     and (public.are_friends(old.host_id, g.user_id) -- still friends
          or exists (select 1 from public.plans np
                       join public.group_members m on m.group_id = np.group_id and m.user_id = g.user_id and m.status = 'member'
                      where np.id = new_id)); -- or still in the group

  -- the same topics for everyone who's on next week's plan too
  insert into public.plan_topics (plan_id, user_id, topic_id)
  select new_id, pt.user_id, pt.topic_id
    from public.plan_topics pt
   where pt.plan_id = old.id
     and exists (select 1 from public.plan_guests g where g.plan_id = new_id and g.user_id = pt.user_id);
  return new_id;
end;
$$;

revoke execute on function public.next_week_plan(public.plans) from public, anon, authenticated;

-- Plan invite cards in DMs: not for people in the plan's group (they get the one card in the group
-- chat instead). Otherwise the same as 20261203000033_messages.sql.
create or replace function public.send_plan_card()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  inviter uuid;
  plan_group uuid;
begin
  if new.status <> 'invited' then
    return null; -- the host's own row ('going'), or someone answering
  end if;
  if tg_op = 'UPDATE' and new.invited_at is not distinct from old.invited_at then
    return null; -- not a new ask
  end if;
  select coalesce((select auth.uid()), p.host_id), p.group_id into inviter, plan_group
    from public.plans p where p.id = new.plan_id;
  if inviter is null or inviter = new.user_id then
    return null;
  end if;
  if plan_group is not null and exists (
    select 1 from public.group_members m where m.group_id = plan_group and m.user_id = new.user_id and m.status = 'member'
  ) then
    return null; -- it's in the group chat
  end if;
  begin
    insert into public.messages (sender_id, recipient_id, kind, plan_id)
    values (inviter, new.user_id, 'plan', new.plan_id);
  exception when others then
    null; -- a chat card is a nice-to-have: never let it stop an invite
  end;
  return null;
end;
$$;

-- A group's plan goes into the group chat once when it's made, and again when the host moves it
-- (everyone is asked again).
create or replace function public.group_plan_card()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.group_id is null then
    return null;
  end if;
  if tg_op = 'UPDATE' and new.starts_at is not distinct from old.starts_at then
    return null;
  end if;
  begin
    insert into public.group_messages (group_id, sender_id, kind, plan_id)
    values (new.group_id, new.host_id, 'plan', new.id);
  exception when others then
    null; -- never let the card stop the plan
  end;
  return null;
end;
$$;

revoke execute on function public.group_plan_card() from public, anon, authenticated;

drop trigger if exists group_plan_card on public.plans;
create trigger group_plan_card after insert or update of starts_at on public.plans
  for each row execute function public.group_plan_card();

-- ---------- notifications: group invites ----------

-- my_notifications gains 'group_invite' (body = the group's name, id = 'g:' + the group's id),
-- for invites you haven't answered. Otherwise the same as 20261204000067_plan_presence_and_claims.sql.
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

-- ---------- live updates ----------
-- New group messages and unsends, and invites/joins/leaves, arrive without pulling down. Realtime
-- applies the read rules above.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'group_messages'
  ) then
    alter publication supabase_realtime add table public.group_messages;
  end if;
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'group_members'
  ) then
    alter publication supabase_realtime add table public.group_members;
  end if;
end;
$$;
