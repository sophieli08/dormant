import { ReactNode, useEffect } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

const EASE = Easing.bezier(0.32, 0.72, 0, 1); // the app's curve (sheets, pages)

// Content that fades and lifts in when it appears, instead of popping in: the Sessions views when
// you switch Week / Month / All, a loaded feed post. Give it a new `key` to play it again.
// delay: for a list, a little more per item so they arrive one after another.
export function Appear({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(withDelay(delay, withTiming(1, { duration: 360, easing: EASE })));
  }, [p, delay]);
  const animated = useAnimatedStyle(() => ({ opacity: p.get(), transform: [{ translateY: (1 - p.get()) * 8 }] }));
  return <Reanimated.View style={[style, animated]}>{children}</Reanimated.View>;
}
