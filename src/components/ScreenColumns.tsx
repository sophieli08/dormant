import { desktopLayout, spacing, useDesktopLayout } from '@/constants/theme';
import type { ReactNode } from 'react';
import { View } from 'react-native';

export function ScreenColumns({ main, aside }: { main: ReactNode; aside: ReactNode }) {
  const desktop = useDesktopLayout();
  const gap = desktop ? desktopLayout.gap : spacing.section;
  return (
    <View style={{ flexDirection: desktop ? 'row' : 'column', gap }}>
      <View style={[{ gap, minWidth: 0 }, desktop && { flex: 6 }]}>{main}</View>
      <View style={[{ gap, minWidth: 0 }, desktop && { flex: 5 }]}>{aside}</View>
    </View>
  );
}
