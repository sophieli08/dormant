import { makeStyles, useColors } from '@/constants/theme';
import { CSSProperties, ReactNode } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

// Frosted surfaces share a tint and a single backdrop blur, including during scrolling.
export function Glass({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  const styles = useStyles();

  const blur = 'blur(10px) saturate(125%)';
  const glass: CSSProperties = {
    position: 'absolute',
    inset: 0,
    borderRadius: 'inherit',
    pointerEvents: 'none',
    backdropFilter: blur,
    WebkitBackdropFilter: blur,
    backgroundColor: colors.dark ? 'rgba(32,46,40,0.72)' : 'rgba(255,255,255,0.64)',
    boxShadow: colors.dark
      ? 'inset 0 1px 0 rgba(255,255,255,0.18), inset 0 -1px 0 rgba(255,255,255,0.05), inset 0 0 12px rgba(255,255,255,0.06)'
      : 'inset 0 1px 0 rgba(255,255,255,0.85), inset 0 -1px 0 rgba(255,255,255,0.35), inset 0 0 12px rgba(255,255,255,0.35)',
  };

  return (
    <View style={[styles.base, style]}>
      <div style={glass} />
      {children}
    </View>
  );
}

// Soft shadow under floating glass. Put it on a wrapper with the same borderRadius.
export const glassShadow: ViewStyle = {
  boxShadow: '0 4px 16px rgba(12,30,23,0.12), 0 1px 3px rgba(12,30,23,0.08)',
};

const useStyles = makeStyles((colors) => ({
  base: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.glassBorder,
  },
}));
