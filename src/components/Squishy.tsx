import { ReactNode } from 'react';
import { GestureResponderEvent, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

const AnimatedPressable = Reanimated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  squish?: number;   // how far it squashes when pressed: 0.9 = to 90% (big buttons use less)
};

// Squash fast when pressed; when let go, spring back a touch past full size and settle.
// (A softer bounce than before: a big wobble on every tap looked shaky next to sheets sliding in.)
const PRESS = { damping: 20, stiffness: 500, mass: 0.6 };
const RELEASE = { damping: 12, stiffness: 280, mass: 0.7 }; // lower damping = bouncier

// A Pressable that feels like soft jelly: it squashes a little wider than tall when you press,
// then bounces back when you let go. Wrap any button in it.
export function Squishy({ children, style, squish = 0.9, onPressIn, onPressOut, disabled, ...rest }: Props) {
  const sx = useSharedValue(1);
  const sy = useSharedValue(1);

  const animated = useAnimatedStyle(() => ({ transform: [{ scaleX: sx.get() }, { scaleY: sy.get() }] }));

  function pressIn(e: GestureResponderEvent) {
    // squashed: a touch wider than tall, like pressing on a blob
    sx.set(withSpring(squish + (1 - squish) * 0.35, PRESS));
    sy.set(withSpring(squish, PRESS));
    onPressIn?.(e);
  }

  function pressOut(e: GestureResponderEvent) {
    sx.set(withSpring(1, RELEASE));
    sy.set(withSpring(1, RELEASE));
    onPressOut?.(e);
  }

  return (
    <AnimatedPressable {...rest} disabled={disabled} onPressIn={pressIn} onPressOut={pressOut} style={[style, animated]}>
      {children}
    </AnimatedPressable>
  );
}
