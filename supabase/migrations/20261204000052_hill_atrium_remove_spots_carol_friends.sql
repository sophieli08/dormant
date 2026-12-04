-- Three things:
--   1. Hill Atrium, on everyone's list (photo: spot-photos/hillatrium.jpg)
--   2. Removing a spot you added yourself (remove_my_spot)
--   3. Carol is friends with everyone, now and everyone who signs up later

-- ---------- 1. Hill Atrium ----------
-- In Hill College House with its three lounges, so Lock in near Hill asks which one you're in.
-- Open 24 hours (null hours). Not tagged quiet: it's loud during the day.
insert into public.spots
  (name, short_name, building, about, image_url, address, latitude, longitude, opens_at, closes_at, weekly_hours, features)
values
  ('Hill Atrium', 'Hill Atrium', 'Hill College House',
   'Hill''s big open atrium. Loud and social during the day, quiet at night.',
   'hillatrium.jpg', '3333 Walnut Street', 39.95299, -75.19062, null, null, null,
   '{wifi,open_seating}')
on conflict (lower(name)) where created_by is null do update set
  short_name = excluded.short_name, building = excluded.building, about = excluded.about,
  image_url = excluded.image_url, address = excluded.address, latitude = excluded.latitude,
  longitude = excluded.longitude, opens_at = excluded.opens_at, closes_at = excluded.closes_at,
  weekly_hours = excluded.weekly_hours, features = excluded.features;

-- ---------- 2. Removing your own spot ----------
-- A spot nothing points to is deleted (its name is free again). One with past sessions, plans or a
-- pitch to the team is put away instead (archived): it leaves your list, but your past sessions
-- still show where they were, plans aren't deleted with it, and the team still sees the pitch.
-- Your dorm isn't removed here: that's Profile → Dorm (set_my_dorm).
create or replace function public.remove_my_spot(spot uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Log in first'; end if;
  if not exists (select 1 from public.spots where id = spot and created_by = me and not is_dorm) then
    raise exception 'You can only remove spots you added';
  end if;
  update public.profiles set default_spot_id = null where id = me and default_spot_id = spot;
  if exists (select 1 from public.study_sessions where spot_id = spot)
     or exists (select 1 from public.plans where spot_id = spot)
     or exists (select 1 from public.spot_pitches where spot_id = spot) then
    update public.spots set archived = true where id = spot;
  else
    delete from public.spots where id = spot;
  end if;
end;
$$;

revoke execute on function public.remove_my_spot(uuid) from public, anon;
grant execute on function public.remove_my_spot(uuid) to authenticated;

-- Adding a spot again with a removed one's name brings that one back; removed spots don't count
-- toward the 10. (Otherwise the same as 20261203000040_personal_spots_and_dorms.sql.)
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
  if new_id is not null then
    update public.spots set archived = false where id = new_id;
  else
    if (select count(*) from public.spots where created_by = me and not is_dorm and not archived) >= 10 then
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

-- ---------- 3. Carol is friends with everyone ----------
-- New accounts: the same list as the developers (20261201000019_dev_friends.sql).
insert into public.auto_friend_usernames (username) values ('carolli') on conflict (username) do nothing;

-- Everyone already here: a pending request either way becomes accepted, and anyone else gets a
-- new accepted friendship.
update public.friendships f
   set status = 'accepted', accepted_at = coalesce(f.accepted_at, now())
  from public.profiles c
 where c.username = 'carolli'
   and f.status = 'pending'
   and (f.user_id = c.id or f.friend_id = c.id);

insert into public.friendships (user_id, friend_id, status, accepted_at)
select c.id, p.id, 'accepted', now()
  from public.profiles c
  join public.profiles p on p.id <> c.id
 where c.username = 'carolli'
   and not exists (
     select 1 from public.friendships f
      where (f.user_id = c.id and f.friend_id = p.id) or (f.user_id = p.id and f.friend_id = c.id)
   );
