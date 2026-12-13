-- New accounts at Penn still start as friends with the dormant team (20261203000019_dev_friends.sql).
-- At every other school you start with no friends: you add the people you know.
create or replace function public.befriend_developers()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.school_id is distinct from 'penn' then
    return new;
  end if;
  insert into public.friendships (user_id, friend_id, status)
  select dev.id, new.id, 'accepted'
    from public.profiles dev
   where dev.is_developer
     and dev.id <> new.id
  on conflict do nothing; -- already friends, or a request already exists
  return new;
exception when others then
  return new; -- never let this stop someone from signing up
end;
$$;

-- The team reviews spots people suggest at every school, friends with them or not (reading a
-- suggested spot used to rely on the team being everyone's friend).
drop policy if exists "Users can read public spots, their own, and their friends'" on public.spots;
create policy "Users can read public spots, their own, and their friends'"
  on public.spots for select to authenticated
  using (is_public
         or created_by = (select auth.uid())
         or public.are_friends((select auth.uid()), created_by)
         or (select public.am_developer()));
