-- "Seen" under your last message in a chat, like Instagram.
--
-- Each of you already has a read marker per chat (message_reads: user_id read their chat with
-- friend_id up to read_at). Until now only you could see yours. Now the friend it's about can see
-- it too, so the app can tell you they've seen your last message, and Realtime tells you the
-- moment they open it.
--
-- Run after 20261203000033_messages.sql and 20261203000034_unsend_and_typing.sql.

drop policy if exists "See when friends read your chat" on public.message_reads;
create policy "See when friends read your chat"
  on public.message_reads for select to authenticated
  using (friend_id = (select auth.uid()) and public.are_friends(user_id, friend_id));

-- live: their marker moving forward shows "Seen" without a reload
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'message_reads'
  ) then
    alter publication supabase_realtime add table public.message_reads;
  end if;
end;
$$;
