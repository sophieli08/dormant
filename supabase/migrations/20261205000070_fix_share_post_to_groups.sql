-- share_post_to_groups: "on conflict (group_id, session_id)" named the session_id column, which
-- PL/pgSQL couldn't tell from the function's own session_id parameter, so every share failed.
-- Columns win now. Otherwise the same as 20261205000069_group_links_and_life.sql.
create or replace function public.share_post_to_groups(session_id uuid, group_ids uuid[])
returns int
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  me uuid := (select auth.uid());
  sent int;
begin
  if not exists (
    select 1 from public.study_sessions s
     where s.id = share_post_to_groups.session_id and s.user_id = me
       and s.ended_at is not null and s.timelapse_frames is not null
  ) then
    raise exception 'You can only share your own posted timelapses';
  end if;
  if exists (select 1 from unnest(coalesce(share_post_to_groups.group_ids, '{}')) x where not public.in_group(x)) then
    raise exception 'Join the group to share in it';
  end if;
  insert into public.group_messages (group_id, sender_id, kind, session_id)
  select distinct x, me, 'post', share_post_to_groups.session_id from unnest(coalesce(share_post_to_groups.group_ids, '{}')) x
  on conflict (group_id, session_id) where kind = 'post' do nothing;
  get diagnostics sent = row_count;
  return sent;
end;
$$;
