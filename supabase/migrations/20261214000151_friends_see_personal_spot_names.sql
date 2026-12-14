-- Friends see the name a student gave their personal spot (not "a personal spot"). Dorms stay
-- "their dorm", and a private spot's photo and location stay hidden from everyone but its owner.
create or replace view public.session_spots with (security_barrier = true) as
select s.id, s.is_public, s.is_dorm,
       case when s.is_public and s.school_id <> (select public.my_school())
              then s.short_name || ', ' || sc.short_name
            when s.is_dorm and s.created_by <> (select auth.uid()) then 'their dorm'
            else s.name end as name,
       case when s.is_public and s.school_id <> (select public.my_school())
              then s.short_name || ', ' || sc.short_name
            when s.is_dorm and s.created_by <> (select auth.uid()) then 'their dorm'
            else s.short_name end as short_name,
       case when s.is_public or s.created_by = (select auth.uid()) then s.image_url end as image_url,
       case when s.is_public or s.created_by = (select auth.uid()) then s.latitude end as latitude,
       case when s.is_public or s.created_by = (select auth.uid()) then s.longitude end as longitude
  from public.spots s join public.schools sc on sc.id = s.school_id
 where s.is_public or s.created_by = (select auth.uid()) or s.created_by in (select public.my_friend_ids());
