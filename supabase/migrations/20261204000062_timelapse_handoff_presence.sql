-- Phone ↔ Mac handoff, both ways, any number of times: each of your devices also says (Realtime
-- presence, on the same private "timelapse:<your id>" channel) which session it's recording. That
-- stays true between the small live pictures and after a locked phone rejoins, so the other device
-- always offers "Continue here". Same rule as the broadcasts (20261204000057): only you.

drop policy if exists "Hear your own timelapse devices" on realtime.messages;
create policy "Hear your own timelapse devices"
  on realtime.messages for select to authenticated
  using (realtime.messages.extension in ('broadcast', 'presence') and (select realtime.topic()) = 'timelapse:' || (select auth.uid())::text);

drop policy if exists "Talk to your own timelapse devices" on realtime.messages;
create policy "Talk to your own timelapse devices"
  on realtime.messages for insert to authenticated
  with check (realtime.messages.extension in ('broadcast', 'presence') and (select realtime.topic()) = 'timelapse:' || (select auth.uid())::text);
