import { Heading } from '@/components/Heading';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { SaveVideoButton } from '@/components/timelapse/SaveVideoButton';
import { ShareTimelapse } from '@/components/timelapse/ShareTimelapse';
import { Caption } from '@/components/feed/Caption';
import { TimelapsePlayer } from '@/components/timelapse/TimelapsePlayer';
import { WorkingWith } from '@/components/WorkingWith';
import { useColors } from '@/constants/theme';
import { getSession, unshareTimelapse } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { sessionDuration } from '@/lib/format';
import { deleteTimelapse } from '@/lib/timelapse';
import { useTimelapse } from '@/lib/useLocalTimelapse';
import { useApi } from '@/lib/useApi';
import type { StudySession } from '@/types';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

// Shown after "End Session" when the session has a timelapse.
export default function SessionRecap() {
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: loaded, error, reload } = useApi(() => getSession(id), [id]);
  const [saved, setSaved] = useState<StudySession>(); // after tagging who you were with
  const session = saved ?? loaded;
  const { sequence, media, loading, clear } = useTimelapse(id, !!(saved ?? loaded)?.sharedFrames);
  const [deleteError, setDeleteError] = useState<Error>();

  async function handleDelete() {
    if (!(await confirm('Delete this timelapse?', 'The photos will be removed from this browser, and it comes off your friends’ feed.', 'Delete'))) return;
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
          <AppText weight="medium" size={18} color={colors.sage}>
            {sessionDuration(session)} at {session.spot.name}
          </AppText>
        )}
      </View>
      <ErrorMessage error={error} onRetry={reload} />
      <ErrorMessage error={deleteError} />

      {media ? (
        <>
          <TimelapsePlayer media={media} />
          <AppText size={14} color={colors.sage} style={{ textAlign: 'center' }}>
            Tap to pause
          </AppText>
        </>
      ) : (
        <AppText color={colors.sage} style={{ textAlign: 'center' }}>
          {loading ? 'Loading timelapse…' : 'No timelapse for this session.'}
        </AppText>
      )}

      {/* a plan's friends are already tagged here; add anyone else before it posts */}
      {session && <WorkingWith session={session} onChange={setSaved} />}
      {media && session && <Caption form editable sessionId={id} caption={session.caption} onSaved={(caption) => setSaved({ ...session, caption })} />}
      {media && session && <ShareTimelapse sessionId={id} sequence={sequence} shared={session.sharedFrames} />}
      {media && <SaveVideoButton sessionId={id} sequence={sequence} shared={!!session?.sharedFrames} />}
      <Button outline title="Done" onPress={() => router.dismissTo('/sessions')} />
      {media && <Button outline title="Delete timelapse" icon="trash-outline" onPress={handleDelete} />}
    </Screen>
  );
}
