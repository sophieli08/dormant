import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

export function Appear({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={style} {...{ dataSet: { motion: 'appear' } }}>{children}</View>;
}
