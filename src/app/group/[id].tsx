import { AppText } from '@/components/AppText';
import { Face } from '@/components/Initials';
import { AvatarCropSheet, NewPlanSheet } from '@/components/LazySheets';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { GlassSwitch } from '@/components/GlassSwitch';
import { GroupAvatar } from '@/components/groups/GroupAvatar';
import { GroupLinkCard } from '@/components/groups/GroupLinkCard';
import { InviteToGroupSheet } from '@/components/groups/GroupSheets';
import { Heading } from '@/components/Heading';
import { BackButton, goBack } from '@/components/IconButton';
import { LeaderboardCard } from '@/components/Leaderboard';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { dayAndTime } from '@/components/plans/PlansSection';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { SquircleImage } from '@/components/SquircleImage';
import { PillButton } from '@/components/PillButton';
import { EmojiPhotoSheet } from '@/components/groups/EmojiPhotoSheet';
import { Squishy } from '@/components/Squishy';
import { TopicChips } from '@/components/Topics';
import { fonts, makeStyles, radius, spacing, squircle, textSize, useColors } from '@/constants/theme';
import {
  acceptFriendRequest, answerJoinRequest, deleteGroup, getGroup, getGroupHistory, getGroupLeaderboard, getGroupStreak, getGroupStudying, getMyPlans,
  getMyProfile, leaveGroup, NOT_IN_GROUP, muteGroupActivity, removeFromGroup, removeGroupPhoto, renameGroup, respondToGroup, sendFriendRequest, setGroupPhoto,
  transferGroup, updateGroupSettings,
} from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { formatHours } from '@/lib/format';
import { useGroupLive } from '@/lib/groupLive';
import { inGroupChat, useLiveMessages, useLiveNotifications, useLiveSessions } from '@/lib/live';
import { ChatBubble } from '@/components/messages/MessagesButton';
import { isOver } from '@/lib/plans';
import { slide } from '@/lib/slide';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { Group, GroupJoinMode, GroupMember, GroupSession, HoursRange } from '@/types';
import Ionicons from '@/components/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { ComponentProps, Fragment, ReactNode, useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View, Platform } from 'react-native';
import { CountingMinutes } from '@/components/CountingMinutes';
import { attempt } from '@/lib/attempt';

const CARD_RADIUS = 20;
const CARD_PADDING = spacing.card;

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

const JOIN_MODES: { value: GroupJoinMode; label: string }[] = [
  { value: 'approve', label: 'Ask first' },
  { value: 'open', label: 'Anyone' },
];

const openChat = (id: string) => slide('forward', () => router.push({ pathname: '/messages/group/[id]', params: { id } }));

// A group's page, like a profile for the group:
//   - its photo (anyone in it picks one: tap it), its name (tap to rename), who's in it, its streak
//   - Chat (the group chat), Plan (a plan for everyone in it) and Invite (your friends)
//   - who's studying now, the group's leaderboard (week, month or all time) and everyone's sessions
//   - its plans, its invite link and QR code, people asking to join (Let in / No), everyone in it
//     ("Add friend" for people who aren't your friends yet), settings, Leave
//   - the owner: who joins with the link and how, "only I can invite", make someone else the owner,
//     remove people, delete the group
// Invited and not in it yet: who invited you, Join / Decline, and who's in it. Asked to join with
// the link: "Request sent", and Cancel. Everything else waits until you're in, because joining is
// what shares your hours with them.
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
  const streak = useApi(() => (member ? getGroupStreak(id) : Promise.resolve(null)), [id, member]);
  const me = useApi(() => getMyProfile(), [], 'my-profile'); // your real picture on the leaderboard
  const refresh = usePullToRefresh([groupApi, studying, board, history, plans, streak]);

  const reloadGroup = groupApi.reload;
  const reloadStudying = studying.reload;
  const reloadBoard = board.reload;
  const reloadHistory = history.reload;
  const reloadStreak = streak.reload;
  useLiveNotifications(reloadGroup); // someone joined, left, asked or was invited
  useLiveMessages(reloadGroup, inGroupChat(id)); // the chat's unread count
  // someone in it started or ended a session: the group's own live channel covers everyone in it,
  // friends or not (useLiveSessions also brings your own)
  const sessionsChanged = useCallback(() => {
    reloadStudying();
    reloadBoard();
    reloadHistory();
    reloadStreak();
  }, [reloadStudying, reloadBoard, reloadHistory, reloadStreak]);
  useLiveSessions(sessionsChanged);
  useGroupLive(member ? id : undefined, { onSession: sessionsChanged });

  const [error, setError] = useState<Error>();
  const [inviting, setInviting] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [answering, setAnswering] = useState<'join' | 'decline'>();
  const [naming, setNaming] = useState<string | null>(null); // the draft while renaming
  const [savingName, setSavingName] = useState(false);
  const [photoMenu, setPhotoMenu] = useState(false);
  const [photoDraft, setPhotoDraft] = useState<string>();
  const [emojiPhoto, setEmojiPhoto] = useState(false);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [personMenu, setPersonMenu] = useState<GroupMember | null>(null); // the owner's ⋯ on someone

  // pages of history after the first
  // (the first page reloads live; the ones after it stay, and nothing shows twice)
  const [older, setOlder] = useState<{ sessions: GroupSession[]; next: string | null }[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [allPeople, setAllPeople] = useState(false); // People too
  const [allHistory, setAllHistory] = useState(false); // History shows the latest few until "See all"
  const firstPage = history.data;
  const pages = firstPage ? [firstPage, ...older] : [];
  const seenSessions = new Set<string>();
  const sessions = pages.flatMap((p) => p.sessions).filter((s) => !seenSessions.has(s.sessionId) && !!seenSessions.add(s.sessionId));
  const next = pages.length ? pages[pages.length - 1].next : null;

  async function showMore() {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    await attempt(async () => {
      const page = await getGroupHistory(id, next);
      setOlder((o) => [...o, page]);
    }, (e) => {
      setError(e as Error);
    }, () => {
      setLoadingMore(false);
    });
  }

  async function answer(join: boolean) {
    if (!group) return;
    setAnswering(join ? 'join' : 'decline');
    setError(undefined);
    await attempt(async () => {
      await respondToGroup(group.id, join);
      if (join) reloadGroup();
      else goBack('/friends');
    }, (e) => {
      setError(e as Error);
    }, () => {
      setAnswering(undefined);
    });
  }

  async function saveName() {
    if (!group || naming === null || savingName) return;
    if (naming.trim() === group.name) return setNaming(null);
    setSavingName(true);
    setError(undefined);
    await attempt(async () => {
      await renameGroup(group.id, naming);
      setNaming(null);
      reloadGroup();
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSavingName(false);
    });
  }

  async function pickPhoto() {
    setPhotoMenu(false);
    setError(undefined);
    await attempt(async () => {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (!result.canceled) setPhotoDraft(result.assets[0].uri);
    }, (e) => {
      setError(e as Error);
    });
  }

  async function savePhoto(save: () => Promise<unknown>) {
    setSavingPhoto(true);
    setError(undefined);
    await attempt(async () => {
      await save();
      reloadGroup();
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSavingPhoto(false);
    });
  }

  async function removePhoto() {
    setPhotoMenu(false);
    if (!group || !(await confirm('Remove the group photo?', 'The group goes back to showing two of the people in it.', 'Remove'))) return;
    savePhoto(() => removeGroupPhoto(group.id));
  }

  // anything that changes the group, then reload it
  // one owner action at a time: a double tap would send it twice, and the second one fails
  const running = useRef(false);
  async function run(action: () => Promise<unknown>) {
    if (running.current) return;
    running.current = true;
    setError(undefined);
    await attempt(async () => {
      await action();
      reloadGroup();
    }, (e) => {
      setError(e as Error);
    }, () => {
      running.current = false;
    });
  }

  async function cancelRequest() {
    if (!group || running.current) return;
    running.current = true; // stays set on success: we're leaving the page
    setError(undefined);
    await attempt(async () => {
      await leaveGroup(group.id);
      goBack('/friends');
    }, (e) => {
      running.current = false;
      setError(e as Error);
    });
  }

  async function makeOwner(person: GroupMember) {
    if (!group) return;
    const first = person.name.split(' ')[0];
    const ok = await confirm(
      `Make ${first} the owner?`,
      `They’ll be able to remove people and delete the group. You’ll still be in it.`,
      `Make ${first} owner`,
    );
    if (ok) run(() => transferGroup(group.id, person.id));
  }

  async function removeGroup() {
    if (!group) return;
    const ok = await confirm(
      `Delete ${group.name}?`,
      'The group and its chat are gone for everyone. Plans stay. This can’t be undone.',
      'Delete group',
    );
    if (!ok) return;
    setError(undefined);
    await attempt(async () => {
      await deleteGroup(group.id);
      goBack('/friends');
    }, (e) => {
      setError(e as Error);
    });
  }

  async function leave() {
    if (!group) return;
    const alone = group.memberCount <= 1;
    const ok = await confirm(
      `Leave ${group.name}?`,
      alone
        ? 'You’re the last one in it, so it’ll be deleted.'
        : `You won’t see its hours or chat anymore.${group.isOwner ? ' Whoever’s been in it longest becomes the owner.' : ''}`,
      'Leave group',
    );
    if (!ok) return;
    setError(undefined);
    await attempt(async () => {
      await leaveGroup(group.id);
      goBack('/friends');
    }, (e) => {
      setError(e as Error);
    });
  }

  async function remove(person: GroupMember) {
    if (!group) return;
    const first = person.name.split(' ')[0];
    const invite = person.status === 'invited';
    const ok = await confirm(
      invite ? `Uninvite ${first}?` : `Remove ${first} from ${group.name}?`,
      invite ? undefined : `${first} will stop seeing the group’s hours and chat.`,
      invite ? 'Uninvite' : 'Remove',
    );
    if (!ok) return;
    setError(undefined);
    await attempt(async () => {
      await removeFromGroup(group.id, person.id);
      reloadGroup();
    }, (e) => {
      setError(e as Error);
    });
  }

  // left, removed, or the group was deleted: don't keep showing the copy from before
  if (groupApi.error && (!group || groupApi.error.message === NOT_IN_GROUP)) {
    return (
      <Screen style={{ paddingTop: 8 }}>
        <BackButton fallback="/friends" />
        <ErrorMessage error={groupApi.error} onRetry={reloadGroup} />
      </Screen>
    );
  }
  if (!group) {
    return (
      <Screen style={{ paddingTop: 8 }}>
        <BackButton fallback="/friends" />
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
  const asking = group.members.filter((m) => m.status === 'requested');
  const others = group.memberCount - 1;
  const streakDays = streak.data?.days ?? 0;

  return (
    <Screen scroll style={{ paddingTop: 8 }} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <BackButton fallback="/friends" />

      {/* who the group is */}
      <View style={styles.top}>
        <Pressable
          onPress={member ? () => setPhotoMenu(true) : undefined}
          disabled={!member || savingPhoto}
          accessibilityRole={member ? 'button' : undefined}
          accessibilityLabel={member ? (group.photo ? 'Change the group photo' : 'Add a group photo') : undefined}
          style={({ pressed }) => [pressed && { opacity: 0.7 }]}
        >
          <GroupAvatar group={group} size={96} />
          {member && (
            <View style={styles.cameraBadge} aria-hidden>
              {savingPhoto ? <ActivityIndicator color={colors.onPrimary} size="small" /> : <Ionicons name="camera" size={15} color={colors.onPrimary} />}
            </View>
          )}
        </Pressable>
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
            <PillButton onPress={saveName} disabled={savingName} accessibilityRole="button" style={styles.smallChip}>
              {savingName ? <ActivityIndicator color={colors.forest} /> : <AppText weight="semibold" size={13}>Save</AppText>}
            </PillButton>
            <Squishy onPress={() => setNaming(null)} squish={0.9} accessibilityRole="button" accessibilityLabel="Cancel renaming" hitSlop={6}>
              <Ionicons name="close" size={22} color={colors.mutedStrong} />
            </Squishy>
          </View>
        )}
        <AppText size={14} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
          {member
            ? `${others > 0 ? `You and ${others} ${others === 1 ? 'other' : 'others'}` : 'Just you so far'}${invited.length ? ` · ${invited.length} invited` : ''}${nowStudying.length ? ` · ${nowStudying.length} studying now` : ''}`
            : `${group.memberCount} ${group.memberCount === 1 ? 'person' : 'people'}`}
        </AppText>
        {/* everyone's faces, so it's obvious who's in it and who's invited (the group photo only fits two):
            people in it first, then the invited ones faded, then +N */}
        {member && members.length + invited.length > 1 && (
          // tap: down to People, where everyone in it and everyone invited is listed
          <Pressable
            onPress={() => {
              setAllPeople(true); // the faces stand for everyone: show the whole list
              requestAnimationFrame(() => Platform.OS === 'web' && document.getElementById('group-people')?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
            }}
            accessibilityRole="button"
            accessibilityLabel={`${members.length} in the group, ${invited.length} invited. See everyone.`}
            style={styles.faces}
          >
            {[...members.filter((m) => !m.isYou), ...members.filter((m) => m.isYou), ...invited].slice(0, FACES).map((m, i) => (
              <Face
                key={m.id}
                source={m.avatar}
                name={m.name}
                id={m.id}
                size={30}
                style={[styles.face, i > 0 && { marginLeft: -8 }, m.status === 'invited' && { opacity: 0.5 }]}
              />
            ))}
            {members.length + invited.length > FACES && (
              <View style={[styles.face, styles.moreFaces, { marginLeft: -8 }]}>
                <AppText weight="bold" size={11} color={colors.forest}>+{members.length + invited.length - FACES}</AppText>
              </View>
            )}
          </Pressable>
        )}
        {member && streakDays > 0 && (
          <View style={styles.streak} accessibilityLabel={`${streakDays}-day streak`}>
            <AppText size={14} weight="bold">
              🔥 {streakDays}-day streak
            </AppText>
            {!streak.data?.today && (
              <AppText size={13} color={colors.mutedStrong}>
                · study today to keep it
              </AppText>
            )}
          </View>
        )}
      </View>
      <ErrorMessage error={error} />

      {member ? (
        <View style={styles.actions}>
          <Action icon="chat" label="Chat" badge={group.unread} onPress={() => openChat(group.id)} />
          <Action icon="calendar-outline" label="Plan" onPress={() => setPlanning(true)} />
          {group.canInvite && <Action icon="person-add-outline" label="Invite" onPress={() => setInviting(true)} />}
        </View>
      ) : group.myStatus === 'requested' ? (
        <View style={[styles.card, { gap: 10 }]}>
          <AppText size={15} weight="semibold">
            Request sent
          </AppText>
          <AppText size={13} color={colors.mutedStrong}>
            You’ll be in as soon as the owner lets you in.
          </AppText>
          <PillButton onPress={cancelRequest} accessibilityRole="button" style={styles.answer}>
            <AppText weight="bold" size={15}>Cancel request</AppText>
          </PillButton>
        </View>
      ) : (
        // invited: join or decline
        <View style={[styles.card, { gap: 10 }]}>
          <AppText size={15}>
            <AppText weight="bold" size={15}>{group.invitedBy?.name.split(' ')[0] ?? 'A friend'}</AppText> invited you to join.
          </AppText>
          <AppText size={13} color={colors.mutedStrong}>
            Everyone in the group can see each other’s study hours.
          </AppText>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <PillButton tone="primary" onPress={() => answer(true)} disabled={!!answering} accessibilityRole="button" style={styles.answer}>
              {answering === 'join' ? <ActivityIndicator color={colors.onPrimary} /> : <AppText weight="bold" size={15} color={colors.onPrimary}>Join</AppText>}
            </PillButton>
            <PillButton onPress={() => answer(false)} disabled={!!answering} accessibilityRole="button" style={styles.answer}>
              {answering === 'decline' ? <ActivityIndicator color={colors.forest} /> : <AppText weight="bold" size={15}>Decline</AppText>}
            </PillButton>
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
                    <AppText weight="bold" size={14} color={colors.mutedStrong}>
                      <CountingMinutes minutes={s.minutes} />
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

          {/* people asking to join with the link */}
          {group.canInvite && asking.length > 0 && (
            <Card title={<CardTitle text="Asking to join" count={asking.length} />}>
              {asking.map((m, i) => (
                <Fragment key={m.id}>
                  {i > 0 && <View style={[styles.divider, { marginLeft: 58 }]} />}
                  <View style={styles.row}>
                    <PersonAvatar id={m.id} source={m.avatar} name={m.name} size={44} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <PersonName person={m} weight="bold" size={16} numberOfLines={1} />
                      <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
                        {[m.friend === 'friends' ? 'Your friend' : null, m.askedAgo].filter(Boolean).join(' · ')}
                      </AppText>
                    </View>
                    <PillButton tone="primary" onPress={() => run(() => answerJoinRequest(group.id, m.id, true))} accessibilityRole="button" accessibilityLabel={`Let ${m.name} in`} style={styles.smallChip}>
                      <AppText weight="bold" size={13} color={colors.onPrimary}>Let in</AppText>
                    </PillButton>
                    <PillButton onPress={() => run(() => answerJoinRequest(group.id, m.id, false))} accessibilityRole="button" accessibilityLabel={`Don’t let ${m.name} in`} style={styles.smallChip}>
                      <AppText weight="semibold" size={13}>No</AppText>
                    </PillButton>
                  </View>
                </Fragment>
              ))}
            </Card>
          )}

          {/* the group's plans */}
          <Card
            title={<CardTitle text="Plans" count={groupPlans.length} />}
            action={
              <PillButton tone="primary" onPress={() => setPlanning(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Make a plan for ${group.name}`} style={styles.newButton}>
                <Ionicons name="add" size={16} color={colors.onPrimary} />
                <AppText weight="bold" size={13} color={colors.onPrimary}>
                  New plan
                </AppText>
              </PillButton>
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
                {(allHistory ? sessions : sessions.slice(0, HISTORY_PREVIEW)).map((s, i) => (
                  <Fragment key={s.sessionId}>
                    {i > 0 && <View style={[styles.divider, { marginLeft: 54 }]} />}
                    <HistoryRow session={s} />
                  </Fragment>
                ))}
                {!allHistory && (sessions.length > HISTORY_PREVIEW || next) && (
                  <PillButton onPress={() => setAllHistory(true)} accessibilityRole="button" style={[styles.chip, { alignSelf: 'center', marginTop: 6 }]}>
                    <AppText weight="semibold" size={13}>See all</AppText>
                  </PillButton>
                )}
                {allHistory && next && (
                  <PillButton onPress={showMore} disabled={loadingMore} accessibilityRole="button" style={[styles.chip, { alignSelf: 'center', marginTop: 6 }]}>
                    {loadingMore ? <ActivityIndicator color={colors.forest} /> : <AppText weight="semibold" size={13}>Show more</AppText>}
                  </PillButton>
                )}
                {allHistory && !next && sessions.length > HISTORY_PREVIEW && (
                  <PillButton onPress={() => setAllHistory(false)} accessibilityRole="button" style={[styles.chip, { alignSelf: 'center', marginTop: 6 }]}>
                    <AppText weight="semibold" size={13}>Show less</AppText>
                  </PillButton>
                )}
              </>
            )}
          </Card>
        </>
      )}

      {member && group.canInvite && <GroupLinkCard group={group} />}

      {/* who's in it (the faces at the top scroll here: nativeID is the element's id on the web) */}
      <View nativeID="group-people" style={{ scrollMarginTop: 16 } as object}>
      <Card title={<CardTitle text="People" count={members.length + invited.length} />}>
        {(allPeople ? [...members, ...invited] : [...members, ...invited].slice(0, PEOPLE_PREVIEW)).map((m, i) => (
          <Fragment key={m.id}>
            {i > 0 && <View style={[styles.divider, { marginLeft: 58 }]} />}
            <MemberRow
              person={m}
              canAddFriend={member}
              onFriend={(action) => run(() => (action === 'accept' ? acceptFriendRequest(m.id) : sendFriendRequest(m.id)))}
              // the owner: ⋯ (make owner, remove); whoever invited someone: take the invite back
              onMore={member && group.isOwner && !m.isYou ? () => setPersonMenu(m) : undefined}
              onRemove={member && !group.isOwner && !m.isYou && m.invitedByYou ? () => remove(m) : undefined}
            />
          </Fragment>
        ))}
        {members.length + invited.length > PEOPLE_PREVIEW && (
          <PillButton onPress={() => setAllPeople(!allPeople)} accessibilityRole="button" style={[styles.chip, { alignSelf: 'center', marginTop: 6 }]}>
            <AppText weight="semibold" size={13}>{allPeople ? 'Show less' : `See all ${members.length + invited.length}`}</AppText>
          </PillButton>
        )}
      </Card>
      </View>

      {member && <SettingsCard group={group} onChange={run} />}

      {member && (
        <View style={{ gap: 10, marginBottom: 12 }}>
          <PillButton onPress={leave} accessibilityRole="button" style={styles.leave}>
            <Ionicons name="exit-outline" size={20} color={colors.error} />
            <AppText weight="semibold" size={16} color={colors.error}>
              Leave group
            </AppText>
          </PillButton>
          {group.isOwner && (
            <PillButton onPress={removeGroup} accessibilityRole="button" style={styles.leave}>
              <Ionicons name="trash-outline" size={20} color={colors.error} />
              <AppText weight="semibold" size={16} color={colors.error}>
                Delete group
              </AppText>
            </PillButton>
          )}
        </View>
      )}

      {/* the owner's ⋯ on someone */}
      <BottomSheet visible={!!personMenu} title={personMenu?.name ?? ''} onClose={() => setPersonMenu(null)}>
        {personMenu?.status === 'member' && (
          <SheetAction
            icon="ribbon-outline"
            label={`Make ${personMenu.name.split(' ')[0]} the owner`}
            onPress={() => {
              const p = personMenu;
              setPersonMenu(null);
              if (p) makeOwner(p);
            }}
          />
        )}
        {personMenu && (
          <SheetAction
            icon="person-remove-outline"
            label={personMenu.status === 'invited' ? 'Uninvite' : `Remove from ${group.name}`}
            danger
            onPress={() => {
              const p = personMenu;
              setPersonMenu(null);
              if (p) remove(p);
            }}
          />
        )}
      </BottomSheet>

      {/* the photo */}
      <BottomSheet visible={photoMenu} title="Group photo" onClose={() => setPhotoMenu(false)}>
        <SheetAction icon="image-outline" label={group.photo ? 'Choose a new photo' : 'Choose a photo'} onPress={pickPhoto} />
        <SheetAction icon="happy-outline" label="Emoji" onPress={() => {
          setPhotoMenu(false);
          setEmojiPhoto(true);
        }} />
        {group.photo && <SheetAction icon="trash-outline" label="Remove photo" danger onPress={removePhoto} />}
      </BottomSheet>
      <EmojiPhotoSheet
        visible={emojiPhoto}
        onClose={() => setEmojiPhoto(false)}
        onSave={(photo) => {
          setEmojiPhoto(false);
          savePhoto(() => setGroupPhoto(group.id, photo));
        }}
      />
      {photoDraft && (
        <AvatarCropSheet
          uri={photoDraft}
          onClose={() => setPhotoDraft(undefined)}
          onSave={(photo) => {
            setPhotoDraft(undefined);
            savePhoto(() => setGroupPhoto(group.id, photo));
          }}
        />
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

// icon 'chat': the speech bubble of the Messages button in the header, so chat looks the same everywhere
function Action({ icon, label, onPress, badge = 0 }: { icon: ComponentProps<typeof Ionicons>['name'] | 'chat'; label: string; onPress: () => void; badge?: number }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Squishy onPress={onPress} squish={0.92} accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} unread` : label} style={styles.action}>
      <View>
        {icon === 'chat' ? <ChatBubble size={24} color={colors.forest} /> : <Ionicons name={icon} size={24} color={colors.forest} aria-hidden />}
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

const PEOPLE_PREVIEW = 5; // people shown in People before "See all"
const HISTORY_PREVIEW = 3; // sessions shown in History before "See all"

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
        <AppText weight="bold" size={18} color={colors.mutedStrong}>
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
      <AppText size={12} color={colors.mutedStrong}>
        {s.ago}
      </AppText>
    </View>
  );
}

type MemberRowProps = {
  person: GroupMember;
  canAddFriend: boolean;
  onFriend: (action: 'add' | 'accept') => Promise<unknown>;
  onMore?: () => void;
  onRemove?: () => void;
};

// Someone in the group: "Add friend" if you aren't friends yet (being in a group together is a
// good reason to), and the owner's ⋯.
function MemberRow({ person: m, canAddFriend, onFriend, onMore, onRemove }: MemberRowProps) {
  const colors = useColors();
  const styles = useStyles();
  const [busy, setBusy] = useState(false);
  const sub = [m.isOwner ? 'Owner' : null, m.status === 'invited' ? (m.invitedByYou ? 'Invited by you' : 'Invited') : null, m.username ? `@${m.username}` : null]
    .filter(Boolean)
    .join(' · ');
  const friendAction = !canAddFriend || m.isYou ? null : m.friend === 'none' ? 'add' : m.friend === 'received' ? 'accept' : null;

  async function befriend() {
    if (!friendAction || busy) return;
    setBusy(true);
    await onFriend(friendAction);
    setBusy(false);
  }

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
      {friendAction && (
        <PillButton tone="primary" onPress={befriend} disabled={busy} hitSlop={6} accessibilityRole="button" accessibilityLabel={friendAction === 'accept' ? `Accept ${m.name}’s friend request` : `Add ${m.name} as a friend`} style={styles.smallChip}>
          {busy ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <AppText weight="bold" size={13} color={colors.onPrimary}>
              {friendAction === 'accept' ? 'Accept' : 'Add friend'}
            </AppText>
          )}
        </PillButton>
      )}
      {canAddFriend && m.friend === 'sent' && (
        <AppText size={13} color={colors.mutedStrong}>
          Requested
        </AppText>
      )}
      {onRemove && (
        <PillButton onPress={onRemove} hitSlop={6} accessibilityRole="button" accessibilityLabel={m.status === 'invited' ? `Uninvite ${m.name}` : `Remove ${m.name}`} style={styles.smallChip}>
          <AppText weight="semibold" size={13}>
            {m.status === 'invited' ? 'Uninvite' : 'Remove'}
          </AppText>
        </PillButton>
      )}
      {onMore && (
        <Squishy onPress={onMore} squish={0.9} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Options for ${m.name}`} style={styles.more}>
          <Ionicons name="ellipsis-horizontal" size={18} color={colors.mutedStrong} />
        </Squishy>
      )}
    </View>
  );
}

function SheetAction({ icon, label, danger = false, onPress }: { icon: ComponentProps<typeof Ionicons>['name']; label: string; danger?: boolean; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.sheetRow, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icon} size={22} color={danger ? colors.error : colors.forest} aria-hidden />
      <AppText weight="semibold" size={17} color={danger ? colors.error : colors.forest}>
        {label}
      </AppText>
    </Pressable>
  );
}

// Settings: your own (hide "locked in" lines), and the owner's (how the link works, who invites)
function SettingsCard({ group, onChange }: { group: Group; onChange: (action: () => Promise<unknown>) => Promise<void> }) {
  const colors = useColors();
  const styles = useStyles();
  // shown right away; the reload confirms them
  const [mute, setMute] = useState(group.muteActivity);
  const [mode, setMode] = useState(group.joinMode);
  const [ownerOnly, setOwnerOnly] = useState(group.ownerOnlyInvites);
  return (
    <Card title={<CardTitle text="Settings" />}>
      <View style={styles.settingRow}>
        <View style={{ flex: 1 }}>
          <AppText weight="semibold" size={15}>
            Lock-ins in chat
          </AppText>
          <AppText size={13} color={colors.mutedStrong}>
            “Ryan locked in at Van Pelt”
          </AppText>
        </View>
        <GlassSwitch
          value={!mute}
          accessibilityLabel="Lock-ins in chat"
          onValueChange={(on) => {
            setMute(!on);
            onChange(() => muteGroupActivity(group.id, !on));
          }}
        />
      </View>
      {group.isOwner && (
        <>
          <View style={styles.divider} />
          <View style={{ gap: 8, paddingVertical: 10 }}>
            <AppText weight="semibold" size={15}>
              Who can join with the link
            </AppText>
            <SegmentedControl
              options={JOIN_MODES}
              value={mode}
              onChange={(value) => {
                setMode(value);
                onChange(() => updateGroupSettings(group.id, { joinMode: value }));
              }}
            />
          </View>
          <View style={styles.divider} />
          <View style={styles.settingRow}>
            <View style={{ flex: 1 }}>
              <AppText weight="semibold" size={15}>
                Only you can invite
              </AppText>
              <AppText size={13} color={colors.mutedStrong}>
                Hides the link from everyone else
              </AppText>
            </View>
            <GlassSwitch
              value={ownerOnly}
              accessibilityLabel="Only you can invite"
              onValueChange={(on) => {
                setOwnerOnly(on);
                onChange(() => updateGroupSettings(group.id, { ownerOnlyInvites: on }));
              }}
            />
          </View>
        </>
      )}
    </Card>
  );
}

const FACES = 6; // faces under the group's name before +N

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
  chip: { height: 30, justifyContent: 'center', paddingHorizontal: 12 },
  newButton: { height: 30, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 9, paddingRight: 12 },
  smallChip: { height: 30, justifyContent: 'center', paddingHorizontal: 12 },
  answer: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  divider: { height: 1, backgroundColor: colors.line },
  watch: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, height: 24 },
  leave: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52 },
  more: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  faces: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  face: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: colors.cream, backgroundColor: colors.sageTint },
  moreFaces: { alignItems: 'center', justifyContent: 'center' },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.cream,
  },
}));
