import { colors, radius } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  value: string;   // "8", "16.5h"
  label: string;   // "day streak", "this week"
};

export function StatCard({ icon, iconColor = colors.forest, value, label }: Props) {
  return (
    <View style={styles.card}>
      <Ionicons name={icon} size={38} color={iconColor} />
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

const styles = StyleSheet.create({
  card: {
    flex: 1, // two cards in a row split the width evenly
    height: 103,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.white,
    borderRadius: radius.input,
    borderWidth: 0.5,
    borderColor: colors.border,
  },
});