import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { ErrorMessage } from '@/components/ErrorMessage';
import { OptionSheet } from '@/components/OptionSheet';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { Screen } from '@/components/Screen';
import { Squishy } from '@/components/Squishy';
import { concentric, makeStyles, size, squircle, useColors } from '@/constants/theme';
import {
  getActiveSession,
  getFriendActivity,
  getFriendRequests,
  getFriendsStudying,
  getLeaderboard,
  getMyProfile,
  updateMySettings,
} from '@/lib/api';
import { formatMinutes } from '@/lib/format';
import { VISIBILITY_OPTIONS } from '@/lib/settingOptions';
import { useLiveSessions } from '@/lib/live';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { Friend, FriendActivity, LeaderboardEntry } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { Fragment, ReactNode, useCallback, useState } from 'react';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';

const PREVIEW = 3; // friends shown before "See all"

const CARD_RADIUS = 20;
const CARD_PADDING = 14;
const BOARD_PADDING = 12;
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
  const activeApi = useApi(() => getActiveSession()); // "They can see you're at Van Pelt"
  const me = meApi.data;
  const refresh = usePullToRefresh([studyingApi, activityApi, boardApi, meApi, requestsApi, activeApi]);
  // live: a friend starts, pauses or ends a session → Now studying, activity and leaderboard update
  useLiveSessions(
    useCallback(() => {
      reloadStudying();
      reloadActivity();
      reloadBoard();
    }, [reloadStudying, reloadActivity, reloadBoard]),
  );
  // back from Add friends or Profile: new friends, requests and your visibility show up
  const reloadRequests = requestsApi.reload;
  const reloadMe = meApi.reload;
  const reloadActive = activeApi.reload;
  // Who sees where you study: shown in the banner, changed with "Change"
  const [sharing, setSharing] = useState<boolean>(); // after a change here, until the next reload
  useFocusEffect(
    useCallback(() => {
      reloadRequests();
      reloadStudying();
      reloadBoard();
      setSharing(undefined); // may have changed on Profile
      reloadMe();
      reloadActive();
    }, [reloadRequests, reloadStudying, reloadBoard, reloadMe, reloadActive]),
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

  const shown = showAll ? studying : studying?.slice(0, PREVIEW);
  const hasMore = (studying?.length ?? 0) > PREVIEW;

  return (
    <Screen scroll tab style={{ paddingTop: 12, gap: 14 }} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <View style={styles.header}>
        <AppText weight="bold" size={size.logo}>
          Friends
        </AppText>
        <Squishy
          onPress={() => router.push('/add-friends')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={requestCount ? `Add friends, ${requestCount} requests waiting` : 'Add friends'}
          squish={0.9}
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
        </Squishy>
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
                  ? `They can see you’re at ${activeApi.data.spot.name}`
                  : 'They’ll see where you are when you lock in'}
            </AppText>
          </View>
          <Pressable onPress={() => setChoosing(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Change who sees where you study">
            <AppText weight="bold" size={15} color={colors.sage}>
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

      {/* Now studying */}
      <Card
        title={
          <AppText weight="bold" size={18}>
            Now studying{' '}
            {studying && (
              <AppText weight="bold" size={18} color={colors.sage}>
                {studying.length}
              </AppText>
            )}
          </AppText>
        }
        action={
          hasMore && (
            <Squishy squish={0.88} onPress={() => setShowAll(!showAll)} hitSlop={8} style={styles.chip}>
              <AppText weight="semibold" size={13}>
                {showAll ? 'Show less' : 'See all'}
              </AppText>
            </Squishy>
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
            <Squishy squish={0.88} onPress={() => router.push('/add-friends')} style={[styles.chip, { alignSelf: 'flex-start' }]}>
              <AppText weight="semibold" size={13}>
                Find friends
              </AppText>
            </Squishy>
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

      {/* This week's leaderboard */}
      <View style={styles.board}>
        <View style={styles.boardTitle}>
          <AppText weight="bold" size={18} color={colors.white}>
            This week
          </AppText>
          <AppText size={14} color="rgba(255,255,255,0.75)">
            resets Monday
          </AppText>
        </View>
        {boardError ? (
          <ErrorMessage error={boardError} onRetry={reloadBoard} />
        ) : !board ? (
          <ActivityIndicator color={colors.white} style={{ marginVertical: 20 }} />
        ) : (
          <>
            {board.map((entry, i) => (
              <LeaderRow key={entry.id} rank={i + 1} entry={entry} max={board[0].hours} myAvatarUrl={me?.avatarUrl} />
            ))}
            <FriendAverage board={board} />
          </>
        )}
      </View>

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
function Card({ title, action, children }: { title: ReactNode; action?: ReactNode; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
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
      <Avatar source={friend.avatar} size={44} />
      <View style={{ flex: 1 }}>
        <AppText weight="bold" size={16} numberOfLines={1}>
          {friend.name}
        </AppText>
        <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
          {friend.studyingAt}
        </AppText>
      </View>
      {friend.studyingForMin !== undefined && (
        <AppText weight="bold" size={14} color={colors.sage}>
          {formatMinutes(friend.studyingForMin)}
        </AppText>
      )}
    </View>
  );
}

function ActivityRow({ item }: { item: FriendActivity }) {
  const colors = useColors();
  const styles = useStyles();
  const names = item.people.map((p) => p.name.split(' ')[0]).join(' & '); // "Ryan & Carol"
  return (
    <View style={[styles.row, { alignItems: 'flex-start' }]}>
      <Avatar source={item.people[0].avatar} size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText size={14}>
          <AppText weight="bold" size={14}>
            {names}
          </AppText>{' '}
          {item.action}
        </AppText>
        <AppText size={12} color={colors.mutedStrong}>
          {item.detail}
        </AppText>
        {item.timelapse && (
          // they shared a timelapse of this session
          <Squishy
            onPress={() => router.push({ pathname: '/timelapse/[id]', params: { id: item.id, name: item.people[0].name } })}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Watch ${names}'s timelapse`}
            squish={0.9}
            style={styles.watch}
          >
            <Ionicons name="play" size={12} color={colors.forest} />
            <AppText weight="semibold" size={12}>
              Watch timelapse
            </AppText>
          </Squishy>
        )}
      </View>
      <AppText size={12} color={colors.sage}>
        {item.ago}
      </AppText>
    </View>
  );
}

// One leaderboard row: rank, photo, name, a bar for this week's hours, the hours
function LeaderRow({
  rank,
  entry,
  max,
  myAvatarUrl,
}: {
  rank: number;
  entry: LeaderboardEntry;
  max: number;
  myAvatarUrl?: string | null;
}) {
  const colors = useColors();
  const styles = useStyles();
  const share = max > 0 ? entry.hours / max : 0;
  return (
    <View style={[styles.leaderRow, entry.isYou && styles.leaderYou]}>
      <AppText weight="bold" size={16} color="rgba(255,255,255,0.8)" style={{ width: 18 }}>
        {rank}
      </AppText>
      {entry.isYou && myAvatarUrl !== undefined ? (
        <ProfilePhoto url={myAvatarUrl} size={36} />
      ) : (
        <Image source={entry.avatar} style={styles.leaderFace} />
      )}
      <AppText weight="bold" size={16} color={colors.white} numberOfLines={1} style={{ width: 64 }}>
        {entry.name}
      </AppText>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${Math.round(share * 100)}%` }]} />
      </View>
      <AppText weight="bold" size={16} color={colors.white} style={styles.leaderHours}>
        {entry.hours}h
      </AppText>
    </View>
  );
}

// "Friend average 3.5h · you're 4.6h ahead" under the leaderboard (worked out from the rows above)
function FriendAverage({ board }: { board: LeaderboardEntry[] }) {
  const colors = useColors();
  const styles = useStyles();
  const friends = board.filter((e) => !e.isYou);
  if (friends.length === 0) return null;
  const average = Math.round((friends.reduce((sum, e) => sum + e.hours, 0) / friends.length) * 10) / 10;
  const mine = board.find((e) => e.isYou)?.hours ?? 0;
  const diff = Math.round(Math.abs(mine - average) * 10) / 10;
  const compare = diff === 0 ? 'right on it' : mine > average ? `you’re ${diff}h ahead` : `${diff}h to catch up`;
  return (
    <View style={styles.average}>
      <AppText size={14} color="rgba(255,255,255,0.8)" style={{ flex: 1 }}>
        Friend average{' '}
        <AppText weight="bold" size={14} color={colors.white}>
          {average}h
        </AppText>
      </AppText>
      <AppText size={14} color="rgba(255,255,255,0.8)">
        {compare}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  addButton: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 12,
    paddingRight: 16,
    ...squircle(12),
    backgroundColor: colors.primary,
  },
  watch: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
    paddingHorizontal: 10,
    height: 26,
    ...squircle(8),
    backgroundColor: colors.sageTint,
  },
  visibility: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    ...squircle(CARD_RADIUS),
    backgroundColor: colors.sageTint,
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
    ...squircle(concentric(CARD_RADIUS, CARD_PADDING)), // 20 − 14 = 6
    backgroundColor: colors.ink(0.06),
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  divider: { height: 1, backgroundColor: colors.line },
  board: { gap: 4, padding: BOARD_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.pine },
  boardTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, paddingTop: 4, marginBottom: 6 },
  leaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, height: 56 },
  // the highlighted "You" row sits inside the card: radius 20 − 12 padding = 8
  leaderYou: { backgroundColor: 'rgba(255,255,255,0.12)', ...squircle(concentric(CARD_RADIUS, BOARD_PADDING)) },
  leaderFace: { width: 36, height: 36, borderRadius: 18 },
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4, backgroundColor: colors.sageLight },
  leaderHours: { minWidth: 52, textAlign: 'right', fontVariant: ['tabular-nums'] },
  average: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    paddingTop: 12,
    paddingBottom: 4,
    paddingHorizontal: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.15)',
  },
}));
