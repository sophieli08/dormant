import { AppText } from '@/components/AppText';
import { colors, squircle } from '@/constants/theme';
import type { MonthSummary } from '@/types';
import { StyleSheet, View } from 'react-native';
import { ChangeBadge, StatsCard, muted } from './shared';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const SPOT_COLORS = [colors.forest, colors.sage, '#A9B99A', '#D6C9A8'];

// How dark a day is: more hours = darker green
function shade(hours: number) {
  if (hours === 0) return { bg: 'rgba(24,60,48,0.05)', text: 'rgba(24,60,48,0.4)' };
  if (hours < 1.25) return { bg: '#E3E8DC', text: colors.forest };
  if (hours < 2.5) return { bg: '#C5D0B9', text: colors.forest };
  if (hours < 4) return { bg: colors.sage, text: colors.white };
  return { bg: colors.forest, text: colors.white };
}

// "Month": a calendar where each day's color shows how long you studied, then where the time went
export function MonthView({ data }: { data: MonthSummary }) {
  // Lay the days out in weeks (Monday first), with empty slots before the 1st and after the last day
  const cells: (number | null)[] = [...Array(data.firstWeekday).fill(null), ...data.days.map((_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const spotTotal = data.bySpot.reduce((sum, s) => sum + s.hours, 0) || 1;

  return (
    <StatsCard
      label={data.monthLabel}
      total={`${data.totalHours}h`}
      right={<ChangeBadge pct={data.changePct} compareLabel={data.compareLabel} />}
    >
      {/* calendar */}
      <View style={{ gap: 6 }}>
        <View style={styles.week}>
          {WEEKDAYS.map((d, i) => (
            <AppText key={i} size={11} color={muted} style={styles.weekday}>
              {d}
            </AppText>
          ))}
        </View>
        {weeks.map((week, w) => (
          <View key={w} style={styles.week}>
            {week.map((day, i) => {
              if (day === null) return <View key={i} style={styles.empty} />;
              const { bg, text } = shade(data.days[day - 1]);
              return (
                <View key={i} style={[styles.day, { backgroundColor: bg }]}>
                  <AppText weight="semibold" size={12} color={text}>
                    {day}
                  </AppText>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      {/* where the hours went */}
      <View style={{ gap: 10 }}>
        <View style={styles.split}>
          {data.bySpot.map((s, i) => (
            <View key={s.name} style={{ flex: s.hours / spotTotal, height: 10, borderRadius: 5, backgroundColor: SPOT_COLORS[i % SPOT_COLORS.length] }} />
          ))}
        </View>
        <View style={styles.legend}>
          {data.bySpot.map((s, i) => (
            <View key={s.name} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: SPOT_COLORS[i % SPOT_COLORS.length] }]} />
              <AppText size={13} style={{ flex: 1 }} numberOfLines={1}>
                {s.name}
              </AppText>
              <AppText weight="bold" size={13}>
                {s.hours}h
              </AppText>
            </View>
          ))}
        </View>
      </View>
    </StatsCard>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', gap: 6 },
  weekday: { flex: 1, textAlign: 'center' },
  day: { flex: 1, height: 30, alignItems: 'center', justifyContent: 'center', ...squircle(8) },
  empty: { flex: 1, height: 30 },
  split: { flexDirection: 'row', gap: 3 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6, columnGap: 16 },
  legendItem: { width: '46%', flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
});
