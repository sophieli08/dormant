// Deletes files nobody can open anymore (see supabase/migrations/20261207000088_nightly_storage_cleanup.sql).
// Called every night by pg_cron. Anyone can call it, but it does nothing more than once every 6 hours,
// and it only ever deletes what public.storage_orphans lists.
import { createClient } from 'npm:@supabase/supabase-js@2';

const BATCH = 100; // files per Storage API delete
const ROUNDS = 20; // at most 20 × 500 files a night

Deno.serve(async () => {
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const claimed = await admin.rpc('claim_storage_cleanup');
  if (claimed.error) return Response.json({ error: claimed.error.message }, { status: 500 });
  if (!claimed.data) return Response.json({ skipped: 'ran in the last 6 hours' });

  let removed = 0;
  const failures: string[] = [];
  for (let round = 0; round < ROUNDS; round++) {
    const { data, error } = await admin.rpc('storage_orphans', { max_rows: 500 });
    if (error) {
      failures.push(error.message);
      break;
    }
    const rows = (data ?? []) as { bucket: string; path: string }[];
    if (!rows.length) break;
    const byBucket = new Map<string, string[]>();
    for (const row of rows) byBucket.set(row.bucket, [...(byBucket.get(row.bucket) ?? []), row.path]);
    let removedThisRound = 0;
    for (const [bucket, paths] of byBucket) {
      for (let i = 0; i < paths.length; i += BATCH) {
        const batch = paths.slice(i, i + BATCH);
        const result = await admin.storage.from(bucket).remove(batch);
        if (result.error) failures.push(`${bucket}: ${result.error.message}`);
        else removedThisRound += result.data?.length ?? 0;
      }
    }
    removed += removedThisRound;
    if (!removedThisRound) break; // nothing could be deleted: don't ask for the same list again
  }
  await admin.rpc('note_storage_cleanup', { removed });
  return Response.json({ removed, failures });
});
