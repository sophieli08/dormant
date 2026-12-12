-- Photos and videos move from Supabase Storage to Cloudflare R2 (workers/media): the free plan's
-- bandwidth ran out, and R2 doesn't charge for downloads. The Worker in front of R2 asks this
-- function, as the signed-in person, whether they may do something with some files. The rules are
-- the Supabase Storage policies they replace, bucket by bucket:
--   avatars       anyone sees (public); you upload, delete and list your own folder
--   group-photos  anyone sees (public); group members upload, delete and list the group's folder
--   spot-photos   anyone sees (public); the team uploads
--   timelapses    you, your friends (a posted one) and groups it's shared into watch; you upload,
--                 delete and list your own folder; the team deletes (taking down a reported post)

create or replace function public.media_allowed(bucket text, paths text[], action text)
returns boolean[]
language plpgsql stable security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  answer boolean[] := '{}';
  p text;
  folder text;
  ok boolean;
begin
  if paths is null or cardinality(paths) > 1000 then raise exception 'Give at most 1000 paths'; end if;
  foreach p in array paths loop
    folder := split_part(p, '/', 1);
    ok := me is not null and p is not null and p !~ '(^/|//|(^|/)\.\.?(/|$))' and length(p) <= 500;
    if ok then
      ok := case
        when media_allowed.bucket = 'avatars' then
          action in ('write', 'delete', 'list') and folder = me::text
        when media_allowed.bucket = 'group-photos' then
          action in ('write', 'delete', 'list') and public.can_edit_group_folder(folder)
        when media_allowed.bucket = 'spot-photos' then
          action = 'write' and public.am_developer()
        when media_allowed.bucket = 'timelapses' then
          case action
            when 'read' then folder = me::text
              or public.can_watch_friend_timelapse_file(p)
              or public.can_watch_group_timelapse_file(p)
            when 'write' then folder = me::text
            when 'list' then folder = me::text
            when 'delete' then folder = me::text or public.am_developer()
            else false
          end
        else false
      end;
    end if;
    answer := answer || coalesce(ok, false);
  end loop;
  return answer;
end;
$$;

revoke execute on function public.media_allowed(text, text[], text) from public, anon;
grant execute on function public.media_allowed(text, text[], text) to authenticated;
