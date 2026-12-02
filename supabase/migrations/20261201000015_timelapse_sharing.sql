-- Task 10: share a session's timelapse with your friends.
-- Photos stay on the phone unless you tap "Share with friends". Shared photos live in the
-- private "timelapses" bucket at <user_id>/<session_id>/0001.jpg; only you and your
-- accepted friends can open them.

-- Private bucket: files can only be read through signed links, which the rules below allow
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('timelapses', 'timelapses', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

-- How many photos are shared for this session (null = not shared)
alter table public.study_sessions
  add column if not exists timelapse_frames int check (timelapse_frames is null or timelapse_frames between 1 and 1000);

grant update (timelapse_frames) on public.study_sessions to authenticated;

-- Can the logged-in person open files in this user's folder? (theirs, or an accepted friend's)
create or replace function public.can_see_timelapse(folder text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select folder = (select auth.uid())::text
      or (folder ~ '^[0-9a-f-]{36}$' and public.are_friends((select auth.uid()), folder::uuid));
$$;

revoke execute on function public.can_see_timelapse(text) from public, anon;
grant execute on function public.can_see_timelapse(text) to authenticated;

-- You can add, replace and delete photos only in your own folder
create policy "timelapses: upload own"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'timelapses' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "timelapses: update own"
  on storage.objects for update to authenticated
  using (bucket_id = 'timelapses' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "timelapses: delete own"
  on storage.objects for delete to authenticated
  using (bucket_id = 'timelapses' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- You and your accepted friends can open them (someone who isn't your friend gets an error)
create policy "timelapses: friends can watch"
  on storage.objects for select to authenticated
  using (bucket_id = 'timelapses' and public.can_see_timelapse((storage.foldername(name))[1]));
