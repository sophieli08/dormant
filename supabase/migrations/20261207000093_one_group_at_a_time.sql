-- One group without the rest. The group page and its chat loaded my_groups (every group you're in,
-- with every member and whether each is your friend) and picked one out, again on every message
-- and notification. my_groups_where(id) is the same answer for just that group (my_groups(), for
-- all of them, now calls it). And the Messages badge only needs how many group chats have unread
-- messages: unread_group_chats() counts them without building any of the rest.

create or replace function public.my_groups_where(only_group uuid default null)
returns json
language sql stable security invoker set search_path = ''
as $$
  with me as (select (select auth.uid()) as id),
  mine as (
    select m.group_id, m.status, m.invited_by, m.invited_at, m.joined_at, m.mute_activity
      from public.group_members m
     where m.user_id = (select id from me)
       and (my_groups_where.only_group is null or m.group_id = my_groups_where.only_group)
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

revoke execute on function public.my_groups_where(uuid) from public, anon;
grant execute on function public.my_groups_where(uuid) to authenticated;

create or replace function public.my_groups()
returns json
language sql stable security invoker set search_path = ''
as $$
  select public.my_groups_where(null);
$$;

create or replace function public.unread_group_chats()
returns int
language sql stable security invoker set search_path = ''
as $$
  select count(*)::int
    from public.group_members mine
   where mine.user_id = (select auth.uid())
     and mine.status = 'member'
     and exists (
       select 1 from public.group_messages x
        where x.group_id = mine.group_id
          and x.sender_id is distinct from (select auth.uid())
          and x.unsent_at is null
          and x.kind not in ('event', 'activity')
          and x.created_at > coalesce(
            (select r.read_at from public.group_reads r where r.group_id = mine.group_id and r.user_id = (select auth.uid())),
            mine.joined_at,
            '-infinity'::timestamptz));
$$;

revoke execute on function public.unread_group_chats() from public, anon;
grant execute on function public.unread_group_chats() to authenticated;
