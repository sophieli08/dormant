-- When a timelapse doesn't post, the app writes down why: each step that failed (the streamed
-- upload, making the whole video, uploading it), how many photos, the browser, how much of the
-- browser's storage was used and allowed, and whether it was online. So the team can tell a full
-- phone from a server refusal from a dropped connection. Anyone can add their own; only the team
-- reads them (SQL editor, or service role).

create table if not exists public.timelapse_post_failures (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  session_id uuid,
  steps text[] not null default '{}',
  frames int,
  browser text,
  storage_used_mb int,
  storage_quota_mb int,
  online boolean,
  created_at timestamptz not null default now()
);

alter table public.timelapse_post_failures enable row level security;

drop policy if exists "Report your own posting failures" on public.timelapse_post_failures;
create policy "Report your own posting failures"
  on public.timelapse_post_failures for insert to authenticated
  with check (user_id = (select auth.uid()));

revoke all on public.timelapse_post_failures from anon, authenticated;
grant insert (session_id, steps, frames, browser, storage_used_mb, storage_quota_mb, online)
  on public.timelapse_post_failures to authenticated;

create index if not exists timelapse_post_failures_recent on public.timelapse_post_failures (created_at desc);
