import { slide } from '@/lib/slide';
import { DevBadge } from '@/components/DevBadge';
import { ProfilePlaceholder } from '@/components/ProfilePlaceholder';
import { AppText } from '@/components/AppText';
import { Heading } from '@/components/Heading';
import { Appear } from '@/components/Appear';
import { Avatar } from '@/components/Avatar';
import { Crowned, isLeader } from '@/components/Crown';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/Button';
import { BackButton } from '@/components/IconButton';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { AllTimeView } from '@/components/sessions/AllTimeView';
import { MonthView } from '@/components/sessions/MonthView';
import { SessionRow } from '@/components/sessions/SessionRow';
import { TopicHours } from '@/components/sessions/TopicHours';
import { WeekView } from '@/components/sessions/WeekView';
import { MutualFriends } from '@/components/MutualFriends';
import { ChatBubble } from '@/components/messages/MessagesButton';
import { makeStyles, useColors } from '@/constants/theme';
import { getAllTimeSummary, getFriendsStudying, getHours, getLeaderboard, getMonthSummary, getMutualFriends, getPerson, getRecentSessions } from '@/lib/api';
import { formatMinutes } from '@/lib/format';
import { useLiveSessions } from '@/lib/live';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { HoursRange } from '@/types';
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

const RANGES: { value: HoursRange; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'all', label: 'All' },
];

// A friend's profile: their photo and name at the top, then their own version of your Sessions tab
// (Week / Month / All, hours by topic, recent sessions and what they worked on).
// Opened by tapping a friend's photo anywhere. Someone who isn't your friend gets the Add friend
// page instead, and your own photo opens Profile.
export default function PersonPage() {
  const colors = useColors();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const personApi = useApi(() => getPerson(id), [id], 'person');
  const person = personApi.data;
  const friends = person?.status === 'friends';

  // not a friend (or you): send them to the right page
  useEffect(() => {
    if (!person) return;
    if (person.isYou) router.replace('/profile');
    else if (person.status !== 'friends') router.replace({ pathname: '/add-friend/[id]', params: { id } });
  }, [person, id]);

  // Everything loads at once, without waiting for getPerson. If you aren't friends the database
  // refuses these, and the page sends you to Add friend anyway.
  const [range, setRange] = useState<HoursRange>('week');
  const week = useApi(() => getHours('week', id), [id], 'person-week');
  const month = useApi(() => getMonthSummary(id), [id], 'person-month');
  const all = useApi(() => getAllTimeSummary(id), [id], 'person-all');
  const recent = useApi(() => getRecentSessions(id), [id], 'person-recent');
  const studying = useApi(() => getFriendsStudying(), [], 'friends-studying');
  const board = useApi(() => getLeaderboard(), [], 'leaderboard'); // #1 this week wears a crown
  const mutual = useApi(() => getMutualFriends(id), [id], 'person-mutual');
  const current = range === 'week' ? week : range === 'month' ? month : all;
  const refresh = usePullToRefresh([personApi, week, month, all, recent, studying, mutual]);
  // they start or end a session: "Studying now" and their numbers update (quietly, no spinner)
  const reloads = [week.reload, month.reload, all.reload, recent.reload, studying.reload];
  useLiveSessions(() => reloads.forEach((r) => r()));

  if (!person || !friends) {
    return (
      <Screen style={{ paddingTop: 8 }}>
        <BackButton />
        {personApi.error ? (
          <ErrorMessage error={personApi.error} onRetry={personApi.reload} />
        ) : (
          <ProfilePlaceholder avatarSize={84} />
        )}
      </Screen>
    );
  }

  const first = person.name.split(' ')[0] || 'Friend';
  const now = studying.data?.find((f) => f.id === id);

  return (
    <Screen scroll style={{ paddingTop: 8 }} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <BackButton />

      {/* who: photo, name, @username, and where they are right now */}
      <View style={styles.header}>
        <Crowned on={isLeader(board.data, id)} size={84}>
          <Avatar source={person.avatar} size={84} online={!!now} />
        </Crowned>
        <View style={{ flex: 1, gap: 2 }}>
          <Heading mobileSize={28} numberOfLines={2}>
            {person.name}
          </Heading>
          {person.username && (
            <AppText weight="semibold" size={15} color={colors.mutedStrong}>
              @{person.username}
            </AppText>
          )}
          <DevBadge id={id} label />
          {isLeader(board.data, id) && (
            <AppText weight="semibold" size={14} color={colors.sage}>
              #1 on the leaderboard this week
            </AppText>
          )}
          {now && (
            <AppText weight="semibold" size={14} color={colors.sage} numberOfLines={1}>
              Studying at {now.studyingAt} · {formatMinutes(now.studyingForMin ?? 0)}
            </AppText>
          )}
        </View>
      </View>

      {/* straight into your chat with them */}
      <Button
        title={`Message ${first}`}
        renderIcon={(size, color) => <ChatBubble size={size} color={color} />}
        onPress={() => slide('forward', () => router.push({ pathname: '/messages/[id]', params: { id } }))}
      />

      {/* the friends you have in common */}
      <MutualFriends friends={mutual.data} />

      <SegmentedControl options={RANGES} value={range} onChange={setRange} />

      <ErrorMessage error={current.error} onRetry={current.reload} />
      {current.data && (
        <Appear key={range}>
          {range === 'week' && week.data && <WeekView data={week.data} />}
          {range === 'month' && month.data && <MonthView data={month.data} friend={{ id, name: first }} />}
          {range === 'all' && all.data && <AllTimeView data={all.data} />}
        </Appear>
      )}
      {!current.data && !current.error && <ActivityIndicator color={colors.forest} style={{ height: 260 }} />}

      {/* what they worked on, for the same range */}
      <TopicHours range={range} userId={id} />

      {/* their latest sessions: where, how long, and what they locked in on */}
      <View style={styles.titleRow}>
        <Heading level={2} mobileSize={24}>
          Recent Sessions
        </Heading>
        {!!recent.data?.length && (
          <Pressable
            onPress={() => router.push({ pathname: '/session-history', params: { user: id, name: first } })}
            hitSlop={8}
            accessibilityRole="button"
          >
            <AppText weight="semibold" size={15} color={colors.forest}>
              See all ›
            </AppText>
          </Pressable>
        )}
      </View>
      <ErrorMessage error={recent.error} onRetry={recent.reload} />
      {!recent.data && !recent.error && <ActivityIndicator color={colors.forest} />}
      {recent.data?.length === 0 && <AppText color={colors.sage}>{first} hasn’t finished a session yet.</AppText>}
      <View>
        {recent.data?.map((s, i) => (
          <Fragment key={s.id}>
            {i > 0 && <View style={styles.divider} />}
            <SessionRow session={s} friendName={first} />
          </Fragment>
        ))}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 12, marginBottom: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 8 },
  divider: { height: 1, backgroundColor: colors.line },
}));
