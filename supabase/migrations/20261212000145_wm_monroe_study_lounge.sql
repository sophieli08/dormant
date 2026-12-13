-- W&M lists a first-floor learning commons and lounge. First-year Monroe Scholars
-- also have access to the common areas. No public opening hours are published.
-- https://www.wm.edu/offices/residencelife/housing/halls/monroe.php
-- https://www.wm.edu/as/monroescholars/
insert into public.spots (school_id, name, short_name, building, about, address,
    latitude, longitude, hours_known, hours_url, features, image_url, image_credit)
select h.school_id, 'Monroe Hall Study Lounge', 'Study Lounge', h.name,
    'Study space in the first-floor common area of Monroe Hall. Residents and first-year Monroe Scholars have access.',
    h.address, h.latitude, h.longitude, false,
    'https://www.wm.edu/offices/residencelife/housing/halls/monroe.php', array['wifi', 'open_seating'],
    '/campuses/wm/monroe.jpg', 'Monroe Hall exterior (2018) · Ser Amantio di Nicolao · CC BY-SA 4.0'
from public.college_houses h where h.school_id = 'wm' and h.name = 'Monroe Hall'
on conflict (school_id, lower(name)) where is_public do update set image_url = excluded.image_url, image_credit = excluded.image_credit
where spots.building = excluded.building and spots.created_by is null;
