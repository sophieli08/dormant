-- New accounts start out friends with the Dormant team. The team used to be looked up by username
-- (auto_friend_usernames), and anyone can change their username: if one of those names were ever
-- free, whoever took it would become friends with every new account. Now it's the is_developer
-- account flag (20261203000036_developers.sql), which only this SQL can change. To change the team:
--   update public.profiles set is_developer = true  where username = 'newdev';
--   update public.profiles set is_developer = false where username = 'olddev';

-- everyone on the list today already has the flag; make sure before the list goes away
update public.profiles p
   set is_developer = true
  from public.auto_friend_usernames a
 where a.username = p.username
   and not p.is_developer;

create or replace function public.befriend_developers()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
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

revoke execute on function public.befriend_developers() from public, anon, authenticated;

drop table if exists public.auto_friend_usernames;
