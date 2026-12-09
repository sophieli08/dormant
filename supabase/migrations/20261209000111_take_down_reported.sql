-- The dormant team can take down what was reported (Profile → Reports), and the report is marked
-- handled: a comment is deleted, a message is unsent (for everyone), a timelapse post stops being
-- shared (the app then deletes its files). A report about a person has nothing to take down.
create or replace function public.take_down_reported(report_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.reports;
begin
  if not public.am_developer() then raise exception 'Only the dormant team can do that'; end if;
  select * into r from public.reports where id = report_id;
  if not found then raise exception 'That report is gone'; end if;

  if r.item_id is not null then
    if r.kind = 'comment' then
      delete from public.post_comments where id = r.item_id;
    elsif r.kind = 'message' then
      update public.messages set unsent_at = now(), body = null, gif = null where id = r.item_id and unsent_at is null;
    elsif r.kind = 'group_message' then
      update public.group_messages set unsent_at = now(), body = null, gif = null where id = r.item_id and unsent_at is null;
      delete from public.group_message_reactions where message_id = r.item_id;
    elsif r.kind = 'post' then
      update public.study_sessions set timelapse_frames = null, timelapse_video = null, caption = null where id = r.item_id;
    end if;
  end if;

  update public.reports set resolved_at = now(), resolved_by = (select auth.uid())
   where id = report_id and resolved_at is null;
end;
$$;
revoke execute on function public.take_down_reported(uuid) from public, anon;
grant execute on function public.take_down_reported(uuid) to authenticated;

-- ...and delete a taken-down timelapse's files
drop policy if exists "timelapses: the team deletes" on storage.objects;
create policy "timelapses: the team deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'timelapses' and (select public.am_developer()));
