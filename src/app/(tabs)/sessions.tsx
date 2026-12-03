import { useRefreshOnReturn } from '@/lib/useRefreshOnReturn';
import { Appear } from '@/components/Appear';
import { ErrorMessage } from '@/components/ErrorMessage';
import { FeedSection, useFeedRefresh } from '@/components/feed/FeedSection';
import { Heading } from '@/components/Heading';
import { Screen } from '@/components/Screen';
import { ScreenColumns } from '@/components/ScreenColumns';
import { SegmentedControl } from '@/components/SegmentedControl';
import { AllTimeView } from '@/components/sessions/AllTimeView';
import { TopicHours } from '@/components/sessions/TopicHours';
import { MonthView } from '@/components/sessions/MonthView';
import { WeekView } from '@/components/sessions/WeekView';
import { size, useColors } from '@/constants/theme';
import { getAllTimeSummary, getHours, getMonthSummary } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { HoursRange } from '@/types';
import { useLocalSearchParams } from 'expo-router';
import { ActivityIndicator } from 'react-native';
import { useCallback, useState } from 'react';

const RANGES: { value: HoursRange; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'all', label: 'All' },
];

export default function Sessions() {
  const colors = useColors();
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
  const feed = useFeedRefresh();
  const { reload: reloadFeed } = feed;
  const refresh = usePullToRefresh([week, month, all, feed]);

  // Tabs stay loaded in the background, so refresh everything every time this tab is opened
  // (e.g. right after you end a session).
  const { reload: reloadWeek } = week;
  const { reload: reloadMonth } = month;
  const { reload: reloadAll } = all;
  useRefreshOnReturn(useCallback(() => {
    reloadWeek();
    reloadMonth();
    reloadAll();
    reloadFeed();
  }, [reloadWeek, reloadMonth, reloadAll, reloadFeed]));

  return (
    <Screen scroll tab desktopWidth="wide" style={{ paddingTop: 12 }} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <Heading mobileSize={size.logo}>Sessions</Heading>

      <ScreenColumns
        main={(
          <>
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
          </>
        )}
        aside={<FeedSection {...feed} own />}
      />
    </Screen>
  );
}
