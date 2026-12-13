import { timelapseSeconds } from '@/lib/timelapseMedia';
import { Heading } from '@/components/Heading';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { ShareCard } from '@/components/timelapse/ShareCard';
import { ShareTimelapse } from '@/components/timelapse/ShareTimelapse';
import { SongPicker } from '@/components/songs/SongPicker';
import { Caption } from '@/components/feed/Caption';
import { TimelapsePlayer } from '@/components/timelapse/TimelapsePlayer';
import { WorkingWith } from '@/components/WorkingWith';
import { useColors } from '@/constants/theme';
import { getSession, getSessionSong, setSessionSong, unshareTimelapse } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { placesLabel, sessionDuration } from '@/lib/format';
import { deleteTimelapse } from '@/lib/timelapse';
import { useTimelapse } from '@/lib/useLocalTimelapse';
import { useApi } from '@/lib/useApi';
import type { Song } from '@/lib/songs';
import type { StudySession } from '@/types';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

// Shown after you end a session: the timelapse (if any), who you were with, and an optional song.
export default function SessionRecap() {
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: loaded, error, reload } = useApi(() => getSession(id), [id]);
  const [saved, setSaved] = useState<StudySession>(); // after tagging who you were with
  const session = saved ?? loaded;
  const { sequence, media, loading, clear } = useTimelapse(id, !!(saved ?? loaded)?.sharedFrames);
  const [deleteError, setDeleteError] = useState<Error>();
  const [postedHere, setPostedHere] = useState(false); // finished posting while this page was open
  // the song: what's saved (undefined while loading) and what's picked here; Done saves the pick
  const [savedSong, setSavedSong] = useState<Song | null>();
  const [song, setSong] = useState<Song | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [doneError, setDoneError] = useState<Error>();

  useEffect(() => {
    let live = true;
    getSessionSong(id)
      .then((s) => {
        if (!live) return;
        setSavedSong(s);
        setSong((picked) => picked ?? s);
      })
      .catch(() => live && setSavedSong(null)); // no song shown; picking one still works
    return () => {
      live = false;
    };
  }, [id]);

  async function handleDone() {
    if (finishing) return;
    const same = (song?.appleId ?? song?.title ?? null) === (savedSong?.appleId ?? savedSong?.title ?? null)
      && song?.preview === savedSong?.preview;
    if (!same) {
      setDoneError(undefined);
      setFinishing(true);
      try {
        await setSessionSong(id, song);
      } catch (e) {
        setDoneError(e as Error);
        setFinishing(false);
        return; // stay so the song isn't lost
      }
    }
    router.dismissTo('/sessions');
  }

  async function handleDelete() {
    if (!(await confirm('Delete this timelapse?', 'It’ll come off your friends’ feed too.', 'Delete'))) return;
    setDeleteError(undefined);
    try {
      await unshareTimelapse(id);
      await deleteTimelapse(id);
      clear();
    } catch (e) {
      setDeleteError(e as Error);
    }
  }

  return (
    <Screen scroll desktopWidth="form" style={{ paddingTop: 24 }}>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <Heading mobileSize={30}>
          Session complete
        </Heading>
        {session && (
          <AppText weight="medium" size={18} color={colors.mutedStrong}>
            {sessionDuration(session)} at {placesLabel(session, 'inline')}
          </AppText>
        )}
      </View>
      <ErrorMessage error={error} onRetry={reload} />
      <ErrorMessage error={deleteError} />

      {media ? (
        <>
          <TimelapsePlayer media={media} />
          <AppText size={14} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
            Tap to pause
          </AppText>
        </>
      ) : (
        <AppText color={colors.mutedStrong} style={{ textAlign: 'center' }}>
          {loading ? 'Loading timelapse…' : 'No timelapse for this session.'}
        </AppText>
      )}

      {/* tag friends you studied with before it posts */}
      {session && <WorkingWith session={session} onChange={setSaved} />}
      {media && session && <Caption form editable sessionId={id} caption={session.caption} onSaved={(caption) => setSaved({ ...session, caption })} />}
      {media && session && <ShareTimelapse sessionId={id} sequence={sequence} shared={session.sharedFrames} onPosted={() => setPostedHere(true)} />}
      {media && session && <ShareCard session={session} sequence={'frames' in media ? media : undefined} posted={postedHere || !!session.sharedFrames} />}
      {session && <SongPicker song={song} onChange={setSong} disabled={finishing} partSeconds={timelapseSeconds(media, session)} />}
      <ErrorMessage error={doneError} />
      <Button outline title="Done" onPress={handleDone} loading={finishing} />
      {media && <Button outline title="Delete timelapse" icon="trash-outline" onPress={handleDelete} />}
    </Screen>
  );
}
