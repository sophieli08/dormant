import { makeStyles, squircle } from '@/constants/theme';
import { useEffect } from 'react';
import { View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

// Three bouncing dots in a bubble on their side of the chat, while they type.
// With Reduce Motion on, Reanimated skips the bounce and the dots just sit there.
export function TypingDots({ label }: { label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.bubble} accessibilityRole="text" accessibilityLabel={label} aria-live="polite">
      {[0, 1, 2].map((i) => (
        <Dot key={i} delay={i * 160} />
      ))}
    </View>
  );
}

function Dot({ delay }: { delay: number }) {
  const styles = useStyles();
  const p = useSharedValue(0);
  useEffect(() => {
    const ease = Easing.inOut(Easing.quad);
    p.set(withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 320, easing: ease }), withTiming(0, { duration: 320, easing: ease }), withTiming(0, { duration: 320 })), -1)));
  }, [p, delay]);
  const animated = useAnimatedStyle(() => ({ opacity: 0.35 + 0.65 * p.get(), transform: [{ translateY: -3 * p.get() }] }));
  return <Reanimated.View style={[styles.dot, animated]} />;
}

const useStyles = makeStyles((colors) => ({
  bubble: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 38,
    paddingHorizontal: 14,
    marginTop: 2,
    backgroundColor: colors.surface,
    ...squircle(18),
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.mutedStrong },
}));
