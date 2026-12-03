-- Mutual friends: on someone's profile (or their Add friend page), the people you're both friends with.
--
-- You can only read your own friendships (20261130000002_security.sql), so this runs as the
-- definer. It only ever lists people who are already your friends, so it shows you nothing new
-- about anyone: just which of your friends also know this person.

create or replace function public.get_mutual_friends(other uuid)
returns json
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select case when f.user_id = (select auth.uid()) then f.friend_id else f.user_id end as id
      from public.friendships f
     where f.status = 'accepted'
       and (select auth.uid()) in (f.user_id, f.friend_id)
  ),
  theirs as (
    select case when f.user_id = other then f.friend_id else f.user_id end as id
      from public.friendships f
     where f.status = 'accepted'
       and other in (f.user_id, f.friend_id)
  )
  select coalesce(json_agg(json_build_object(
           'id', p.id, 'full_name', p.full_name, 'avatar_url', p.avatar_url, 'username', p.username)
           order by p.full_name), '[]'::json)
    from public.profiles p
   where p.id in (select id from mine intersect select id from theirs)
     and p.id <> other
     and p.id <> (select auth.uid());
$$;

revoke execute on function public.get_mutual_friends(uuid) from public, anon;
grant execute on function public.get_mutual_friends(uuid) to authenticated;
