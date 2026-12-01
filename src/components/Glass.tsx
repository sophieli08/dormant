import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { ReactNode } from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

// The app's "liquid glass" material, used by the tab bar and the Week/Month/All switch.
// iOS 26+: Apple's real Liquid Glass. Older iPhones: blur + frosted white. Android/web: frosted white.
// `style` sets the shape (padding, borderRadius, flexDirection...).
export function Glass({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  if (isLiquidGlassAvailable()) {
    return (
      <GlassView glassEffectStyle="regular" style={[styles.base, style]}>
        {children}
      </GlassView>
    );
  }
  return (
    <View style={[styles.base, style]}>
      {Platform.OS === 'ios' ? <BlurView intensity={60} tint="systemChromeMaterialLight" style={StyleSheet.absoluteFill} /> : null}
      <View style={[StyleSheet.absoluteFill, styles.frost]} />
      <View style={styles.highlight} />
      {children}
    </View>
  );
}

// Soft shadow under floating glass. Put it on a wrapper with the same borderRadius.
export const glassShadow: ViewStyle = {
  shadowColor: '#000',
  shadowOpacity: 0.18,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 8 },
  elevation: 12,
};

// The sliding highlight inside glass controls
export const GLASS_HIGHLIGHT = 'rgba(24,60,48,0.12)';

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)', // the light edge of the glass
  },
  // a see-through white layer: on iPhone it sits on the blur; elsewhere it IS the glass
  frost: { backgroundColor: Platform.OS === 'ios' ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.85)' },
  // thin bright line along the top edge, like light catching glass
  highlight: { position: 'absolute', top: 0, left: 20, right: 20, height: 1, backgroundColor: 'rgba(255,255,255,0.7)' },
});
