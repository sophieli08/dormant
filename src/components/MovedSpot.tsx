import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { useColors } from '@/constants/theme';
import { moveSession } from '@/lib/api';
import { attempt } from '@/lib/attempt';
import { getCurrentSession } from '@/lib/currentSession';
import { elapsedMs, formatDuration } from '@/lib/format';
import { movedSpotStore } from '@/lib/leftSpot';
import { useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';

// "Studying at Van Pelt now?": the app saw you at another spot during your session (leftSpot.ts).
// Yes moves the session there: the time so far stays where it was, the rest counts at the new spot,
// and the post says both. No: it doesn't ask about that spot again this session.
// Mounted with StillStudying (the tabs and the timer).
export function MovedSpot() {
  const colors = useColors();
  const moved = useSyncExternalStore(movedSpotStore.subscribe, movedSpotStore.get, () => null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();

  const s = moved ? getCurrentSession() ?? moved.session : null;
  const soFar = s ? formatDuration(elapsedMs(s) / 60000) : '';

  async function move() {
    if (!moved) return;
    setSaving(true);
    setError(undefined);
    await attempt(async () => {
      await moveSession(moved.session.id, moved.spot.id); // updates the running session everywhere (currentSession.ts)
      movedSpotStore.done();
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSaving(false);
    });
  }

  return (
    <BottomSheet visible={!!moved && !!s} title={moved ? `Studying at ${moved.spot.name} now?` : ''} onClose={movedSpotStore.notThere}>
      {moved && s && (
        <View style={{ gap: 16 }}>
          <AppText size={16} color={colors.mutedStrong}>
            Looks like you’re at {moved.spot.name}. Move your session there? Your {soFar} so far stays at {s.spot.name}.
          </AppText>
          <ErrorMessage error={error} />
          <View style={{ gap: 10 }}>
            <Button title={`Yes, I’m at ${moved.spot.name}`} onPress={move} loading={saving} />
            <Button outline title="No, I’m not studying there" onPress={movedSpotStore.notThere} disabled={saving} />
          </View>
        </View>
      )}
    </BottomSheet>
  );
}
