import { heroNumber, makeStyles, squircle, useColors, type TypeSize } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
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

export function StatCard({ icon, iconColor, value, label, flex, onPress }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const narrow = width < 360;
  const compact = width < 460;
  // heading-size numbers; a step down (title) on very narrow phones or for long values like "12h 30m"
  const valueSize: TypeSize = narrow || value.length > 7 ? 'title' : 'heading';

  return (
    <Squishy
      squish={0.94}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`${value} ${label}`}
      style={[styles.card, { flex }, compact && styles.compact, narrow && styles.narrow]}
    >
      <Ionicons name={icon} size={narrow ? 23 : compact ? 28 : 40} color={iconColor ?? colors.forest} aria-hidden />
      <View style={styles.text}>
        <AppText weight="black" size={valueSize} numberOfLines={1} style={[styles.value, heroNumber(valueSize)]}>
          {value}
        </AppText>
        <AppText size={narrow ? 'caption' : 'body'} color={colors.sage} numberOfLines={1}>
          {label}
        </AppText>
      </View>
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 18,
    backgroundColor: colors.surface,
    ...squircle(20),
  },
  compact: { gap: 8, paddingHorizontal: 11, paddingVertical: 14 },
  narrow: { gap: 7, paddingHorizontal: 9 },
  text: { minWidth: 0, flex: 1 },
  value: { lineHeight: 36 },
}));
