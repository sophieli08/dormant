import { Glass } from '@/components/Glass';
import { Squishy } from '@/components/Squishy';
import { ReactNode } from 'react';
import { StyleProp, ViewStyle } from 'react-native';

// A soft shadow so the glass floats a little off the page (lighter than the tab bar's)
// boxShadow, not shadowColor/shadowOpacity: iOS has to work those out again from the pixels on
// every frame for a see-through view like this one.
const FLOAT: ViewStyle = {
  boxShadow: '0 4px 10px rgba(0,0,0,0.12)',
};

type Props = {
  onPress: () => void;
  label: string; // what a screen reader says, e.g. "Back"
  size?: number; // the whole circle, glass ring included
  children: ReactNode; // a profile photo inside the glass ring
  badge?: ReactNode; // a count on the corner: outside the glass, but it moves with the button
  style?: StyleProp<ViewStyle>;
};

// A profile photo with the same glass treatment as the tab bar.
export function GlassButton({ onPress, label, size = 44, children, badge, style }: Props) {
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <Squishy
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      glass
      style={[round, FLOAT, style]}
    >
      <Glass style={[round, { alignItems: 'center', justifyContent: 'center' }]}>
        {children}
      </Glass>
      {badge}
    </Squishy>
  );
}
