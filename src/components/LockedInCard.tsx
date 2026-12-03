import { Breathe } from '@/components/Breathe';
import { AppText } from '@/components/AppText';
import { Squishy } from '@/components/Squishy';
import { heroNumber, makeStyles, squircle, useColors } from '@/constants/theme';
import { syncPhaseAlerts } from '@/lib/alerts';
import { pauseSession, resumeSession } from '@/lib/api';
import { elapsedMs, formatClock } from '@/lib/format';
import { pomodoro } from '@/lib/pomodoro';
import type { StudySession } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

type Props = {
  session: StudySession;
  now: number; // the time to show, ticked by the screen (Home also uses it for "You're 1h 14m in")
  onChange: (session: StudySession) => void; // after pausing or resuming
  shortName?: string; // "Van Pelt Library" instead of the spot's full name
};

// Home, while a session runs: "● Locked in · Van Pelt Library / 1:14:32  [❚❚] [›]".
// Pause or resume right here; the arrow (or the card) opens the full timer.
export function LockedInCard({ session, now, onChange, shortName }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const paused = !!session.pausedAt;
  const elapsed = elapsedMs(session, now);
  const onBreak =
    session.mode === 'focus' && !paused && pomodoro(elapsed, session.focusMinutes, session.breakMinutes).phase === 'break';
  const status = paused ? 'Paused' : onBreak ? 'On a break' : 'Locked in';
  const text = colors.dark ? colors.forest : colors.white;

  async function togglePause() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const next = paused ? await resumeSession(session.id) : await pauseSession(session.id);
      onChange(next);
      syncPhaseAlerts(next); // no block/break notifications while paused
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Squishy
      onPress={() => router.push('/session')}
      accessibilityRole="button"
      accessibilityLabel={`${status} at ${session.spot.name}, ${formatClock(elapsed)}. Open the timer.`}
      squish={0.98}
      style={styles.card}
    >
      <View style={styles.statusRow}>
        <Breathe off={paused}>
          <View style={[styles.dot, { backgroundColor: paused ? colors.ink(0.4) : colors.sageLight }]} />
        </Breathe>
        <AppText weight="semibold" size={14} color={text} numberOfLines={1} style={{ flexShrink: 1, opacity: 0.85 }}>
          {status} · {shortName ?? session.spot.name}
        </AppText>
      </View>
      <View style={styles.timeRow}>
        <AppText weight="black" size={50} color={text} numberOfLines={1} adjustsFontSizeToFit style={[styles.time, heroNumber(50, { timer: true })]}>
          {formatClock(elapsed)}
        </AppText>
        <Squishy
          onPress={togglePause}
          disabled={busy}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={paused ? 'Resume' : 'Pause'}
          squish={0.85}
          style={[styles.square, styles.pause]}
        >
          {busy ? (
            <ActivityIndicator color={colors.dark ? colors.cream : colors.forest} />
          ) : (
            <Ionicons name={paused ? 'play' : 'pause'} size={22} color={colors.dark ? colors.cream : colors.forest} />
          )}
        </Squishy>
        <View style={[styles.square, styles.open]}>
          <Ionicons name="chevron-forward" size={22} color={text} />
        </View>
      </View>
      {failed && (
        <AppText size={13} color={text} style={{ opacity: 0.85 }}>
          Couldn’t {paused ? 'resume' : 'pause'}. Tap the button to try again.
        </AppText>
      )}
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 16,
    ...squircle(20),
    backgroundColor: colors.dark ? colors.pine : colors.primary,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  time: { flex: 1 },
  square: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center', ...squircle(12) },
  pause: { backgroundColor: colors.sageLight },
  open: { backgroundColor: 'rgba(255,255,255,0.12)' },
}));
