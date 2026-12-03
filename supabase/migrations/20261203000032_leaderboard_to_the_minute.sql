-- The leaderboard to the minute, like the Sessions tab and Home (20261203000029, 20261203000031):
-- the app shows "2h 54m", so hours come rounded to 4 decimals instead of 1. Otherwise unchanged.

create or replace function public.get_leaderboard()
returns json
language plpgsql stable set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  week_start timestamp := date_trunc('week', now() at time zone 'America/New_York');  -- Monday
  week_end timestamp := week_start + interval '1 week';
begin
  return coalesce((
    select json_agg(json_build_object(
             'id', p.id,
             'full_name', p.full_name,
             'avatar_url', p.avatar_url,
             'is_you', p.id = me,
             'hours', round(public.hours_between(p.id, week_start, week_end), 4)
           ))
      from public.profiles p
     where p.id = me
        or exists (
          select 1 from public.friendships f
           where f.status = 'accepted'
             and ((f.user_id = me and f.friend_id = p.id) or (f.friend_id = me and f.user_id = p.id))
        )
  ), '[]'::json);
end;
$$;
