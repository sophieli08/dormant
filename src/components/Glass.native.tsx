import { makeStyles, useColors } from '@/constants/theme';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

// The iOS app's version of Glass.tsx (the website imitates "liquid glass" with CSS backdrop-filter,
// which native views don't have). Same props and exports, so every screen uses it unchanged.
//   iOS 26 and later: Apple's own Liquid Glass (expo-glass-effect), the material the website imitates.
//   Older iOS, or Reduce Transparency: the website's see-through tint and bright inner edges, without the blur.
const liquid = isLiquidGlassAvailable();

export function Glass({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  const styles = useStyles();

  if (liquid) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme={colors.dark ? 'dark' : 'light'} style={[styles.base, style]}>
        {children}
      </GlassView>
    );
  }

  return (
    <View style={[styles.base, style]}>
      <View pointerEvents="none" style={styles.tint} />
      {children}
    </View>
  );
}

// Soft shadow under floating glass. Put it on a wrapper with the same borderRadius.
export const glassShadow: ViewStyle = {
  boxShadow: '0 8px 24px rgba(0,0,0,0.16), 0 2px 6px rgba(0,0,0,0.08)',
};

const useStyles = makeStyles((colors) => ({
  base: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
  // clipped to the shape by base's overflow: 'hidden' (the website's borderRadius: 'inherit')
  tint: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    backgroundColor: colors.glassFill,
    boxShadow: colors.dark
      ? 'inset 0 1px 0 rgba(255,255,255,0.18), inset 0 -1px 0 rgba(255,255,255,0.05), inset 0 0 12px rgba(255,255,255,0.06)'
      : 'inset 0 1px 0 rgba(255,255,255,0.85), inset 0 -1px 0 rgba(255,255,255,0.35), inset 0 0 12px rgba(255,255,255,0.35)',
  },
}));
