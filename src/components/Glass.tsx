import { useColors } from '@/constants/theme';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import './glass.css';

export type GlassVariant = 'surface' | 'portrait' | 'media' | 'thumb';

type Props = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: GlassVariant;
};

export function Glass({ children, style, variant = 'surface' }: Props) {
  const { dark } = useColors();
  const portrait = variant === 'portrait';
  const material = <div aria-hidden="true" className="glass-material" />;

  return (
    <View {...{ dataSet: { glass: variant, tone: dark ? 'dark' : 'light' } }} style={[styles.frame, !portrait && styles.inset, style]}>
      {!portrait && material}
      {children}
      {portrait && material}
    </View>
  );
}

export const glassShadow: ViewStyle = {
  boxShadow: '0 3px 10px rgba(12,30,23,0.14), 0 1px 2px rgba(12,30,23,0.12)',
};

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  // Retain the measured one-pixel inset used by both draggable selectors.
  inset: { borderWidth: 1, borderColor: 'transparent' },
});
