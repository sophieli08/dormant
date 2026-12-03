-- Messages: one-to-one chats between friends (Friends tab → the chat bubble, or Message on a profile).
--
--   messages        one row per message: text, a GIF, or a plan invite card
--   message_reads   when you last read each chat (for the unread dots and counts)
--
-- Who can do what:
--   - You read the messages you sent or received. Nobody else can, and Realtime uses the same rule.
--   - You send text and GIFs, only to accepted friends.
--   - Plan cards ('plan') are never sent by the app: the database adds one to the chat whenever
--     someone is invited to a plan (a new plan, "Invite more", "Same time next week") or asked
--     again because the host moved it. So an invite always shows up in the chat exactly once.
--   - GIFs must be GIPHY links (no photos yet, so nothing else can be sent as an image).
--   - Swear words are starred out by the app (src/lib/censor.ts) when sent and again when shown.

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null default auth.uid() references public.profiles on delete cascade,
  recipient_id uuid not null references public.profiles on delete cascade,
  kind text not null default 'text' check (kind in ('text', 'gif', 'plan')),
  body text check (body is null or char_length(btrim(body)) between 1 and 1000),
  gif jsonb, -- {"url", "width", "height", "title"}
  plan_id uuid references public.plans on delete set null, -- null once the plan is cancelled
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id),
  check (
    (kind = 'text' and body is not null and gif is null)
    or (kind = 'gif' and gif is not null and body is null
        and gif->>'url' ~ '^https://media[0-9]*\.giphy\.com/')
    or (kind = 'plan' and body is null and gif is null)
  )
);
create index if not exists messages_out on public.messages (sender_id, recipient_id, created_at desc);
create index if not exists messages_in on public.messages (recipient_id, sender_id, created_at desc);

create table if not exists public.message_reads (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  friend_id uuid not null references public.profiles on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, friend_id)
);

alter table public.messages enable row level security;
alter table public.message_reads enable row level security;

drop policy if exists "Read your own messages" on public.messages;
create policy "Read your own messages"
  on public.messages for select to authenticated
  using ((select auth.uid()) in (sender_id, recipient_id));

drop policy if exists "Message your friends" on public.messages;
create policy "Message your friends"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and kind in ('text', 'gif')
    and public.are_friends(sender_id, recipient_id)
  );

drop policy if exists "Your read markers" on public.message_reads;
create policy "Your read markers"
  on public.message_reads for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select on public.messages to authenticated;
grant insert (recipient_id, kind, body, gif) on public.messages to authenticated;
grant select, insert, update on public.message_reads to authenticated;

-- ---------- plan invite cards ----------
-- Runs when someone is added to a plan, or asked again after the host moves it. The card comes
-- from whoever did the inviting (the host, or a guest using "Invite more").
create or replace function public.send_plan_card()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  inviter uuid;
begin
  if new.status <> 'invited' then
    return null; -- the host's own row ('going'), or someone answering
  end if;
  if tg_op = 'UPDATE' and new.invited_at is not distinct from old.invited_at then
    return null; -- not a new ask
  end if;
  select coalesce((select auth.uid()), p.host_id) into inviter from public.plans p where p.id = new.plan_id;
  if inviter is null or inviter = new.user_id then
    return null;
  end if;
  begin
    insert into public.messages (sender_id, recipient_id, kind, plan_id)
    values (inviter, new.user_id, 'plan', new.plan_id);
  exception when others then
    null; -- a chat card is a nice-to-have: never let it stop an invite
  end;
  return null;
end;
$$;

revoke execute on function public.send_plan_card() from public, anon, authenticated;

drop trigger if exists plan_guest_card on public.plan_guests;
create trigger plan_guest_card
  after insert or update of status, invited_at on public.plan_guests
  for each row execute function public.send_plan_card();

-- ---------- the chat list ----------
-- Everyone you've messaged with: the last message, and how many you haven't read. Newest first.
create or replace function public.my_conversations()
returns table (friend_id uuid, last_kind text, last_body text, last_from_me boolean, last_at timestamptz, unread integer)
language sql stable security invoker set search_path = ''
as $$
  with mine as (
    select m.*, case when m.sender_id = (select auth.uid()) then m.recipient_id else m.sender_id end as other
      from public.messages m
     where (select auth.uid()) in (m.sender_id, m.recipient_id)
  ),
  latest as (
    select distinct on (other) other, kind, body, sender_id, created_at
      from mine
     order by other, created_at desc
  )
  select l.other,
         l.kind,
         l.body,
         l.sender_id = (select auth.uid()),
         l.created_at,
         (select count(*)::integer
            from mine x
           where x.other = l.other
             and x.recipient_id = (select auth.uid())
             and x.created_at > coalesce(
               (select r.read_at from public.message_reads r
                 where r.user_id = (select auth.uid()) and r.friend_id = l.other),
               '-infinity'::timestamptz))
    from latest l
   order by l.created_at desc;
$$;

revoke execute on function public.my_conversations() from public, anon;
grant execute on function public.my_conversations() to authenticated;

-- ---------- live updates ----------
-- New messages arrive without pulling down. Realtime applies the read rule above, so you only
-- hear about your own chats.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end;
$$;
