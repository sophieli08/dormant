import { useId } from 'react';
import Svg, { Circle, ClipPath, Defs, G, Path, Polygon, Rect } from 'react-native-svg';

// Penn's official colors
const PENN_RED = '#990000';
const PENN_BLUE = '#011F5B';

// The simplified Penn shield, drawn (not a photo), so it's sharp at any size and has no
// background box: navy outline, red band on top, white field, navy chevron with three white circles.
// Drawn on a 60 × 67 grid; `size` is the height.
export function PennShield({ size = 26 }: { size?: number }) {
  const clip = useId().replace(/:/g, ''); // a unique name for the clipping shape
  const outline = 'M2 2 H58 V33 Q58 52 30 65 Q2 52 2 33 Z'; // straight sides, curving to a point

  return (
    <Svg width={(size * 60) / 67} height={size} viewBox="0 0 60 67" accessibilityLabel="University of Pennsylvania shield">
      <Defs>
        <ClipPath id={clip}>
          <Path d={outline} />
        </ClipPath>
      </Defs>

      {/* everything inside stays within the shield's outline */}
      <G clipPath={`url(#${clip})`}>
        <Rect x={0} y={0} width={60} height={67} fill="#FFFFFF" />
        <Rect x={0} y={0} width={60} height={20} fill={PENN_RED} />
        {/* the chevron: an upside-down V from the middle down to both sides */}
        <Polygon points="30,23 62,55 62,71 30,39 -2,71 -2,55" fill={PENN_BLUE} />
        <Circle cx={30} cy={31} r={4.2} fill="#FFFFFF" />
        <Circle cx={17} cy={45} r={4.2} fill="#FFFFFF" />
        <Circle cx={43} cy={45} r={4.2} fill="#FFFFFF" />
      </G>

      <Path d={outline} fill="none" stroke={PENN_BLUE} strokeWidth={3} strokeLinejoin="round" />
    </Svg>
  );
}
