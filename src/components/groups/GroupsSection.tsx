import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { GroupAvatar } from '@/components/groups/GroupAvatar';
import { NewGroupSheet } from '@/components/groups/GroupSheets';
import { Squishy } from '@/components/Squishy';
import { concentric, makeStyles, squircle, useColors } from '@/constants/theme';
import { respondToGroup } from '@/lib/api';
import type { Group } from '@/types';
import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

const CARD_RADIUS = 20;
const CARD_PADDING = 14;
const PREVIEW = 4; // groups shown before "See all"

export const openGroup = (id: string) => router.push({ pathname: '/group/[id]', params: { id } });

// Friends → Groups: invites to answer (Join / Decline), then your groups, the latest chat first.
// Each opens the group's page. "New group" makes one.
export function GroupsSection({ groups, error, reload }: { groups: Group[] | undefined; error?: Error; reload: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [creating, setCreating] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const invites = (groups ?? []).filter((g) => g.myStatus === 'invited');
  const mine = (groups ?? []).filter((g) => g.myStatus === 'member');
  const shown = showAll ? mine : mine.slice(0, PREVIEW);

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <AppText weight="bold" size={18}>
          Groups{' '}
          {mine.length > 0 && (
            <AppText weight="bold" size={18} color={colors.sage}>
              {mine.length}
            </AppText>
          )}
        </AppText>
        <Squishy onPress={() => setCreating(true)} squish={0.88} hitSlop={8} accessibilityRole="button" accessibilityLabel="New group" style={styles.chip}>
          <AppText weight="semibold" size={13}>
            New group
          </AppText>
        </Squishy>
      </View>

      {error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : !groups ? (
        <ActivityIndicator color={colors.forest} />
      ) : groups.length === 0 ? (
        <AppText color={colors.mutedStrong}>
          Make a group for your friends, classmates or floor: a leaderboard, everyone’s hours, a group chat, and plans for all of you.
        </AppText>
      ) : (
        <>
          {invites.map((g, i) => (
            <Fragment key={g.id}>
              {i > 0 && <View style={styles.divider} />}
              <InviteRow group={g} onAnswered={reload} />
            </Fragment>
          ))}
          {shown.map((g, i) => (
            <Fragment key={g.id}>
              {(i > 0 || invites.length > 0) && <View style={styles.divider} />}
              <GroupRow group={g} />
            </Fragment>
          ))}
          {mine.length > PREVIEW && (
            <Squishy onPress={() => setShowAll(!showAll)} squish={0.92} accessibilityRole="button" style={[styles.chip, { alignSelf: 'center', marginTop: 6 }]}>
              <AppText weight="semibold" size={13}>
                {showAll ? 'Show less' : `See all ${mine.length}`}
              </AppText>
            </Squishy>
          )}
        </>
      )}

      <NewGroupSheet visible={creating} onClose={() => setCreating(false)} onCreated={(id) => {
        reload();
        openGroup(id);
      }} />
    </View>
  );
}

function GroupRow({ group: g }: { group: Group }) {
  const colors = useColors();
  const styles = useStyles();
  const unread = g.unread > 0;
  const others = g.memberCount - 1;
  return (
    <Pressable
      onPress={() => openGroup(g.id)}
      accessibilityRole="button"
      accessibilityLabel={`${g.name}, ${g.memberCount} ${g.memberCount === 1 ? 'person' : 'people'}${unread ? `, ${g.unread} unread` : ''}`}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <GroupAvatar group={g} size={44} onCard />
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText weight="bold" size={16} numberOfLines={1}>
          {g.name}
        </AppText>
        <AppText size={13} weight={unread ? 'semibold' : 'regular'} color={unread ? colors.forest : colors.mutedStrong} numberOfLines={1}>
          {g.preview && unread ? g.preview : others > 0 ? `You and ${others} ${others === 1 ? 'other' : 'others'}` : 'Just you so far · invite people'}
        </AppText>
      </View>
      {unread && <View style={styles.dot} />}
    </Pressable>
  );
}

// An invite to a group: who, which group, Join / Decline. Also in Messages, where people look for
// group chats. afterJoin: where joining takes you (the group's page, unless said otherwise).
export function InviteRow({ group: g, onAnswered, afterJoin = openGroup }: { group: Group; onAnswered: () => void; afterJoin?: (id: string) => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [answering, setAnswering] = useState<'join' | 'decline'>();
  const [error, setError] = useState<Error>();
  const who = g.invitedBy?.name.split(' ')[0] ?? 'A friend';

  async function answer(join: boolean) {
    setAnswering(join ? 'join' : 'decline');
    setError(undefined);
    try {
      await respondToGroup(g.id, join);
      onAnswered();
      if (join) afterJoin(g.id);
    } catch (e) {
      setError(e as Error);
    } finally {
      setAnswering(undefined);
    }
  }

  return (
    <View style={{ paddingVertical: 10, gap: 8 }}>
      <Pressable onPress={() => openGroup(g.id)} accessibilityRole="button" accessibilityLabel={`${who} invited you to ${g.name}`} style={({ pressed }) => [styles.inviteTop, pressed && { opacity: 0.6 }]}>
        <GroupAvatar group={g} size={44} onCard />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText size={14} numberOfLines={2}>
            <AppText weight="bold" size={14}>{who}</AppText> invited you to <AppText weight="bold" size={14}>{g.name}</AppText>
          </AppText>
          <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
            {g.memberCount} {g.memberCount === 1 ? 'person' : 'people'} · they’ll see your hours and sessions
          </AppText>
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Squishy onPress={() => answer(true)} disabled={!!answering} squish={0.94} accessibilityRole="button" accessibilityLabel={`Join ${g.name}`} style={[styles.answer, { backgroundColor: colors.primary }]}>
          {answering === 'join' ? <ActivityIndicator color={colors.onPrimary} /> : <AppText weight="bold" size={14} color={colors.onPrimary}>Join</AppText>}
        </Squishy>
        <Squishy onPress={() => answer(false)} disabled={!!answering} squish={0.94} accessibilityRole="button" accessibilityLabel={`Decline ${g.name}`} style={styles.answer}>
          {answering === 'decline' ? <ActivityIndicator color={colors.forest} /> : <AppText weight="bold" size={14}>Decline</AppText>}
        </Squishy>
      </View>
      <ErrorMessage error={error} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 4, padding: CARD_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.surface },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 30, marginBottom: 4 },
  chip: { height: 30, justifyContent: 'center', paddingHorizontal: 12, ...squircle(concentric(CARD_RADIUS, CARD_PADDING)), backgroundColor: colors.ink(0.06) },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  inviteTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  answer: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink(0.06), ...squircle(10) },
  divider: { height: 1, backgroundColor: colors.line, marginLeft: 58 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
}));
