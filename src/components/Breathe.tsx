import { useIsFocused } from 'expo-router';
import { ReactNode, useEffect } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Reanimated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

const BREATH_MS = 1500; // in, then out: one slow breath every 3 seconds

// The app's little signature: "live" dots (studying now, locked in, recording) breathe slowly,
// like someone asleep, which is what dormant means. Quiet enough not to pull your eye.
// off: hold still (paused). It also holds still while its screen isn't the one showing (a hidden tab,
// or a screen with another on top: both stay mounted), so a list of friends studying doesn't keep
// animating every frame where nobody can see it.
// useIsFocused, but true outside the router's screens (the username and onboarding steps are drawn
// before it), where it would throw. It only reads a context, so catching keeps the hooks in order.
function useScreenFocused() {
  try {
    return useIsFocused();
  } catch {
    return true;
  }
}

export function Breathe({ children, off = false, style }: { children: ReactNode; off?: boolean; style?: StyleProp<ViewStyle> }) {
  const p = useSharedValue(0);
  const focused = useScreenFocused();
  useEffect(() => {
    if (!focused) {
      cancelAnimation(p);
      p.set(0); // nobody sees it: no need to ease back
      return;
    }
    if (off) {
      cancelAnimation(p);
      p.set(withTiming(0, { duration: 300 }));
      return;
    }
    p.set(withRepeat(withTiming(1, { duration: BREATH_MS, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(p);
  }, [off, focused, p]);
  const animated = useAnimatedStyle(() => ({ opacity: 1 - p.get() * 0.35, transform: [{ scale: 1 + p.get() * 0.22 }] }));
  return (
    <Reanimated.View pointerEvents="none" style={[style, animated]}>
      {children}
    </Reanimated.View>
  );
}
