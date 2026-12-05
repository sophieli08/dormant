-- Tagged in a timelapse → it shows up in your DMs too, like Instagram ("Alex tagged you in their
-- timelapse", the post as a card you tap to open). The bell already has it (my_notifications, 'tagged').
--
--   - The card is a message of kind 'post' from the session's owner to the friend they were with.
--   - The database adds it, never the app, exactly once per post and person, as soon as both are
--     true: the friend is tagged, and the timelapse is posted. So tagging on the timer sends it when
--     the timelapse posts after ending; tagging afterwards on a posted one sends it right away.
--   - Any tag counts: ones you add, a friend's that mirror onto your session, and plan tags.
--   - Taking the tag off (either of you), or taking the timelapse off the feed, removes the card.

alter table public.messages
  add column if not exists session_id uuid references public.study_sessions on delete cascade;

alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind in ('text', 'gif', 'plan', 'post'));

alter table public.messages drop constraint if exists messages_content;
alter table public.messages add constraint messages_content check (
  (unsent_at is not null and kind in ('text', 'gif') and body is null and gif is null)
  or (unsent_at is null and (
    (kind = 'text' and body is not null and gif is null)
    or (kind = 'gif' and gif is not null and body is null
        and gif->>'url' ~ '^https://media[0-9]*\.giphy\.com/')
    or (kind = 'plan' and body is null and gif is null)
    or (kind = 'post' and body is null and gif is null and session_id is not null)
  ))
);

-- one card per post and person
create unique index if not exists messages_one_post_card
  on public.messages (session_id, recipient_id) where kind = 'post';

-- ---------- adding and removing cards ----------

-- Cards for tags on posted sessions: one tag (tag_id), or every tag on one session (session_id).
create or replace function public.send_post_cards(session_id uuid, tag_id uuid default null)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.messages (sender_id, recipient_id, kind, session_id)
  select s.user_id, m.user_id, 'post', s.id
    from public.session_mates m
    join public.study_sessions s on s.id = m.session_id
   where m.session_id = send_post_cards.session_id
     and (send_post_cards.tag_id is null or m.id = send_post_cards.tag_id)
     and s.timelapse_frames is not null
     and s.ended_at is not null
     and m.user_id <> s.user_id
  on conflict (session_id, recipient_id) where kind = 'post' do nothing;
$$;

revoke execute on function public.send_post_cards(uuid, uuid) from public, anon, authenticated;

-- someone was tagged: a card if the timelapse is already posted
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
     where c.kind = 'post' and c.session_id = old.session_id and c.recipient_id = old.user_id;
  end if;
  return null;
end;
$$;

revoke execute on function public.post_card_on_tag() from public, anon, authenticated;

drop trigger if exists post_card_on_tag on public.session_mates;
create trigger post_card_on_tag after insert or delete on public.session_mates
  for each row execute function public.post_card_on_tag();

-- the timelapse was posted: cards for everyone tagged; taken off the feed: the cards go too
create or replace function public.post_cards_on_share()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.timelapse_frames is not null and old.timelapse_frames is null then
    begin
      perform public.send_post_cards(new.id);
    exception when others then
      null;
    end;
  elsif new.timelapse_frames is null and old.timelapse_frames is not null then
    delete from public.messages c where c.kind = 'post' and c.session_id = new.id;
  end if;
  return null;
end;
$$;

revoke execute on function public.post_cards_on_share() from public, anon, authenticated;

drop trigger if exists post_cards_on_share on public.study_sessions;
create trigger post_cards_on_share after update of timelapse_frames on public.study_sessions
  for each row when (old.timelapse_frames is distinct from new.timelapse_frames)
  execute function public.post_cards_on_share();

-- tags made before today whose timelapses are already posted: send those cards now, dated when
-- the tag was made, so they land in the chats where they would have been
insert into public.messages (sender_id, recipient_id, kind, session_id, created_at)
select s.user_id, m.user_id, 'post', s.id, greatest(m.created_at, s.ended_at)
  from public.session_mates m
  join public.study_sessions s on s.id = m.session_id
 where s.timelapse_frames is not null and s.ended_at is not null and m.user_id <> s.user_id
on conflict (session_id, recipient_id) where kind = 'post' do nothing;
