import { AppText } from '@/components/AppText';
import { BarChart } from '@/components/BarChart';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { SquircleImage } from '@/components/SquircleImage';
import { SegmentedControl } from '@/components/SegmentedControl';
import { colors, size } from '@/constants/theme';
import { getHours, getRecentSessions } from '@/lib/api';
import { dayLabel, sessionHours } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { HoursRange, StudySession } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Fragment, useCallback, useState } from 'react';

const RANGES: { value: HoursRange; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'all', label: 'All' },
];

export default function Sessions() {
  const [range, setRange] = useState<HoursRange>('week');
  const { data: hours, error: hoursError, reload: reloadHours } = useApi(() => getHours(range), [range]);
  const { data: recent, error: recentError, reload: reloadRecent } = useApi(() => getRecentSessions());

  // Tabs stay loaded in the background, so refresh the list every time this tab is opened
  // (e.g. right after you end a session).
  useFocusEffect(useCallback(() => reloadRecent(), [reloadRecent]));

  return (
    <Screen scroll tab style={{ paddingTop: 12 }}>
      <AppText weight="bold" size={size.logo}>
        Sessions
      </AppText>

      <SegmentedControl options={RANGES} value={range} onChange={setRange} />

      {/* Total + change */}
      <ErrorMessage error={hoursError} onRetry={reloadHours} />
      {!hours ? (
        !hoursError && <ActivityIndicator color={colors.forest} style={{ height: 260 }} />
      ) : (
        <>
          <View style={{ marginTop: 8 }}>
            <AppText weight="bold" size={size.h1}>
              {hours.totalHours} hours
            </AppText>
            {range !== 'all' && <Change pct={hours.changePct} range={range} />}
          </View>
          <BarChart bars={hours.bars} />
        </>
      )}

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

// "▼ -13% from last week" (orange) or "▲ +8% from last month" (green)
function Change({ pct, range }: { pct: number; range: HoursRange }) {
  const period = range === 'week' ? 'week' : 'month';
  if (pct === 0) {
    return <AppText color={colors.sage}>Same as last {period}</AppText>;
  }
  const down = pct < 0;
  const color = down ? colors.peach : colors.sage;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name={down ? 'caret-down' : 'caret-up'} size={16} color={color} />
      <AppText weight="bold" color={color}>
        {down ? '' : '+'}
        {pct}% from last {period}
      </AppText>
    </View>
  );
}

function SessionRow({ session }: { session: StudySession }) {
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

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  photo: { width: 100, height: 100 },
  divider: { height: 1, backgroundColor: colors.line },
});