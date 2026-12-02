import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { SquircleImage } from '@/components/SquircleImage';
import { SegmentedControl } from '@/components/SegmentedControl';
import { AllTimeView } from '@/components/sessions/AllTimeView';
import { MonthView } from '@/components/sessions/MonthView';
import { WeekView } from '@/components/sessions/WeekView';
import { makeStyles, size, useColors } from '@/constants/theme';
import { getAllTimeSummary, getHours, getMonthSummary, getRecentSessions } from '@/lib/api';
import { dayLabel, sessionHours } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { HoursRange, StudySession } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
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
  const [range, setRange] = useState<HoursRange>('week');
  // all three load at once, so switching Week / Month / All is instant
  const week = useApi(() => getHours('week'));
  const month = useApi(() => getMonthSummary());
  const all = useApi(() => getAllTimeSummary());
  const current = range === 'week' ? week : range === 'month' ? month : all;
  const { data: recent, error: recentError, reload: reloadRecent } = useApi(() => getRecentSessions());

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
    <Screen scroll tab style={{ paddingTop: 12 }}>
      <AppText weight="bold" size={size.logo}>
        Sessions
      </AppText>

      <SegmentedControl options={RANGES} value={range} onChange={setRange} />

      {/* The view for the chosen range */}
      <ErrorMessage error={current.error} onRetry={current.reload} />
      {range === 'week' && week.data && <WeekView data={week.data} />}
      {range === 'month' && month.data && <MonthView data={month.data} />}
      {range === 'all' && all.data && <AllTimeView data={all.data} />}
      {!current.data && !current.error && <ActivityIndicator color={colors.forest} style={{ height: 260 }} />}

      {/* Recent sessions */}
      <AppText weight="bold" size={24} style={{ marginTop: 8 }}>
        Recent Sessions
      </AppText>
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

function SessionRow({ session }: { session: StudySession }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      onPress={() => router.push(`/session-detail/${session.id}`)}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      <SquircleImage source={session.spot.image} style={styles.photo} />
      <View style={{ flex: 1, gap: 8 }}>
        <AppText weight="bold" numberOfLines={2}>
          {session.spot.name}
        </AppText>
        <AppText weight="medium" size={18}>
          {sessionHours(session)} h · {dayLabel(session.startedAt)}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={22} color={colors.forest} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  photo: { width: 100, height: 100 },
  divider: { height: 1, backgroundColor: colors.line },
}));