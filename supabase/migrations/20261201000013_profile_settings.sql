-- Profile settings: focus & break length, default spot, who sees where you study,
-- and deleting your own account.

-- ---------- settings saved on your profile ----------
alter table public.profiles
  add column if not exists focus_minutes int not null default 25 check (focus_minutes between 5 and 120),
  add column if not exists break_minutes int not null default 5 check (break_minutes between 1 and 60),
  add column if not exists default_spot_id uuid references public.spots on delete set null,
  -- true = accepted friends can see where you're studying right now; false = only you
  add column if not exists share_studying boolean not null default true;

grant update (focus_minutes, break_minutes, default_spot_id, share_studying) on public.profiles to authenticated;

-- ---------- focus length is saved on each session ----------
-- So changing the setting mid-session doesn't make the running countdown jump.
alter table public.study_sessions
  add column if not exists focus_minutes int not null default 25,
  add column if not exists break_minutes int not null default 5;

-- New sessions copy the lengths from your profile. The app can't write these columns
-- (no insert grant), so they always match your saved setting.
create or replace function public.session_lengths_from_profile()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = new.user_id;
  new.focus_minutes := coalesce(p.focus_minutes, 25);
  new.break_minutes := coalesce(p.break_minutes, 5);
  return new;
end;
$$;

drop trigger if exists session_lengths_from_profile on public.study_sessions;
create trigger session_lengths_from_profile
before insert on public.study_sessions
for each row execute function public.session_lengths_from_profile();

-- Same as in 20261201000010, but uses the session's own focus and break length instead of 25/5.
create or replace function public.skip_break(session_id uuid, seconds_left int)
returns public.study_sessions
language plpgsql security definer set search_path = ''
as $$
declare
  s public.study_sessions;
  elapsed int;
  focus_secs int;
  block_secs int;
  in_block int;
  break_left int;
begin
  select * into s from public.study_sessions
   where id = session_id and user_id = (select auth.uid()) and ended_at is null
   for update;
  if not found then raise exception 'This session has already ended'; end if;
  if s.mode <> 'focus' then raise exception 'Breaks are only in focus mode'; end if;
  if s.paused_at is not null then raise exception 'Resume the session first'; end if;

  -- same math as src/lib/pomodoro.ts
  focus_secs := s.focus_minutes * 60;
  block_secs := (s.focus_minutes + s.break_minutes) * 60;
  elapsed := floor(extract(epoch from now() - s.started_at))::int - s.paused_seconds;
  in_block := elapsed % block_secs;
  if in_block < focus_secs then
    return s; -- not on a break (anymore): nothing to skip
  end if;
  break_left := block_secs - in_block;

  update public.study_sessions
     set started_at = started_at - make_interval(secs => least(greatest(seconds_left, 0), break_left))
   where id = s.id
  returning * into s;
  return s;
end;
$$;

-- ---------- who sees where you study ----------
-- Friends can always see your finished sessions (Friend activity). Your running session
-- (where you are right now) is only visible to them if share_studying is on.
-- The "N studying" counts on spots only count people, so they still include you.
drop policy if exists "Users can read their own and friends' sessions" on public.study_sessions;
create policy "Users can read their own and friends' sessions"
  on public.study_sessions for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      public.are_friends((select auth.uid()), user_id)
      and (
        ended_at is not null
        or exists (select 1 from public.profiles p where p.id = user_id and p.share_studying)
      )
    )
  );

-- ---------- delete your own account ----------
-- Deletes your login; your profile, sessions and friendships go with it (on delete cascade).
-- The app deletes your profile pictures from storage first.
create or replace function public.delete_my_account()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from auth.users where id = (select auth.uid());
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
