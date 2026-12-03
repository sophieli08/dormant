import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { FocusScoreLine } from '@/components/FocusScoreLine';
import { Screen } from '@/components/Screen';
import { ExportGifButton } from '@/components/timelapse/ExportGifButton';
import { SaveVideoButton } from '@/components/timelapse/SaveVideoButton';
import { ShareTimelapse } from '@/components/timelapse/ShareTimelapse';
import { TimelapsePlayer } from '@/components/timelapse/TimelapsePlayer';
import { useColors } from '@/constants/theme';
import { getSession, unshareTimelapse } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { sessionHours } from '@/lib/format';
import { deleteTimelapse, listFrames } from '@/lib/timelapse';
import { useApi } from '@/lib/useApi';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

// Shown after "End Session" when the session has a timelapse.
export default function SessionRecap() {
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: session, error, reload } = useApi(() => getSession(id), [id]);
  const [frames, setFrames] = useState<string[]>([]);
  useEffect(() => {
    listFrames(id).then(setFrames);
  }, [id]);

  async function handleDelete() {
    if (!(await confirm('Delete this timelapse?', 'The photos will be removed from your phone, and friends won’t be able to watch it.', 'Delete'))) return;
    deleteTimelapse(id);
    unshareTimelapse(id).catch(() => {}); // the shared copy too, if there is one
    setFrames([]);
  }

  return (
    <Screen scroll style={{ paddingTop: 24 }}>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <AppText weight="bold" size={30}>
          Session complete
        </AppText>
        {session && (
          <AppText weight="medium" size={18} color={colors.sage}>
            {sessionHours(session)} hours at {session.spot.name}
          </AppText>
        )}
        {session && <FocusScoreLine session={session} centered />}
      </View>
      <ErrorMessage error={error} onRetry={reload} />

      {frames.length > 0 ? (
        <>
          <TimelapsePlayer frames={frames} />
          <AppText size={14} color={colors.sage} style={{ textAlign: 'center' }}>
            Tap to pause
          </AppText>
        </>
      ) : (
        <AppText color={colors.sage} style={{ textAlign: 'center' }}>
          No timelapse for this session.
        </AppText>
      )}

      {frames.length > 0 && session && <ShareTimelapse sessionId={id} frames={frames} shared={session.sharedFrames} />}
      {frames.length > 0 && <SaveVideoButton frames={frames} />}
      {frames.length > 0 && <ExportGifButton frames={frames} />}
      <Button outline title="Done" onPress={() => router.dismissTo('/sessions')} />
      {frames.length > 0 && <Button outline title="Delete timelapse" icon="trash-outline" onPress={handleDelete} />}
    </Screen>
  );
}
