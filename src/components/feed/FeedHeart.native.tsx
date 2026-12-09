// The iOS app's version of FeedHeart.tsx: the same heart and the same motion, run on the native
// animation driver instead of a CSS animation. Pops up past full size and settles, holds, then
// floats up, shrinks and fades (about 0.8 s in all).
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

export type HeartAt = { id: number; x: number; y: number; tilt: number };
const HEART = 104;
const MS = 820;

export function Heart({ at, onDone }: { at: HeartAt; onDone: () => void }) {
  const [t] = useState(() => new Animated.Value(0)); // 0 → 1 over the whole animation
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: MS, easing: Easing.bezier(0.2, 0.8, 0.3, 1), useNativeDriver: true })
      .start(() => done.current());
  }, [t]);

  // the website's keyframes (FeedHeart.tsx), as stops along t
  const scale = t.interpolate({ inputRange: [0, 0.14, 0.26, 0.34, 0.62, 1], outputRange: [0.2, 1.18, 0.94, 1, 1, 0.6] });
  const opacity = t.interpolate({ inputRange: [0, 0.14, 0.62, 1], outputRange: [0, 1, 1, 0] });
  const rise = t.interpolate({ inputRange: [0, 0.62, 1], outputRange: [0, 0, -140] });

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: at.x - HEART / 2,
        top: at.y - HEART / 2,
        width: HEART,
        height: HEART,
        opacity,
        transform: [{ translateY: rise }, { rotate: `${at.tilt}deg` }, { scale }],
      }}
    >
      <Svg viewBox="0 0 24 24" width={HEART} height={HEART}>
        <Defs>
          <LinearGradient id={`heart-${at.id}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor="#FF2E74" />
            <Stop offset="100%" stopColor="#FF3B30" />
          </LinearGradient>
        </Defs>
        <Path
          fill={`url(#heart-${at.id})`}
          d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
        />
      </Svg>
    </Animated.View>
  );
}
