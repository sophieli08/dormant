import { spacing, useColors, radius } from '@/constants/theme';
import { View } from 'react-native';

export function ProfilePlaceholder({ avatarSize }: { avatarSize: number }) {
  const colors = useColors();
  const bar = { backgroundColor: colors.field, borderRadius: radius.small };
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading profile" style={{ gap: spacing.section, marginTop: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <View style={[bar, { width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2 }]} />
        <View style={{ flex: 1, gap: 10 }}>
          <View style={[bar, { width: '68%', maxWidth: 210, height: 21 }]} />
          <View style={[bar, { width: '42%', maxWidth: 135, height: 12 }]} />
        </View>
      </View>
      <View style={[bar, { height: 48, borderRadius: 18 }]} />
    </View>
  );
}
