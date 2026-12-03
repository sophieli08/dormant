import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  squish?: number;
};

// The browser handles the press on the compositor. Compact icon buttons get a slightly
// deeper press than wide cards. Neither needs a JavaScript animation loop.
export function Squishy({ children, style, squish = 0.94, disabled, ...props }: Props) {
  const press = disabled ? undefined : squish < 0.92 ? 'compact' : 'wide';
  return (
    <Pressable {...props} disabled={disabled} style={style} {...{ dataSet: { press } }}>
      {children}
    </Pressable>
  );
}
