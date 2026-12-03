import { AppText } from '@/components/AppText';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import type { HoursSummary } from '@/types';
import { formatHours } from '@/lib/format';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { ChangeBadge, StatsCard } from './shared';

const CHART_H = 140;
const AXIS_W = 30; // room for "12h" on the left
const LABEL_H = 16; // height of one axis label, to center it on its line

// The axis goes from 0 to the busiest day, rounded up to a whole hour (3.6h → 0–4h).
// Labels every hour, or every 2+ hours on busy weeks so they don't crowd.
function axis(maxHours: number) {
  const step = maxHours <= 6 ? 1 : maxHours <= 12 ? 2 : Math.ceil(maxHours / 5);
  const top = Math.max(step, Math.ceil(maxHours / step) * step);
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  return { top, ticks };
}
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// "Week": a calm bar per day. Tap a bar to see that day's hours; tap it again to go back to the week.
export function WeekView({ data }: { data: HoursSummary }) {
  const colors = useColors();
  const styles = useStyles();
  const today = (new Date().getDay() + 6) % 7; // 0 = Monday … 6 = Sunday
  const { top, ticks } = axis(Math.max(...data.bars.map((b) => b.hours), 0));
  const [picked, setPicked] = useState<number | null>(null); // the tapped day, or null = whole week
  const highlighted = picked ?? today; // the dark bar: the tapped day, otherwise today

  function tap(i: number) {
    setPicked(picked === i ? null : i);
  }

  return (
    <StatsCard
      label={picked === null ? 'This week' : DAY_NAMES[picked]}
      total={formatHours(picked === null ? data.totalHours : data.bars[picked].hours)}
      right={picked === null ? <ChangeBadge pct={data.changePct} compareLabel="vs last week" /> : undefined}
    >
      <View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {/* y-axis: 0h at the bottom, the busiest day's hours at the top */}
          <View style={styles.axis} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {ticks.map((t) => (
              <AppText
                key={t}
                weight="semibold"
                size="caption"
                color={colors.mutedStrong}
                style={[styles.tick, { bottom: (t / top) * CHART_H - LABEL_H / 2 }]}
              >
                {t}h
              </AppText>
            ))}
          </View>
          <View style={styles.axisLine} />
          <View style={[styles.row, { height: CHART_H, flex: 1 }]}>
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
                  accessibilityLabel={`${DAY_NAMES[i]}: ${formatHours(b.hours)}`}
                  accessibilityState={{ selected: picked === i }}
                  style={styles.column}
                >
                  <View
                    style={[styles.bar, { height: Math.max((b.hours / top) * CHART_H, 4) }, i === highlighted && { backgroundColor: colors.primary }]}
                  />
                </Pressable>
              ),
            )}
          </View>
        </View>
        {/* day names, lined up under the bars (past the axis) */}
        <View style={[styles.row, { marginTop: 8, marginLeft: AXIS_W + 1 + 16 }]}>
          {data.bars.map((b, i) => (
            <AppText
              key={b.label}
              weight={i === highlighted ? 'bold' : 'regular'}
              size="caption"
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
  axis: { width: AXIS_W, height: CHART_H },
  tick: { position: 'absolute', right: 0, height: LABEL_H, lineHeight: LABEL_H, textAlign: 'right' },
  axisLine: { width: 1, height: CHART_H, backgroundColor: colors.ink(0.15) },
  column: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  // rounded on top; nearly square at the bottom, where the bar stands on the baseline
  // (a hint of rounding there so it doesn't look sharp-cornered)
  bar: { backgroundColor: colors.barPale, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  future: { height: 4, ...squircle(2), backgroundColor: colors.ink(0.08) },
}));
