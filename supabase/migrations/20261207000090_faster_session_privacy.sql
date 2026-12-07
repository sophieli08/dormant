-- Faster reading of sessions. Who can see a session was checked with are_friends(me, user_id) for
-- every row: a function Postgres can't see into, so it ran once per session it looked at (the feed
-- looked at sessions newest first until it found 20 of your friends', so with few friends it read
-- most of the table). Now your friends are listed once per query (my_friend_ids) and each row is
-- checked against that list. Same rule: your own sessions; your friends' finished ones; a friend's
-- running one only if they share where they're studying. Comments, reactions, tags and songs on
-- posts check through this table, so they get faster too.

-- friendships could only be looked up by friend_id (and by pair): add the other side
create index if not exists friendships_user_id on public.friendships (user_id);

create or replace function public.my_friend_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select case when f.user_id = (select auth.uid()) then f.friend_id else f.user_id end
    from public.friendships f
   where f.status = 'accepted'
     and (f.user_id = (select auth.uid()) or f.friend_id = (select auth.uid()));
$$;

revoke execute on function public.my_friend_ids() from public, anon;
grant execute on function public.my_friend_ids() to authenticated;

drop policy if exists "Users can read their own and friends' sessions" on public.study_sessions;
create policy "Users can read their own and friends' sessions"
  on public.study_sessions for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      user_id in (select public.my_friend_ids())
      and (
        ended_at is not null
        or exists (select 1 from public.profiles p where p.id = user_id and p.share_studying)
      )
    )
  );
