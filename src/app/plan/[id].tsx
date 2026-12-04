import { Heading } from '@/components/Heading';
import { AppText } from '@/components/AppText';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { BackButton, IconButton } from '@/components/IconButton';
import { InviteSheet } from '@/components/plans/InviteSheet';
import { RescheduleSheet } from '@/components/plans/RescheduleSheet';
import { dayAndTime } from '@/components/plans/PlansSection';
import { Screen } from '@/components/Screen';
import { Squishy } from '@/components/Squishy';
import { SquircleImage } from '@/components/SquircleImage';
import { TopicChips, TopicSheet } from '@/components/Topics';
import { fonts, makeStyles, radius, squircle, START_BUTTON_H, textSize, useColors } from '@/constants/theme';
import {
  addPlanNote, cancelPlan, deletePlanNote, getActiveSession, getPlan, getPlanNotes, getPlanPresence, getUsualCount,
  respondToPlan, setMyPlanTopics, startSession,
} from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { formatMinutes } from '@/lib/format';
import { useLiveSessions } from '@/lib/live';
import { clock, hoursThatDay, isHappening, isOver, planDay, STATUS_LABEL, useNow, usualLabel } from '@/lib/plans';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { Plan, PlanNote, PlanPerson, PlanStatus, Topic } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';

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
  const [rescheduling, setRescheduling] = useState(false);
  const [pickingTopics, setPickingTopics] = useState(false);
  const [myTopics, setMyTopics] = useState<Topic[]>(); // your new pick, shown while it saves (until the reload)
  const now = useNow();

  async function saveTopics(topics: Topic[]) {
    if (!plan) return;
    setMyTopics(topics);
    setError(undefined);
    try {
      await setMyPlanTopics(plan.id, topics.map((t) => t.id));
      planApi.reload();
    } catch (e) {
      setMyTopics(undefined);
      setError(e as Error);
    }
  }


  async function cancel() {
    if (!plan) return;
    const ok = await confirm('Cancel this plan?', 'It’s removed for everyone you invited, notes included.', 'Cancel plan');
    if (!ok) return;
    try {
      await cancelPlan(plan.id);
      router.back();
    } catch (e) {
      setError(e as Error);
    }
  }

  if (!plan) {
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
  const eyebrow = over ? 'Done' : live ? 'Happening now' : planDay(plan.startsAt);
  // everyone picks their own topics: you on CIS 1200, your friend on Econ
  const mine = myTopics ?? plan.myTopics;
  const people = plan.people.map((p) => (p.isYou ? { ...p, topics: mine } : p));
  const canPickTopics = plan.myStatus !== 'declined';

  return (
    <Screen scroll style={{ paddingTop: 8, gap: 18 }} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <BackButton />
        {plan.isHost && !over && <IconButton icon="trash-outline" label="Cancel plan" onPress={cancel} />}
      </View>

      <SquircleImage source={plan.spot.image} style={{ width: '100%', height: 190 }} />

      <View style={{ gap: 4 }}>
        <AppText weight="bold" size={12} color={live ? colors.flame : colors.sage}>
          {eyebrow}
        </AppText>
        <Heading mobileSize={30}>
          {plan.title}
        </Heading>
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
          <InfoRow icon="location-outline" title={plan.spot.name} chevron>
            <AppText size={14} color={colors.mutedStrong}>
              {[usual.data != null ? usualLabel(usual.data, plan.startsAt) : null, hours].filter(Boolean).join(' · ') || ' '}
            </AppText>
          </InfoRow>
        </Pressable>
        <Divider />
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
      <ErrorMessage error={error} />
      <TopicSheet visible={pickingTopics} selected={mine} onDone={saveTopics} onClose={() => setPickingTopics(false)} />

      {live && plan.myStatus !== 'declined' && <AtThePlanNow plan={plan} topics={mine} onJoined={planApi.reload} />}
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
            <PersonRow person={p} />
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
function AtThePlanNow({ plan, topics, onJoined }: { plan: Plan; topics: Topic[]; onJoined: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const presence = useApi(() => getPlanPresence(plan), [plan.id]);
  const active = useApi(() => getActiveSession());
  const reloadPresence = presence.reload;
  const reloadActive = active.reload;
  useLiveSessions(() => {
    reloadPresence();
    reloadActive();
  });
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<Error>();

  async function start() {
    setError(undefined);
    if (active.data) return router.push('/session', { inTransition: true });
    setStarting(true);
    try {
      // showing up counts as Going, so a late joiner who never answered is in the recap
      if (plan.myStatus === 'invited') {
        await respondToPlan(plan.id, 'going');
        onJoined();
      }
      await startSession(plan.spot.id, undefined, 'open', topics.map((t) => t.id)); // with your topics for the plan
      router.push('/session', { inTransition: true });
    } catch (e) {
      setError(e as Error);
    } finally {
      setStarting(false);
    }
  }

  const there = presence.data ?? [];
  return (
    <View style={styles.live}>
      <AppText weight="bold" size={16}>
        At {plan.spot.shortName} now
      </AppText>
      {there.length === 0 ? (
        <AppText size={14} color={colors.mutedStrong}>
          {presence.data ? 'Nobody from the plan has started a timer yet.' : ' '}
        </AppText>
      ) : (
        there.map((p) => (
          <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <PersonAvatar id={p.id} source={p.avatar} name={p.name} size={32} online isYou={p.isYou} />
            <PersonName person={p} weight="semibold" size={15} style={{ flex: 1 }} />
            <AppText size={14} color={colors.sage}>
              studying · {formatMinutes(p.minutes)}
            </AppText>
          </View>
        ))
      )}
      <Button
        title={active.data ? 'Go to your session' : plan.myStatus === 'invited' ? 'I’m here · join and start timer' : 'I’m here · start timer'}
        icon={active.data ? 'arrow-forward' : 'play'}
        height={START_BUTTON_H - 8}
        loading={starting}
        onPress={start}
      />
      <ErrorMessage error={error} />
    </View>
  );
}

function PersonRow({ person }: { person: PlanPerson }) {
  const colors = useColors();
  const styles = useStyles();
  const label = person.isHost ? (person.isYou ? 'You host' : 'Host') : STATUS_LABEL[person.status];
  const strong = person.isHost || person.status === 'going';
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

  async function post() {
    if (posting || !text.trim()) return;
    setPosting(true);
    setError(undefined);
    try {
      await addPlanNote(planId, text);
      setText('');
      notes.reload();
    } catch (e) {
      setError(e as Error);
    } finally {
      setPosting(false);
    }
  }

  async function remove(noteId: string) {
    if (!(await confirm('Delete your note?', undefined, 'Delete'))) return;
    try {
      await deletePlanNote(noteId);
      notes.reload();
    } catch (e) {
      setError(e as Error);
    }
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
              <Pressable onLongPress={n.isYou ? () => remove(n.id) : undefined} accessibilityHint={n.isYou ? 'Hold to delete' : undefined}>
                <AppText size={15}>{n.body}</AppText>
              </Pressable>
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
    try {
      await respondToPlan(plan.id, status);
      onAnswered();
    } catch (e) {
      setError(e as Error);
    } finally {
      setSending(undefined);
    }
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
            <Squishy
              key={s}
              onPress={() => answer(s)}
              disabled={!!sending}
              squish={0.92}
              accessibilityRole="radio"
              aria-checked={picked}
              style={[styles.answer, picked && { backgroundColor: colors.primary }]}
            >
              {sending === s ? (
                <ActivityIndicator color={picked ? colors.onPrimary : colors.forest} />
              ) : (
                <AppText weight="bold" size={16} color={picked ? colors.onPrimary : colors.forest}>
                  {s === 'going' ? (picked ? 'Going ✓' : 'Going') : s === 'maybe' ? 'Maybe' : 'Can’t'}
                </AppText>
              )}
            </Squishy>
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
  live: { gap: 10, padding: 14, backgroundColor: colors.surface, ...squircle(16) },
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
  answer: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, ...squircle(12) },
}));
