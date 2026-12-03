import { ReactNode, useEffect } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Reanimated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

const BREATH_MS = 1500; // in, then out: one slow breath every 3 seconds

// The app's little signature: "live" dots (studying now, locked in, recording) breathe slowly,
// like someone asleep, which is what dormant means. Quiet enough not to pull your eye.
// off: hold still (paused).
export function Breathe({ children, off = false, style }: { children: ReactNode; off?: boolean; style?: StyleProp<ViewStyle> }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (off) {
      cancelAnimation(p);
      p.set(withTiming(0, { duration: 300 }));
      return;
    }
    p.set(withRepeat(withTiming(1, { duration: BREATH_MS, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(p);
  }, [off, p]);
  const animated = useAnimatedStyle(() => ({ opacity: 1 - p.get() * 0.35, transform: [{ scale: 1 + p.get() * 0.22 }] }));
  return (
    <Reanimated.View pointerEvents="none" style={[style, animated]}>
      {children}
    </Reanimated.View>
  );
}
