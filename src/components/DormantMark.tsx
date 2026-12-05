import { AppText } from '@/components/AppText';
import { useColors } from '@/constants/theme';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

// The dormant logo: a little house (a dorm) with an arched window and a crescent moon in it,
// sitting on a sill. Drawn on a 100 × 100 grid, so it's sharp at any size.
// scripts/make_web_icons.py draws the same shape for the home screen and browser tab icons:
// change one, change the other.

// The house: a pentagon (peak at the top, walls straight down) with rounded corners.
const HOUSE = roundedPolygon(
  [
    [50, 2],
    [98, 38],
    [98, 98],
    [2, 98],
    [2, 38],
  ],
  [7, 8, 6, 6, 8],
);
// The window: an arch, round on top, flat at the bottom where it meets the sill.
const WINDOW = 'M30 84 V58 A20 20 0 0 1 70 58 V84 Z';

type Props = {
  size?: number;
  /** 'tile': the app icon, the house in light on a dark rounded square. */
  tile?: boolean;
};

export function DormantMark({ size = 28, tile = false }: Props) {
  const colors = useColors();
  // the house in the text color, the window green, the moon and the sill white
  const house = tile ? colors.cream : colors.forest;
  const moon = tile ? colors.forest : colors.dark ? colors.cream : '#FFFFFF'; // dark mode: the house is light, so they're dark
  const sill = moon;
  const window = colors.sage;

  const art = (
    <>
      <Path d={HOUSE} fill={house} />
      <Path d={WINDOW} fill={window} />
      {/* the crescent: a full moon with a window-colored circle over its top right */}
      <Circle cx={50} cy={62} r={10} fill={moon} />
      <Circle cx={55.5} cy={57} r={8.5} fill={window} />
      <Rect x={24} y={82} width={52} height={7} rx={3.5} fill={sill} />
    </>
  );

  if (!tile) {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="dormant">
        {art}
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="-30 -32 160 160" accessibilityLabel="dormant">
      <Rect x={-30} y={-32} width={160} height={160} rx={40} fill={colors.forest} />
      {art}
    </Svg>
  );
}

/** The house and "dormant" side by side: the logo in headers and on Log in. */
export function DormantLogo({ size = 26 }: { size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.3 }} accessibilityRole="header">
      <DormantMark size={size * 1.15} />
      <AppText weight="bold" size={size} style={{ letterSpacing: -size * 0.03 }}>
        dormant
      </AppText>
    </View>
  );
}

// A polygon's outline as an SVG path, with each corner rounded off by its own radius.
function roundedPolygon(points: [number, number][], radii: number[]) {
  const n = points.length;
  let d = '';
  points.forEach(([x, y], i) => {
    const [px, py] = points[(i + n - 1) % n];
    const [nx, ny] = points[(i + 1) % n];
    const r = radii[i];
    const toward = (ax: number, ay: number) => {
      const len = Math.hypot(ax - x, ay - y);
      return [x + ((ax - x) / len) * r, y + ((ay - y) / len) * r].map((v) => Math.round(v * 100) / 100);
    };
    const [sx, sy] = toward(px, py);
    const [ex, ey] = toward(nx, ny);
    d += `${i === 0 ? 'M' : 'L'}${sx} ${sy} Q${x} ${y} ${ex} ${ey} `;
  });
  return d + 'Z';
}
