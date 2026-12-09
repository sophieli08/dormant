-- Reporting and blocking (what the App Store asks of apps where people post and message each other).
--
-- Report: anyone can report a person, a timelapse, a comment or a message. The dormant team sees the
-- open reports in Profile → Reports (developers only) and marks each one handled.
-- Block: blocking someone unfriends you, stops friend requests both ways (and so messages, which
-- need friends), hides their comments and their group chat messages from you, and keeps them out of
-- your "people to add". You can unblock in Profile → Blocked.

-- ---------- reports ----------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid default auth.uid() references public.profiles on delete set null,
  reported_user_id uuid references public.profiles on delete set null,
  kind text not null check (kind in ('person', 'post', 'comment', 'message', 'group_message')),
  item_id uuid,                -- the post (session), comment or message; null for a person
  reason text not null check (reason in ('harassment', 'hate', 'sexual', 'violence', 'spam', 'other')),
  details text check (char_length(details) <= 1000),
  snapshot text check (char_length(snapshot) <= 4000), -- what it said when reported (it may be unsent later)
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles on delete set null
);
create index if not exists reports_open on public.reports (created_at) where resolved_at is null;

alter table public.reports enable row level security;

drop policy if exists "Report things" on public.reports;
create policy "Report things" on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and reported_user_id is distinct from (select auth.uid()));

drop policy if exists "The team reads reports" on public.reports;
create policy "The team reads reports" on public.reports for select to authenticated
  using ((select public.am_developer()));

drop policy if exists "The team handles reports" on public.reports;
create policy "The team handles reports" on public.reports for update to authenticated
  using ((select public.am_developer())) with check ((select public.am_developer()));

grant select, insert on public.reports to authenticated;
grant update (resolved_at, resolved_by) on public.reports to authenticated;

-- ---------- blocks ----------
create table if not exists public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles on delete cascade,
  blocked_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists blocks_blocked on public.blocks (blocked_id);

alter table public.blocks enable row level security;

drop policy if exists "See who you blocked" on public.blocks;
create policy "See who you blocked" on public.blocks for select to authenticated
  using (blocker_id = (select auth.uid()));

drop policy if exists "Unblock" on public.blocks;
create policy "Unblock" on public.blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

grant select, delete on public.blocks to authenticated;

-- either of them blocked the other
create or replace function public.blocked_between(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.blocks
     where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;
revoke execute on function public.blocked_between(uuid, uuid) from public, anon;
grant execute on function public.blocked_between(uuid, uuid) to authenticated;

-- Block someone: also unfriends you (and drops a request either way)
create or replace function public.block_user(target uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'You need to log in again'; end if;
  if target is null or target = me then raise exception 'You can''t block yourself'; end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, target) on conflict do nothing;
  delete from public.friendships
   where (user_id = me and friend_id = target) or (user_id = target and friend_id = me);
end;
$$;
revoke execute on function public.block_user(uuid) from public, anon;
grant execute on function public.block_user(uuid) to authenticated;

-- ---------- what blocking changes ----------
-- no friend requests between you, either way (and so no messages: those need friends)
drop policy if exists "Users can send friend requests" on public.friendships;
create policy "Users can send friend requests" on public.friendships for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and not public.blocked_between(user_id, friend_id));

-- their messages in a group you're both in are hidden from you
drop policy if exists "Members read the group chat" on public.group_messages;
create policy "Members read the group chat" on public.group_messages for select to authenticated
  using (
    public.in_group(group_id)
    and not exists (select 1 from public.blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = group_messages.sender_id)
  );

-- their comments are hidden from you
drop policy if exists "Comments on posts you can see" on public.post_comments;
create policy "Comments on posts you can see" on public.post_comments for select to authenticated
  using (
    exists (select 1 from public.study_sessions s where s.id = post_comments.session_id and s.timelapse_frames is not null)
    and not exists (select 1 from public.blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = post_comments.user_id)
  );

-- "People to add" leaves out anyone blocked either way (same as before, plus that one line)
create or replace function public.people_to_add(page_offset integer default 0, page_size integer default 30)
returns json
language sql stable security definer set search_path = ''
as $function$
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
       and not public.blocked_between(me.id, p.id)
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
$function$;
