import { AppText } from '@/components/AppText';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import type { HoursSummary } from '@/types';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { ChangeBadge, StatsCard } from './shared';

const CHART_H = 140;
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// "Week": a calm bar per day. Tap a bar to see that day's hours; tap it again to go back to the week.
export function WeekView({ data }: { data: HoursSummary }) {
  const colors = useColors();
  const styles = useStyles();
  const today = (new Date().getDay() + 6) % 7; // 0 = Monday … 6 = Sunday
  const max = Math.max(...data.bars.map((b) => b.hours), 1);
  const [picked, setPicked] = useState<number | null>(null); // the tapped day, or null = whole week
  const highlighted = picked ?? today; // the dark bar: the tapped day, otherwise today

  function tap(i: number) {
    setPicked(picked === i ? null : i);
  }

  return (
    <StatsCard
      label={picked === null ? 'This week' : DAY_NAMES[picked]}
      total={`${picked === null ? data.totalHours : data.bars[picked].hours}h`}
      right={picked === null ? <ChangeBadge pct={data.changePct} compareLabel="vs last week" /> : undefined}
    >
      <View>
        <View style={[styles.row, { height: CHART_H }]}>
          {data.bars.map((b, i) =>
            i > today ? (
              // a day that hasn't happened yet: an empty outline, nothing to tap
              <View key={b.label} style={styles.column} accessibilityLabel={`${DAY_NAMES[i]}: still to come`}>
                <View style={styles.future} />
              </View>
            ) : (
              // the whole column is tappable, not just the bar, so short bars are easy to hit
              <Pressable
                key={b.label}
                onPress={() => tap(i)}
                accessibilityRole="button"
                accessibilityLabel={`${DAY_NAMES[i]}: ${b.hours} hours`}
                accessibilityState={{ selected: picked === i }}
                style={styles.column}
              >
                <View
                  style={[styles.bar, { height: Math.max((b.hours / max) * CHART_H, 4) }, i === highlighted && { backgroundColor: colors.primary }]}
                />
              </Pressable>
            ),
          )}
        </View>
        <View style={[styles.row, { marginTop: 8 }]}>
          {data.bars.map((b, i) => (
            <AppText
              key={b.label}
              weight={i === highlighted ? 'bold' : 'regular'}
              size={12}
              color={i === highlighted ? colors.forest : i > today ? colors.ink(0.3) : colors.muted}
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

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', gap: 8 },
  column: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { backgroundColor: colors.barPale, ...squircle(8) },
  future: { height: 4, ...squircle(2), backgroundColor: colors.ink(0.08) },
}));
