import { heroNumber, makeStyles, squircle, useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { AppText } from './AppText';
import { Squishy } from './Squishy';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor?: string; // a hex color like '#C0392B'
  value: string;   // "8", "2h 55m"
  label: string;   // "day streak", "this week"
  onPress?: () => void; // tap to open the screen with the details
};

export function StatCard({ icon, iconColor, value, label, onPress }: Props) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Squishy squish={0.94} onPress={onPress} disabled={!onPress} accessibilityRole="button" style={styles.card}>
      <View style={styles.heading}>
        <Ionicons name={icon} size={18} color={iconColor ?? colors.forest} aria-hidden />
        <AppText size={16} weight="semibold" color={colors.mutedStrong} style={styles.label}>
          {label}
        </AppText>
      </View>
      <AppText weight="black" size={32} style={styles.value}>
        {value}
      </AppText>
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    flex: 1, // two cards in a row split the width evenly
    minWidth: 0,
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 14,
    backgroundColor: colors.surface,
    ...squircle(20),
  },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { flexShrink: 1 },
  value: { lineHeight: 36, ...heroNumber(32) },
}));
