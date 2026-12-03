import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

// Ionicons, plus a few iOS symbols Ionicons doesn't have, drawn to match its outline style
// (512 grid, 32 stroke, round ends):
//   chair-outline       a chair, like iOS's "chair" (open seating on spot pages)
//   add-square-outline  a + in a rounded square, like Safari's "Add to Home Screen"
const CUSTOM = {
  'chair-outline': (
    <>
      <Rect x={144} y={56} width={224} height={136} rx={44} />
      <Path d="M192 192v56M320 192v56" />
      <Rect x={112} y={248} width={288} height={72} rx={28} />
      <Path d="M160 320v136M352 320v136" />
    </>
  ),
  'add-square-outline': (
    <>
      <Rect x={64} y={64} width={384} height={384} rx={96} />
      <Path d="M256 176v160M336 256H176" />
    </>
  ),
};

export type IconName = ComponentProps<typeof Ionicons>['name'] | keyof typeof CUSTOM;

export function Icon({ name, size, color }: { name: IconName; size: number; color: string }) {
  if (!(name in CUSTOM)) return <Ionicons name={name as ComponentProps<typeof Ionicons>['name']} size={size} color={color} aria-hidden />;
  return (
    <Svg width={size} height={size} viewBox="0 0 512 512" fill="none" stroke={color} strokeWidth={32} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {CUSTOM[name as keyof typeof CUSTOM]}
    </Svg>
  );
}
