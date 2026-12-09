import { makeStyles, squircle, useColors } from '@/constants/theme';
import Ionicons from '@/components/Ionicons';
import { success } from '@/lib/haptics';
import { useEffect, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { AppText } from './AppText';
import { Squishy } from './Squishy';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor?: string; // a hex color like '#C0392B'
  value: string;   // "8", "2h 55m"
  label: string;   // "day streak", "this week"
  flex: number;
  onPress?: () => void; // tap to open the screen with the details
  rollFrom?: string; // what it showed before ("7"): the number rolls up from it to `value`, and the icon flickers
};

const ROLL_DELAY_MS = 450; // a beat after Home shows, so you see it happen

// A number with what it is, like the Fitness app's cards: a small icon and the label on top, the
// big number under it, all lined up on the left. The label is the app's one secondary text color;
// the icon has its own color only when it means something (the streak's flame).
export function StatCard({ icon, iconColor, value, label, flex, onPress, rollFrom }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const compact = width < 460;
  const valueSize = compact ? (value.length > 6 ? 26 : 30) : 34;

  return (
    <Squishy
      squish={0.96}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`${value} ${label}`}
      style={[styles.card, { flex }]}
    >
      <View style={styles.top}>
        <Flicker on={rollFrom !== undefined}>
          <Ionicons name={icon} size={16} color={iconColor ?? colors.mutedStrong} aria-hidden />
        </Flicker>
        <AppText weight="semibold" size={14} color={colors.mutedStrong} numberOfLines={1} style={{ flexShrink: 1 }}>
          {label}
        </AppText>
      </View>
      {rollFrom !== undefined && rollFrom !== value ? (
        <Odometer from={rollFrom} to={value} size={valueSize} />
      ) : (
        <AppText weight="bold" size={valueSize} numberOfLines={1} style={{ lineHeight: valueSize + 4 }}>
          {value}
        </AppText>
      )}
    </Squishy>
  );
}

// The old number slides up and out as the new one comes up from below, like an odometer. With
// Reduce Motion on, it just shows the new one.
function Odometer({ from, to, size }: { from: string; to: string; size: number }) {
  const line = size + 4;
  const calm = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    y.set(withDelay(ROLL_DELAY_MS, withSpring(-line, { damping: 14, stiffness: 140 })));
    const t = setTimeout(success, ROLL_DELAY_MS + 150);
    return () => clearTimeout(t);
  }, [calm, line, y]);
  const animated = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const text = (v: string) => (
    <AppText weight="bold" size={size} numberOfLines={1} style={{ lineHeight: line, height: line }}>
      {v}
    </AppText>
  );
  if (calm) return text(to);
  return (
    <View style={{ height: line, overflow: 'hidden' }} accessibilityLabel={to}>
      <Reanimated.View style={animated}>
        {text(from)}
        {text(to)}
      </Reanimated.View>
    </View>
  );
}

// The flame catches: a few quick wobbles and a little swell, then still.
function Flicker({ on, children }: { on: boolean; children: ReactNode }) {
  const calm = useReducedMotion();
  const turn = useSharedValue(0);
  const grow = useSharedValue(1);
  useEffect(() => {
    if (!on || calm) return;
    const wobble = (deg: number) => withTiming(deg, { duration: 90, easing: Easing.inOut(Easing.quad) });
    turn.set(withDelay(ROLL_DELAY_MS, withSequence(wobble(-14), wobble(12), wobble(-9), wobble(6), wobble(0))));
    grow.set(withDelay(ROLL_DELAY_MS, withSequence(withTiming(1.45, { duration: 200 }), withSpring(1, { damping: 8, stiffness: 180 }))));
  }, [on, calm, turn, grow]);
  const animated = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }, { scale: grow.get() }] }));
  return <Reanimated.View style={animated}>{children}</Reanimated.View>;
}

const useStyles = makeStyles((colors) => ({
  card: {
    minWidth: 0,
    gap: 6,
    padding: 16,
    backgroundColor: colors.surface,
    ...squircle(20),
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 6 },
}));
