import { AppText } from '@/components/AppText';
import { Appear } from '@/components/Appear';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { AllTimeView } from '@/components/sessions/AllTimeView';
import { SessionRow } from '@/components/sessions/SessionRow';
import { TopicHours } from '@/components/sessions/TopicHours';
import { MonthView } from '@/components/sessions/MonthView';
import { WeekView } from '@/components/sessions/WeekView';
import { makeStyles, size, useColors } from '@/constants/theme';
import { getAllTimeSummary, getHours, getMonthSummary, getRecentSessions } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { HoursRange } from '@/types';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Fragment, useCallback, useState } from 'react';

const RANGES: { value: HoursRange; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'all', label: 'All' },
];

export default function Sessions() {
  const colors = useColors();
  const styles = useStyles();
  // Home's stat cards open a range: the streak opens Month (the calendar), hours open Week.
  // `at` changes on every tap, so the same card opens its range again after you switched away.
  const params = useLocalSearchParams<{ range?: string; at?: string }>();
  const asked = RANGES.find((r) => r.value === params.range)?.value;
  const [range, setRange] = useState<HoursRange>(asked ?? 'week');
  const [openedAt, setOpenedAt] = useState(params.at);
  if (params.at !== openedAt) {
    setOpenedAt(params.at); // set during render (not in an effect), so there's no flash of the old range
    if (asked) setRange(asked);
  }
  // all three load at once, so switching Week / Month / All is instant
  const week = useApi(() => getHours('week'));
  const month = useApi(() => getMonthSummary());
  const all = useApi(() => getAllTimeSummary());
  const current = range === 'week' ? week : range === 'month' ? month : all;
  const recentApi = useApi(() => getRecentSessions());
  const { data: recent, error: recentError, reload: reloadRecent } = recentApi;
  const refresh = usePullToRefresh([week, month, all, recentApi]);

  // Tabs stay loaded in the background, so refresh everything every time this tab is opened
  // (e.g. right after you end a session).
  const { reload: reloadWeek } = week;
  const { reload: reloadMonth } = month;
  const { reload: reloadAll } = all;
  useFocusEffect(useCallback(() => {
    reloadWeek();
    reloadMonth();
    reloadAll();
    reloadRecent();
  }, [reloadWeek, reloadMonth, reloadAll, reloadRecent]));

  return (
    <Screen scroll tab style={{ paddingTop: 12 }} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <AppText weight="bold" size={size.logo}>
        Sessions
      </AppText>

      <SegmentedControl options={RANGES} value={range} onChange={setRange} />

      {/* The view for the chosen range */}
      <ErrorMessage error={current.error} onRetry={current.reload} />
      {/* the chosen view fades in (a new key each time you switch) */}
      {current.data && (
        <Appear key={range}>
          {range === 'week' && week.data && <WeekView data={week.data} />}
          {range === 'month' && month.data && <MonthView data={month.data} />}
          {range === 'all' && all.data && <AllTimeView data={all.data} />}
        </Appear>
      )}
      {!current.data && !current.error && <ActivityIndicator color={colors.forest} style={{ height: 260 }} />}

      {/* hours per topic for the same range */}
      <TopicHours range={range} />

      {/* Recent sessions */}
      <View style={styles.titleRow}>
        <AppText weight="bold" size={24}>
          Recent Sessions
        </AppText>
        {!!recent?.length && (
          <Pressable onPress={() => router.push('/session-history')} hitSlop={8} accessibilityRole="button">
            <AppText weight="semibold" size={15} color={colors.forest}>
              See all ›
            </AppText>
          </Pressable>
        )}
      </View>
      <ErrorMessage error={recentError} onRetry={reloadRecent} />
      {!recent && !recentError && <ActivityIndicator color={colors.forest} />}
      {recent?.length === 0 && <AppText color={colors.sage}>No sessions yet. Lock in!</AppText>}
      <View>
        {recent?.map((s, i) => (
          <Fragment key={s.id}>
            {i > 0 && <View style={styles.divider} />}
            <SessionRow session={s} />
          </Fragment>
        ))}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  divider: { height: 1, backgroundColor: colors.line },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 8 },
}));