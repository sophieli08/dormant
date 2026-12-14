import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Crowned } from '@/components/Crown';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonLink, PersonName } from '@/components/PersonLink';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { Squishy } from '@/components/Squishy';
import { concentric, makeStyles, squircle, useColors } from '@/constants/theme';
import { formatHours } from '@/lib/format';
import type { LeaderboardEntry } from '@/types';
import Ionicons from '@/components/Ionicons';
import { ActivityIndicator, View } from 'react-native';

const CARD_RADIUS = 20;
const BOARD_PADDING = 12;

type Props = {
  board: LeaderboardEntry[] | undefined; // most hours first; undefined = loading
  error?: Error;
  onRetry?: () => void;
  myAvatarUrl?: string | null; // your real picture for the "You" row
  limit?: number; // show only the top N (and your own row if you're further down)
  onSeeAll?: () => void; // shows "See all ›" when more people than `limit`
  title?: string; // "This week" unless given (a group's board: "This month", "All time")
  note?: string | null; // small text after the title: "resets Monday" unless given; null = none
  averageLabel?: string; // "Friend average" unless given ("Group average")
};

// The green "This week" leaderboard card: rank, photo, name, a bar, the hours; then the friend average.
// The Friends tab shows the top 5 with "See all ›"; the Leaderboard page shows everyone.
export function LeaderboardCard({ board, error, onRetry, myAvatarUrl, limit, onSeeAll, title = 'This week', note = 'resets Monday', averageLabel = 'Friend average' }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const limited = limit !== undefined && !!board && board.length > limit;
  const shown = limited ? board.slice(0, limit) : (board ?? []);
  const myRank = board ? board.findIndex((e) => e.isYou) : -1; // 0-based
  const meBelow = limited && myRank >= limit; // you're not in the top N: show your row too

  return (
    <View style={styles.board}>
      <View style={styles.title}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <AppText weight="bold" size={18} color={colors.white}>
            {title}
          </AppText>
          {note && (
            <AppText size={14} color="rgba(255,255,255,0.75)">
              {note}
            </AppText>
          )}
        </View>
        {limited && onSeeAll && (
          <Squishy onPress={onSeeAll} squish={0.88} hitSlop={8} accessibilityRole="button" accessibilityLabel="See the full leaderboard" style={styles.seeAll}>
            <AppText weight="semibold" size={13} color={colors.white}>
              See all
            </AppText>
            <Ionicons name="chevron-forward" size={14} color={colors.white} />
          </Squishy>
        )}
      </View>

      {error ? (
        <ErrorMessage error={error} onRetry={onRetry} onDark />
      ) : !board ? (
        <ActivityIndicator color={colors.white} style={{ marginVertical: 20 }} />
      ) : (
        <>
          {shown.map((entry, i) => (
            <LeaderRow key={entry.id} rank={i + 1} entry={entry} max={board[0].hours} myAvatarUrl={myAvatarUrl} />
          ))}
          {meBelow && (
            <>
              <AppText size={16} color="rgba(255,255,255,0.5)" style={{ textAlign: 'center', lineHeight: 14 }}>
                ⋯
              </AppText>
              <LeaderRow rank={myRank + 1} entry={board[myRank]} max={board[0].hours} myAvatarUrl={myAvatarUrl} />
            </>
          )}
          <FriendAverage board={board} label={averageLabel} />
        </>
      )}
    </View>
  );
}

// One leaderboard row: rank, photo, name, a bar for this week's hours, the hours
function LeaderRow({ rank, entry, max, myAvatarUrl }: { rank: number; entry: LeaderboardEntry; max: number; myAvatarUrl?: string | null }) {
  const colors = useColors();
  const styles = useStyles();
  const share = max > 0 ? entry.hours / max : 0;
  return (
    <View style={[styles.row, entry.isYou && styles.you]}>
      <AppText weight="bold" size={16} color="rgba(255,255,255,0.8)" style={styles.rank} numberOfLines={1}>
        {rank}
      </AppText>
      {/* #1 (with any hours) wears the crown */}
      <Crowned on={max > 0 && entry.hours === max} size={36}>
        {entry.isYou && myAvatarUrl !== undefined ? (
          <PersonLink person={entry}>
            <ProfilePhoto url={myAvatarUrl} size={36} />
          </PersonLink>
        ) : (
          <PersonAvatar id={entry.id} username={entry.username} source={entry.avatar} name={entry.name} size={36} isYou={entry.isYou} />
        )}
      </Crowned>
      <PersonName person={entry} weight="bold" size={16} color={colors.white} onDark numberOfLines={1} style={{ width: 64 }} />
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${Math.round(share * 100)}%` }]} />
      </View>
      <AppText weight="bold" size={16} color={colors.white} style={styles.hours}>
        {formatHours(entry.hours)}
      </AppText>
    </View>
  );
}

// "Friend average 3h 30m · you're 4h 36m ahead" under the leaderboard (worked out from everyone on it)
function FriendAverage({ board, label }: { board: LeaderboardEntry[]; label: string }) {
  const colors = useColors();
  const styles = useStyles();
  const friends = board.filter((e) => !e.isYou);
  if (friends.length === 0) return null;
  let total = 0;
  for (const e of friends) total += e.hours;
  const average = Math.round((total / friends.length) * 60) / 60; // whole minutes
  const you = board.find((e) => e.isYou);
  const mine = you ? you.hours : 0;
  const diff = Math.round(Math.abs(mine - average) * 60) / 60;
  // nothing on the right when you're exactly at the average
  const compare = diff === 0 ? null : mine > average ? `you’re ${formatHours(diff)} ahead` : `${formatHours(diff)} to catch up`;
  return (
    <View style={styles.average}>
      <AppText size={14} color="rgba(255,255,255,0.8)" style={{ flex: 1 }}>
        {label}{' '}
        <AppText weight="bold" size={14} color={colors.white}>
          {formatHours(average)}
        </AppText>
      </AppText>
      {compare && (
        <AppText size={14} color="rgba(255,255,255,0.8)">
          {compare}
        </AppText>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  board: { gap: 4, padding: BOARD_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.pine },
  title: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, paddingTop: 4, marginBottom: 6, minHeight: 30 },
  seeAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 30,
    paddingLeft: 12,
    paddingRight: 8,
    ...squircle(concentric(CARD_RADIUS, BOARD_PADDING)),
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, height: 56 },
  // the highlighted "You" row sits inside the card: concentric with its corners
  you: { backgroundColor: 'rgba(255,255,255,0.12)', ...squircle(concentric(CARD_RADIUS, BOARD_PADDING)) },
  rank: { width: 24, fontVariant: ['tabular-nums'] }, // room for 2-digit ranks on the full page
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4, backgroundColor: colors.sageLight },
  hours: { minWidth: 52, textAlign: 'right', fontVariant: ['tabular-nums'] },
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
