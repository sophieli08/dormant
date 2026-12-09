-- Which years each college house is for, from Penn Residential Services (checked Dec 9 2026):
-- https://residential-services.business-services.upenn.edu/college-houses
--   First-year:  Fisher Hassenfeld, Hill, Kings Court English, Riepe, Ware
--   Four-year:   Lauder, Stouffer, Du Bois
--   Upperclass:  Gregory, Gutmann, Harnwell, Harrison, Rodin
-- Lauder, Stouffer and Du Bois were marked first-year. first_year stays (older versions of the
-- app read it) and now means first-year only.
alter table public.college_houses add column if not exists years text not null default 'upperclass'
  check (years in ('first-year', 'four-year', 'upperclass'));

update public.college_houses set years = 'first-year', first_year = true
 where name in ('Fisher Hassenfeld College House', 'Hill College House', 'Kings Court English College House',
                'Riepe College House', 'Ware College House');
update public.college_houses set years = 'four-year', first_year = false
 where name in ('Lauder College House', 'Stouffer College House', 'Du Bois College House');
update public.college_houses set years = 'upperclass', first_year = false
 where name in ('Gregory College House', 'Gutmann College House', 'Harnwell College House',
                'Harrison College House', 'Rodin College House');
