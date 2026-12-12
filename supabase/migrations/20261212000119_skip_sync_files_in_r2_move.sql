-- The media Worker's move from Supabase Storage skips timelapses' sync folders: those are the
-- photos of a timelapse that's still recording, passed between your devices (frameSync.ts). They
-- only matter until the session ends (then the app deletes them), so copying them to R2 would only
-- use Supabase's bandwidth, and deleting them could break an older app's recording in progress.

create or replace function public.supabase_storage_files(max_rows int default 100)
returns table (bucket text, path text, size bigint, content_type text, cache_control text)
language sql stable security definer set search_path = ''
as $$
  select o.bucket_id, o.name, (o.metadata->>'size')::bigint, o.metadata->>'mimetype', o.metadata->>'cacheControl'
  from storage.objects o
  where o.bucket_id in ('avatars', 'group-photos', 'spot-photos', 'timelapses')
    and o.name not like '%.emptyFolderPlaceholder'
    and o.name not like '%/sync/%'
  order by o.created_at desc -- newest first: posts from old app versions get copied right away
  limit least(greatest(max_rows, 1), 500);
$$;
