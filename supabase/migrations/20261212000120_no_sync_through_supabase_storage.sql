-- App versions from before R2 still pass a running timelapse between your devices through Supabase
-- Storage (timelapses/<you>/<session>/sync/), about 50 MB a minute each way, all counted against
-- Supabase's bandwidth. New versions do this on R2. So Supabase Storage refuses sync files: on an
-- old version, "Continue here" fails until the app updates; recording and posting still work.
-- (Restrictive policies: they apply on top of the timelapse policies, whatever those allow.)

drop policy if exists "timelapses: no sync uploads (moved to R2)" on storage.objects;
create policy "timelapses: no sync uploads (moved to R2)"
  on storage.objects as restrictive for insert to authenticated
  with check (not (bucket_id = 'timelapses' and name like '%/sync/%'));

drop policy if exists "timelapses: no sync updates (moved to R2)" on storage.objects;
create policy "timelapses: no sync updates (moved to R2)"
  on storage.objects as restrictive for update to authenticated
  using (not (bucket_id = 'timelapses' and name like '%/sync/%'));

drop policy if exists "timelapses: no sync downloads (moved to R2)" on storage.objects;
create policy "timelapses: no sync downloads (moved to R2)"
  on storage.objects as restrictive for select to authenticated
  using (not (bucket_id = 'timelapses' and name like '%/sync/%'));
