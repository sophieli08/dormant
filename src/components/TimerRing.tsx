import { useColors } from '@/constants/theme';
import { ReactNode, useEffect, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

type Props = {
  size: number;      // outer width and height
  progress: number;  // 0 → 1 (anything above 1 shows a full ring)
  thickness?: number;
  color?: string;    // the filled part (default: sage green)
  children?: ReactNode; // shown in the middle
  windUp?: boolean;     // when it first shows: the fill sweeps once around, then settles where it is (a session just started)
};

const WIND_UP_MS = 1100;
const easeOut = (k: number) => 1 - (1 - k) ** 3;
const easeInOut = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);

// How much of the real progress to show while winding up: 0 → a full ring (first 45%), then back
// down to the real value. null = done, show the real value.
function useWindUp(on: boolean) {
  const [k, setK] = useState<number | null>(on ? 0 : null);
  useEffect(() => {
    if (!on) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(t) {
      const done = (t - start) / WIND_UP_MS;
      setK(done >= 1 ? null : done);
      if (done < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [on]);
  return k;
}

// A circular progress ring that fills clockwise from the top.
export function TimerRing({ size, progress, thickness = 14, color: colorProp, children, windUp = false }: Props) {
  const colors = useColors();
  const color = colorProp ?? colors.sage;
  const r = (size - thickness) / 2;
  const circumference = 2 * Math.PI * r;
  const real = Math.min(Math.max(progress, 0), 1);
  const k = useWindUp(windUp);
  const shown = k === null ? real : k < 0.45 ? easeOut(k / 0.45) : 1 - (1 - real) * easeInOut((k - 0.45) / 0.55);
  const filled = shown * circumference;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        {/* the empty track */}
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.line} strokeWidth={thickness} fill="none" />
        {/* the filled part: a dash as long as the progress, then a gap for the rest */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          fill="none"
        />
      </Svg>
      {children}
    </View>
  );
}
