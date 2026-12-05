-- @tacomiggy asked for:
--   1. @bryan and @evanyang as friends (he'd already sent both requests: they're accepted)
--   2. his latest timelapse taken off the feed (its files in storage were deleted by hand)

update public.friendships f
   set status = 'accepted', accepted_at = coalesce(f.accepted_at, now())
  from public.profiles m, public.profiles o
 where m.username = 'tacomiggy' and o.username in ('bryan', 'evanyang')
   and f.status = 'pending'
   and ((f.user_id = m.id and f.friend_id = o.id) or (f.user_id = o.id and f.friend_id = m.id));

insert into public.friendships (user_id, friend_id, status, accepted_at)
select m.id, o.id, 'accepted', now()
  from public.profiles m, public.profiles o
 where m.username = 'tacomiggy' and o.username in ('bryan', 'evanyang')
   and not exists (
     select 1 from public.friendships f
      where (f.user_id = m.id and f.friend_id = o.id) or (f.user_id = o.id and f.friend_id = m.id)
   );

update public.study_sessions s
   set timelapse_frames = null, timelapse_video = null
  from public.profiles m
 where m.username = 'tacomiggy' and s.user_id = m.id
   and s.id = '5fe55942-f4e1-4105-8b08-e0029042a70e';
