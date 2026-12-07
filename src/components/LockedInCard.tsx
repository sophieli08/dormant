import { Breathe } from '@/components/Breathe';
import { AppText } from '@/components/AppText';
import { IconButton } from '@/components/IconButton';
import { Squishy } from '@/components/Squishy';
import { heroNumber, makeStyles, squircle, useColors } from '@/constants/theme';
import { syncPhaseAlerts } from '@/lib/alerts';
import { pauseSession, resumeSession } from '@/lib/api';
import { elapsedMs, formatClock } from '@/lib/format';
import { pomodoro } from '@/lib/pomodoro';
import type { StudySession } from '@/types';
import { useRecordingElsewhere } from '@/lib/handoff';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { attempt } from '@/lib/attempt';

type Props = {
  session: StudySession;
  onChange: (session: StudySession) => void; // after pausing or resuming
  shortName?: string; // "Van Pelt Library" instead of the spot's full name
};

// Home, while a session runs: "● Locked in · Van Pelt Library / 1:14:32  [❚❚] [›]".
// Pause or resume right here; the arrow (or the card) opens the full timer.
// The card itself isn't a button (a button can't hold the pause button), so it's only a bigger
// tap target for mouse and touch; the arrow is the real "Open timer" button for keyboard and screen readers.
export function LockedInCard({ session, onChange, shortName }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const paused = !!session.pausedAt;
  const focused = useIsFocused();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!focused || paused) return;
    const frame = requestAnimationFrame(() => setNow(Date.now()));
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
    };
  }, [focused, paused]);
  const elapsed = elapsedMs(session, now);
  const onBreak =
    session.mode === 'focus' && !paused && pomodoro(elapsed, session.focusMinutes, session.breakMinutes).phase === 'break';
  const status = paused ? 'Paused' : onBreak ? 'On a break' : 'Locked in';
  const text = colors.dark ? colors.forest : colors.white;

  async function togglePause() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    await attempt(async () => {
      const next = paused ? await resumeSession(session.id) : await pauseSession(session.id);
      onChange(next);
      syncPhaseAlerts(next); // no block/break notifications while paused
    }, () => {
      setFailed(true);
    }, () => {
      setBusy(false);
    });
  }

  const openTimer = () => router.push('/session', { inTransition: true });
  // your other device has the timelapse (phone ↔ Mac): the timer has "Continue here"
  const elsewhere = useRecordingElsewhere(session.id);

  return (
    <Squishy onPress={openTimer} focusable={false} squish={0.98} style={styles.card}>
      <View style={styles.statusRow}>
        <Breathe off={paused}>
          <View style={[styles.dot, { backgroundColor: paused ? colors.ink(0.4) : colors.sageLight }]} />
        </Breathe>
        <AppText weight="semibold" size={14} color={text} numberOfLines={1} style={{ flexShrink: 1, opacity: 0.85 }}>
          {status} · {shortName ?? session.spot.name}
        </AppText>
      </View>
      <View style={styles.timeRow}>
        <AppText weight="bold" size={50} color={text} numberOfLines={1} adjustsFontSizeToFit style={[styles.time, heroNumber(50, { timer: true })]}>
          {formatClock(elapsed)}
        </AppText>
        <IconButton
          icon={paused ? 'play' : 'pause'}
          label={paused ? 'Resume' : 'Pause'}
          onPress={togglePause}
          busy={busy}
          size={50}
          color={text}
        />
        <IconButton icon="chevron-forward" label={`Open the timer (${status} at ${session.spot.name})`} onPress={openTimer} size={50} color={text} />
      </View>
      {elsewhere && (
        <AppText size={13} color={text} style={{ opacity: 0.85 }}>
          {elsewhere.where === 'tab'
            ? 'Your timelapse is recording in another tab. Open the timer to move it here.'
            : elsewhere.where === 'window'
              ? 'Your timelapse is recording in another browser. Open the timer to move it here.'
              : `Your ${elsewhere.name} is recording the timelapse. Open the timer to move it here.`}
        </AppText>
      )}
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
}));
