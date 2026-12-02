import { Glass } from '@/components/Glass';
import { Squishy } from '@/components/Squishy';
import { useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ReactNode } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

// A soft shadow so the glass floats a little off the page (lighter than the tab bar's)
const FLOAT: ViewStyle = {
  shadowColor: '#000',
  shadowOpacity: 0.12,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 5,
};

type Props = {
  onPress: () => void;
  label: string; // what a screen reader says, e.g. "Back"
  icon?: keyof typeof Ionicons.glyphMap;
  size?: number; // the whole circle, glass ring included
  children?: ReactNode; // e.g. a profile photo, shown inside the glass ring instead of an icon
  style?: StyleProp<ViewStyle>;
};

// A round liquid-glass button: an icon (or a photo) sitting in a circle of glass.
// Squishes when pressed. Same glass as the tab bar (real Liquid Glass on iOS 26+).
export function GlassButton({ onPress, label, icon, size = 44, children, style }: Props) {
  const colors = useColors();
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <Squishy
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      squish={0.86}
      style={[round, FLOAT, style]}
    >
      <Glass style={[round, { alignItems: 'center', justifyContent: 'center' }]}>
        {children ?? (icon && <Ionicons name={icon} size={Math.round(size * 0.5)} color={colors.forest} />)}
      </Glass>
    </Squishy>
  );
}

// The ← on every pushed screen
export function BackButton({ onPress }: { onPress?: () => void }) {
  return (
    <View style={{ alignSelf: 'flex-start' }}>
      <GlassButton icon="arrow-back" label="Back" onPress={onPress ?? (() => router.back())} />
    </View>
  );
}
