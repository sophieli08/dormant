import { useColors } from '@/constants/theme';
import { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

type Props = {
  size: number;      // outer width and height
  progress: number;  // 0 → 1 (anything above 1 shows a full ring)
  thickness?: number;
  color?: string;    // the filled part (default: sage green)
  children?: ReactNode; // shown in the middle
};

// A circular progress ring that fills clockwise from the top.
export function TimerRing({ size, progress, thickness = 14, color: colorProp, children }: Props) {
  const colors = useColors();
  const color = colorProp ?? colors.sage;
  const r = (size - thickness) / 2;
  const circumference = 2 * Math.PI * r;
  const filled = Math.min(Math.max(progress, 0), 1) * circumference;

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
