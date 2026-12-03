import { AppText } from '@/components/AppText';
import { hoursPlant, PottedG, useSproutColors } from '@/components/sprout/Sprout';
import { makeStyles, useColors } from '@/constants/theme';
import type { HoursSummary } from '@/types';
import { useState } from 'react';
import { LayoutChangeEvent, Pressable, View } from 'react-native';
import { ChangeBadge, StatsCard } from './shared';

const CHART_H = 150; // pots and plants
const POT_MAX = 38; // a pot's widest
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// "Week" as a windowsill: a pot per day, and a plant in it as tall as the hours you studied that day.
// The busiest day blooms; a day without studying has a seed; days still to come are dashed outlines.
// Today's pot is dark (or the day you tapped: tap a pot to see that day's hours, tap again for the week).
export function WeekView({ data }: { data: HoursSummary }) {
  const colors = useColors();
  const styles = useStyles();
  const c = useSproutColors();
  const today = (new Date().getDay() + 6) % 7; // 0 = Monday … 6 = Sunday
  const [picked, setPicked] = useState<number | null>(null); // the tapped day, or null = whole week
  const highlighted = picked ?? today;
  const [width, setWidth] = useState(0);
  const max = Math.max(...data.bars.map((b) => b.hours), 0);
  const top = data.bars.findIndex((b) => b.hours === max && max > 0);

  function tap(i: number) {
    setPicked(picked === i ? null : i);
  }

  const col = width / 7;
  const pot = Math.min(col * 0.74, POT_MAX);
  const potH = pot * 0.84; // rim + body (see PotG)
  const potY = CHART_H - potH - 2;
  const scale = (potY + 4) / 100; // the tallest plant reaches the top

  return (
    <StatsCard
      label={picked === null ? 'This week' : DAY_NAMES[picked]}
      total={`${picked === null ? data.totalHours : data.bars[picked].hours}h`}
      right={picked === null ? <ChangeBadge pct={data.changePct} compareLabel="vs last week" /> : undefined}
    >
      <View>
        <View style={{ height: CHART_H }} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 && (
            <svg width={width} height={CHART_H} viewBox={`0 0 ${width} ${CHART_H}`} aria-hidden style={{ position: 'absolute', overflow: 'visible' }}>
              {data.bars.map((b, i) => (
                <PottedG
                  key={b.label}
                  x={i * col + (col - pot) / 2}
                  y={potY}
                  w={pot}
                  scale={scale}
                  c={c}
                  dark={i === highlighted}
                  dashed={i > today}
                  spec={i > today ? null : hoursPlant(b.hours, max, i === top)}
                />
              ))}
            </svg>
          )}
          {/* the whole column is tappable, not just the plant, so short ones are easy to hit */}
          <View style={[FILL, { flexDirection: 'row' }]}>
            {data.bars.map((b, i) =>
              i > today ? (
                <View key={b.label} style={{ flex: 1 }} accessibilityLabel={`${DAY_NAMES[i]}: still to come`} />
              ) : (
                <Pressable
                  key={b.label}
                  onPress={() => tap(i)}
                  accessibilityRole="button"
                  accessibilityLabel={`${DAY_NAMES[i]}: ${b.hours} hours`}
                  accessibilityState={{ selected: picked === i }}
                  style={{ flex: 1 }}
                />
              ),
            )}
          </View>
        </View>
        {/* day names under the pots */}
        <View style={styles.row}>
          {data.bars.map((b, i) => (
            <AppText
              key={b.label}
              weight={i === highlighted ? 'bold' : 'regular'}
              size={12}
              color={i === highlighted ? colors.forest : i > today ? colors.ink(0.3) : colors.muted}
              style={{ flex: 1, textAlign: 'center' }}
            >
              {b.label.charAt(0)}
            </AppText>
          ))}
        </View>
      </View>
    </StatsCard>
  );
}

const FILL = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', marginTop: 8 },
}));
