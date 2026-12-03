import { Glass, glassShadow, type GlassVariant } from '@/components/Glass';
import { Squishy } from '@/components/Squishy';
import { ReactNode } from 'react';
import { StyleProp, ViewStyle } from 'react-native';

type Props = {
  onPress: () => void;
  label: string; // what a screen reader says, e.g. "Back"
  size?: number; // the whole circle, glass ring included
  variant?: GlassVariant;
  children: ReactNode; // a profile photo inside the glass ring
  style?: StyleProp<ViewStyle>;
};

// A profile photo with the same glass treatment as the tab bar.
export function GlassButton({ onPress, label, size = 44, children, style, variant }: Props) {
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <Squishy
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      squish={0.86}
      style={[round, glassShadow, style]}
    >
      <Glass variant={variant} style={[round, { alignItems: 'center', justifyContent: 'center' }]}>
        {children}
      </Glass>
    </Squishy>
  );
}
