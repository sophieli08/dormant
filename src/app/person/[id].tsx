import { slide } from '@/lib/slide';
import Ionicons from '@/components/Ionicons';
import { DevBadge } from '@/components/DevBadge';
import { ProfilePlaceholder } from '@/components/ProfilePlaceholder';
import { AppText } from '@/components/AppText';
import { FeedSection, useFeedRefresh } from '@/components/feed/FeedSection';
import { FriendSpotLink } from '@/components/FriendSpotLink';
import { Heading } from '@/components/Heading';
import { Appear } from '@/components/Appear';
import { Avatar } from '@/components/Avatar';
import { Badges } from '@/components/badges/Badges';
import { Crowned, isLeader } from '@/components/Crown';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Button } from '@/components/Button';
import { BackButton } from '@/components/IconButton';
import { usePersonSafety } from '@/components/ReportSheet';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { AllTimeView } from '@/components/sessions/AllTimeView';
import { MonthView } from '@/components/sessions/MonthView';
import { TopicHours } from '@/components/sessions/TopicHours';
import { WeekView } from '@/components/sessions/WeekView';
import { MutualFriends } from '@/components/MutualFriends';
import { SharedGroups } from '@/components/groups/SharedGroups';
import { ChatBubble } from '@/components/messages/MessagesButton';
import { makeStyles, useColors, useDesktopLayout } from '@/constants/theme';
import { getAllTimeSummary, getFriendsStudying, getHours, getLeaderboard, getMonthSummary, getMutualFriends, getPerson } from '@/lib/api';
import { useLiveSessions } from '@/lib/live';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { HoursRange } from '@/types';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { CountingMinutes } from '@/components/CountingMinutes';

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
  const desktop = useDesktopLayout();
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
  const feed = useFeedRefresh(); // their sessions, like your own feed
  const reloadFeed = feed.reload;
  const studying = useApi(() => getFriendsStudying(), [], 'friends-studying');
  const board = useApi(() => getLeaderboard(), [], 'leaderboard'); // #1 this week wears a crown
  const mutual = useApi(() => getMutualFriends(id), [id], 'person-mutual');
  const current = range === 'week' ? week : range === 'month' ? month : all;
  const refresh = usePullToRefresh([personApi, week, month, all, feed, studying, mutual]);
  // they start or end a session: "Studying now" and their numbers update (quietly, no spinner)
  const reloads = [week.reload, month.reload, all.reload, reloadFeed, studying.reload];
  useLiveSessions(() => reloads.forEach((r) => r()));

  // ⋯: report or block them (blocking unfriends you, so the page sends you to Add friend)
  const safety = usePersonSafety(id, person?.name ?? 'this person', (blocked) => {
    if (blocked) router.replace({ pathname: '/add-friend/[id]', params: { id } });
  });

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
      <View style={styles.topRow}>
        <BackButton />
        {safety.button}
      </View>
      {safety.sheets}
      <ErrorMessage error={safety.error} />

      {/* who: photo, name, @username, and where they are right now */}
      <View style={styles.header}>
        <Crowned on={isLeader(board.data, id)} size={84}>
          <Avatar source={person.avatar} size={84} name={person.name} id={id} />
        </Crowned>
        <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Heading mobileSize={28} numberOfLines={2} style={{ flexShrink: 1 }}>
              {person.name}
            </Heading>
            {/* the row centers it on cap height; an all-lowercase name's letters sit lower, so follow them */}
            <View style={person.name === person.name.toLowerCase() ? { transform: [{ translateY: desktop ? 4 : 3 }] } : undefined}>
              <DevBadge id={id} size={16} />
            </View>
          </View>
          {person.username && (
            <AppText size={15} color={colors.mutedStrong}>@{person.username}</AppText>
          )}
          {person.school && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons name="school-outline" size={15} color={colors.mutedStrong} aria-hidden />
              <AppText size={14} color={colors.mutedStrong} style={{ flexShrink: 1 }}>{person.school}</AppText>
            </View>
          )}
          {now && (
            <FriendSpotLink friend={now} weight="semibold" size={14} color={colors.mutedStrong} numberOfLines={1}>
              At {now.studyingAt} · <CountingMinutes minutes={now.studyingForMin ?? 0} />
            </FriendSpotLink>
          )}
        </View>
      </View>

      {/* straight into your chat with them */}
      <Button
        title="Message"
        renderIcon={(size, color) => <ChatBubble size={size} color={color} />}
        onPress={() => slide('forward', () => router.push({ pathname: '/messages/[id]', params: { id } }))}
      />

      {/* the groups and friends you have in common */}
      <SharedGroups userId={id} />
      <MutualFriends friends={mutual.data} />

      {/* the badges they've earned */}
      <Badges userId={id} />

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

      {/* their sessions, the same cards as your own feed: timelapses and the sessions without */}
      <View style={{ marginTop: 8 }}>
        <FeedSection {...feed} userId={id} name={first} />
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, marginTop: 4 },
}));
