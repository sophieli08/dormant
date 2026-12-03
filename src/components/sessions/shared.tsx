import { AppText } from '@/components/AppText';
import { concentric, heroNumber, makeStyles, squircle, useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ReactNode } from 'react';
import { View } from 'react-native';

export const CARD_RADIUS = 22;
export const CARD_PADDING = 14;
export const INNER_RADIUS = concentric(CARD_RADIUS, CARD_PADDING); // 22 − 14 = 8 (badges and tiles)

// The white card each view sits in, with "This week / 16.5h" on the left and an optional badge on the right
export function StatsCard({ label, total, right, children }: { label: string; total: string; right?: ReactNode; children: ReactNode }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View>
          <AppText size="caption" color={colors.muted}>
            {label}
          </AppText>
          <AppText weight="black" size="heading" style={heroNumber(34)}>
            {total}
          </AppText>
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

// "↓ 13%" (orange), "↑ 8%" (green) or "No change", with "vs last week" under it.
// Shows nothing when there's no earlier period to compare with (pct = null).
export function ChangeBadge({ pct, compareLabel }: { pct: number | null; compareLabel: string }) {
  const colors = useColors();
  const styles = useStyles();
  if (pct === null) return null;
  const down = pct < 0;
  const same = pct === 0;
  const bg = same ? colors.ink(0.06) : down ? colors.downBg : colors.upBg;
  const fg = same ? colors.mutedStrong : down ? colors.downText : colors.upText;
  return (
    <View style={{ alignItems: 'flex-end', gap: 4 }}>
      <View style={[styles.badge, { backgroundColor: bg }]}>
        {!same && <Ionicons name={down ? 'arrow-down' : 'arrow-up'} size={12} color={fg} />}
        <AppText weight="bold" size="caption" color={fg}>
          {same ? 'No change' : `${Math.abs(pct)}%`}
        </AppText>
      </View>
      <AppText size="caption" color={colors.muted}>
        {compareLabel}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 16, padding: CARD_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.surface },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  // sits in the card's top-right corner: concentric with it
  badge: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 26, paddingHorizontal: 8, ...squircle(INNER_RADIUS) },
}));
