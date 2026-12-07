-- Limits on what people can type in, checked by the database (the app already keeps to them):
--   - names up to 60 characters, and what a session is about up to 100 (its tag up to 60)
--   - a profile photo or group photo has to be a file in that person's or group's own folder of
--     this project's storage. It could be any web address, so a photo could be a tracking image on
--     someone's own server that logs the address of everyone who sees the profile.

-- Where this project's files are: the hosted project, or a local `supabase start`
create or replace function public.own_storage_url()
returns text
language sql immutable set search_path = ''
as $$
  select '^(https://nstisukpokhpqaqyysjw\.supabase\.co|http://(127\.0\.0\.1|localhost):54321)/storage/v1/object/public/';
$$;

alter table public.profiles drop constraint if exists profiles_full_name_length;
alter table public.profiles add constraint profiles_full_name_length
  check (full_name is null or char_length(full_name) <= 60);

alter table public.profiles drop constraint if exists profiles_avatar_is_own_file;
alter table public.profiles add constraint profiles_avatar_is_own_file
  check (avatar_url is null or avatar_url ~ (public.own_storage_url() || 'avatars/' || id::text || '/[^/]+$'));

alter table public.study_sessions drop constraint if exists study_sessions_project_length;
alter table public.study_sessions add constraint study_sessions_project_length
  check ((project is null or char_length(project) <= 100) and (project_tag is null or char_length(project_tag) <= 60));

-- Point the group at its new photo (one in its own folder of this project's storage), or none.
create or replace function public.set_group_photo(group_id uuid, url text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if not public.in_group(set_group_photo.group_id) then
    raise exception 'Join the group to change its photo';
  end if;
  if set_group_photo.url is not null
     and set_group_photo.url !~ (public.own_storage_url() || 'group-photos/' || set_group_photo.group_id::text || '/[0-9]+\.jpg$') then
    raise exception 'That photo isn''t this group''s';
  end if;
  update public.groups g set photo_url = set_group_photo.url where g.id = set_group_photo.group_id;
  perform public.group_event(set_group_photo.group_id, me,
    case when set_group_photo.url is null then 'removed the group photo' else 'changed the group photo' end);
end;
$$;
