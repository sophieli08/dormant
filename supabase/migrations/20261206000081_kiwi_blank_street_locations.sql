-- Kiwi and Blank Street were approved without a location (Kiwi's was cleared in 20261204000060), so
-- the spot list couldn't say how far away they are. Their addresses, on the map:
update public.spots set latitude = 39.9545852, longitude = -75.1950359
 where name = 'Kiwi' and created_by is null and latitude is null;
update public.spots set latitude = 39.9534065, longitude = -75.1953749
 where name = 'Blank Street' and created_by is null and latitude is null;
