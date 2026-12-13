import { useRefreshOnReturn } from '@/lib/useRefreshOnReturn';
import { AppText } from '@/components/AppText';
import { FriendSpotLink } from '@/components/FriendSpotLink';
import { Heading } from '@/components/Heading';
import { ErrorMessage } from '@/components/ErrorMessage';
import { LeaderboardCard } from '@/components/Leaderboard';
import { OptionSheet } from '@/components/OptionSheet';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { GroupsSection } from '@/components/groups/GroupsSection';
import { Screen } from '@/components/Screen';
import { PillButton } from '@/components/PillButton';
import { Squishy } from '@/components/Squishy';
import { makeStyles, size, spacing, squircle, useColors } from '@/constants/theme';
import {
  getActiveSession,
  getFriendActivity,
  getFriendRequests,
  getFriendsStudying,
  getLeaderboard,
  getMyGroups,
  getMyProfile,
  updateMySettings,
} from '@/lib/api';
import { VISIBILITY_OPTIONS } from '@/lib/settingOptions';
import { useLiveMessages, useLiveNotifications, useLiveSessions } from '@/lib/live';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { Friend, FriendActivity } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { type ComponentRef, Fragment, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View, Platform } from 'react-native';
import { CountingMinutes } from '@/components/CountingMinutes';

const PREVIEW = 3; // friends (and comments) shown before "See all"

const CARD_RADIUS = 20;
const CARD_PADDING = spacing.card;
const CHIP_HEIGHT = 30;

export default function Friends() {
  const colors = useColors();
  const styles = useStyles();
  const studyingApi = useApi(() => getFriendsStudying());
  const activityApi = useApi(() => getFriendActivity());
  const boardApi = useApi(() => getLeaderboard());
  const meApi = useApi(() => getMyProfile()); // your real picture for the "You" row
  const { data: studying, error: studyingError, reload: reloadStudying } = studyingApi;
  const { data: activity, error: activityError, reload: reloadActivity } = activityApi;
  const { data: board, error: boardError, reload: reloadBoard } = boardApi;
  const requestsApi = useApi(() => getFriendRequests()); // the number on the Add friends button
  const activeApi = useApi(() => getActiveSession()); // "They can see you’re at Van Pelt"
  const groupsApi = useApi(() => getMyGroups(), [], 'my-groups');
  const me = meApi.data;
  const refresh = usePullToRefresh([studyingApi, activityApi, boardApi, meApi, requestsApi, activeApi, groupsApi]);
  // live: group invites, people joining, and new group chat messages (the unread dots)
  // also friend requests (the badge on Add friends)
  const reloadGroups = groupsApi.reload;
  useLiveNotifications(() => {
    reloadGroups();
    requestsApi.reload();
  });
  useLiveMessages(() => {
    reloadGroups();
  });
  // live: a friend starts, pauses or ends a session → Now studying, activity and leaderboard update;
  // yours too ("They can see you're at…")
  useLiveSessions(() => {
    reloadStudying();
    reloadActivity();
    reloadBoard();
    activeApi.reload();
  });
  // back from Add friends or Profile: new friends, requests and your visibility show up
  const reloadRequests = requestsApi.reload;
  const reloadMe = meApi.reload;
  const reloadActive = activeApi.reload;
  // Who sees where you study: shown in the banner, changed with "Change"
  const [sharing, setSharing] = useState<boolean>(); // after a change here, until the next reload
  useRefreshOnReturn(
    useCallback(() => {
      reloadRequests();
      reloadStudying();
      reloadBoard();
      setSharing(undefined); // may have changed on Profile
      reloadMe();
      reloadActive();
      reloadGroups(); // back from a group: renamed, left, read
    }, [reloadRequests, reloadStudying, reloadBoard, reloadMe, reloadActive, reloadGroups]),
  );
  const visible = sharing ?? me?.shareStudying ?? true;
  const [choosing, setChoosing] = useState(false);
  const [visibilityError, setVisibilityError] = useState<Error>();

  async function changeVisibility(next: boolean) {
    if (next === visible) return;
    setSharing(next);
    setVisibilityError(undefined);
    try {
      await updateMySettings({ shareStudying: next });
    } catch (e) {
      setSharing(!next);
      setVisibilityError(e as Error);
    }
  }
  const requestCount = requestsApi.data?.length ?? 0;
  const noFriends = board !== undefined && board.every((e) => e.isYou); // the leaderboard is you + your friends
  const [showAll, setShowAll] = useState(false);

  const { section } = useLocalSearchParams<{ section?: string }>();
  const focused = useIsFocused();
  // The profile banner and groups above the target can grow on the first load.
  const layoutReady = !meApi.loading && !groupsApi.loading;
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null); // the iOS app scrolls with this
  const studyingY = useRef<number | null>(null); // where "Now studying" is in the page
  useEffect(() => {
    if (!focused || section !== 'now-studying' || !layoutReady) return;
    const frame = requestAnimationFrame(() => {
      setShowAll(true);
      if (Platform.OS === 'web') document.getElementById('now-studying')?.scrollIntoView({ block: 'start' });
      else if (studyingY.current != null) scrollRef.current?.scrollTo({ y: Math.max(0, studyingY.current - 8), animated: true });
      router.setParams({ section: undefined });
    });
    return () => cancelAnimationFrame(frame);
  }, [focused, section, layoutReady]);

  const shown = showAll ? studying : studying?.slice(0, PREVIEW);
  const hasMore = (studying?.length ?? 0) > PREVIEW;

  return (
    <Screen scroll tab style={{ paddingTop: 12 }} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing} scrollRef={scrollRef}>
      <View style={styles.header}>
        <Heading mobileSize={size.logo}>Friends</Heading>
        <PillButton
          tone="primary"
          onPress={() => router.push('/add-friends')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={requestCount ? `Add friends, ${requestCount} ${requestCount === 1 ? 'request' : 'requests'} waiting` : 'Add friends'}
          style={styles.addButton}
        >
          <Ionicons name="add" size={20} color={colors.onPrimary} />
          <AppText weight="bold" size={15} color={colors.onPrimary}>
            Add friends
          </AppText>
          {requestCount > 0 && (
            <View style={styles.badge}>
              <AppText weight="bold" size={13} color="#FFFFFF" style={{ fontVariant: ['tabular-nums'] }}>
                {requestCount > 9 ? '9+' : requestCount}
              </AppText>
            </View>
          )}
        </PillButton>
      </View>

      {/* You're visible to friends · Change */}
      {me && (
        <View style={styles.visibility}>
          <Ionicons name={visible ? 'eye-outline' : 'eye-off-outline'} size={22} color={colors.forest} />
          <View style={{ flex: 1 }}>
            <AppText weight="bold" size={15}>
              {visible ? 'You’re visible to friends' : 'You’re hidden from friends'}
            </AppText>
            <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
              {!visible
                ? 'They can’t see where you’re studying'
                : activeApi.data
                  ? activeApi.data.spot.isPublic
                    ? `They can see you’re at ${activeApi.data.spot.name}`
                    : activeApi.data.spot.isDorm ? 'They can see you’re in your dorm' : 'They can see you’re at a personal spot'
                  : 'They’ll see where you are when you lock in'}
            </AppText>
          </View>
          <Pressable onPress={() => setChoosing(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Change who sees where you study">
            <AppText weight="bold" size={15} color={colors.forest} style={{ textDecorationLine: 'underline' }}>
              Change
            </AppText>
          </Pressable>
        </View>
      )}
      <ErrorMessage error={visibilityError} />
      <OptionSheet
        visible={choosing}
        title="Who sees where I study"
        options={VISIBILITY_OPTIONS}
        selected={visible}
        onSelect={changeVisibility}
        onClose={() => setChoosing(false)}
      />

      {/* Groups: invites to answer, and your groups (each has its own page and group chat) */}
      <GroupsSection groups={groupsApi.data} error={groupsApi.error} reload={reloadGroups} />

      {/* Now studying */}
      <Card
        id="now-studying"
        onLayout={(y) => { studyingY.current = y; }}
        title={
          <AppText weight="bold" size={18}>
            Now studying{' '}
            {studying && (
              <AppText weight="bold" size={18} color={colors.mutedStrong}>
                {studying.length}
              </AppText>
            )}
          </AppText>
        }
        action={
          hasMore && (
            <PillButton onPress={() => setShowAll(!showAll)} hitSlop={8} style={styles.chip}>
              <AppText weight="semibold" size={13}>
                {showAll ? 'Show less' : 'See all'}
              </AppText>
            </PillButton>
          )
        }
      >
        {studyingError ? (
          <ErrorMessage error={studyingError} onRetry={reloadStudying} />
        ) : !shown ? (
          <ActivityIndicator color={colors.forest} />
        ) : noFriends ? (
          <View style={{ gap: 10 }}>
            <AppText color={colors.mutedStrong}>Add friends to see when they’re studying and where.</AppText>
            <PillButton onPress={() => router.push('/add-friends')} style={[styles.chip, { alignSelf: 'flex-start' }]}>
              <AppText weight="semibold" size={13}>
                Find friends
              </AppText>
            </PillButton>
          </View>
        ) : shown.length === 0 ? (
          <AppText color={colors.mutedStrong}>None of your friends are studying right now.</AppText>
        ) : (
          shown.map((f, i) => (
            <Fragment key={f.id}>
              {i > 0 && <View style={[styles.divider, { marginLeft: 58 }]} />}
              <FriendRow friend={f} />
            </Fragment>
          ))
        )}
      </Card>

      {/* This week's leaderboard: top 5 here, everyone on the Leaderboard page */}
      <LeaderboardCard
        board={board}
        error={boardError}
        onRetry={reloadBoard}
        myAvatarUrl={me?.avatarUrl}
        limit={5}
        onSeeAll={() => router.push('/leaderboard')}
      />

      {/* Friend activity */}
      <Card
        title={
          <AppText weight="bold" size={18}>
            Friend activity
          </AppText>
        }
      >
        {activityError ? (
          <ErrorMessage error={activityError} onRetry={reloadActivity} />
        ) : !activity ? (
          <ActivityIndicator color={colors.forest} />
        ) : activity.length === 0 ? (
          <AppText color={colors.mutedStrong}>No activity yet.</AppText>
        ) : (
          activity.map((a, i) => (
            <Fragment key={a.id}>
              {i > 0 && <View style={[styles.divider, { marginLeft: 54 }]} />}
              <ActivityRow item={a} />
            </Fragment>
          ))
        )}
      </Card>

    </Screen>
  );
}

// White rounded card with a title row (and an optional button on the right)
function Card({ id, title, action, children, onLayout }: { id?: string; title: ReactNode; action?: ReactNode; children: ReactNode; onLayout?: (y: number) => void }) {
  const styles = useStyles();
  return (
    <View nativeID={id} style={styles.card} onLayout={onLayout ? (e) => onLayout(e.nativeEvent.layout.y) : undefined}>
      <View style={styles.titleRow}>
        {title}
        {action}
      </View>
      {children}
    </View>
  );
}

function FriendRow({ friend }: { friend: Friend }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <PersonAvatar id={friend.id} source={friend.avatar} name={friend.name} size={44} />
      <View style={{ flex: 1 }}>
        <PersonName person={friend} weight="bold" size={16} numberOfLines={1} />
        <FriendSpotLink friend={friend} size={13} color={colors.mutedStrong} numberOfLines={1} />
      </View>
      {friend.studyingForMin !== undefined && (
        <AppText weight="bold" size={14} color={colors.mutedStrong}>
          <CountingMinutes minutes={friend.studyingForMin} />
        </AppText>
      )}
    </View>
  );
}

function ActivityRow({ item }: { item: FriendActivity }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={[styles.row, { alignItems: 'flex-start' }]}>
      <PersonAvatar id={item.people[0].id} source={item.people[0].avatar} name={item.people[0].name} size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText size={14}>
          {item.people.map((person, i) => (
            <Fragment key={person.id}>
              {i > 0 && ' & '}
              <PersonName person={person} weight="bold" size={14}>{person.name.split(' ')[0]}</PersonName>
            </Fragment>
          ))}{' '}
          {item.action}
        </AppText>
        <AppText size={12} color={colors.mutedStrong}>
          {item.detail}
        </AppText>
        {/* each person's own timelapse: "Watch timelapse", or "Watch Ryan’s" and "Watch Carol’s" */}
        {item.timelapse && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {item.people.filter((p) => p.timelapse).map((person) => {
              const first = person.name.split(' ')[0];
              return (
                <Squishy
                  key={person.sessionId}
                  onPress={() => router.push({ pathname: '/timelapse/[id]', params: { id: person.sessionId, name: person.name } })}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Watch ${first}'s timelapse`}
                  squish={0.9}
                  style={styles.watch}
                >
                  <Ionicons name="play" size={12} color={colors.forest} />
                  <AppText weight="semibold" size={12}>
                    {item.people.length > 1 ? `Watch ${first}’s` : 'Watch timelapse'}
                  </AppText>
                </Squishy>
              );
            })}
          </View>
        )}
      </View>
      <AppText size={12} color={colors.mutedStrong}>
        {item.ago}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addButton: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 12,
    paddingRight: 16,
  },
  watch: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
    height: 26,
  },
  visibility: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: CARD_PADDING,
    paddingVertical: 12,
    ...squircle(CARD_RADIUS),
    backgroundColor: colors.surface,
  },
  // requests waiting: a small red tag inside the button, after "Add friends" (same red as Delete account)
  badge: {
    minWidth: 22,
    height: 22,
    marginLeft: 2,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: colors.error,
  },
  card: { gap: 4, padding: CARD_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.surface },
  // the title row is exactly as tall as the chip, so the chip sits CARD_PADDING from the top and right edges
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: CHIP_HEIGHT, marginBottom: 4 },
  chip: {
    height: CHIP_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  divider: { height: 1, backgroundColor: colors.line },
}));
