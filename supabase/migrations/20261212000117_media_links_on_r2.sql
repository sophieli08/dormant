-- After copying every file to R2 (scripts/copy-storage-to-r2.mjs): profile and group photos are
-- links to the media Worker now, not to Supabase Storage. own_storage_url() is what a saved photo
-- link must start with (profiles_avatar_is_own_file, set_group_photo); its file path stays the same.

create or replace function public.own_storage_url()
returns text
language sql immutable set search_path = ''
as $$
  select '^(https://dormant-media\.dormant-media\.workers\.dev|http://(127\.0\.0\.1|localhost):8787)/o/';
$$;

update public.profiles
set avatar_url = replace(avatar_url, 'https://nstisukpokhpqaqyysjw.supabase.co/storage/v1/object/public/', 'https://dormant-media.dormant-media.workers.dev/o/')
where avatar_url like 'https://nstisukpokhpqaqyysjw.supabase.co/storage/v1/object/public/%';

update public.groups
set photo_url = replace(photo_url, 'https://nstisukpokhpqaqyysjw.supabase.co/storage/v1/object/public/', 'https://dormant-media.dormant-media.workers.dev/o/')
where photo_url like 'https://nstisukpokhpqaqyysjw.supabase.co/storage/v1/object/public/%';
