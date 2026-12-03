-- Spots just for you, pitching spots to the team, and your dorm.
--
-- Personal spots (spots.created_by = you): added from Lock in ("Have a study spot that isn't here?").
-- Only you see them in your lists. Your friends can still read them, so "Studying at ..." and
-- plans work for them, but nobody else can. You can pitch one to the Dormant team
-- (spot_pitches); a developer reads the pitches in the dashboard and adds good ones for everyone.
--
-- Your dorm (one of college_houses): Profile → Dorm. It becomes a personal "My dorm" spot at
-- your house, with the dorm.jpg photo, so Lock in suggests it when you're home. In a house that
-- has public spots too (Hill), it joins them in "Where in Hill?". Where you live is kept only on
-- that spot (its building), not on your profile, which every logged-in user can read: only you
-- and your friends can see it.
--
-- Replaces add_spot_in_building (20261203000039), which added spots for everyone.

-- ---------- spots: personal ones ----------

alter table public.spots add column if not exists is_dorm boolean not null default false;
alter table public.spots add column if not exists archived boolean not null default false; -- a dorm you moved out of

-- names: unique among public spots, and among each person's own (two people can both have "My desk")
drop index if exists public.spots_name_key;
create unique index if not exists spots_public_name_key on public.spots (lower(name)) where created_by is null;
create unique index if not exists spots_personal_name_key on public.spots (created_by, lower(name)) where created_by is not null;

drop policy if exists "Logged-in users can read spots" on public.spots;
create policy "Users can read public spots, their own, and their friends'"
  on public.spots for select to authenticated
  using (
    created_by is null
    or created_by = (select auth.uid())
    or public.are_friends((select auth.uid()), created_by)
  );

-- the rooftops belong to their houses, so a resident's dorm groups with them
update public.spots set building = 'Harnwell College House' where name = 'Harnwell Rooftop';
update public.spots set building = 'Rodin College House' where name = 'Rodin Rooftop';
update public.spots set building = 'Harrison College House' where name = 'Harrison Rooftop';

drop function if exists public.add_spot_in_building(text, text);

-- ---------- pitches ----------

create table if not exists public.spot_pitches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  spot_id uuid not null references public.spots on delete cascade,
  note text check (note is null or length(note) <= 300),
  created_at timestamptz not null default now()
);
alter table public.spot_pitches enable row level security;

create policy "Users can see their own pitches; the team sees all"
  on public.spot_pitches for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_developer)
  );
-- pitches are made through add_my_spot, not directly
revoke all on public.spot_pitches from anon, authenticated;
grant select on public.spot_pitches to authenticated;

-- ---------- adding your own spot ----------
-- building_name: in a building that has spots (copies its address, hours, features and photo).
-- Otherwise: lat/lng is where you are now (may be null), open 24 hours, no photo.
-- pitch: also send it to the team, with an optional note.
create or replace function public.add_my_spot(
  spot_name text,
  building_name text default null,
  lat double precision default null,
  lng double precision default null,
  pitch boolean default false,
  note text default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  clean text := btrim(regexp_replace(coalesce(spot_name, ''), '\s+', ' ', 'g'));
  model public.spots;
  new_id uuid;
begin
  if me is null then raise exception 'Log in first'; end if;
  if clean = '' then raise exception 'Give the spot a name'; end if;
  if length(clean) > 40 then raise exception 'Spot names are at most 40 characters'; end if;
  if exists (select 1 from public.spots where created_by is null and lower(name) = lower(clean)) then
    raise exception '% is already on the list', clean;
  end if;

  select id into new_id from public.spots where created_by = me and lower(name) = lower(clean);
  if new_id is null then
    if (select count(*) from public.spots where created_by = me and not is_dorm) >= 10 then
      raise exception 'You''ve added 10 spots already';
    end if;

    if building_name is not null then
      select * into model from public.spots
       where building = building_name and created_by is null
       order by name limit 1;
      if not found then raise exception 'That building isn''t in dormant yet'; end if;
      insert into public.spots
        (name, short_name, building, image_url, address, latitude, longitude, opens_at, closes_at, weekly_hours, features, created_by)
      values
        (clean, clean, model.building, model.image_url, model.address, model.latitude, model.longitude,
         model.opens_at, model.closes_at, model.weekly_hours, model.features, me)
      returning id into new_id;
    else
      insert into public.spots (name, short_name, latitude, longitude, created_by)
      values (clean, clean, lat, lng, me)
      returning id into new_id;
    end if;
  end if;

  if pitch and not exists (select 1 from public.spot_pitches where spot_id = new_id) then
    insert into public.spot_pitches (user_id, spot_id, note) values (me, new_id, nullif(btrim(coalesce(note, '')), ''));
  end if;
  return new_id;
end;
$$;

revoke execute on function public.add_my_spot(text, text, double precision, double precision, boolean, text) from public, anon;
grant execute on function public.add_my_spot(text, text, double precision, double precision, boolean, text) to authenticated;

-- ---------- college houses and your dorm ----------

create table if not exists public.college_houses (
  name text primary key,          -- "Hill College House" (also the building name its spots share)
  short_name text not null,       -- "Hill"
  first_year boolean not null default false,
  address text,
  latitude double precision not null,
  longitude double precision not null
);
alter table public.college_houses enable row level security;
create policy "Logged-in users can read college houses" on public.college_houses for select to authenticated using (true);
revoke all on public.college_houses from anon, authenticated;
grant select on public.college_houses to authenticated;

-- The Quad's three houses are placed along it (Fisher Hassenfeld at 37th, Riepe at 38th)
insert into public.college_houses (name, short_name, first_year, address, latitude, longitude) values
  ('Du Bois College House',             'Du Bois',           true,  '3900 Walnut Street',  39.95370, -75.20100),
  ('Fisher Hassenfeld College House',   'Fisher Hassenfeld', true,  '3700 Spruce Street',  39.95080, -75.19720),
  ('Hill College House',                'Hill',              true,  '3333 Walnut Street',  39.95299, -75.19062),
  ('Kings Court English College House', 'KCECH',             true,  '3465 Sansom Street',  39.95419, -75.19391),
  ('Lauder College House',              'Lauder',            true,  '3335 Woodland Walk',  39.95391, -75.19053),
  ('Riepe College House',               'Riepe',             true,  '3700 Spruce Street',  39.95030, -75.19890),
  ('Stouffer College House',            'Stouffer',          true,  '3702 Spruce Street',  39.95083, -75.19855),
  ('Ware College House',                'Ware',              true,  '3700 Spruce Street',  39.95055, -75.19800),
  ('Gregory College House',             'Gregory',           false, '3909 Spruce Street',  39.95189, -75.20249),
  ('Gutmann College House',             'Gutmann',           false, '211 S. 40th Street',  39.95348, -75.20247),
  ('Harnwell College House',            'Harnwell',          false, '3820 Locust Walk',    39.95237, -75.20024),
  ('Harrison College House',            'Harrison',          false, '3910 Irving Street',  39.95193, -75.20112),
  ('Rodin College House',               'Rodin',             false, '3901 Locust Walk',    39.95310, -75.20125)
on conflict (name) do update set
  short_name = excluded.short_name, first_year = excluded.first_year, address = excluded.address,
  latitude = excluded.latitude, longitude = excluded.longitude;

-- Set (or clear, with null) where you live. Your "My dorm" spot follows you: moved to the new
-- house, or put away (archived) when you clear it. Its past sessions stay with it.
create or replace function public.set_my_dorm(house text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  h public.college_houses;
  spot_id uuid;
  label text;
begin
  if me is null then raise exception 'Log in first'; end if;
  select id into spot_id from public.spots where created_by = me and is_dorm limit 1;

  if house is null then
    update public.spots set archived = true where id = spot_id;
    return;
  end if;

  select * into h from public.college_houses where name = house;
  if not found then raise exception 'Pick a house from the list'; end if;
  label := 'My dorm · ' || h.short_name;

  if spot_id is null then
    insert into public.spots
      (name, short_name, building, about, image_url, address, latitude, longitude, features, created_by, is_dorm)
    values
      (label, 'My dorm', h.name, 'Your room in ' || h.name || '.', 'dorm.jpg', h.address, h.latitude, h.longitude,
       '{wifi,outlets,quiet}', me, true);
  else
    update public.spots set
      name = label, building = h.name, about = 'Your room in ' || h.name || '.',
      address = h.address, latitude = h.latitude, longitude = h.longitude, archived = false
    where id = spot_id;
  end if;
end;
$$;

revoke execute on function public.set_my_dorm(text) from public, anon;
grant execute on function public.set_my_dorm(text) to authenticated;
