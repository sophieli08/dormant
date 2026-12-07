-- Penn Facilities' Levine Hall map pin. Wu & Chen Auditorium is room 101 in the building.
-- https://facilities.upenn.edu/maps/locations/levine-hall-melvin-and-claire-weiss-tech-house
update public.spots
   set latitude = 39.952259,
       longitude = -75.191121,
       address = '3330 Walnut St'
 where is_public
   and building = 'Levine Hall'
   and name in ('Levine Hall', 'Wu & Chen Auditorium');
