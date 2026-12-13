update public.spots
set name = 'Monroe Study Lounge', short_name = 'Monroe Study Lounge'
where school_id = 'wm' and building = 'Monroe Hall'
  and name = 'Monroe Hall Study Lounge' and is_public;
