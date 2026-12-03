-- Marks the Dormant developers (Sophie, Kevin, Ryan), so the app can show a "Dev" badge by their names.
--
-- profiles.is_developer is readable by everyone signed in (like the rest of a profile) but nobody
-- can change it from the app: only the column grants in 20261130000002_security.sql and later
-- let people update their own profile, and this column isn't one of them. Change it here, in the
-- SQL editor:
--   update public.profiles set is_developer = true  where username = 'newdev';
--   update public.profiles set is_developer = false where username = 'olddev';
--
-- It's set once, by account, from the developers' usernames today (the same list new accounts are
-- auto-friended with, 20261201000019_dev_friends.sql). Being an account flag rather than a username
-- check, someone later taking the name "kevin" doesn't get the badge.

alter table public.profiles add column if not exists is_developer boolean not null default false;

update public.profiles p
   set is_developer = true
  from public.auto_friend_usernames a
 where a.username = p.username;

-- the badge looks these up on every screen: keep it a tiny index of just the developers
create index if not exists profiles_developers on public.profiles (id) where is_developer;
