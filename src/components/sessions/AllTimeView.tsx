import { AppText } from '@/components/AppText';
import { SquircleImage } from '@/components/SquircleImage';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import type { AllTimeSummary } from '@/types';
import { formatHours, spotHeading } from '@/lib/format';
import { View } from 'react-native';
import { INNER_RADIUS, StatsCard } from './shared';

// "All": lifetime numbers in small tiles, plus your favorite spot
export function AllTimeView({ data }: { data: AllTimeSummary }) {
  const colors = useColors();
  const styles = useStyles();
  const tiles = [
    { value: String(data.sessions), label: data.sessions === 1 ? 'session' : 'sessions' },
    { value: `${data.longestStreakDays} ${data.longestStreakDays === 1 ? 'day' : 'days'}`, label: 'longest streak' },
    { value: formatHours(data.longestSessionHours), label: 'longest session' },
    { value: formatHours(data.averageSessionHours), label: 'average session' },
  ];

  return (
    <StatsCard label={data.sinceLabel} total={formatHours(data.totalHours)}>
      <View style={styles.grid}>
        {tiles.map((t) => (
          <View key={t.label} style={styles.tile}>
            <AppText weight="bold" size={20}>
              {t.value}
            </AppText>
            <AppText size={12} color={colors.muted}>
              {t.label}
            </AppText>
          </View>
        ))}
      </View>

      {data.favoriteSpot && (
        <View style={[styles.tile, styles.favorite]}>
          <SquircleImage source={data.favoriteSpot.image} r={6} style={{ width: 44, height: 44 }} />
          <View style={{ flex: 1 }}>
            <AppText size={12} color={colors.muted}>
              Favorite spot
            </AppText>
            <AppText weight="bold" size={15} numberOfLines={1}>
              {spotHeading(data.favoriteSpot.name)}
            </AppText>
          </View>
          <AppText weight="bold" size={15}>
            {formatHours(data.favoriteSpot.hours)}
          </AppText>
        </View>
      )}
    </StatsCard>
  );
}

const useStyles = makeStyles((colors) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // tiles sit in the card’s corners: concentric radius
  tile: { flexGrow: 1, flexBasis: '45%', gap: 2, padding: 12, backgroundColor: colors.ink(0.04), ...squircle(INNER_RADIUS) },
  favorite: { flexGrow: 0, flexBasis: 'auto', flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -6 },
}));
