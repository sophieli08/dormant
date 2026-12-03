import { heroNumber, makeStyles, squircle, useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { AppText } from './AppText';
import { Squishy } from './Squishy';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor?: string; // a hex color like '#C0392B'
  value: string;   // "8", "16.5h"
  label: string;   // "day streak", "this week"
  onPress?: () => void; // tap to open the screen with the details
};

// Home stat card: a big icon on the left, the number and its label stacked to the right.
//   🔥  8
//       day streak
export function StatCard({ icon, iconColor, value, label, onPress }: Props) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Squishy squish={0.94} onPress={onPress} disabled={!onPress} accessibilityRole="button" style={styles.card}>
      <Ionicons name={icon} size={40} color={iconColor ?? colors.forest} />
      <View style={{ flexShrink: 1 }}>
        <AppText weight="black" size={34} numberOfLines={1} adjustsFontSizeToFit style={[{ lineHeight: 40 }, heroNumber(34)]}>
          {value}
        </AppText>
        <AppText size={18} color={colors.sage} numberOfLines={1}>
          {label}
        </AppText>
      </View>
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    flex: 1, // two cards in a row split the width evenly
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 18,
    backgroundColor: colors.surface,
    ...squircle(20),
  },
}));
