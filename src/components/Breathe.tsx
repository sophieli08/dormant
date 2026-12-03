import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

export function Breathe({ children, off = false, style }: { children: ReactNode; off?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={style} {...{ dataSet: { motion: off ? undefined : 'live' } }}>
      {children}
    </View>
  );
}
