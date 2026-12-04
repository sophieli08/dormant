import { useRefreshOnReturn } from '@/lib/useRefreshOnReturn';
import { AppText } from '@/components/AppText';
import { Heading } from '@/components/Heading';
import { ErrorMessage } from '@/components/ErrorMessage';
import { CommentsSheet } from '@/components/feed/CommentsSheet';
import { LeaderboardCard } from '@/components/Leaderboard';
import { OptionSheet } from '@/components/OptionSheet';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { PlansSection } from '@/components/plans/PlansSection';
import { Screen } from '@/components/Screen';
import { Squishy } from '@/components/Squishy';
import { concentric, makeStyles, size, squircle, useColors } from '@/constants/theme';
import {
  getActiveSession,
  getFriendActivity,
  getFriendRequests,
  getFriendsStudying,
  getLeaderboard,
  getMyPlans,
  getMyProfile,
  updateMySettings,
} from '@/lib/api';
import { markNotificationsSeen, refreshNotifications, useNotifications } from '@/lib/notifications';
import { formatMinutes } from '@/lib/format';
import { VISIBILITY_OPTIONS } from '@/lib/settingOptions';
import { useLiveSessions } from '@/lib/live';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { Friend, FriendActivity, Notification } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router, useIsFocused } from 'expo-router';
import { Fragment, ReactNode, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

const PREVIEW = 3; // friends (and comments) shown before "See all"
const refreshNotes = { reload: () => void refreshNotifications(), loading: false };

const CARD_RADIUS = 20;
const CARD_PADDING = 14;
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
  const plansApi = useApi(() => getMyPlans());
  const me = meApi.data;
  const refresh = usePullToRefresh([studyingApi, activityApi, boardApi, meApi, requestsApi, activeApi, plansApi, refreshNotes]);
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
  const reloadPlans = plansApi.reload;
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
      reloadPlans(); // back from a plan: answers, new plans and cancellations show up
    }, [reloadRequests, reloadStudying, reloadBoard, reloadMe, reloadActive, reloadPlans]),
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
        <Heading mobileSize={size.logo}>Friends</Heading>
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

      {/* Comments, replies, likes and reactions for you */}
      <NotificationsCard />

      {/* Study plans: invites, what's happening now, what's coming up */}
      <PlansSection plans={plansApi.data} error={plansApi.error} reload={reloadPlans} />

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

// Notifications, newest first: comments, replies, likes on your comments and reactions to your
// timelapses. The count on the Friends icon clears once you've been here a moment; the dots on new
// ones stay until the list next reloads. A comment, reply or like opens that post's comments; a
// reaction opens the timelapse.
function NotificationsCard() {
  const colors = useColors();
  const styles = useStyles();
  const { notes, error, unread } = useNotifications();
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState<Notification>(); // the post whose comments are showing (kept while the sheet slides away)
  const [showing, setShowing] = useState(false);
  const focused = useIsFocused();

  useEffect(() => {
    if (!focused || !unread) return;
    const timer = setTimeout(markNotificationsSeen, 1200);
    return () => clearTimeout(timer);
  }, [focused, unread]);

  if (!notes?.length) return error ? <ErrorMessage error={error} onRetry={refreshNotifications} /> : null;
  const shown = showAll ? notes : notes.slice(0, PREVIEW);
  const fresh = notes.filter((n) => n.unread).length;

  function press(n: Notification) {
    if (n.kind === 'reaction') {
      router.push({ pathname: '/timelapse/[id]', params: { id: n.sessionId, name: n.post.isYours ? 'You' : n.post.ownerName } });
      return;
    }
    setOpen(n);
    setShowing(true);
  }

  return (
    <Card
      title={
        <AppText weight="bold" size={18}>
          Notifications
          {fresh > 0 && (
            <AppText weight="bold" size={18} color={colors.sage}>
              {' '}· {fresh} new
            </AppText>
          )}
        </AppText>
      }
      action={
        notes.length > PREVIEW && (
          <Squishy squish={0.88} onPress={() => setShowAll(!showAll)} hitSlop={8} style={styles.chip}>
            <AppText weight="semibold" size={13}>
              {showAll ? 'Show less' : 'See all'}
            </AppText>
          </Squishy>
        )
      }
    >
      {shown.map((n, i) => (
        <Fragment key={n.id}>
          {i > 0 && <View style={[styles.divider, { marginLeft: 54 }]} />}
          <NotificationRow note={n} onPress={() => press(n)} />
        </Fragment>
      ))}
      {open && (
        <CommentsSheet
          visible={showing}
          post={{
            session: { id: open.sessionId },
            author: { id: open.post.ownerId, name: open.post.ownerName, isYou: open.post.isYours },
          }}
          onClose={() => setShowing(false)}
          onChanged={refreshNotifications}
        />
      )}
    </Card>
  );
}

// What happened, after the name: "commented on your timelapse", "reacted 🔥 to your timelapse"...
function whatHappened(note: Notification) {
  const theirs = note.post.ownerId === note.author.id;
  const where = note.post.isYours ? 'your timelapse' : theirs ? 'their timelapse' : `${note.post.ownerName.split(' ')[0]}’s timelapse`;
  switch (note.kind) {
    case 'reply': return 'replied to your comment';
    case 'comment_like': return 'liked your comment';
    case 'reaction': return `reacted ${note.emoji ?? ''} to ${where}`;
    case 'also': return theirs ? `replied on ${where}` : `also commented on ${where}`;
    default: return `commented on ${where}`;
  }
}

function NotificationRow({ note, onPress }: { note: Notification; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const first = note.author.name.split(' ')[0];
  const what = whatHappened(note);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${first} ${what}${note.body ? `: ${note.body}` : ''}. ${note.kind === 'reaction' ? 'Open timelapse' : 'Open comments'}`}
      style={({ pressed }) => [styles.row, { alignItems: 'flex-start' }, pressed && { opacity: 0.6 }]}
    >
      <View>
        <PersonAvatar id={note.author.id} source={note.author.avatar} name={note.author.name} size={40} />
        {/* a small badge on the picture: a heart for likes, the emoji for reactions */}
        {(note.kind === 'comment_like' || note.kind === 'reaction') && (
          <View style={styles.kindBadge}>
            {note.kind === 'comment_like' ? <Ionicons name="heart" size={11} color={colors.error} /> : <AppText size={11}>{note.emoji}</AppText>}
          </View>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText size={14}>
          <PersonName person={note.author} weight="bold" size={14}>{first}</PersonName>
          {` ${what}`}
        </AppText>
        {note.body && (
          <AppText size={14} color={colors.mutedStrong} numberOfLines={2}>
            “{note.body}”
          </AppText>
        )}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        <AppText size={12} color={colors.sage}>
          {note.ago}
        </AppText>
        {note.unread && <View style={styles.newDot} accessibilityLabel="New" />}
      </View>
    </Pressable>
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
    height: 26,
  },
  visibility: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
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
    ...squircle(concentric(CARD_RADIUS, CARD_PADDING)), // 20 − 14 = 6
    backgroundColor: colors.ink(0.06),
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  divider: { height: 1, backgroundColor: colors.line },
  newDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.error },
  kindBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
}));
