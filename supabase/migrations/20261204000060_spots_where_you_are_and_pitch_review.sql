-- Spots you add go where you are, and the team reviews pitches in the app.
--
--   1. A spot you add is placed where you are, on its own: never inside the nearest building. (Adding
--      one from "Where in Van Pelt?" used to copy Van Pelt's address, hours, photo and location, so a
--      café next door became part of Van Pelt.) A spot that has no location yet takes yours the first
--      time you lock in there, and its page can move it to where you are (place_my_spot), so Lock in
--      suggests it next time you're there.
--   2. Developers review pitches in the app (Profile → Spot pitches): approve one with its photo,
--      hours, address and features, and the spot moves onto everyone's list (the same spot, so the
--      pitcher's past sessions and plans stay with it), or decline it (it stays theirs).

-- ---------- 1. your own spots go where you are ----------

-- building_name is still accepted (older versions of the app send it) but no longer used.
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
    -- a removed one comes back, where you are now if we know
    update public.spots set
      archived = false,
      building = case when lat is not null then null else building end,
      latitude = coalesce(lat, latitude),
      longitude = coalesce(lng, longitude)
    where id = new_id;
  else
    if (select count(*) from public.spots where created_by = me and not is_dorm and not archived) >= 10 then
      raise exception 'You''ve added 10 spots already';
    end if;
    insert into public.spots (name, short_name, latitude, longitude, created_by)
    values (clean, clean, lat, lng, me)
    returning id into new_id;
  end if;

  if pitch and not exists (select 1 from public.spot_pitches where spot_id = new_id) then
    insert into public.spot_pitches (user_id, spot_id, note) values (me, new_id, nullif(btrim(coalesce(note, '')), ''));
  end if;
  return new_id;
end;
$$;

revoke execute on function public.add_my_spot(text, text, double precision, double precision, boolean, text) from public, anon;
grant execute on function public.add_my_spot(text, text, double precision, double precision, boolean, text) to authenticated;

-- Move one of your own spots (not your dorm) to where you are. It stands on its own afterwards.
create or replace function public.place_my_spot(spot uuid, lat double precision, lng double precision)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'Log in first'; end if;
  if lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180 then
    raise exception 'We couldn''t tell where you are';
  end if;
  update public.spots set latitude = lat, longitude = lng, building = null
   where id = spot and created_by = (select auth.uid()) and not is_dorm;
  if not found then raise exception 'You can only move spots you added'; end if;
end;
$$;

revoke execute on function public.place_my_spot(uuid, double precision, double precision) from public, anon;
grant execute on function public.place_my_spot(uuid, double precision, double precision) to authenticated;

-- Sophie's "Kiwi" was added from "Where in Van Pelt?" and got Van Pelt's building, address, photo,
-- hours and location. It's a café of its own: it takes her location the next time she locks in there.
update public.spots s set
  building = null, address = null, image_url = null, latitude = null, longitude = null,
  opens_at = null, closes_at = null, weekly_hours = null, features = '{}'
  from public.profiles p
 where p.username = 'sophie' and s.created_by = p.id and s.name = 'Kiwi' and s.building = 'Van Pelt Library';

-- ---------- 2. reviewing pitches in the app ----------

alter table public.spot_pitches add column if not exists status text not null default 'pending';
alter table public.spot_pitches drop constraint if exists spot_pitches_status_check;
alter table public.spot_pitches add constraint spot_pitches_status_check check (status in ('pending', 'approved', 'declined'));
alter table public.spot_pitches add column if not exists reviewed_at timestamptz;
alter table public.spot_pitches add column if not exists reviewed_by uuid references public.profiles on delete set null;

create or replace function public.am_developer()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select is_developer from public.profiles where id = (select auth.uid())), false);
$$;

revoke execute on function public.am_developer() from public, anon;
grant execute on function public.am_developer() to authenticated;

-- The pitches waiting for a decision, oldest first, with the spot as it is now and who pitched it.
create or replace function public.spot_pitches_to_review()
returns table (
  pitch_id uuid, note text, pitched_at timestamptz,
  pitcher_id uuid, pitcher_name text, pitcher_username text, pitcher_avatar text,
  spot_id uuid, name text, short_name text, about text, building text, address text,
  latitude double precision, longitude double precision, image_url text,
  opens_at time, closes_at time, weekly_hours jsonb, features text[]
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.am_developer() then raise exception 'Only the dormant team can review pitches'; end if;
  return query
    select sp.id, sp.note, sp.created_at,
           p.id, p.full_name, p.username, p.avatar_url,
           s.id, s.name, s.short_name, s.about, s.building, s.address,
           s.latitude, s.longitude, s.image_url,
           s.opens_at, s.closes_at, s.weekly_hours, s.features
      from public.spot_pitches sp
      join public.spots s on s.id = sp.spot_id
      join public.profiles p on p.id = sp.user_id
     where sp.status = 'pending' and s.created_by is not null and not s.is_dorm
     order by sp.created_at;
end;
$$;

revoke execute on function public.spot_pitches_to_review() from public, anon;
grant execute on function public.spot_pitches_to_review() to authenticated;

-- Approve: the pitched spot itself goes on everyone's list with the details given.
-- hours: opens_at/closes_at are the usual hours (both null = open 24 hours); weekly_hours lists the
-- days that differ ({"sat": ["10:00", "18:00"], "sun": null}).
create or replace function public.approve_spot_pitch(
  pitch uuid,
  spot_name text,
  short_name text,
  about text,
  address text,
  lat double precision,
  lng double precision,
  opens_at time,
  closes_at time,
  weekly_hours jsonb,
  features text[],
  image_url text,
  building text default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  target uuid;
  clean text := btrim(regexp_replace(coalesce(spot_name, ''), '\s+', ' ', 'g'));
  short text := btrim(regexp_replace(coalesce(short_name, ''), '\s+', ' ', 'g'));
  day text;
begin
  if not public.am_developer() then raise exception 'Only the dormant team can review pitches'; end if;
  select sp.spot_id into target
    from public.spot_pitches sp join public.spots s on s.id = sp.spot_id
   where sp.id = pitch and sp.status = 'pending' and s.created_by is not null and not s.is_dorm;
  if target is null then raise exception 'That pitch was already reviewed'; end if;

  if clean = '' then raise exception 'Give the spot a name'; end if;
  if length(clean) > 40 then raise exception 'Spot names are at most 40 characters'; end if;
  if short = '' then short := clean; end if;
  if length(short) > 24 then raise exception 'Short names are at most 24 characters'; end if;
  if exists (select 1 from public.spots where created_by is null and lower(name) = lower(clean) and id <> target) then
    raise exception '% is already on the list', clean;
  end if;
  if coalesce(btrim(image_url), '') = '' then raise exception 'Add a photo'; end if;
  if (opens_at is null) <> (closes_at is null) then raise exception 'Give both an opening and a closing time'; end if;
  if weekly_hours is not null then
    if jsonb_typeof(weekly_hours) <> 'object' then raise exception 'Those hours don''t look right'; end if;
    for day in select jsonb_object_keys(weekly_hours) loop
      if day not in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun')
         or (jsonb_typeof(weekly_hours -> day) <> 'null'
             and (jsonb_typeof(weekly_hours -> day) <> 'array' or jsonb_array_length(weekly_hours -> day) <> 2)) then
        raise exception 'Those hours don''t look right';
      end if;
    end loop;
  end if;
  if building is not null and not exists (select 1 from public.spots s where s.building = approve_spot_pitch.building and s.created_by is null) then
    raise exception 'That building isn''t in dormant yet';
  end if;

  update public.spots s set
    created_by = null, archived = false,
    name = clean, short_name = short,
    about = nullif(btrim(coalesce(approve_spot_pitch.about, '')), ''),
    address = nullif(btrim(coalesce(approve_spot_pitch.address, '')), ''),
    latitude = lat, longitude = lng,
    opens_at = approve_spot_pitch.opens_at, closes_at = approve_spot_pitch.closes_at,
    weekly_hours = nullif(approve_spot_pitch.weekly_hours, '{}'::jsonb),
    features = coalesce(approve_spot_pitch.features, '{}'),
    image_url = btrim(approve_spot_pitch.image_url),
    building = approve_spot_pitch.building
  where s.id = target;

  update public.spot_pitches set status = 'approved', reviewed_at = now(), reviewed_by = (select auth.uid())
   where spot_id = target and status = 'pending';
  return target;
end;
$$;

revoke execute on function public.approve_spot_pitch(uuid, text, text, text, text, double precision, double precision, time, time, jsonb, text[], text, text) from public, anon;
grant execute on function public.approve_spot_pitch(uuid, text, text, text, text, double precision, double precision, time, time, jsonb, text[], text, text) to authenticated;

-- Decline: the spot stays the pitcher's own.
create or replace function public.decline_spot_pitch(pitch uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.am_developer() then raise exception 'Only the dormant team can review pitches'; end if;
  update public.spot_pitches set status = 'declined', reviewed_at = now(), reviewed_by = (select auth.uid())
   where id = pitch and status = 'pending';
  if not found then raise exception 'That pitch was already reviewed'; end if;
end;
$$;

revoke execute on function public.decline_spot_pitch(uuid) from public, anon;
grant execute on function public.decline_spot_pitch(uuid) to authenticated;

-- Developers upload spot photos from the app (everyone reads them: the bucket is public)
drop policy if exists "spot-photos: developers upload" on storage.objects;
create policy "spot-photos: developers upload"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'spot-photos' and public.am_developer());
