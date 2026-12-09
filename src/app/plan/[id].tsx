import { isVisible } from '@/lib/visibility';
import { Heading } from '@/components/Heading';
import { AppText } from '@/components/AppText';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { BackButton, IconButton, goBack } from '@/components/IconButton';
import { CalendarSheet } from '@/components/LazySheets';
import { InviteSheet } from '@/components/plans/InviteSheet';
import { RescheduleSheet } from '@/components/plans/RescheduleSheet';
import { dayAndTime } from '@/components/plans/PlansSection';
import { Screen } from '@/components/Screen';
import { Squishy } from '@/components/Squishy';
import { SquircleImage } from '@/components/SquircleImage';
import { TopicChips, TopicSheet } from '@/components/Topics';
import { fonts, makeStyles, radius, spacing, squircle, START_BUTTON_H, textSize, useColors } from '@/constants/theme';
import {
  addPlanNote, cancelPlan, deletePlanNote, getActiveSession, getPlan, getPlanNotes, getPlanPresence, getSpots, getUsualCount,
  movePlan, PLAN_GONE, renamePlan, respondToPlan, setMyPlanTopics, startSession,
} from '@/lib/api';
import { OptionSheet } from '@/components/OptionSheet';
import { PillButton } from '@/components/PillButton';
import { confirm } from '@/lib/confirm';
import { useLiveSessions, useLiveSpotCounts } from '@/lib/live';
import { clock, EARLY_START_MS, hoursThatDay, isHappening, isOver, planDay, relative, STATUS_LABEL, useNow, usualLabel } from '@/lib/plans';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { Plan, PlanNote, PlanPerson, PlanPresence, PlanStatus, Topic } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { Fragment, ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { CountingMinutes } from '@/components/CountingMinutes';
import { attempt } from '@/lib/attempt';
import { isComputer } from '@/lib/device';

// One plan, like an event invite: photo, when and where (and how busy it usually is then),
// who's going, a short notes thread, and your answer.
export default function PlanPage() {
  const colors = useColors();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const planApi = useApi(() => getPlan(id), [id], 'plan');
  const notesApi = useApi(() => getPlanNotes(id), [id], 'plan-notes');
  const plan = planApi.data;
  const usual = useApi(() => (plan ? getUsualCount(plan.spot.id, plan.startsAt) : Promise.resolve(null)), [plan?.spot.id, plan?.startsAt]);
  const refresh = usePullToRefresh([planApi, notesApi]);
  const [error, setError] = useState<Error>();
  const [inviting, setInviting] = useState(false);
  const [calendaring, setCalendaring] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [pickingTopics, setPickingTopics] = useState(false);
  const [myTopics, setMyTopics] = useState<Topic[]>(); // your new pick, shown while it saves (until the reload)
  const now = useNow();
  // who from the plan has a timer running there: only they're "studying" (the plan is a suggestion)
  const near = !!plan && !isOver(plan, now) && new Date(plan.startsAt).getTime() - now <= EARLY_START_MS;
  const presence = useApi(() => (plan && near ? getPlanPresence(plan) : Promise.resolve([] as PlanPresence[])), [plan?.id, plan?.spot.id, near]);
  const reloadPresence = presence.reload;
  const reloadPlan = planApi.reload;
  const reloadNotes = notesApi.reload;
  // also the plan itself and its notes (when you come back to it, and every minute while you're
  // looking: they have no live updates of their own): other people's answers, the host moving or
  // cancelling it, new notes
  useLiveSessions(() => {
    reloadPresence();
    reloadPlan();
    reloadNotes();
  });
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    const timer = setInterval(() => {
      if (!isVisible()) return;
      reloadPlan();
      reloadNotes();
    }, 60_000);
    return () => clearInterval(timer);
  }, [focused, reloadPlan, reloadNotes]);
  useLiveSpotCounts(reloadPresence); // someone started or stopped at a spot: also hears guests whose sessions you can't see live

  // the host renames it (any time) or moves it to another spot (until it starts)
  const [naming, setNaming] = useState<string | null>(null); // the draft while renaming
  const [savingName, setSavingName] = useState(false);
  const [movingSpot, setMovingSpot] = useState(false);
  const spots = useApi(() => (movingSpot ? getSpots() : Promise.resolve(undefined)), [movingSpot], 'spots');

  async function saveName() {
    if (!plan || naming === null || savingName) return;
    if (naming.trim() === plan.title) return setNaming(null);
    setSavingName(true);
    setError(undefined);
    await attempt(async () => {
      await renamePlan(plan.id, naming);
      setNaming(null);
      planApi.reload();
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSavingName(false);
    });
  }

  async function moveTo(spotId: string) {
    if (!plan || spotId === plan.spot.id) return;
    setError(undefined);
    await attempt(async () => {
      await movePlan(plan.id, spotId);
      planApi.reload();
    }, (e) => {
      setError(e as Error);
    });
  }

  async function saveTopics(topics: Topic[]) {
    if (!plan) return;
    setMyTopics(topics);
    setError(undefined);
    await attempt(async () => {
      await setMyPlanTopics(plan.id, topics.map((t) => t.id));
      planApi.reload();
    }, (e) => {
      setMyTopics(undefined);
      setError(e as Error);
    });
  }


  async function cancel() {
    if (!plan) return;
    const ok = await confirm('Cancel this plan?', 'It’ll be removed for everyone you invited.', 'Cancel plan', 'Keep plan');
    if (!ok) return;
    await attempt(async () => {
      await cancelPlan(plan.id);
      goBack();
    }, (e) => {
      setError(e as Error);
    });
  }

  // cancelled while you were looking: don't keep showing it
  if (!plan || planApi.error?.message === PLAN_GONE) {
    return (
      <Screen style={{ paddingTop: 8 }}>
        <BackButton />
        {planApi.error ? (
          <ErrorMessage error={planApi.error} onRetry={planApi.reload} />
        ) : (
          <ActivityIndicator color={colors.forest} style={{ marginTop: 80 }} />
        )}
      </Screen>
    );
  }

  const over = isOver(plan, now);
  const live = isHappening(plan, now);
  const going = plan.people.filter((p) => p.status === 'going');
  const maybe = plan.people.filter((p) => p.status === 'maybe').map((p) => p.name.split(' ')[0]);
  const hours = hoursThatDay(plan.spot.week, plan.startsAt);
  // the host and anyone coming can bring more friends, until the plan is over
  const canInvite = !over && (plan.isHost || plan.myStatus === 'going' || plan.myStatus === 'maybe');
  const startsIn = new Date(plan.startsAt).getTime() - now;
  const soon = !over && !live && startsIn <= EARLY_START_MS; // "Start early" is open
  const there = presence.data ?? [];
  const studying = new Set(there.filter((p) => !p.onBreak).map((p) => p.id));
  const onBreak = new Set(there.filter((p) => p.onBreak).map((p) => p.id)); // there, timer paused
  // "Happening now" only once someone from the plan is actually there: the time alone isn't enough
  const eyebrow = over ? 'Done' : live ? (there.length ? 'Happening now' : 'Plan time · nobody’s started yet') : soon && there.length ? `${planDay(plan.startsAt)} · started early` : planDay(plan.startsAt);
  const notStarted = !over && startsIn > 0;
  // everyone picks their own topics: you on CIS 1200, your friend on Econ
  const mine = myTopics ?? plan.myTopics;
  const people = plan.people.map((p) => (p.isYou ? { ...p, topics: mine } : p));
  const spotOptions = (spots.data ?? []).filter((s) => !s.isDorm || s.id === plan.spot.id).map((s) => ({ value: s.id, label: s.name, sub: s.mine ? 'Just you · your friends on the plan can see it' : undefined }));
  const canPickTopics = plan.myStatus !== 'declined';

  return (
    <Screen scroll style={{ paddingTop: 8 }} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <BackButton />
        {plan.isHost && !over && <IconButton icon="trash-outline" label="Cancel plan" onPress={cancel} />}
      </View>

      <SquircleImage source={plan.spot.image} style={{ width: '100%', height: 190 }} />

      <View style={{ gap: 4 }}>
        <AppText weight="bold" size={12} color={(live || soon) && there.length ? colors.flame : colors.sage}>
          {eyebrow}
        </AppText>
        {naming === null ? (
          <Pressable
            onPress={plan.isHost ? () => setNaming(plan.title) : undefined}
            disabled={!plan.isHost}
            accessibilityRole={plan.isHost ? 'button' : undefined}
            accessibilityLabel={plan.isHost ? `${plan.title}. Rename plan.` : undefined}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
          >
            <Heading mobileSize={30} style={{ flexShrink: 1 }}>
              {plan.title}
            </Heading>
            {plan.isHost && <Ionicons name="create-outline" size={20} color={colors.sage} />}
          </Pressable>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TextInput
              value={naming}
              onChangeText={setNaming}
              autoFocus
              maxLength={60}
              returnKeyType="done"
              onSubmitEditing={saveName}
              accessibilityLabel="Plan name"
              style={[styles.input, { flex: 1, fontFamily: fonts.bold, fontSize: textSize(20) }]}
            />
            <Squishy onPress={saveName} disabled={savingName} squish={0.9} accessibilityRole="button" style={styles.action}>
              {savingName ? <ActivityIndicator color={colors.forest} /> : <AppText weight="semibold" size={13}>Save</AppText>}
            </Squishy>
            <Squishy onPress={() => setNaming(null)} squish={0.9} accessibilityRole="button" accessibilityLabel="Cancel renaming" hitSlop={6}>
              <Ionicons name="close" size={22} color={colors.mutedStrong} />
            </Squishy>
          </View>
        )}
      </View>

      <View>
        <Divider />
        <InfoRow
          icon="calendar-outline"
          title={dayAndTime(plan)}
          action={plan.isHost && !over ? { label: 'Change time', onPress: () => setRescheduling(true) } : undefined}
        >
          {plan.movedFrom && !over && (
            <AppText size={14} color={colors.mutedStrong}>
              Moved from {planDay(plan.movedFrom)}, {clock(new Date(plan.movedFrom))}
            </AppText>
          )}
        </InfoRow>
        <Divider />
        <Pressable onPress={() => router.push({ pathname: '/spot/[id]', params: { id: plan.spot.id } })} accessibilityRole="link">
          <InfoRow
            icon="location-outline"
            title={plan.spot.name}
            chevron
            action={plan.isHost && notStarted ? { label: 'Change spot', onPress: () => setMovingSpot(true) } : undefined}
          >
            <AppText size={14} color={colors.mutedStrong}>
              {[usual.data != null ? usualLabel(usual.data, plan.startsAt) : null, hours].filter(Boolean).join(' · ') || ' '}
            </AppText>
            {plan.movedFromSpot && notStarted && (
              <AppText size={14} color={colors.mutedStrong}>
                Moved from {plan.movedFromSpot}
              </AppText>
            )}
          </InfoRow>
        </Pressable>
        <Divider />
        {/* a group's plan: its page (and group chat) is one tap away */}
        {plan.group?.name && (
          <>
            <Pressable onPress={() => router.push({ pathname: '/group/[id]', params: { id: plan.group!.id } })} accessibilityRole="link">
              <InfoRow icon="people-outline" title={`For ${plan.group.name}`} chevron>
                <AppText size={14} color={colors.mutedStrong}>
                  Everyone in the group is invited
                </AppText>
              </InfoRow>
            </Pressable>
            <Divider />
          </>
        )}
        {canPickTopics && (
          <>
            <Pressable onPress={() => setPickingTopics(true)} accessibilityRole="button" accessibilityLabel="What you’re working on. Change.">
              <InfoRow icon="book-outline" title={mine.length ? 'You’re working on' : 'What are you working on?'} chevron>
                {mine.length > 0 ? (
                  <TopicChips topics={mine} size={13} />
                ) : (
                  <AppText size={14} color={colors.mutedStrong}>
                    Pick your topics. Everyone on the plan picks their own.
                  </AppText>
                )}
              </InfoRow>
            </Pressable>
            <Divider />
          </>
        )}
      </View>
      {!over && (
        <PillButton onPress={() => setCalendaring(true)} accessibilityRole="button" style={styles.calendar}>
          <Ionicons name="calendar-outline" size={18} color={colors.forest} aria-hidden />
          <AppText weight="semibold" size={15}>
            Add to calendar
          </AppText>
        </PillButton>
      )}
      <CalendarSheet plan={plan} visible={calendaring} onClose={() => setCalendaring(false)} />
      <ErrorMessage error={error} />
      <TopicSheet visible={pickingTopics} selected={mine} onDone={saveTopics} onClose={() => setPickingTopics(false)} />

      {(live || soon) && plan.myStatus !== 'declined' && (
        <AtThePlanNow plan={plan} topics={mine} there={there} early={soon} onJoined={planApi.reload} />
      )}
      {plan.isHost && notStarted && (
        <OptionSheet
          visible={movingSpot}
          title="Move the plan to…"
          options={spotOptions.length ? spotOptions : [{ value: plan.spot.id, label: plan.spot.name }]}
          selected={plan.spot.id}
          onSelect={moveTo}
          onClose={() => setMovingSpot(false)}
        />
      )}
      {over && plan.myStatus !== 'invited' && plan.myStatus !== 'declined' && (
        <Button title="See the recap" icon="trophy-outline" onPress={() => router.push({ pathname: '/plan-recap/[id]', params: { id: plan.id } })} />
      )}

      {/* Going · 3   Ryan: maybe */}
      <View style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <AppText weight="bold" size={18}>
            Going · {going.length}
          </AppText>
          {maybe.length > 0 && (
            <AppText size={14} color={colors.mutedStrong}>
              {maybe.join(', ')}: maybe
            </AppText>
          )}
        </View>
        {people.map((p, i) => (
          <Fragment key={p.id}>
            {i > 0 && <View style={[styles.divider, { marginLeft: 52 }]} />}
            <PersonRow person={p} studying={studying.has(p.id)} onBreak={onBreak.has(p.id)} during={live || soon} />
          </Fragment>
        ))}
        {canInvite && (
          <Pressable
            onPress={() => setInviting(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.person, pressed && { opacity: 0.6 }]}
          >
            <View style={styles.inviteIcon}>
              <Ionicons name="person-add-outline" size={18} color={colors.forest} />
            </View>
            <AppText weight="semibold" size={16} style={{ flex: 1 }}>
              {live ? 'Invite more · it’s happening now' : 'Invite more friends'}
            </AppText>
          </Pressable>
        )}
      </View>
      {canInvite && <InviteSheet plan={plan} visible={inviting} onClose={() => setInviting(false)} onInvited={planApi.reload} />}
      {plan.isHost && !over && <RescheduleSheet plan={plan} visible={rescheduling} onClose={() => setRescheduling(false)} onMoved={planApi.reload} />}

      <Notes planId={plan.id} notes={notesApi} />

      {!plan.isHost && !over && <Answer plan={plan} onAnswered={planApi.reload} />}
    </Screen>
  );
}

// During the plan: who's at the spot now, and start your timer there.
// Someone invited after it started joins whenever they get there: their timer starts then.
// Before it (from 2 hours ahead): the same, as "Start early". The plan's time is a suggestion:
// start before it, stay after it, it all counts toward the plan.
function AtThePlanNow({ plan, topics, there, early, onJoined }: { plan: Plan; topics: Topic[]; there: PlanPresence[]; early: boolean; onJoined: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const active = useApi(() => getActiveSession());
  const reloadActive = active.reload;
  useLiveSessions(reloadActive);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<Error>();

  async function start() {
    setError(undefined);
    if (active.data) return router.push('/session', { inTransition: true });
    setStarting(true);
    await attempt(async () => {
      // showing up counts as Going, so a late joiner who never answered is in the recap
      if (plan.myStatus === 'invited') {
        await respondToPlan(plan.id, 'going');
        onJoined();
      }
      await startSession(plan.spot.id, undefined, 'open', topics.map((t) => t.id)); // with your topics for the plan
      router.push('/session', { inTransition: true });
    }, (e) => {
      setError(e as Error);
    }, () => {
      setStarting(false);
    });
  }

  return (
    <View style={styles.live}>
      <AppText weight="bold" size={16}>
        {early ? `Starts ${relative(plan.startsAt)} · there early?` : `At ${plan.spot.shortName} now`}
      </AppText>
      {there.length === 0 ? (
        <AppText size={14} color={colors.mutedStrong}>
          {early ? 'The time’s just a suggestion. Come whenever.' : 'Nobody from the plan has started a timer yet.'}
        </AppText>
      ) : (
        there.map((p) => (
          <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <PersonAvatar id={p.id} source={p.avatar} name={p.name} size={32} online isYou={p.isYou} />
            <PersonName person={p} weight="semibold" size={15} style={{ flex: 1 }} />
            <AppText size={14} color={colors.mutedStrong}>
              {p.onBreak ? 'on a break' : 'studying'} · <CountingMinutes minutes={p.minutes} counting={!p.onBreak} />
            </AppText>
          </View>
        ))
      )}
      <Button
        title={active.data ? 'Go to your session' : early ? 'Start early' : plan.myStatus === 'invited' ? 'I’m here · join and start timer' : 'I’m here · start timer'}
        icon={active.data ? 'arrow-forward' : 'play'}
        height={START_BUTTON_H - 8}
        loading={starting}
        onPress={start}
      />
      <ErrorMessage error={error} />
    </View>
  );
}

// During the plan (or once someone starts early), "Studying" is for people whose timer is running
// there; everyone else keeps their answer, the host included.
function PersonRow({ person, studying, onBreak, during }: { person: PlanPerson; studying: boolean; onBreak: boolean; during: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  const answer = person.isHost ? (person.isYou ? 'You host' : 'Host') : STATUS_LABEL[person.status];
  const label = studying ? 'Studying' : onBreak ? 'On a break' : during && person.isHost ? `${answer} · not here yet` : answer;
  const strong = studying || onBreak || (!during && (person.isHost || person.status === 'going')) || (during && !person.isHost && person.status === 'going');
  return (
    <View style={styles.person}>
      <PersonAvatar id={person.id} source={person.avatar} name={person.name} size={40} isYou={person.isYou} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <PersonName person={person} weight="semibold" size={16} numberOfLines={1} />
        {person.topics.length > 0 && <TopicChips topics={person.topics} size={12} />}
      </View>
      <View style={[styles.tag, { backgroundColor: strong ? colors.upBg : colors.ink(0.06) }]}>
        <AppText weight="semibold" size={12} color={strong ? colors.upText : colors.mutedStrong}>
          {label}
        </AppText>
      </View>
    </View>
  );
}

// The notes thread: "I'll grab the big table by the windows"
function Notes({ planId, notes }: { planId: string; notes: { data?: PlanNote[]; error?: Error; reload: () => void } }) {
  const colors = useColors();
  const styles = useStyles();
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<Error>();
  const onComputer = isComputer(); // on a phone you hold your note to delete it; a mouse or keyboard gets a button

  async function post() {
    if (posting || !text.trim()) return;
    setPosting(true);
    setError(undefined);
    await attempt(async () => {
      await addPlanNote(planId, text);
      setText('');
      notes.reload();
    }, (e) => {
      setError(e as Error);
    }, () => {
      setPosting(false);
    });
  }

  async function remove(noteId: string) {
    if (!(await confirm('Delete your note?', undefined, 'Delete'))) return;
    await attempt(async () => {
      await deletePlanNote(noteId);
      notes.reload();
    }, (e) => {
      setError(e as Error);
    });
  }

  return (
    <View style={{ gap: 10 }}>
      <AppText weight="bold" size={18}>
        Notes
      </AppText>
      {notes.error ? (
        <ErrorMessage error={notes.error} onRetry={notes.reload} />
      ) : !notes.data ? (
        <ActivityIndicator color={colors.forest} />
      ) : notes.data.length === 0 ? (
        <AppText size={14} color={colors.mutedStrong}>
          Nothing yet. Say where you’ll sit or what to bring.
        </AppText>
      ) : (
        notes.data.map((n) => (
          <View key={n.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <PersonAvatar id={n.author.id} name={n.author.name} source={n.author.avatar} isYou={n.isYou} size={32} plain />
            <View style={styles.bubble}>
              <AppText size={12} color={colors.mutedStrong}>
                <PersonName person={{ ...n.author, isYou: n.isYou }} weight="bold" size={12} />{' '}
                · {n.ago}
              </AppText>
              <Pressable onLongPress={n.isYou ? () => remove(n.id) : undefined} accessibilityHint={n.isYou && !onComputer ? 'Hold to delete' : undefined}>
                <AppText size={15}>{n.body}</AppText>
              </Pressable>
              {n.isYou && onComputer && (
                <Pressable onPress={() => remove(n.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Delete note" style={{ alignSelf: 'flex-start' }}>
                  <AppText weight="semibold" size={12} color={colors.mutedStrong}>
                    Delete
                  </AppText>
                </Pressable>
              )}
            </View>
          </View>
        ))
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Add a note"
          placeholderTextColor={colors.placeholder}
          maxLength={280}
          returnKeyType="send"
          onSubmitEditing={post}
          style={styles.input}
        />
        <IconButton icon="arrow-up" label="Post note" onPress={post} busy={posting} disabled={!text.trim()} />
      </View>
      <ErrorMessage error={error} />
    </View>
  );
}

// Going / Maybe / Can't, with your current answer filled in
function Answer({ plan, onAnswered }: { plan: Plan; onAnswered: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [sending, setSending] = useState<PlanStatus>();
  const [error, setError] = useState<Error>();

  async function answer(status: Exclude<PlanStatus, 'invited'>) {
    if (status === plan.myStatus) return;
    setSending(status);
    setError(undefined);
    await attempt(async () => {
      await respondToPlan(plan.id, status);
      onAnswered();
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSending(undefined);
    });
  }

  return (
    <View style={{ gap: 8 }}>
      <AppText weight="bold" size={16}>
        {plan.myStatus !== 'invited'
          ? 'Your answer'
          : plan.movedFrom
            ? `${plan.host.name.split(' ')[0]} changed the time. Can you still make it?`
            : `${plan.host.name.split(' ')[0]} invited you. Are you going?`}
      </AppText>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['going', 'maybe', 'declined'] as const).map((s) => {
          const picked = plan.myStatus === s;
          return (
            <PillButton tone={picked ? 'primary' : 'plain'}
              key={s}
              onPress={() => answer(s)}
              disabled={!!sending}
              accessibilityRole="radio"
              aria-checked={picked}
              style={styles.answer}
            >
              {sending === s ? (
                <ActivityIndicator color={picked ? colors.onPrimary : colors.forest} />
              ) : (
                <AppText weight="bold" size={16} color={picked ? colors.onPrimary : colors.forest}>
                  {s === 'going' ? (picked ? 'Going ✓' : 'Going') : s === 'maybe' ? 'Maybe' : 'Can’t'}
                </AppText>
              )}
            </PillButton>
          );
        })}
      </View>
      <ErrorMessage error={error} />
    </View>
  );
}

function InfoRow({
  icon,
  title,
  children,
  chevron,
  action,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  children?: ReactNode;
  chevron?: boolean;
  action?: { label: string; onPress: () => void }; // a small button next to the title ("Change time")
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 }}>
      <Ionicons name={icon} size={24} color={colors.forest} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <AppText weight="semibold" size={17} style={{ flex: 1 }}>
            {title}
          </AppText>
          {action && (
            <Squishy onPress={action.onPress} squish={0.9} hitSlop={6} accessibilityRole="button" style={styles.action}>
              <AppText weight="semibold" size={13}>
                {action.label}
              </AppText>
            </Squishy>
          )}
        </View>
        {children}
      </View>
      {chevron && <Ionicons name="chevron-forward" size={18} color={colors.sage} />}
    </View>
  );
}

function Divider() {
  const colors = useColors();
  return <View style={{ height: 1, backgroundColor: colors.line }} />;
}

const useStyles = makeStyles((colors) => ({
  divider: { height: 1, backgroundColor: colors.line },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  inviteIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  tag: { paddingHorizontal: 10, height: 26, justifyContent: 'center', ...squircle(8) },
  live: { gap: 10, padding: spacing.card, backgroundColor: colors.surface, ...squircle(16) },
  bubble: { flex: 1, gap: 2, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.surface, ...squircle(14) },
  input: {
    flex: 1,
    height: 44,
    paddingHorizontal: 12,
    fontFamily: fonts.regular,
    fontSize: textSize(16),
    color: colors.forest,
    backgroundColor: colors.surface,
    ...squircle(radius.input),
  },
  action: { paddingHorizontal: 10, height: 30, justifyContent: 'center', backgroundColor: colors.surface, ...squircle(9) },
  calendar: { alignSelf: 'flex-start', height: 40, marginTop: -6, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  answer: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center' },
}));
