import { AppText } from '@/components/AppText';
import { GuestChip } from './GuestChip';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { PillButton } from '@/components/PillButton';
import { Squishy } from '@/components/Squishy';
import { tint } from '@/components/Topics';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { createPlan, createTopic, getFriends, getMyGroups, getMyProfile, getMyTopics, getSpots, inviteToGroup } from '@/lib/api';
import { confirm, notice } from '@/lib/confirm';
import { listNames, nextPlanStart, nextSevenDays, planStartOnDay, sameDay } from '@/lib/plans';
import { withDistances } from '@/lib/spots';
import { useApi } from '@/lib/useApi';
import { useMyLocation } from '@/lib/useMyLocation';
import type { Friend, Group } from '@/types';
import Ionicons from '@/components/Ionicons';
import { ReactNode, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { PlanTimeWheels } from './PlanTimeWheels';
import { attempt } from '@/lib/attempt';

const DEFAULT_LENGTH = 60; // minutes
const MAX_TOPICS = 5;

type Props = {
  visible: boolean;
  onClose: () => void;
  onCreated: (planId: string) => void;
  friendId?: string; // start with this friend picked
  groupId?: string; // start with this group picked (everyone in it invited)
};

// "New plan": four quick picks (where, when, what for, who), then Send.
// Your usual spot comes first; nothing has to be typed.
// Who: your groups come first. Picking one invites everyone in it (friends or not), makes it the
// group's plan (its card goes in the group chat), and inviting friends who aren't in the group asks
// whether to add them to the group too.
export function NewPlanSheet({ visible, onClose, onCreated, friendId, groupId }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const here = useMyLocation();
  // loaded each time the sheet opens
  const spots = useApi(() => (visible ? getSpots() : Promise.resolve(null)), [visible]);
  const friends = useApi(() => (visible ? getFriends() : Promise.resolve(null)), [visible]);
  const topics = useApi(() => (visible ? getMyTopics() : Promise.resolve(null)), [visible]);
  const me = useApi(() => (visible ? getMyProfile() : Promise.resolve(null)), [visible]);
  const groups = useApi(() => (visible ? getMyGroups() : Promise.resolve(null)), [visible]);

  const [spotId, setSpotId] = useState<string>();
  const [start, setStart] = useState(nextPlanStart);
  const [length, setLength] = useState(DEFAULT_LENGTH);
  const [topicIds, setTopicIds] = useState<string[]>([]); // yours: friends pick their own on the plan
  const [newTopic, setNewTopic] = useState<string>(); // undefined = not typing one
  const [guestIds, setGuestIds] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [pickedGroup, setPickedGroup] = useState<string>();
  const [seededGroup, setSeededGroup] = useState<string>(); // the group whose people were picked when it opened
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<Error>();

  // each time it opens: start over
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setSpotId(undefined);
      setStart(nextPlanStart());
      setLength(DEFAULT_LENGTH);
      setTopicIds([]);
      setNewTopic(undefined);
      setGuestIds(friendId ? [friendId] : []);
      setTitle('');
      setPickedGroup(groupId);
      setSeededGroup(undefined);
      setError(undefined);
    }
  }

  // your groups (not invites), and everyone in them who isn't you
  const groupList: Group[] = (groups.data ?? []).filter((g) => g.myStatus === 'member');
  const chosenGroup = groupList.find((g) => g.id === pickedGroup);
  const groupPeople = (g: Group | undefined) => (g?.members ?? []).filter((m) => m.status === 'member' && !m.isYou).map((m) => m.id);
  // opened from a group's page: once its people are loaded, they're all picked
  if (visible && groupId && chosenGroup?.id === groupId && seededGroup !== groupId) {
    setSeededGroup(groupId);
    setGuestIds((ids) => [...new Set([...ids, ...groupPeople(chosenGroup)])]);
  }

  // your usual spot first, then the closest
  const defaultSpotId = me.data?.defaultSpotId ?? null;
  const spotList = spots.data
    ? (() => {
        const sorted = withDistances(spots.data, here);
        const usual = sorted.find((s) => s.id === defaultSpotId);
        return usual ? [usual, ...sorted.filter((s) => s !== usual)] : sorted;
      })()
    : null;
  const chosenSpot = spotList?.find((s) => s.id === (spotId ?? spotList[0]?.id));

  const now = new Date();
  const startsAt = new Date(start);

  const topicList = topics.data ?? [];
  const chosenTopics = topicIds.map((id) => topicList.find((t) => t.id === id)).filter((t) => !!t);
  const friendList = friends.data ?? [];
  // people you can invite: your friends, and everyone in the group you picked
  const friendIds = new Set(friendList.map((f) => f.id));
  const strangers: Friend[] = (chosenGroup?.members ?? [])
    .filter((m) => m.status === 'member' && !m.isYou && !friendIds.has(m.id))
    .map((m) => ({ id: m.id, name: m.name, username: m.username, avatar: m.avatar }));
  const people = [...strangers, ...friendList];
  const guestNames = people.filter((f) => guestIds.includes(f.id)).map((f) => f.name.split(' ')[0]);
  const inChosenGroup = new Set((chosenGroup?.members ?? []).map((m) => m.id)); // members and invites
  const outsideGroup = chosenGroup ? friendList.filter((f) => guestIds.includes(f.id) && !inChosenGroup.has(f.id)) : [];
  const suggestedTitle = chosenTopics.length ? chosenTopics.map((t) => t.name).join(' + ').slice(0, 60) : chosenSpot ? `Study at ${chosenSpot.shortName}` : 'Study plan';

  function toggleTopic(id: string) {
    setError(undefined);
    if (topicIds.includes(id)) return setTopicIds(topicIds.filter((x) => x !== id));
    if (topicIds.length >= MAX_TOPICS) return setError(new Error(`Pick at most ${MAX_TOPICS} topics`));
    setTopicIds([...topicIds, id]);
  }

  function toggleGuest(id: string) {
    setGuestIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  // picking a group invites everyone in it; picking it again (or another one) takes back the
  // people who came only with it (your friends you picked yourself stay)
  function toggleGroup(g: Group) {
    const leaving = chosenGroup ? groupPeople(chosenGroup) : [];
    const keep = (ids: string[]) => ids.filter((id) => !leaving.includes(id) || friendIds.has(id));
    if (chosenGroup?.id === g.id) {
      setGuestIds((ids) => keep(ids).filter((id) => !groupPeople(g).includes(id)));
      setPickedGroup(undefined);
      return;
    }
    setGuestIds((ids) => [...new Set([...keep(ids), ...groupPeople(g)])]);
    setPickedGroup(g.id);
  }

  async function addTopic() {
    if (!newTopic?.trim()) return setNewTopic(undefined);
    setError(undefined);
    await attempt(async () => {
      const topic = await createTopic(newTopic);
      setTopicIds((ids) => (ids.includes(topic.id) || ids.length >= MAX_TOPICS ? ids : [...ids, topic.id]));
      setNewTopic(undefined);
      topics.reload();
    }, (e) => {
      setError(e as Error);
    });
  }

  async function send() {
    if (sending) return;
    setError(undefined);
    if (!chosenSpot) return setError(new Error('Pick a spot'));
    const endsAt = new Date(start + length * 60_000);
    // friends you invited who aren't in the plan's group: add them to the group too?
    const alsoToGroup = chosenGroup && chosenGroup.canInvite && outsideGroup.length > 0
      && await confirm(
        `Add ${listNames(outsideGroup.map((f) => f.name.split(' ')[0]))} to ${chosenGroup.name} too?`,
        `They’re invited to the plan either way.`,
        `Add to ${chosenGroup.name}`,
        'Just the plan',
      );
    setSending(true);
    await attempt(async () => {
      const id = await createPlan({
        spotId: chosenSpot.id,
        title: title.trim() || suggestedTitle,
        startsAt,
        endsAt,
        topicIds,
        guestIds,
        groupId: chosenGroup?.id,
      });
      // the plan is made: a failed group invite doesn't undo it, but say so (they can be invited from the group)
      let groupFailed = false;
      if (alsoToGroup) await inviteToGroup(chosenGroup.id, outsideGroup.map((f) => f.id)).catch(() => (groupFailed = true));
      onClose();
      onCreated(id);
      if (groupFailed && chosenGroup) {
        void notice('Plan made', `Couldn’t add them to ${chosenGroup.name}. You can invite them from the group’s page.`);
      }
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSending(false);
    });
  }

  const loading = !spotList || !friends.data || !topics.data;
  const loadError = spots.error ?? friends.error ?? topics.error;

  return (
    <BottomSheet visible={visible} title="New plan" onClose={onClose}>
      {loading ? (
        loadError ? (
          <ErrorMessage
            error={loadError}
            onRetry={() => {
              spots.reload();
              friends.reload();
              topics.reload();
            }}
          />
        ) : (
          // as tall as the loaded sheet (the picks + the Send button), so it doesn't jump when they arrive
          <ActivityIndicator color={colors.forest} style={{ height: height * 0.62 + 64 }} />
        )
      ) : (
        <>
          <ScrollView style={{ maxHeight: height * 0.62 }} contentContainerStyle={{ gap: 18, paddingBottom: 8 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {/* WHERE */}
            <Section label="Where">
              <Row>
                {spotList.map((s, i) => {
                  const picked = s.id === chosenSpot?.id;
                  return (
                    <Squishy key={s.id} onPress={() => setSpotId(s.id)} squish={0.92} accessibilityRole="radio" aria-checked={picked} style={[styles.spot, picked && styles.picked]}>
                      <Image source={s.image} style={styles.spotPhoto} />
                      <View style={{ flexShrink: 1 }}>
                        {i === 0 && s.id === defaultSpotId && (
                          <AppText size={11} weight="semibold" color={picked ? colors.onPrimary : colors.sage}>
                            Your usual
                          </AppText>
                        )}
                        <AppText weight="semibold" size={14} color={picked ? colors.onPrimary : colors.forest} numberOfLines={1}>
                          {s.shortName}
                        </AppText>
                      </View>
                    </Squishy>
                  );
                })}
              </Row>
            </Section>

            {/* WHEN */}
            <Section label="When">
              <Row>
                {nextSevenDays(now).map((d, i) => {
                  const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'short' });
                  return <Chip key={i} label={label} picked={sameDay(d, startsAt)} onPress={() => setStart(planStartOnDay(d, start, now, length))} />;
                })}
              </Row>
              <PlanTimeWheels start={start} length={length} now={now} onStartChange={setStart} onLengthChange={setLength} />
            </Section>

            {/* FOR: your topics (several); everyone invited picks their own on the plan */}
            <Section label="You’re working on · friends pick their own">
              <Row>
                {topicList.slice(0, 10).map((t) => {
                  const picked = topicIds.includes(t.id);
                  return (
                    <Squishy
                      key={t.id}
                      onPress={() => toggleTopic(t.id)}
                      squish={0.9}
                      accessibilityRole="checkbox"
                      aria-checked={picked}
                      style={[styles.chip, { backgroundColor: tint(t.color, picked ? 0.32 : 0.14), borderColor: picked ? t.color : 'transparent' }]}
                    >
                      {picked ? <Ionicons name="checkmark" size={15} color={t.color} /> : <View style={[styles.dot, { backgroundColor: t.color }]} />}
                      <AppText weight="semibold" size={14}>
                        {t.name}
                      </AppText>
                    </Squishy>
                  );
                })}
                {newTopic === undefined && <Chip label="Class" icon="add" picked={false} onPress={() => setNewTopic('')} />}
              </Row>
              {newTopic !== undefined && (
                <View style={styles.inputRow}>
                  <TextInput
                    value={newTopic}
                    onChangeText={setNewTopic}
                    placeholder="A class or project: CIS 1200 midterm"
                    placeholderTextColor={colors.placeholder}
                    maxLength={30}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={addTopic}
                    style={[styles.input, { flex: 1 }]}
                  />
                  <PillButton tone="primary" onPress={addTopic} accessibilityRole="button" style={styles.smallButton}>
                    <AppText weight="bold" size={14} color={colors.onPrimary}>
                      Add
                    </AppText>
                  </PillButton>
                </View>
              )}
            </Section>

            {/* WHO: your groups, then everyone you can invite */}
            <Section label="Who">
              {groupList.length > 0 && (
                <Row>
                  {groupList.map((g) => (
                    <Chip key={g.id} label={`${g.name} · ${g.memberCount}`} icon="people" picked={g.id === pickedGroup} onPress={() => toggleGroup(g)} />
                  ))}
                </Row>
              )}
              {people.length === 0 ? (
                <AppText size={14} color={colors.mutedStrong}>
                  No friends to invite yet. You can still make a plan for yourself.
                </AppText>
              ) : (
                <View style={styles.wrap}>
                  {people.map((f) => <GuestChip key={f.id} friend={f} picked={guestIds.includes(f.id)} onToggle={() => toggleGuest(f.id)} />)}
                </View>
              )}
            </Section>

            {/* name */}
            <Section label="Name (optional)">
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder={suggestedTitle}
                placeholderTextColor={colors.placeholder}
                maxLength={60}
                returnKeyType="done"
                style={styles.input}
              />
            </Section>
          </ScrollView>

          <ErrorMessage error={error} />
          <PillButton tone="primary" onPress={send} disabled={sending} accessibilityRole="button" style={styles.send}>
            {sending ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <>
                <Ionicons name={guestNames.length || chosenGroup ? 'paper-plane' : 'calendar'} size={20} color={colors.onPrimary} />
                <AppText weight="bold" size={18} color={colors.onPrimary} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {chosenGroup
                    ? `Send to ${chosenGroup.name}${outsideGroup.length ? ` + ${listNames(outsideGroup.map((f) => f.name.split(' ')[0]))}` : ''}`
                    : guestNames.length ? `Send to ${listNames(guestNames)}` : 'Make plan'}
                </AppText>
              </>
            )}
          </PillButton>
        </>
      )}
    </BottomSheet>
  );
}

export function Section({ label, children }: { label: string; children: ReactNode }) {
  const colors = useColors();
  return (
    <View style={{ gap: 8 }}>
      <AppText weight="bold" size={12} color={colors.mutedStrong} >
        {label}
      </AppText>
      {children}
    </View>
  );
}

// One row of chips that scrolls sideways
export function Row({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -24 }} keyboardShouldPersistTaps="handled">
      <View style={{ width: 16 }} />
      {children}
      <View style={{ width: 16 }} />
    </ScrollView>
  );
}

export function Chip({
  label,
  picked,
  onPress,
  disabled = false,
  icon,
}: {
  label: string;
  picked: boolean;
  onPress: () => void;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Squishy
      onPress={onPress}
      disabled={disabled}
      squish={0.9}
      accessibilityRole="radio"
      aria-checked={picked}
      style={[styles.chip, picked && styles.picked, disabled && { opacity: 0.35 }]}
    >
      {icon && <Ionicons name={icon} size={16} color={picked ? colors.onPrimary : colors.forest} />}
      <AppText weight="semibold" size={14} color={picked ? colors.onPrimary : colors.forest}>
        {label}
      </AppText>
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  chip: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
    borderRadius: 999, // a pill, like the other chips
  },
  picked: { backgroundColor: colors.primary, borderColor: colors.primary },
  dot: { width: 8, height: 8, borderRadius: 4 },
  spot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 54,
    maxWidth: 220,
    paddingLeft: 6,
    paddingRight: 14,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
    ...squircle(12),
  },
  spotPhoto: { width: 42, height: 42, borderRadius: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    height: 44,
    paddingHorizontal: 12,
    fontFamily: fonts.regular,
    fontSize: textSize(16),
    color: colors.forest,
    backgroundColor: colors.surface,
    ...squircle(radius.input),
  },
  smallButton: { height: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  send: {
    height: 56,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
}));
