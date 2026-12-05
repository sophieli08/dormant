import { makeStyles, squircle, useColors } from '@/constants/theme';
import Ionicons from '@/components/Ionicons';
import { useWindowDimensions, View } from 'react-native';
import { AppText } from './AppText';
import { Squishy } from './Squishy';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor?: string; // a hex color like '#C0392B'
  value: string;   // "8", "2h 55m"
  label: string;   // "day streak", "this week"
  flex: number;
  onPress?: () => void; // tap to open the screen with the details
};

// A number with what it is, like the Fitness app's cards: a small icon and the label on top, the
// big number under it, all lined up on the left. The label is the app's one secondary text color;
// the icon has its own color only when it means something (the streak's flame).
export function StatCard({ icon, iconColor, value, label, flex, onPress }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const compact = width < 460;
  const valueSize = compact ? (value.length > 6 ? 26 : 30) : 34;

  return (
    <Squishy
      squish={0.96}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`${value} ${label}`}
      style={[styles.card, { flex }]}
    >
      <View style={styles.top}>
        <Ionicons name={icon} size={16} color={iconColor ?? colors.mutedStrong} aria-hidden />
        <AppText weight="semibold" size={14} color={colors.mutedStrong} numberOfLines={1} style={{ flexShrink: 1 }}>
          {label}
        </AppText>
      </View>
      <AppText weight="bold" size={valueSize} numberOfLines={1} style={{ lineHeight: valueSize + 4 }}>
        {value}
      </AppText>
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    minWidth: 0,
    gap: 6,
    padding: 16,
    backgroundColor: colors.surface,
    ...squircle(20),
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 6 },
}));
