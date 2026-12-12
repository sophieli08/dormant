-- The files still in Supabase Storage, for the media Worker's scheduled job (workers/media:
-- scheduled): it copies each to R2 and, from 2026-12-14 on, deletes it here once R2 has it.
-- Only the service role (the Worker) may call it.

create or replace function public.supabase_storage_files(max_rows int default 100)
returns table (bucket text, path text, size bigint, content_type text, cache_control text)
language sql stable security definer set search_path = ''
as $$
  select o.bucket_id, o.name, (o.metadata->>'size')::bigint, o.metadata->>'mimetype', o.metadata->>'cacheControl'
  from storage.objects o
  where o.bucket_id in ('avatars', 'group-photos', 'spot-photos', 'timelapses')
    and o.name not like '%.emptyFolderPlaceholder'
  order by o.created_at desc -- newest first: posts from old app versions get copied right away
  limit least(greatest(max_rows, 1), 500);
$$;

revoke execute on function public.supabase_storage_files(int) from public, anon, authenticated;
grant execute on function public.supabase_storage_files(int) to service_role;
