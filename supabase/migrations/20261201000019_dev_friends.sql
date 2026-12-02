-- Every new account starts out friends with the Dormant developers.
-- The developers are listed by username in auto_friend_usernames. To change the list:
--   insert into public.auto_friend_usernames (username) values ('newdev');
--   delete from public.auto_friend_usernames where username = 'olddev';
-- A username that doesn't belong to anyone is simply skipped.

create table if not exists public.auto_friend_usernames (
  username text primary key
);
alter table public.auto_friend_usernames enable row level security; -- no policies: the app can't read or change it
revoke all on public.auto_friend_usernames from anon, authenticated;

insert into public.auto_friend_usernames (username) values ('ryan'), ('sophie'), ('kevin')
on conflict (username) do nothing;

-- When a profile is created (at sign-up), add an accepted friendship with each developer
create or replace function public.befriend_developers()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.friendships (user_id, friend_id, status)
  select dev.id, new.id, 'accepted'
    from public.profiles dev
    join public.auto_friend_usernames a on a.username = dev.username
   where dev.id <> new.id
  on conflict do nothing; -- already friends, or a request already exists
  return new;
exception when others then
  return new; -- never let this stop someone from signing up
end;
$$;

revoke execute on function public.befriend_developers() from public, anon, authenticated;

drop trigger if exists befriend_developers on public.profiles;
create trigger befriend_developers
after insert on public.profiles
for each row execute function public.befriend_developers();
