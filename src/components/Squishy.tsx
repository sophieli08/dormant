import { ReactNode, useEffect, useRef } from 'react';
import { GestureResponderEvent, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

const AnimatedPressable = Reanimated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  squish?: number;   // how far it squashes when pressed: 0.9 = to 90% (big buttons use less)
  glass?: boolean;   // a liquid glass button: swells and stretches like iOS's instead of squashing
};

// Squash fast when pressed; when let go, spring back a touch past full size and settle.
// (A softer bounce than before: a big wobble on every tap looked shaky next to sheets sliding in.)
const PRESS = { damping: 20, stiffness: 500, mass: 0.6 };
const RELEASE = { damping: 12, stiffness: 280, mass: 0.7 }; // lower damping = bouncier

// Liquid glass (iOS 26): under your finger the glass swells and lights up where you touch, leans
// and stretches toward wherever you drag like jelly, and wobbles back into shape when you let go.
// Small round buttons swell about 10%; wide ones (the session bar, outline buttons) by a few points.
const grows = (width: number) => 1 + Math.min(0.1, 8 / width);
const stretches = (width: number) => STRETCH * Math.min(1, 60 / width);
const GLASS_PRESS = { damping: 13, stiffness: 420, mass: 0.6 };
const GLASS_RELEASE = { damping: 8, stiffness: 260, mass: 0.7 }; // the jelly wobble
const GLASS_FOLLOW = { damping: 22, stiffness: 600, mass: 0.5 }; // tracks the finger, a hair behind
const LEAN = 12; // how far (pt) it can lean toward your finger
const STRETCH = 0.12; // how much longer it gets along that direction at full lean

// Pulled further and further, it gives less and less (like a rubber band): approaches `max`
function rubber(distance: number, max: number) {
  return Math.sign(distance) * max * (1 - 1 / (Math.abs(distance) / (max * 4) + 1));
}

// A Pressable that feels like soft jelly: it squashes a little wider than tall when you press,
// then bounces back when you let go. Wrap any button in it. `glass` gives the liquid glass feel.
export function Squishy({ children, style, squish = 0.9, glass = false, onPressIn, onPressOut, onLayout, disabled, ...rest }: Props) {
  const width = useRef(44);
  const sx = useSharedValue(1);
  const sy = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const glow = useRef<HTMLDivElement>(null);
  const stopFollowing = useRef<() => void>(undefined);
  useEffect(() => () => stopFollowing.current?.(), []);

  const animated = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scaleX: sx.get() }, { scaleY: sy.get() }],
  }));

  function pressIn(e: GestureResponderEvent) {
    if (glass) {
      const grow = grows(width.current);
      const stretch = stretches(width.current);
      sx.set(withSpring(grow, GLASS_PRESS));
      sy.set(withSpring(grow, GLASS_PRESS));
      const { locationX, locationY, pageX, pageY } = e.nativeEvent;
      if (glow.current) {
        glow.current.style.background = `radial-gradient(circle at ${locationX}px ${locationY}px, rgba(255,255,255,0.5), rgba(255,255,255,0.12) 45%, transparent 75%)`;
        glow.current.style.opacity = '1';
      }
      // follow the finger while it's down: lean toward it and stretch that way
      stopFollowing.current?.();
      const move = (ev: PointerEvent) => {
        const dx = rubber(ev.pageX - pageX, LEAN);
        const dy = rubber(ev.pageY - pageY, LEAN);
        tx.set(withSpring(dx, GLASS_FOLLOW));
        ty.set(withSpring(dy, GLASS_FOLLOW));
        const along = (d: number) => (Math.abs(d) / LEAN) * stretch;
        sx.set(withSpring(grow * (1 + along(dx) - along(dy) * 0.5), GLASS_FOLLOW));
        sy.set(withSpring(grow * (1 + along(dy) - along(dx) * 0.5), GLASS_FOLLOW));
      };
      const end = () => stopFollowing.current?.();
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
      stopFollowing.current = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        stopFollowing.current = undefined;
      };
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
    tx.set(withSpring(0, spring));
    ty.set(withSpring(0, spring));
    if (glow.current) glow.current.style.opacity = '0';
    stopFollowing.current?.();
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
      {glass && (
        // the light where your finger is (above the glass, below nothing: it doesn't catch taps)
        <div
          ref={glow}
          aria-hidden
          style={{ position: 'absolute', inset: 0, borderRadius: 'inherit', pointerEvents: 'none', opacity: 0, transition: 'opacity 220ms ease-out' }}
        />
      )}
    </AnimatedPressable>
  );
}
