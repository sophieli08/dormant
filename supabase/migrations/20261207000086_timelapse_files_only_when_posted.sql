-- Friends could open (and list) anything in your timelapse folder: a post you took down whose files
-- weren't all deleted, or a clip on its way between your devices (handoff.mp4). Now they can only
-- open the files of a session that's posted (timelapse_frames set), and never a handoff clip; you
-- can still do anything in your own folder. Group members already had the same check
-- (can_watch_group_timelapse_file, 20261205000069).

create or replace function public.can_watch_friend_timelapse_file(path text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  parts text[] := string_to_array(path, '/');
  me uuid := (select auth.uid());
begin
  if me is null then return false; end if;
  if parts[1] = me::text then return true; end if;
  if cardinality(parts) < 3
     or parts[1] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or parts[2] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or parts[3] like 'handoff%' then
    return false;
  end if;
  return exists (
    select 1 from public.study_sessions s
     where s.id = parts[2]::uuid and s.user_id = parts[1]::uuid and s.timelapse_frames is not null
  ) and public.are_friends(me, parts[1]::uuid);
end;
$$;

revoke execute on function public.can_watch_friend_timelapse_file(text) from public, anon;
grant execute on function public.can_watch_friend_timelapse_file(text) to authenticated;

drop policy if exists "timelapses: friends can watch" on storage.objects;
create policy "timelapses: friends can watch"
  on storage.objects for select to authenticated
  using (bucket_id = 'timelapses' and public.can_watch_friend_timelapse_file(name));
