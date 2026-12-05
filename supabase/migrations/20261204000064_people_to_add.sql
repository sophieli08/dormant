-- Add friends → "People at Penn": everyone on dormant is a Penn student, so you can scroll through
-- all of them and add people, like Instagram's suggestions. Lists everyone you have no friendship
-- or request with yet (those are in Friend requests, Sent requests and Your friends), the ones you
-- share the most friends with first, then by name, a page at a time.
--
-- Runs as the definer because you can only read your own friendships. Like get_mutual_friends
-- (20261203000030), the only friendships it shows are ones with your own friends: "Friends with
-- Bryan + 2" counts and names people who are already your friends.

create or replace function public.people_to_add(page_offset int default 0, page_size int default 30)
returns json
language sql stable security definer set search_path = ''
as $$
  with me as (
    select (select auth.uid()) as id
  ),
  mine as ( -- your friends
    select case when f.user_id = me.id then f.friend_id else f.user_id end as id
      from public.friendships f, me
     where f.status = 'accepted' and me.id in (f.user_id, f.friend_id)
  ),
  linked as ( -- anyone you're friends with or have a request with, either way
    select case when f.user_id = me.id then f.friend_id else f.user_id end as id
      from public.friendships f, me
     where me.id in (f.user_id, f.friend_id)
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
  )
  select json_build_object(
    'total', (select count(*) from people),
    'people', coalesce((
      select json_agg(json_build_object(
               'id', x.id, 'full_name', x.full_name, 'avatar_url', x.avatar_url, 'username', x.username,
               'mutuals', cardinality(x.mutual_names), 'mutual_names', x.mutual_names[1:2])
             order by cardinality(x.mutual_names) desc, lower(x.full_name), x.id)
        from (
          select * from people
           order by cardinality(mutual_names) desc, lower(full_name), id
          offset greatest(people_to_add.page_offset, 0)
           limit least(greatest(people_to_add.page_size, 1), 100)
        ) x
    ), '[]'::json)
  );
$$;

revoke execute on function public.people_to_add(int, int) from public, anon;
grant execute on function public.people_to_add(int, int) to authenticated;
