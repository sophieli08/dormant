-- Profile pictures
-- Files live in the "avatars" storage bucket at <user_id>/<timestamp>.jpg
-- and profiles.avatar_url points at the current one.

-- Public bucket: anyone with the link can view a picture (needed to show it with a plain <Image>).
-- Links contain the user's id and a timestamp, so they can't be listed or guessed in bulk.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Logged-in users can only add, change and delete files inside their own folder.
create policy "avatars: upload own"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatars: update own"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatars: delete own"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Listing your own folder (used to clean up old pictures)
create policy "avatars: list own"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
