-- Session notes are private, but they lived on study_sessions, which friends can read: the feed,
-- "friends studying" and live updates (which send the whole row) all carried them to friends.
-- They move to their own table that only the session's owner can read or write. One note per
-- session; blank = no row.

create table if not exists public.session_notes (
  session_id uuid primary key references public.study_sessions on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  updated_at timestamptz not null default now()
);

alter table public.session_notes enable row level security;

drop policy if exists "Only you can read your session notes" on public.session_notes;
create policy "Only you can read your session notes"
  on public.session_notes for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Only you can write notes on your own sessions" on public.session_notes;
create policy "Only you can write notes on your own sessions"
  on public.session_notes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.study_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
  );

drop policy if exists "Only you can change your session notes" on public.session_notes;
create policy "Only you can change your session notes"
  on public.session_notes for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Only you can delete your session notes" on public.session_notes;
create policy "Only you can delete your session notes"
  on public.session_notes for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.session_notes from anon, authenticated;
grant select, delete on public.session_notes to authenticated;
grant insert (session_id, body), update (body, updated_at) on public.session_notes to authenticated;

-- Copy the existing notes over and empty the old column. The column itself stays for now, so an
-- app that's still open on the old version (which asks for it) keeps working; a trigger moves
-- anything it writes there into session_notes. Drop it once every open app has updated.
create or replace function public.move_session_notes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.notes is not null then
    if btrim(new.notes) = '' then
      delete from public.session_notes where session_id = new.id;
    else
      insert into public.session_notes (session_id, user_id, body)
      values (new.id, new.user_id, left(btrim(new.notes), 5000))
      on conflict (session_id) do update set body = excluded.body, updated_at = now();
    end if;
    new.notes := null;
  end if;
  return new;
end;
$$;
revoke all on function public.move_session_notes() from public, anon, authenticated;

-- An update can clear the column before it's saved (BEFORE); a new session's note can only be
-- saved once the session row exists (session_notes references it), so inserts use AFTER
drop trigger if exists move_session_notes_on_update on public.study_sessions;
create trigger move_session_notes_on_update
  before update of notes on public.study_sessions
  for each row when (new.notes is not null)
  execute function public.move_session_notes();

create or replace function public.move_new_session_notes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if btrim(new.notes) <> '' then
    insert into public.session_notes (session_id, user_id, body)
    values (new.id, new.user_id, left(btrim(new.notes), 5000))
    on conflict (session_id) do update set body = excluded.body, updated_at = now();
  end if;
  update public.study_sessions set notes = null where id = new.id;
  return null;
end;
$$;
revoke all on function public.move_new_session_notes() from public, anon, authenticated;

drop trigger if exists move_session_notes_on_insert on public.study_sessions;
create trigger move_session_notes_on_insert
  after insert on public.study_sessions
  for each row when (new.notes is not null)
  execute function public.move_new_session_notes();

insert into public.session_notes (session_id, user_id, body)
select id, user_id, left(btrim(notes), 5000)
  from public.study_sessions
 where notes is not null and btrim(notes) <> ''
on conflict (session_id) do nothing;

update public.study_sessions set notes = null where notes is not null;
