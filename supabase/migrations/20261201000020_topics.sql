-- Topics: your own reusable labels for what you're working on ("CIS 1200", "Lunch", "Dormant").
-- Make one once, pick it again next time. Each session can have one topic.

create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  color text not null default '#6C874F' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz -- the topic list shows the most recently used first
);

-- one topic per name per person ("cis 1200" and "CIS 1200" are the same)
create unique index if not exists topics_one_name_per_user on public.topics (user_id, lower(btrim(name)));

alter table public.topics enable row level security;

-- You see your own topics and your friends' (their sessions show the topic name in Friend activity).
create policy "Users can see their own and friends' topics"
  on public.topics for select to authenticated
  using (user_id = (select auth.uid()) or public.are_friends((select auth.uid()), user_id));

create policy "Users can add their own topics"
  on public.topics for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can rename or recolor their own topics"
  on public.topics for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users can delete their own topics"
  on public.topics for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, delete on public.topics to authenticated;
grant insert (name, color) on public.topics to authenticated;
grant update (name, color) on public.topics to authenticated;

-- ---------- a session's topic ----------
-- Deleting a topic keeps its sessions (they just lose the topic).
alter table public.study_sessions add column if not exists topic_id uuid references public.topics on delete set null;
grant insert (topic_id), update (topic_id) on public.study_sessions to authenticated;

-- Only your own topics can go on your sessions, and using one moves it to the top of your list.
create or replace function public.check_session_topic()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.topic_id is not null then
    if not exists (select 1 from public.topics t where t.id = new.topic_id and t.user_id = new.user_id) then
      raise exception 'That topic isn''t yours';
    end if;
    update public.topics set last_used_at = now() where id = new.topic_id;
  end if;
  return new;
end;
$$;

revoke execute on function public.check_session_topic() from public, anon, authenticated;

drop trigger if exists check_session_topic on public.study_sessions;
create trigger check_session_topic
before insert or update of topic_id on public.study_sessions
for each row execute function public.check_session_topic();
