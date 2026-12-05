-- A song on a session, like Latent: after ending a session you can pick the song that went with
-- it (searched in Apple's catalog, iTunes Search API) before tapping Done. One song per session;
-- anyone who can see the session sees its song.

create table if not exists public.session_songs (
  session_id uuid primary key references public.study_sessions on delete cascade,
  apple_id bigint,                  -- Apple's track id
  title text not null check (length(title) between 1 and 200),
  artist text not null check (length(artist) between 1 and 200),
  artwork_url text,                 -- cover art (Apple's image server)
  preview_url text,                 -- a 30-second preview (Apple's audio server)
  apple_url text,                   -- the song on Apple Music
  created_at timestamptz not null default now()
);
alter table public.session_songs enable row level security;

-- readable when the session is (study_sessions' own policies decide: yours, or a friend's)
drop policy if exists "Session songs are visible with their session" on public.session_songs;
create policy "Session songs are visible with their session"
  on public.session_songs for select to authenticated
  using (exists (select 1 from public.study_sessions s where s.id = session_songs.session_id));
revoke all on public.session_songs from anon, authenticated;
grant select on public.session_songs to authenticated;

-- Pick (or change) your session's song; song = null takes it off. Links must be Apple's.
create or replace function public.set_session_song(session_id uuid, song jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'You are logged out'; end if;
  if not exists (select 1 from public.study_sessions s where s.id = set_session_song.session_id and s.user_id = me) then
    raise exception 'Session not found';
  end if;

  if set_session_song.song is null then
    delete from public.session_songs ss where ss.session_id = set_session_song.session_id;
    return;
  end if;

  if coalesce(song->>'artwork_url', 'https://is1-ssl.mzstatic.com/') !~ '^https://is[0-9]+-ssl\.mzstatic\.com/'
     or coalesce(song->>'preview_url', 'https://audio-ssl.itunes.apple.com/') !~ '^https://audio-ssl\.itunes\.apple\.com/'
     or coalesce(song->>'apple_url', 'https://music.apple.com/') !~ '^https://(music|itunes)\.apple\.com/' then
    raise exception 'That song link isn’t from Apple Music';
  end if;

  insert into public.session_songs (session_id, apple_id, title, artist, artwork_url, preview_url, apple_url)
  values (
    set_session_song.session_id,
    nullif(song->>'apple_id', '')::bigint,
    left(btrim(song->>'title'), 200),
    left(btrim(song->>'artist'), 200),
    song->>'artwork_url',
    song->>'preview_url',
    song->>'apple_url'
  )
  on conflict on constraint session_songs_pkey do update
    set apple_id = excluded.apple_id, title = excluded.title, artist = excluded.artist,
        artwork_url = excluded.artwork_url, preview_url = excluded.preview_url,
        apple_url = excluded.apple_url, created_at = now();
end;
$$;

revoke execute on function public.set_session_song(uuid, jsonb) from public, anon;
grant execute on function public.set_session_song(uuid, jsonb) to authenticated;
