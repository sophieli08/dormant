import { concentric, makeStyles, squircle, useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { AppText } from './AppText';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor?: string; // a hex color like '#E8622C'
  value: string;   // "8", "16.5h"
  label: string;   // "day streak", "this week"
};

// '#E8622C' + 0.12 → 'rgba(232,98,44,0.12)' (a soft tint of the icon's color)
function tint(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export function StatCard({ icon, iconColor: iconColorProp, value, label }: Props) {
  const colors = useColors();
  const iconColor = iconColorProp ?? colors.forest;
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <View style={[styles.iconBox, { backgroundColor: tint(iconColor, 0.14) }]}>
        <Ionicons name={icon} size={22} color={iconColor} />
      </View>
      <View>
        <AppText weight="bold" size={30}>
          {value}
        </AppText>
        <AppText size={16} color={colors.sage}>
          {label}
        </AppText>
      </View>
    </View>
  );
}

const CARD_RADIUS = 20;
const CARD_PADDING = 14;

const useStyles = makeStyles((colors) => ({
  card: {
    flex: 1, // two cards in a row split the width evenly
    gap: 14,
    padding: CARD_PADDING,
    backgroundColor: colors.surface,
    ...squircle(CARD_RADIUS),
  },
  iconBox: {
    width: 40,
    height: 40,
    ...squircle(concentric(CARD_RADIUS, CARD_PADDING)), // 20 − 14 = 6
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
