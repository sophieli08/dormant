import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { colors, size } from '@/constants/theme';
import { getFriendActivity, getFriendsStudying, getWeeklyRecap } from '@/lib/api';
import { formatMinutes } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { Friend, FriendActivity } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, ReactNode, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';

const PREVIEW = 4; // friends shown before "See All"

export default function Friends() {
  const { data: studying, error: studyingError, reload: reloadStudying } = useApi(() => getFriendsStudying());
  const { data: activity, error: activityError, reload: reloadActivity } = useApi(() => getFriendActivity());
  const { data: recap, error: recapError, reload: reloadRecap } = useApi(() => getWeeklyRecap());
  const [showAll, setShowAll] = useState(false);

  const shown = showAll ? studying : studying?.slice(0, PREVIEW);
  const hasMore = (studying?.length ?? 0) > PREVIEW;

  return (
    <Screen scroll style={{ paddingTop: 12, gap: 12 }}>
      <AppText weight="bold" size={size.logo} style={{ marginBottom: 4 }}>
        Friends
      </AppText>

      {/* Now Studying */}
      <Card
        title={studying ? `Now Studying (${studying.length})` : 'Now Studying'}
        action={
          hasMore && (
            <Pressable onPress={() => setShowAll(!showAll)} hitSlop={10} style={styles.inline}>
              <AppText weight="bold" size={12}>
                {showAll ? 'Show less' : 'See All'}
              </AppText>
              <Ionicons name={showAll ? 'chevron-up' : 'chevron-forward'} size={12} color={colors.forest} />
            </Pressable>
          )
        }
      >
        {studyingError ? (
          <ErrorMessage error={studyingError} onRetry={reloadStudying} />
        ) : !shown ? (
          <ActivityIndicator color={colors.forest} />
        ) : shown.length === 0 ? (
          <AppText color={colors.sage}>None of your friends are studying right now.</AppText>
        ) : (
          shown.map((f, i) => (
            <Fragment key={f.id}>
              {i > 0 && <View style={[styles.divider, { marginLeft: 54 }]} />}
              <FriendRow friend={f} />
            </Fragment>
          ))
        )}
      </Card>

      {/* Friend Activity */}
      <Card title="Friend Activity">
        {activityError ? (
          <ErrorMessage error={activityError} onRetry={reloadActivity} />
        ) : !activity ? (
          <ActivityIndicator color={colors.forest} />
        ) : activity.length === 0 ? (
          <AppText color={colors.sage}>No activity yet.</AppText>
        ) : (
          activity.map((a, i) => (
            <Fragment key={a.id}>
              {i > 0 && <View style={styles.divider} />}
              <ActivityRow item={a} />
            </Fragment>
          ))
        )}
      </Card>

      {/* Weekly Recap */}
      <ErrorMessage error={recapError} onRetry={reloadRecap} />
      <View style={styles.recap}>
        <AppText weight="bold" size={20} color={colors.white}>
          Weekly Recap
        </AppText>
        <View style={styles.recapRow}>
          <RecapStat icon="stats-chart-outline" value={recap?.yourHours} label="Your study time" />
          <View style={styles.recapDivider} />
          <RecapStat icon="people-outline" value={recap?.friendAverage} label="Friend average" />
        </View>
      </View>
    </Screen>
  );
}

// Gray rounded box with a bold title (and an optional link on the right)
function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <View style={[styles.inline, { justifyContent: 'space-between' }]}>
        <AppText weight="bold" size={20}>
          {title}
        </AppText>
        {action}
      </View>
      {children}
    </View>
  );
}

function FriendRow({ friend }: { friend: Friend }) {
  return (
    <View style={[styles.inline, { gap: 12, paddingVertical: 6 }]}>
      <Avatar source={friend.avatar} size={42} online />
      <View style={{ flex: 1 }}>
        <AppText weight="bold" size={16} numberOfLines={1}>
          {friend.name}
        </AppText>
        <View style={[styles.inline, { gap: 3 }]}>
          <Ionicons name="location-outline" size={12} color={colors.forest} />
          <AppText size={12} numberOfLines={1} style={{ flexShrink: 1 }}>
            {friend.studyingAt}
          </AppText>
        </View>
      </View>
      {friend.studyingForMin !== undefined && <AppText size={12}>{formatMinutes(friend.studyingForMin)}</AppText>}
    </View>
  );
}

function ActivityRow({ item }: { item: FriendActivity }) {
  const [first, second] = item.people;
  return (
    <View style={[styles.inline, { gap: 10, paddingVertical: 6, alignItems: 'flex-start' }]}>
      {/* one photo, or two overlapping photos for a joint session */}
      <View style={{ width: 40, height: 40 }}>
        {second ? (
          <>
            <Image source={first.avatar} style={[styles.smallAvatar, { top: 0, left: 0 }]} />
            <Image source={second.avatar} style={[styles.smallAvatar, styles.overlap]} />
          </>
        ) : (
          <Image source={first.avatar} style={{ width: 38, height: 38, borderRadius: 19 }} />
        )}
      </View>

      <View style={{ flex: 1, gap: 2 }}>
        <AppText size={12}>
          <AppText weight="bold" size={12}>
            {item.people.map((p) => p.name).join(' & ')}
          </AppText>{' '}
          {item.action}
        </AppText>
        <View style={[styles.inline, { gap: 4 }]}>
          <Ionicons name={item.kind === 'goal' ? 'locate-outline' : 'book-outline'} size={12} color={colors.forest} />
          <AppText size={11} numberOfLines={1} style={{ flexShrink: 1 }}>
            {item.detail}
          </AppText>
        </View>
      </View>

      <AppText size={11}>{item.ago}</AppText>
    </View>
  );
}

function RecapStat({ icon, value, label }: { icon: keyof typeof Ionicons.glyphMap; value?: number; label: string }) {
  return (
    <View style={[styles.inline, { flex: 1, gap: 8, justifyContent: 'center' }]}>
      <Ionicons name={icon} size={44} color={colors.white} />
      <View>
        <AppText weight="bold" size={26} color={colors.white}>
          {value ?? '–'} hr
        </AppText>
        <AppText size={13} color={colors.white}>
          {label}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inline: { flexDirection: 'row', alignItems: 'center' },
  card: { gap: 6, padding: 12, borderRadius: 15, backgroundColor: 'rgba(217,217,217,0.5)' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.forest },
  smallAvatar: { position: 'absolute', width: 28, height: 28, borderRadius: 14 },
  overlap: { top: 12, left: 12, borderWidth: 1.5, borderColor: '#E6E4DF' }, // second photo sits lower-right
  recap: { minHeight: 180, gap: 16, padding: 16, borderRadius: 15, backgroundColor: colors.pine },
  recapRow: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  recapDivider: { width: 1, alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.6)', marginHorizontal: 8 },
});