-- Live updates (Supabase Realtime), so the app refreshes without pulling down:
--   1. "Friends studying now": the app listens for changes to study_sessions. Realtime applies the
--      same read rules (RLS) as everything else, so you only hear about your own and your friends'
--      sessions (and not a hidden friend's running session).
--   2. "N studying" on spots: those counts include strangers, whose sessions you can't read. So the
--      database announces "the count at this spot changed" on a public channel (only a spot id,
--      never who), and the app reloads the counts.

-- 1. Send study_sessions changes to Realtime
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'study_sessions'
  ) then
    alter publication supabase_realtime add table public.study_sessions;
  end if;
end;
$$;

-- 2. Announce spot count changes (a session started, ended, moved or was deleted)
create or replace function public.announce_spot_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  begin
    perform realtime.send(
      jsonb_build_object('spot_id', coalesce(new.spot_id, old.spot_id)),
      'spot_changed',  -- event
      'spot-counts',   -- channel the app listens on
      false            -- public: it only carries a spot id
    );
  exception when others then
    null; -- a live update is a nice-to-have: never let it stop a session from saving
  end;
  return null;
end;
$$;

revoke execute on function public.announce_spot_change() from public, anon, authenticated;

drop trigger if exists announce_spot_change on public.study_sessions;
create trigger announce_spot_change
after insert or delete or update of ended_at, spot_id on public.study_sessions
for each row execute function public.announce_spot_change();
