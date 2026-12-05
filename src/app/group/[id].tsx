import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { GroupAvatar } from '@/components/groups/GroupAvatar';
import { InviteToGroupSheet } from '@/components/groups/GroupSheets';
import { Heading } from '@/components/Heading';
import { BackButton } from '@/components/IconButton';
import { LeaderboardCard } from '@/components/Leaderboard';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { NewPlanSheet } from '@/components/plans/NewPlanSheet';
import { dayAndTime } from '@/components/plans/PlansSection';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SquircleImage } from '@/components/SquircleImage';
import { Squishy } from '@/components/Squishy';
import { TopicChips } from '@/components/Topics';
import { concentric, fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import {
  getGroup, getGroupHistory, getGroupLeaderboard, getGroupStudying, getMyPlans, getMyProfile, leaveGroup, removeFromGroup, renameGroup,
  respondToGroup,
} from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { formatHours, formatMinutes } from '@/lib/format';
import { useLiveMessages, useLiveNotifications, useLiveSessions } from '@/lib/live';
import { isOver } from '@/lib/plans';
import { slide } from '@/lib/slide';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { GroupMember, GroupSession, HoursRange } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { ComponentProps, Fragment, ReactNode, useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';

const CARD_RADIUS = 20;
const CARD_PADDING = 14;

const RANGES: { value: HoursRange; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'all', label: 'All time' },
];
const BOARD_TITLE: Record<HoursRange, { title: string; note: string | null; total: string }> = {
  week: { title: 'This week', note: 'resets Monday', total: 'this week' },
  month: { title: 'This month', note: 'resets on the 1st', total: 'this month' },
  all: { title: 'All time', note: null, total: 'all time' },
};

const openChat = (id: string) => slide('forward', () => router.push({ pathname: '/messages/group/[id]', params: { id } }));

// A group's page, like a profile for the group:
//   - its picture (two of the people in it), its name (anyone in it renames it: tap it) and who's in it
//   - Chat (the group chat), Plan (a plan for everyone in it) and Invite (your friends)
//   - who's studying now, the group's leaderboard (week, month or all time) and everyone's sessions
//   - its plans, everyone in it (the owner can remove people), and Leave
// Invited and not in it yet: who invited you, Join / Decline, and who's in it. Everything else
// waits until you join, because joining is what shares your hours with them.
export default function GroupPage() {
  const colors = useColors();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const groupApi = useApi(() => getGroup(id), [id], 'group');
  const group = groupApi.data;
  const member = group?.myStatus === 'member';
  const peopleKey = group?.members.map((m) => `${m.id}:${m.status}`).join(',') ?? '';

  const [range, setRange] = useState<HoursRange>('week');
  const studying = useApi(() => (group && member ? getGroupStudying(group) : Promise.resolve([])), [id, member, peopleKey]);
  const board = useApi(() => (member ? getGroupLeaderboard(id, range) : Promise.resolve(undefined)), [id, member, range, peopleKey], 'group-board');
  const history = useApi(() => (member ? getGroupHistory(id) : Promise.resolve(null)), [id, member, peopleKey], 'group-history');
  const plans = useApi(() => (member ? getMyPlans() : Promise.resolve([])), [member]);
  const me = useApi(() => getMyProfile(), [], 'my-profile'); // your real picture on the leaderboard
  const refresh = usePullToRefresh([groupApi, studying, board, history, plans]);

  const reloadGroup = groupApi.reload;
  const reloadStudying = studying.reload;
  const reloadBoard = board.reload;
  const reloadHistory = history.reload;
  useLiveNotifications(reloadGroup); // someone joined, left or was invited
  useLiveMessages(reloadGroup); // the chat's unread count
  // someone in it started or ended a session (friends' sessions arrive live; everyone's on the minute)
  useLiveSessions(
    useCallback(() => {
      reloadStudying();
      reloadBoard();
      reloadHistory();
    }, [reloadStudying, reloadBoard, reloadHistory]),
  );

  const [error, setError] = useState<Error>();
  const [inviting, setInviting] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [answering, setAnswering] = useState<'join' | 'decline'>();
  const [naming, setNaming] = useState<string | null>(null); // the draft while renaming
  const [savingName, setSavingName] = useState(false);

  // pages of history after the first
  // (the first page reloads live; the ones after it stay, and nothing shows twice)
  const [older, setOlder] = useState<{ sessions: GroupSession[]; next: string | null }[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const firstPage = history.data;
  const pages = firstPage ? [firstPage, ...older] : [];
  const seenSessions = new Set<string>();
  const sessions = pages.flatMap((p) => p.sessions).filter((s) => !seenSessions.has(s.sessionId) && !!seenSessions.add(s.sessionId));
  const next = pages.length ? pages[pages.length - 1].next : null;

  async function showMore() {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await getGroupHistory(id, next);
      setOlder((o) => [...o, page]);
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoadingMore(false);
    }
  }

  async function answer(join: boolean) {
    if (!group) return;
    setAnswering(join ? 'join' : 'decline');
    setError(undefined);
    try {
      await respondToGroup(group.id, join);
      if (join) reloadGroup();
      else router.back();
    } catch (e) {
      setError(e as Error);
    } finally {
      setAnswering(undefined);
    }
  }

  async function saveName() {
    if (!group || naming === null || savingName) return;
    if (naming.trim() === group.name) return setNaming(null);
    setSavingName(true);
    setError(undefined);
    try {
      await renameGroup(group.id, naming);
      setNaming(null);
      reloadGroup();
    } catch (e) {
      setError(e as Error);
    } finally {
      setSavingName(false);
    }
  }

  async function leave() {
    if (!group) return;
    const alone = group.memberCount <= 1;
    const ok = await confirm(
      `Leave ${group.name}?`,
      alone ? 'You’re the only one in it, so the group and its chat will be deleted.' : 'You’ll stop seeing its hours and chat. Someone in it can invite you back.',
      'Leave group',
    );
    if (!ok) return;
    setError(undefined);
    try {
      await leaveGroup(group.id);
      router.back();
    } catch (e) {
      setError(e as Error);
    }
  }

  async function remove(person: GroupMember) {
    if (!group) return;
    const first = person.name.split(' ')[0];
    const invite = person.status === 'invited';
    const ok = await confirm(
      invite ? `Take back ${first}’s invite?` : `Remove ${first} from ${group.name}?`,
      invite ? undefined : `${first} will stop seeing the group’s hours and chat.`,
      invite ? 'Remove invite' : 'Remove',
    );
    if (!ok) return;
    setError(undefined);
    try {
      await removeFromGroup(group.id, person.id);
      reloadGroup();
    } catch (e) {
      setError(e as Error);
    }
  }

  if (groupApi.error && !group) {
    return (
      <Screen style={{ paddingTop: 8 }}>
        <BackButton />
        <ErrorMessage error={groupApi.error} onRetry={reloadGroup} />
      </Screen>
    );
  }
  if (!group) {
    return (
      <Screen style={{ paddingTop: 8 }}>
        <BackButton />
        <ActivityIndicator color={colors.forest} style={{ marginTop: 40 }} />
      </Screen>
    );
  }

  const groupPlans = (plans.data ?? [])
    .filter((p) => p.group?.id === group.id && !isOver(p) && p.myStatus !== 'declined')
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());
  const nowStudying = studying.data ?? [];
  const total = (board.data ?? []).reduce((sum, e) => sum + e.hours, 0);
  const members = group.members.filter((m) => m.status === 'member');
  const invited = group.members.filter((m) => m.status === 'invited');
  const others = group.memberCount - 1;

  return (
    <Screen scroll style={{ paddingTop: 8, gap: 16 }} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <BackButton />

      {/* who the group is */}
      <View style={styles.top}>
        <GroupAvatar group={group} size={96} />
        {naming === null ? (
          <Pressable
            onPress={member ? () => setNaming(group.name) : undefined}
            disabled={!member}
            accessibilityRole={member ? 'button' : undefined}
            accessibilityLabel={member ? `${group.name}. Rename group.` : undefined}
            style={styles.nameRow}
          >
            <Heading mobileSize={30} style={{ flexShrink: 1, textAlign: 'center' }}>
              {group.name}
            </Heading>
            {member && <Ionicons name="create-outline" size={20} color={colors.sage} />}
          </Pressable>
        ) : (
          <View style={[styles.nameRow, { alignSelf: 'stretch' }]}>
            <TextInput
              value={naming}
              onChangeText={setNaming}
              autoFocus
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={saveName}
              accessibilityLabel="Group name"
              style={styles.nameInput}
            />
            <Squishy onPress={saveName} disabled={savingName} squish={0.9} accessibilityRole="button" style={styles.smallChip}>
              {savingName ? <ActivityIndicator color={colors.forest} /> : <AppText weight="semibold" size={13}>Save</AppText>}
            </Squishy>
            <Squishy onPress={() => setNaming(null)} squish={0.9} accessibilityRole="button" accessibilityLabel="Cancel renaming" hitSlop={6}>
              <Ionicons name="close" size={22} color={colors.mutedStrong} />
            </Squishy>
          </View>
        )}
        <AppText size={14} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
          {member
            ? `${others > 0 ? `You and ${others} ${others === 1 ? 'other' : 'others'}` : 'Just you so far'}${nowStudying.length ? ` · ${nowStudying.length} studying now` : ''}`
            : `${group.memberCount} ${group.memberCount === 1 ? 'person' : 'people'}`}
        </AppText>
      </View>
      <ErrorMessage error={error} />

      {member ? (
        <View style={styles.actions}>
          <Action icon="chatbubbles-outline" label="Chat" badge={group.unread} onPress={() => openChat(group.id)} />
          <Action icon="calendar-outline" label="Plan" onPress={() => setPlanning(true)} />
          <Action icon="person-add-outline" label="Invite" onPress={() => setInviting(true)} />
        </View>
      ) : (
        // invited: join or decline
        <View style={[styles.card, { gap: 10 }]}>
          <AppText size={15}>
            <AppText weight="bold" size={15}>{group.invitedBy?.name.split(' ')[0] ?? 'A friend'}</AppText> invited you to join.
          </AppText>
          <AppText size={13} color={colors.mutedStrong}>
            Everyone in it sees each other’s study hours and sessions, has a group chat, and makes plans together. Joining shares yours with them.
          </AppText>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Squishy onPress={() => answer(true)} disabled={!!answering} squish={0.94} accessibilityRole="button" style={[styles.answer, { backgroundColor: colors.primary }]}>
              {answering === 'join' ? <ActivityIndicator color={colors.onPrimary} /> : <AppText weight="bold" size={15} color={colors.onPrimary}>Join {group.name}</AppText>}
            </Squishy>
            <Squishy onPress={() => answer(false)} disabled={!!answering} squish={0.94} accessibilityRole="button" style={styles.answer}>
              {answering === 'decline' ? <ActivityIndicator color={colors.forest} /> : <AppText weight="bold" size={15}>Decline</AppText>}
            </Squishy>
          </View>
        </View>
      )}

      {member && (
        <>
          {/* studying now */}
          {nowStudying.length > 0 && (
            <Card title={<CardTitle text="Studying now" count={nowStudying.length} />}>
              {nowStudying.map((s, i) => (
                <Fragment key={s.id}>
                  {i > 0 && <View style={[styles.divider, { marginLeft: 58 }]} />}
                  <View style={styles.row}>
                    <PersonAvatar id={s.id} source={s.avatar} name={s.name} size={44} isYou={s.isYou} online />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <PersonName person={s} weight="bold" size={16} numberOfLines={1} />
                      <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
                        {s.spot}
                      </AppText>
                    </View>
                    <AppText weight="bold" size={14} color={colors.sage}>
                      {formatMinutes(s.minutes)}
                    </AppText>
                  </View>
                </Fragment>
              ))}
            </Card>
          )}

          {/* the group's leaderboard */}
          <View style={{ gap: 10 }}>
            <SegmentedControl options={RANGES} value={range} onChange={setRange} />
            {board.data && board.data.length > 1 && (
              <AppText size={14} color={colors.mutedStrong} style={{ paddingHorizontal: 4 }}>
                Together:{' '}
                <AppText weight="bold" size={14}>
                  {formatHours(total)}
                </AppText>{' '}
                {BOARD_TITLE[range].total}
              </AppText>
            )}
            <LeaderboardCard
              board={board.data}
              error={board.error}
              onRetry={board.reload}
              myAvatarUrl={me.data?.avatarUrl}
              title={BOARD_TITLE[range].title}
              note={BOARD_TITLE[range].note}
              averageLabel="Group average"
            />
          </View>

          {/* the group's plans */}
          <Card
            title={<CardTitle text="Plans" count={groupPlans.length} />}
            action={
              <Squishy onPress={() => setPlanning(true)} squish={0.88} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Make a plan for ${group.name}`} style={styles.chip}>
                <AppText weight="semibold" size={13}>
                  New plan
                </AppText>
              </Squishy>
            }
          >
            {groupPlans.length === 0 ? (
              <AppText color={colors.mutedStrong}>No plans coming up. Make one and everyone in the group is invited.</AppText>
            ) : (
              groupPlans.map((p, i) => (
                <Fragment key={p.id}>
                  {i > 0 && <View style={[styles.divider, { marginLeft: 58 }]} />}
                  <Pressable
                    onPress={() => router.push({ pathname: '/plan/[id]', params: { id: p.id } })}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.title}, ${dayAndTime(p)} at ${p.spot.shortName}`}
                    style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
                  >
                    <SquircleImage source={p.spot.image} style={{ width: 44, height: 44 }} r={10} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <AppText weight="bold" size={16} numberOfLines={1}>
                        {p.title}
                      </AppText>
                      <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
                        {dayAndTime(p)} · {p.spot.shortName} · {p.people.filter((x) => x.status === 'going').length} going
                      </AppText>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.mutedStrong} />
                  </Pressable>
                </Fragment>
              ))
            )}
          </Card>

          {/* everyone's sessions */}
          <Card title={<CardTitle text="History" />}>
            {history.error && !firstPage ? (
              <ErrorMessage error={history.error} onRetry={history.reload} />
            ) : !firstPage ? (
              <ActivityIndicator color={colors.forest} />
            ) : sessions.length === 0 ? (
              <AppText color={colors.mutedStrong}>No sessions yet. Lock in and you’ll be first.</AppText>
            ) : (
              <>
                {sessions.map((s, i) => (
                  <Fragment key={s.sessionId}>
                    {i > 0 && <View style={[styles.divider, { marginLeft: 54 }]} />}
                    <HistoryRow session={s} />
                  </Fragment>
                ))}
                {next && (
                  <Squishy onPress={showMore} disabled={loadingMore} squish={0.92} accessibilityRole="button" style={[styles.chip, { alignSelf: 'center', marginTop: 6 }]}>
                    {loadingMore ? <ActivityIndicator color={colors.forest} /> : <AppText weight="semibold" size={13}>Show more</AppText>}
                  </Squishy>
                )}
              </>
            )}
          </Card>
        </>
      )}

      {/* who's in it */}
      <Card title={<CardTitle text="People" count={group.memberCount} />}>
        {[...members, ...invited].map((m, i) => (
          <Fragment key={m.id}>
            {i > 0 && <View style={[styles.divider, { marginLeft: 58 }]} />}
            <MemberRow
              person={m}
              onRemove={member && !m.isYou && (group.isOwner || m.invitedByYou) ? () => remove(m) : undefined}
            />
          </Fragment>
        ))}
      </Card>

      {member && (
        <Squishy onPress={leave} squish={0.95} accessibilityRole="button" style={styles.leave}>
          <Ionicons name="exit-outline" size={20} color={colors.error} />
          <AppText weight="semibold" size={16} color={colors.error}>
            Leave group
          </AppText>
        </Squishy>
      )}

      {member && <InviteToGroupSheet group={group} visible={inviting} onClose={() => setInviting(false)} onInvited={reloadGroup} />}
      {member && (
        <NewPlanSheet
          visible={planning}
          groupId={group.id}
          onClose={() => setPlanning(false)}
          onCreated={(planId) => {
            plans.reload();
            router.push({ pathname: '/plan/[id]', params: { id: planId } });
          }}
        />
      )}
    </Screen>
  );
}

function Action({ icon, label, onPress, badge = 0 }: { icon: ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; badge?: number }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Squishy onPress={onPress} squish={0.92} accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} unread` : label} style={styles.action}>
      <View>
        <Ionicons name={icon} size={24} color={colors.forest} aria-hidden />
        {badge > 0 && (
          <View style={styles.badge}>
            <AppText weight="bold" size={10} color={colors.onPrimary}>
              {badge > 9 ? '9+' : badge}
            </AppText>
          </View>
        )}
      </View>
      <AppText weight="semibold" size={13}>
        {label}
      </AppText>
    </Squishy>
  );
}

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

function CardTitle({ text, count }: { text: string; count?: number }) {
  const colors = useColors();
  return (
    <AppText weight="bold" size={18}>
      {text}
      {!!count && (
        <AppText weight="bold" size={18} color={colors.sage}>
          {` ${count}`}
        </AppText>
      )}
    </AppText>
  );
}

// "Ryan studied 1h 20m", where and when, their topics, and their timelapse if you can watch it
// (yours or a friend's: timelapses stay friends-only)
function HistoryRow({ session: s }: { session: GroupSession }) {
  const colors = useColors();
  const styles = useStyles();
  const first = s.person.isYou ? 'You' : s.person.name.split(' ')[0];
  return (
    <View style={[styles.row, { alignItems: 'flex-start' }]}>
      <PersonAvatar id={s.person.id} source={s.person.avatar} name={s.person.name} size={40} isYou={s.person.isYou} />
      <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
        <AppText size={14}>
          <PersonName person={s.person} weight="bold" size={14}>{first}</PersonName> studied{' '}
          <AppText weight="bold" size={14}>{s.duration}</AppText>
        </AppText>
        <AppText size={12} color={colors.mutedStrong} numberOfLines={1}>
          {s.spot}
        </AppText>
        {s.topics.length > 0 && <TopicChips topics={s.topics} size={12} />}
        {s.canWatch && (
          <Squishy
            onPress={() => router.push({ pathname: '/timelapse/[id]', params: { id: s.sessionId, name: s.person.name } })}
            hitSlop={6}
            squish={0.9}
            accessibilityRole="button"
            accessibilityLabel={`Watch ${first === 'You' ? 'your' : `${first}’s`} timelapse`}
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
        {s.ago}
      </AppText>
    </View>
  );
}

function MemberRow({ person: m, onRemove }: { person: GroupMember; onRemove?: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const sub = [m.isOwner ? 'Owner' : null, m.status === 'invited' ? (m.invitedByYou ? 'Invited by you' : 'Invited') : null, m.username ? `@${m.username}` : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={[styles.row, m.status === 'invited' && { opacity: 0.7 }]}>
      <PersonAvatar id={m.id} source={m.avatar} name={m.name} size={44} isYou={m.isYou} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <PersonName person={m} weight="bold" size={16} numberOfLines={1} />
        {!!sub && (
          <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
            {sub}
          </AppText>
        )}
      </View>
      {onRemove && (
        <Squishy onPress={onRemove} squish={0.9} hitSlop={6} accessibilityRole="button" accessibilityLabel={m.status === 'invited' ? `Take back ${m.name}’s invite` : `Remove ${m.name}`} style={styles.smallChip}>
          <AppText weight="semibold" size={13}>
            Remove
          </AppText>
        </Squishy>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  top: { alignItems: 'center', gap: 6 },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 6 },
  nameInput: {
    flex: 1,
    height: 48,
    paddingHorizontal: 12,
    fontFamily: fonts.bold,
    fontSize: textSize(20),
    color: colors.forest,
    backgroundColor: colors.surface,
    ...squircle(radius.input),
  },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flex: 1, height: 70, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.surface, ...squircle(16) },
  badge: {
    position: 'absolute',
    top: -6,
    right: -12,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  card: { gap: 4, padding: CARD_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.surface },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 30, marginBottom: 4 },
  chip: { height: 30, justifyContent: 'center', paddingHorizontal: 12, ...squircle(concentric(CARD_RADIUS, CARD_PADDING)), backgroundColor: colors.ink(0.06) },
  smallChip: { height: 32, justifyContent: 'center', paddingHorizontal: 12, ...squircle(9), backgroundColor: colors.ink(0.06) },
  answer: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink(0.06), ...squircle(12) },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  divider: { height: 1, backgroundColor: colors.line },
  watch: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, height: 24 },
  leave: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, marginBottom: 12, backgroundColor: colors.surface, ...squircle(16) },
}));
