import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { makeStyles, Palette, squircle, useColors } from '@/constants/theme';
import { getSessionsOnDay } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import type { MonthSummary } from '@/types';
import { formatHours } from '@/lib/format';
import { Fragment, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { SessionRow } from './SessionRow';
import { ChangeBadge, StatsCard } from './shared';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TILE_RADIUS = 8;
const RING_GAP = 3; // space between a tapped day and its ring

// How dark a day is: more hours = darker green
function shade(colors: Palette, hours: number) {
  if (hours === 0) return { bg: colors.heat0, text: colors.heat0Text };
  if (hours < 1.25) return { bg: colors.heat1, text: colors.heatTextSoft };
  if (hours < 2.5) return { bg: colors.heat2, text: colors.heatTextSoft };
  if (hours < 4) return { bg: colors.heat3, text: colors.heatTextStrong };
  return { bg: colors.heat4, text: colors.heatTextStrong };
}

// "Month": a calendar where each day's color shows how long you studied, then where the time went.
// Tap a day to see its hours and where you studied; tap it again to go back to the month.
// friend: on a friend's profile, their id and first name (the day's sessions are theirs)
export function MonthView({ data, friend }: { data: MonthSummary; friend?: { id: string; name: string } }) {
  const colors = useColors();
  const spotColors = [colors.forest, colors.sage, colors.spot3, colors.spot4]; // "where the time went" colors
  const styles = useStyles();
  const [picked, setPicked] = useState<number | null>(null); // day of the month (1–31), or null = whole month
  const pickedSpot = picked === null ? null : data.daySpots[picked - 1];

  function headerLabel(day: number) {
    const weekday = WEEKDAY_SHORT[(data.firstWeekday + day - 1) % 7];
    return `${weekday}, ${data.monthLabel.slice(0, 3)} ${day} · ${data.daySpots[day - 1] ?? 'No studying'}`;
  }
  // Lay the days out in weeks (Monday first), with empty slots before the 1st and after the last day
  const cells: (number | null)[] = [...Array(data.firstWeekday).fill(null), ...data.days.map((_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const spotTotal = data.bySpot.reduce((sum, s) => sum + s.hours, 0) || 1;

  return (
    <StatsCard
      label={picked === null ? data.monthLabel : headerLabel(picked)}
      total={formatHours(picked === null ? data.totalHours : data.days[picked - 1])}
      right={picked === null ? <ChangeBadge pct={data.changePct} compareLabel={data.compareLabel} /> : undefined}
    >
      {/* calendar */}
      <View style={{ gap: 6 }}>
        <View style={styles.week}>
          {WEEKDAYS.map((d, i) => (
            <AppText key={i} size="caption" color={colors.muted} style={styles.weekday}>
              {d}
            </AppText>
          ))}
        </View>
        {weeks.map((week, w) => (
          <View key={w} style={styles.week}>
            {week.map((day, i) => {
              if (day === null) return <View key={i} style={styles.empty} />;
              const { bg, text } = shade(colors, data.days[day - 1]);
              const isPicked = picked === day;
              return (
                <Pressable
                  key={i}
                  onPress={() => setPicked(isPicked ? null : day)}
                  accessibilityRole="button"
                  accessibilityLabel={`${headerLabel(day)}: ${formatHours(data.days[day - 1])}`}
                  accessibilityState={{ selected: isPicked }}
                  style={[styles.day, { backgroundColor: bg }]}
                >
                  {/* ring around the tapped day: its corners are the tile's + the gap, so the curves stay parallel */}
                  {isPicked && <View pointerEvents="none" style={styles.ring} />}
                  <AppText weight="semibold" size="caption" color={text}>
                    {day}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {/* where the hours went */}
      <View style={{ gap: 10 }}>
        <View style={styles.split}>
          {data.bySpot.map((s, i) => (
            <View
              key={s.name}
              style={{
                flex: s.hours / spotTotal,
                height: 10,
                borderRadius: 5,
                backgroundColor: spotColors[i % spotColors.length],
                opacity: picked === null || s.name === pickedSpot ? 1 : 0.25,
              }}
            />
          ))}
        </View>
        <View style={styles.legend}>
          {data.bySpot.map((s, i) => (
            <View key={s.name} style={[styles.legendItem, picked !== null && s.name !== pickedSpot && { opacity: 0.4 }]}>
              <View style={[styles.legendDot, { backgroundColor: spotColors[i % spotColors.length] }]} />
              <AppText weight={s.name === pickedSpot ? 'bold' : 'regular'} size="caption" style={{ flex: 1 }} numberOfLines={1}>
                {s.name}
              </AppText>
              <AppText weight="bold" size="caption">
                {formatHours(s.hours)}
              </AppText>
            </View>
          ))}
        </View>
      </View>

      {/* the tapped day's sessions */}
      {picked !== null && data.days[picked - 1] > 0 && <DaySessions day={`${data.month}-${String(picked).padStart(2, '0')}`} friend={friend} />}
    </StatsCard>
  );
}

// "Sessions" list for one day ("2026-11-05"); tap one to open it
function DaySessions({ day, friend }: { day: string; friend?: { id: string; name: string } }) {
  const colors = useColors();
  const styles = useStyles();
  const { data, error, reload } = useApi(() => getSessionsOnDay(day, friend?.id), [day, friend?.id]);
  return (
    <View>
      <View style={styles.divider} />
      {error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : !data ? (
        <ActivityIndicator color={colors.forest} style={{ marginVertical: 12 }} />
      ) : data.length === 0 ? (
        <AppText size="caption" color={colors.mutedStrong} style={{ marginTop: 10 }}>
          No sessions found for this day.
        </AppText>
      ) : (
        data.map((s, i) => (
          <Fragment key={s.id}>
            {i > 0 && <View style={styles.divider} />}
            <SessionRow session={s} compact friendName={friend?.name} />
          </Fragment>
        ))
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  week: { flexDirection: 'row', gap: 6 },
  weekday: { flex: 1, textAlign: 'center' },
  day: { flex: 1, height: 30, alignItems: 'center', justifyContent: 'center', ...squircle(TILE_RADIUS) },
  ring: {
    position: 'absolute',
    top: -RING_GAP,
    right: -RING_GAP,
    bottom: -RING_GAP,
    left: -RING_GAP,
    borderWidth: 2,
    borderColor: colors.primary,
    ...squircle(TILE_RADIUS + RING_GAP), // concentric, going outward: 8 + 3 = 11
  },
  empty: { flex: 1, height: 30 },
  split: { flexDirection: 'row', gap: 3 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6, columnGap: 16 },
  legendItem: { width: '46%', flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  divider: { height: 1, backgroundColor: colors.line },
}));
