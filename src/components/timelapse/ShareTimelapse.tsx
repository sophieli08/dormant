import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { shareTimelapse, unshareTimelapse } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

type Props = {
  sessionId: string;
  frames: string[];            // the photos on this phone
  shared: number | null | undefined; // photos already shared (null = not shared)
};

// "Share with friends" under a timelapse. Uploads it so friends can watch it from Friend activity;
// once shared: "Shared with friends ✓ · Stop sharing".
export function ShareTimelapse({ sessionId, frames, shared: sharedAtStart }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const [shared, setShared] = useState(sharedAtStart ?? null);
  const [progress, setProgress] = useState<number | null>(null); // 0 → 1 while uploading
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<Error>();

  async function share() {
    setError(undefined);
    setProgress(0);
    try {
      setShared(await shareTimelapse(sessionId, frames, setProgress));
    } catch (e) {
      setError(e as Error);
    } finally {
      setProgress(null);
    }
  }

  async function stop() {
    if (!(await confirm('Stop sharing this timelapse?', 'Friends won’t be able to watch it. It stays on your phone.', 'Stop sharing'))) return;
    setStopping(true);
    setError(undefined);
    try {
      await unshareTimelapse(sessionId);
      setShared(null);
    } catch (e) {
      setError(e as Error);
    } finally {
      setStopping(false);
    }
  }

  if (frames.length === 0) return null;

  return (
    <View style={{ gap: 6 }}>
      {progress !== null ? (
        // uploading: a bar that fills up
        <View style={styles.uploading}>
          <AppText weight="semibold" size={15}>
            Sharing… {Math.round(progress * 100)}%
          </AppText>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
          <AppText size={12} color={colors.mutedStrong}>
            Keep Dormant open until it’s done.
          </AppText>
        </View>
      ) : shared ? (
        <View style={styles.sharedRow}>
          <Ionicons name="people" size={20} color={colors.forest} />
          <AppText weight="semibold" size={15} style={{ flex: 1 }}>
            Shared with friends
          </AppText>
          <Pressable onPress={stop} disabled={stopping} hitSlop={10} accessibilityRole="button">
            <AppText weight="bold" size={14} color={colors.error}>
              {stopping ? 'Stopping…' : 'Stop sharing'}
            </AppText>
          </Pressable>
        </View>
      ) : (
        <Button title="Share with friends" icon="people-outline" onPress={share} />
      )}
      <ErrorMessage error={error} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  uploading: { gap: 8, padding: 14, ...squircle(14), backgroundColor: colors.surface },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.ink(0.08) },
  fill: { height: '100%', borderRadius: 4, backgroundColor: colors.sage },
  sharedRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, ...squircle(14), backgroundColor: colors.sageTint },
}));
