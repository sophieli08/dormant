-- Moving a running timelapse between your own devices (src/lib/handoff.ts): the device recording
-- sends a small live picture every couple of seconds, and the two devices agree on the handoff, over
-- a private Realtime channel "timelapse:<your id>". Only you can join yours. Nothing is stored.
-- (The timelapse so far goes over as a video in your own folder of the timelapses bucket, which the
-- existing storage rules already cover.)

drop policy if exists "Hear your own timelapse devices" on realtime.messages;
create policy "Hear your own timelapse devices"
  on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and (select realtime.topic()) = 'timelapse:' || (select auth.uid())::text);

drop policy if exists "Talk to your own timelapse devices" on realtime.messages;
create policy "Talk to your own timelapse devices"
  on realtime.messages for insert to authenticated
  with check (realtime.messages.extension = 'broadcast' and (select realtime.topic()) = 'timelapse:' || (select auth.uid())::text);
