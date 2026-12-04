import { Breathe } from '@/components/Breathe';
import { AppText } from '@/components/AppText';
import { Glass, glassShadow } from '@/components/Glass';
import { Squishy } from '@/components/Squishy';
import { makeStyles, useColors } from '@/constants/theme';
import { elapsedMs, formatClock } from '@/lib/format';
import type { StudySession } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

const ACTIVE_BAR_H = 44;

// "● Studying at Van Pelt · 1:23:45" floating above the tab bar while a session runs.
// Tap it to go back to the timer.
export function ActiveSessionBar({ session, width }: { session: StudySession; width: number }) {
  const colors = useColors();
  const styles = useStyles();
  const paused = !!session.pausedAt;
  const [now, setNow] = useState(() => Date.now());

  // tick once a second while running (paused = the time doesn't move)
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [paused]);

  return (
    <Squishy
      glass
      onPress={() => router.push('/session', { inTransition: true })}
      accessibilityRole="button"
      accessibilityLabel={`${paused ? 'Paused' : 'Studying'} at ${session.spot.name}. Open the timer.`}
      squish={0.95}
      style={[styles.shadow, { width }]}
    >
      <Glass style={styles.bar}>
        {paused ? (
          <Ionicons name="pause" size={14} color={colors.forest} />
        ) : (
          <Breathe>
            <View style={styles.dot} />
          </Breathe>
        )}
        <AppText weight="semibold" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>
          {paused ? 'Paused at ' : 'Studying at '}
          {session.spot.name}
        </AppText>
        <AppText weight="bold" size={15} style={styles.time}>
          {formatClock(elapsedMs(session, now))}
        </AppText>
        <Ionicons name="chevron-forward" size={16} color={colors.forest} />
      </Glass>
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  shadow: { borderRadius: ACTIVE_BAR_H / 2, ...glassShadow },
  bar: {
    height: ACTIVE_BAR_H,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    borderRadius: ACTIVE_BAR_H / 2,
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.sage },
  time: { marginLeft: 'auto', fontVariant: ['tabular-nums'] },
}));
