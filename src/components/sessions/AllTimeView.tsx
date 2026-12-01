import { AppText } from '@/components/AppText';
import { SquircleImage } from '@/components/SquircleImage';
import { squircle } from '@/constants/theme';
import type { AllTimeSummary } from '@/types';
import { StyleSheet, View } from 'react-native';
import { INNER_RADIUS, StatsCard, muted } from './shared';

// "All": lifetime numbers in small tiles, plus your favorite spot
export function AllTimeView({ data }: { data: AllTimeSummary }) {
  const tiles = [
    { value: String(data.sessions), label: 'sessions' },
    { value: `${data.longestStreakDays} days`, label: 'longest streak' },
    { value: `${data.longestSessionHours}h`, label: 'longest session' },
    { value: `${data.averageSessionHours}h`, label: 'average session' },
  ];

  return (
    <StatsCard label={data.sinceLabel} total={`${data.totalHours}h`}>
      <View style={styles.grid}>
        {tiles.map((t) => (
          <View key={t.label} style={styles.tile}>
            <AppText weight="bold" size={20}>
              {t.value}
            </AppText>
            <AppText size={12} color={muted}>
              {t.label}
            </AppText>
          </View>
        ))}
      </View>

      {data.favoriteSpot && (
        <View style={[styles.tile, styles.favorite]}>
          <SquircleImage source={data.favoriteSpot.image} r={6} style={{ width: 44, height: 44 }} />
          <View style={{ flex: 1 }}>
            <AppText size={12} color={muted}>
              Favorite spot
            </AppText>
            <AppText weight="bold" size={15} numberOfLines={1}>
              {data.favoriteSpot.name}
            </AppText>
          </View>
          <AppText weight="bold" size={15}>
            {data.favoriteSpot.hours}h
          </AppText>
        </View>
      )}
    </StatsCard>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // tiles sit in the card's corners: concentric radius (22 − 14 = 8)
  tile: { flexGrow: 1, flexBasis: '45%', gap: 2, padding: 12, backgroundColor: 'rgba(24,60,48,0.04)', ...squircle(INNER_RADIUS) },
  favorite: { flexGrow: 0, flexBasis: 'auto', flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -6 },
});
