import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { colors, concentric, size, squircle } from '@/constants/theme';
import { getFriendActivity, getFriendsStudying, getWeeklyRecap } from '@/lib/api';
import { formatMinutes } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { Friend, FriendActivity } from '@/types';
import { Fragment, ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

const PREVIEW = 3; // friends shown before "See all"
const muted = 'rgba(24,60,48,0.7)'; // softer dark green for second lines

const CARD_RADIUS = 20;
const CARD_PADDING = 14;
const RECAP_PADDING = 12;
const CHIP_HEIGHT = 30;

export default function Friends() {
  const { data: studying, error: studyingError, reload: reloadStudying } = useApi(() => getFriendsStudying());
  const { data: activity, error: activityError, reload: reloadActivity } = useApi(() => getFriendActivity());
  const { data: recap, error: recapError, reload: reloadRecap } = useApi(() => getWeeklyRecap());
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
          <AppText color={muted}>None of your friends are studying right now.</AppText>
        ) : (
          shown.map((f, i) => (
            <Fragment key={f.id}>
              {i > 0 && <View style={[styles.divider, { marginLeft: 58 }]} />}
              <FriendRow friend={f} />
            </Fragment>
          ))
        )}
      </Card>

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
          <AppText color={muted}>No activity yet.</AppText>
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
  return (
    <View style={styles.row}>
      <Avatar source={friend.avatar} size={44} />
      <View style={{ flex: 1 }}>
        <AppText weight="bold" size={16} numberOfLines={1}>
          {friend.name}
        </AppText>
        <AppText size={13} color={muted} numberOfLines={1}>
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
        <AppText size={12} color={muted}>
          {item.detail}
        </AppText>
      </View>
      <AppText size={12} color={colors.sage}>
        {item.ago}
      </AppText>
    </View>
  );
}

function RecapTile({ value, label }: { value?: number; label: string }) {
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

const styles = StyleSheet.create({
  card: { gap: 4, padding: CARD_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.white },
  // the title row is exactly as tall as the chip, so the chip sits CARD_PADDING from the top and right edges
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: CHIP_HEIGHT, marginBottom: 4 },
  chip: {
    height: CHIP_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: 12,
    ...squircle(concentric(CARD_RADIUS, CARD_PADDING)), // 20 − 14 = 6
    backgroundColor: 'rgba(24,60,48,0.06)',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  divider: { height: 1, backgroundColor: colors.line },
  recap: { gap: 12, padding: RECAP_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.pine },
  tile: {
    flex: 1,
    gap: 2,
    padding: 14,
    ...squircle(concentric(CARD_RADIUS, RECAP_PADDING)), // 20 − 12 = 8
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
});
