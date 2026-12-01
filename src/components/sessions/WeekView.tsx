import { AppText } from '@/components/AppText';
import { colors, squircle } from '@/constants/theme';
import type { HoursSummary } from '@/types';
import { StyleSheet, View } from 'react-native';
import { ChangeBadge, StatsCard, muted } from './shared';

const CHART_H = 140;

// "Week": a calm bar per day, today in dark green
export function WeekView({ data }: { data: HoursSummary }) {
  const today = (new Date().getDay() + 6) % 7; // 0 = Monday … 6 = Sunday
  const max = Math.max(...data.bars.map((b) => b.hours), 1);

  return (
    <StatsCard label="This week" total={`${data.totalHours}h`} right={<ChangeBadge pct={data.changePct} compareLabel="vs last week" />}>
      <View>
        <View style={{ height: CHART_H }}>
          {/* bars */}
          <View style={styles.bars}>
            {data.bars.map((b, i) => (
              <View
                key={b.label}
                style={[styles.bar, { height: Math.max((b.hours / max) * CHART_H, 4) }, i === today && { backgroundColor: colors.forest }]}
              />
            ))}
          </View>
        </View>
        <View style={[styles.bars, { marginTop: 8 }]}>
          {data.bars.map((b, i) => (
            <AppText
              key={b.label}
              weight={i === today ? 'bold' : 'regular'}
              size={12}
              color={i === today ? colors.forest : muted}
              style={{ flex: 1, textAlign: 'center' }}
            >
              {b.label}
            </AppText>
          ))}
        </View>
      </View>
    </StatsCard>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', gap: 8, alignItems: 'flex-end', flex: 1 },
  bar: { flex: 1, backgroundColor: '#CFD8C6', ...squircle(8) },
});
