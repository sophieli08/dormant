import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { ErrorMessage } from '@/components/ErrorMessage';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { Screen } from '@/components/Screen';
import { concentric, makeStyles, size, squircle, useColors } from '@/constants/theme';
import { getFriendActivity, getFriendsStudying, getLeaderboard, getMyProfile, getWeeklyRecap } from '@/lib/api';
import { formatMinutes } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { Friend, FriendActivity, LeaderboardEntry } from '@/types';
import { Fragment, ReactNode, useState } from 'react';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';

const PREVIEW = 3; // friends shown before "See all"

const CARD_RADIUS = 20;
const CARD_PADDING = 14;
const RECAP_PADDING = 12;
const CHIP_HEIGHT = 30;

export default function Friends() {
  const colors = useColors();
  const styles = useStyles();
  const { data: studying, error: studyingError, reload: reloadStudying } = useApi(() => getFriendsStudying());
  const { data: activity, error: activityError, reload: reloadActivity } = useApi(() => getFriendActivity());
  const { data: recap, error: recapError, reload: reloadRecap } = useApi(() => getWeeklyRecap());
  const { data: board, error: boardError, reload: reloadBoard } = useApi(() => getLeaderboard());
  const { data: me } = useApi(() => getMyProfile()); // your real picture for the "You" row
  const [showAll, setShowAll] = useState(false);

  const shown = showAll ? studying : studying?.slice(0, PREVIEW);
  const hasMore = (studying?.length ?? 0) > PREVIEW;

  return (
    <Screen scroll tab style={{ paddingTop: 12, gap: 14 }}>
      <AppText weight="bold" size={size.logo} style={{ marginBottom: 4 }}>
        Friends
      </AppText>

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
            <Pressable onPress={() => setShowAll(!showAll)} hitSlop={8} style={styles.chip}>
              <AppText weight="semibold" size={13}>
                {showAll ? 'Show less' : 'See all'}
              </AppText>
            </Pressable>
          )
        }
      >
        {studyingError ? (
          <ErrorMessage error={studyingError} onRetry={reloadStudying} />
        ) : !shown ? (
          <ActivityIndicator color={colors.forest} />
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
            resets Sunday
          </AppText>
        </View>
        {boardError ? (
          <ErrorMessage error={boardError} onRetry={reloadBoard} />
        ) : !board ? (
          <ActivityIndicator color={colors.white} style={{ marginVertical: 20 }} />
        ) : (
          board.map((entry, i) => (
            <LeaderRow key={entry.id} rank={i + 1} entry={entry} max={board[0].hours} myAvatarUrl={me?.avatarUrl} />
          ))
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

      {/* Weekly recap */}
      <ErrorMessage error={recapError} onRetry={reloadRecap} />
      <View style={styles.recap}>
        <AppText weight="bold" size={18} color={colors.white} style={{ marginHorizontal: 4, marginTop: 4 }}>
          Weekly recap
        </AppText>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <RecapTile value={recap?.yourHours} label="Your study time" />
          <RecapTile value={recap?.friendAverage} label="Friend average" />
        </View>
      </View>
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

function RecapTile({ value, label }: { value?: number; label: string }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.tile}>
      <AppText weight="bold" size={26} color={colors.white}>
        {value ?? '–'} hr
      </AppText>
      <AppText size={13} color="rgba(255,255,255,0.8)">
        {label}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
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
  board: { gap: 4, padding: RECAP_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.pine },
  boardTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, paddingTop: 4, marginBottom: 6 },
  leaderRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, height: 56 },
  // the highlighted "You" row sits inside the card: radius 20 − 12 padding = 8
  leaderYou: { backgroundColor: 'rgba(255,255,255,0.12)', ...squircle(concentric(CARD_RADIUS, RECAP_PADDING)) },
  leaderFace: { width: 36, height: 36, borderRadius: 18 },
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4, backgroundColor: colors.sageLight },
  leaderHours: { minWidth: 52, textAlign: 'right', fontVariant: ['tabular-nums'] },
  recap: { gap: 12, padding: RECAP_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.pine },
  tile: {
    flex: 1,
    gap: 2,
    padding: 14,
    ...squircle(concentric(CARD_RADIUS, RECAP_PADDING)), // 20 − 12 = 8
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
}));
