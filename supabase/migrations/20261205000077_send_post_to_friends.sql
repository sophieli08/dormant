-- "Send to friends" on the session recap's share card: your posted timelapse as a card in each
-- friend's DM, the same 'post' card a tag sends (20261204000058_tagged_posts_in_dms.sql).
--   - messages.shared marks a card you sent by hand, so the chat says "sent you their timelapse"
--     instead of "tagged you".
--   - One card per post and person still (messages_one_post_card): sending to someone who already
--     has it (tagged, or sent before) does nothing.
--   - Taking the timelapse off the feed removes these cards too (post_cards_on_share already deletes
--     every 'post' card for the session). Untagging someone no longer removes a card you sent them.

alter table public.messages add column if not exists shared boolean not null default false;

create or replace function public.share_post_to_friends(session_id uuid, friend_ids uuid[])
returns int
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  me uuid := (select auth.uid());
  sent int;
begin
  if me is null then raise exception 'You are logged out'; end if;
  if not exists (
    select 1 from public.study_sessions s
     where s.id = share_post_to_friends.session_id and s.user_id = me
       and s.ended_at is not null and s.timelapse_frames is not null
  ) then
    raise exception 'You can only send your own posted timelapses';
  end if;
  if coalesce(array_length(share_post_to_friends.friend_ids, 1), 0) > 200 then
    raise exception 'Pick fewer friends';
  end if;
  if exists (
    select 1 from unnest(coalesce(share_post_to_friends.friend_ids, '{}')) x
     where x = me or not public.are_friends(me, x)
  ) then
    raise exception 'You can only send it to friends';
  end if;

  insert into public.messages (sender_id, recipient_id, kind, session_id, shared)
  select distinct me, x, 'post', share_post_to_friends.session_id, true
    from unnest(coalesce(share_post_to_friends.friend_ids, '{}')) x
  on conflict (session_id, recipient_id) where kind = 'post' do nothing;
  get diagnostics sent = row_count;
  return sent;
end;
$$;

revoke execute on function public.share_post_to_friends(uuid, uuid[]) from public, anon;
grant execute on function public.share_post_to_friends(uuid, uuid[]) to authenticated;

-- untagging takes off the tag's card, but not one you sent on purpose
create or replace function public.post_card_on_tag()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    begin
      perform public.send_post_cards(new.session_id, new.id);
    exception when others then
      null; -- a chat card is a nice-to-have: never let it stop a tag
    end;
  else
    delete from public.messages c
     where c.kind = 'post' and c.session_id = old.session_id and c.recipient_id = old.user_id
       and not c.shared;
  end if;
  return null;
end;
$$;

revoke execute on function public.post_card_on_tag() from public, anon, authenticated;
