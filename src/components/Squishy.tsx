import { ReactNode, useRef } from 'react';
import { GestureResponderEvent, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

const AnimatedPressable = Reanimated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  squish?: number;   // how far it squashes when pressed: 0.9 = to 90% (big buttons use less)
  glass?: boolean;   // a liquid glass button: swells a little instead of squashing
};

// Squash fast when pressed; when let go, spring back a touch past full size and settle.
// (A softer bounce than before: a big wobble on every tap looked shaky next to sheets sliding in.)
const PRESS = { damping: 20, stiffness: 500, mass: 0.6 };
const RELEASE = { damping: 12, stiffness: 280, mass: 0.7 }; // lower damping = bouncier

// Glass buttons (the round ones on Home, the session bar) swell a little while pressed and settle
// back when you let go. They stay where they are: they don't follow a drag, and nothing lights up
// under the pointer. Small round buttons swell about 10%; wide ones by a few points.
const grows = (width: number) => 1 + Math.min(0.1, 8 / width);
const GLASS_PRESS = { damping: 18, stiffness: 420, mass: 0.6 };
const GLASS_RELEASE = { damping: 14, stiffness: 260, mass: 0.7 };

// A Pressable that feels like soft jelly: it squashes a little wider than tall when you press,
// then bounces back when you let go. Wrap any button in it. `glass` gives the liquid glass feel.
export function Squishy({ children, style, squish = 0.9, glass = false, onPressIn, onPressOut, onLayout, disabled, ...rest }: Props) {
  const width = useRef(44);
  const sx = useSharedValue(1);
  const sy = useSharedValue(1);

  const animated = useAnimatedStyle(() => ({
    transform: [{ scaleX: sx.get() }, { scaleY: sy.get() }],
  }));

  function pressIn(e: GestureResponderEvent) {
    if (glass) {
      const grow = grows(width.current);
      sx.set(withSpring(grow, GLASS_PRESS));
      sy.set(withSpring(grow, GLASS_PRESS));
    } else {
      // squashed: a touch wider than tall, like pressing on a blob
      sx.set(withSpring(squish + (1 - squish) * 0.35, PRESS));
      sy.set(withSpring(squish, PRESS));
    }
    onPressIn?.(e);
  }

  function pressOut(e: GestureResponderEvent) {
    const spring = glass ? GLASS_RELEASE : RELEASE;
    sx.set(withSpring(1, spring));
    sy.set(withSpring(1, spring));
    onPressOut?.(e);
  }

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={pressIn}
      onPressOut={pressOut}
      onLayout={(e) => {
        width.current = e.nativeEvent.layout.width;
        onLayout?.(e);
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}
