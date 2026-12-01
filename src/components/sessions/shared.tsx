import { AppText } from '@/components/AppText';
import { colors, concentric, squircle } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

export const CARD_RADIUS = 22;
export const CARD_PADDING = 14;
export const INNER_RADIUS = concentric(CARD_RADIUS, CARD_PADDING); // 22 − 14 = 8 (badges and tiles)
export const muted = 'rgba(24,60,48,0.6)';

// The white card each view sits in, with "This week / 16.5h" on the left and an optional badge on the right
export function StatsCard({ label, total, right, children }: { label: string; total: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View>
          <AppText size={13} color={muted}>
            {label}
          </AppText>
          <AppText weight="bold" size={34} style={{ letterSpacing: -0.5 }}>
            {total}
          </AppText>
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

// "↓ 13%" (orange) or "↑ 8%" (green), with "vs last week" under it
export function ChangeBadge({ pct, compareLabel }: { pct: number; compareLabel: string }) {
  const down = pct < 0;
  return (
    <View style={{ alignItems: 'flex-end', gap: 4 }}>
      <View style={[styles.badge, { backgroundColor: down ? 'rgba(232,98,44,0.12)' : colors.sageTint }]}>
        <Ionicons name={down ? 'arrow-down' : 'arrow-up'} size={12} color={down ? '#B9532A' : colors.forest} />
        <AppText weight="bold" size={13} color={down ? '#B9532A' : colors.forest}>
          {Math.abs(pct)}%
        </AppText>
      </View>
      <AppText size={11} color={muted}>
        {compareLabel}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 16, padding: CARD_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.white },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  // sits in the card's top-right corner: concentric with it
  badge: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 26, paddingHorizontal: 8, ...squircle(INNER_RADIUS) },
});
