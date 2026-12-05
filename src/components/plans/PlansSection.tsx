import { Breathe } from '@/components/Breathe';
import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { Squishy } from '@/components/Squishy';
import { SquircleImage } from '@/components/SquircleImage';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { getActiveSession, getPlanPresence, respondToPlan, startSession } from '@/lib/api';
import { useLiveSessions, useLiveSpotCounts } from '@/lib/live';
import {
  clock, dayHeader, nextSevenDays, isHappening, isOver, planDay, relative, sameDay, startOfDay, startsSoon, timeRange, useNow,
} from '@/lib/plans';
import { useApi } from '@/lib/useApi';
import type { Plan, PlanStatus } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { NewPlanSheet } from './NewPlanSheet';

const CARD_RADIUS = 20;

type Props = {
  plans: Plan[] | undefined;
  error?: Error;
  reload: () => void;
};

// Plans on the Friends tab: a week strip, the plan happening now, invites to answer, and what's coming up.
export function PlansSection({ plans, error, reload }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const [creating, setCreating] = useState(false);
  const [day, setDay] = useState<Date | null>(null); // a tapped day in the strip: only its plans

  const now = useNow();
  const mine = (plans ?? []).filter((p) => p.myStatus !== 'declined');
  // happening, or starting within 2 hours (so you can start early: the time is a suggestion)
  const happening = mine.filter((p) => p.myStatus !== 'invited' && (isHappening(p, now) || startsSoon(p, now)));
  const invites = mine.filter((p) => p.myStatus === 'invited' && !isOver(p, now));
  const upcoming = mine.filter((p) => p.myStatus !== 'invited' && !isOver(p, now) && !isHappening(p, now) && !startsSoon(p, now));
  const recent = mine
    .filter((p) => p.myStatus !== 'invited' && isOver(p, now))
    .sort((a, b) => new Date(b.endsAt).getTime() - new Date(a.endsAt).getTime());

  const onDay = (p: Plan) => !day || sameDay(new Date(p.startsAt), day);
  const shownInvites = invites.filter(onDay);
  const shownUpcoming = upcoming.filter(onDay);

  // upcoming plans grouped by day: "THU 3"
  const groups: { day: Date; plans: Plan[] }[] = [];
  for (const p of shownUpcoming) {
    const d = startOfDay(new Date(p.startsAt));
    const last = groups[groups.length - 1];
    if (last && sameDay(last.day, d)) last.plans.push(p);
    else groups.push({ day: d, plans: [p] });
  }

  const nothing = plans && happening.length === 0 && invites.length === 0 && upcoming.length === 0;

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <AppText weight="bold" size={18}>
          Plans
        </AppText>
        <Squishy onPress={() => setCreating(true)} squish={0.88} hitSlop={8} accessibilityRole="button" style={styles.newButton}>
          <Ionicons name="add" size={16} color={colors.onPrimary} />
          <AppText weight="bold" size={13} color={colors.onPrimary}>
            New plan
          </AppText>
        </Squishy>
      </View>

      <WeekStrip plans={[...invites, ...upcoming, ...happening]} selected={day} onSelect={(d) => setDay(day && sameDay(day, d) ? null : d)} />

      {error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : !plans ? (
        <ActivityIndicator color={colors.forest} style={{ marginVertical: 12 }} />
      ) : (
        <View style={{ gap: 10 }}>
          {!day && happening.map((p) => <HappeningNow key={p.id} plan={p} />)}

          {shownInvites.map((p) => (
            <Invite key={p.id} plan={p} onAnswered={reload} />
          ))}

          {groups.map((g) => (
            <View key={g.day.toISOString()} style={{ gap: 6 }}>
              <AppText weight="bold" size={12} color={colors.mutedStrong} style={{ marginTop: 4 }}>
                {sameDay(g.day, new Date()) ? 'Today' : dayHeader(g.day)}
              </AppText>
              {g.plans.map((p) => (
                <PlanRow key={p.id} plan={p} />
              ))}
            </View>
          ))}

          {day && shownInvites.length === 0 && shownUpcoming.length === 0 && (
            <AppText color={colors.mutedStrong}>No plans that day.</AppText>
          )}

          {nothing && !day && (
            <AppText color={colors.mutedStrong}>
              No plans yet. Pick a spot and a time, and invite friends to study with you.
            </AppText>
          )}

          {!day && recent.length > 0 && (
            <View style={{ gap: 6 }}>
              <AppText weight="bold" size={12} color={colors.mutedStrong} style={{ marginTop: 4 }}>
                Recent
              </AppText>
              {recent.slice(0, 3).map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => router.push({ pathname: '/plan-recap/[id]', params: { id: p.id } })}
                  accessibilityRole="button"
                  style={styles.recent}
                >
                  <Ionicons name="trophy-outline" size={20} color={colors.sage} />
                  <View style={{ flex: 1 }}>
                    <AppText weight="semibold" size={15} numberOfLines={1}>
                      {p.title}
                    </AppText>
                    <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
                      {new Date(p.startsAt).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} · {p.spot.shortName}
                    </AppText>
                  </View>
                  <AppText weight="semibold" size={13} color={colors.sage}>
                    See recap
                  </AppText>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      )}

      <NewPlanSheet
        visible={creating}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          reload();
          router.push({ pathname: '/plan/[id]', params: { id } });
        }}
      />
    </View>
  );
}

// M T W T F S S with the date under each; a dot on days that have plans. Tap a day to see only its plans.
function WeekStrip({ plans, selected, onSelect }: { plans: Plan[]; selected: Date | null; onSelect: (d: Date) => void }) {
  const colors = useColors();
  const styles = useStyles();
  const today = new Date();
  return (
    <View style={styles.week}>
      {nextSevenDays(today).map((d) => {
        const isToday = sameDay(d, today);
        const picked = !!selected && sameDay(d, selected);
        const has = plans.some((p) => sameDay(new Date(p.startsAt), d));
        return (
          <Pressable
            key={d.toISOString()}
            onPress={() => onSelect(d)}
            accessibilityRole="button"
            aria-pressed={picked}
            accessibilityLabel={`${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}${has ? ', has plans' : ''}`}
            style={[styles.weekDay, picked && { backgroundColor: colors.primary }, !picked && isToday && styles.today]}
          >
            <AppText size={12} weight="semibold" color={picked ? colors.onPrimary : colors.mutedStrong}>
              {d.toLocaleDateString('en-US', { weekday: 'narrow' })}
            </AppText>
            <AppText size={16} weight="bold" color={picked ? colors.onPrimary : colors.forest}>
              {d.getDate()}
            </AppText>
            <View style={[styles.weekDot, { backgroundColor: has ? (picked ? colors.onPrimary : colors.sage) : 'transparent' }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

// The plan going on right now (or starting within 2 hours): who's there, and one tap to join them
// or start early. It says "Happening now" only once someone from the plan has a timer running.
function HappeningNow({ plan }: { plan: Plan }) {
  const colors = useColors();
  const styles = useStyles();
  const early = startsSoon(plan);
  const presence = useApi(() => getPlanPresence(plan), [plan.id]);
  const active = useApi(() => getActiveSession());
  const reloadPresence = presence.reload;
  const reloadActive = active.reload;
  useLiveSessions(() => {
    reloadPresence();
    reloadActive();
  });
  useLiveSpotCounts(reloadPresence); // also hears guests whose sessions you can't see live
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<Error>();

  const there = (presence.data ?? []).filter((p) => !p.isYou);
  const anyone = (presence.data ?? []).length > 0;
  const pill = early ? `Starts ${relative(plan.startsAt)}` : anyone ? 'Happening now' : 'Plan time';
  const aside = early ? (anyone ? 'started early' : 'start whenever') : anyone ? `since ${clock(new Date(plan.startsAt))}` : 'nobody’s started yet';

  async function join() {
    setError(undefined);
    if (active.data) return router.push('/session', { inTransition: true }); // one session at a time: go to the running one
    setJoining(true);
    try {
      await startSession(plan.spot.id, undefined, 'open', plan.myTopics.map((t) => t.id)); // with your topics for the plan
      router.push('/session', { inTransition: true });
    } catch (e) {
      setError(e as Error);
    } finally {
      setJoining(false);
    }
  }

  return (
    <Pressable onPress={() => router.push({ pathname: '/plan/[id]', params: { id: plan.id } })} style={styles.now} accessibilityRole="button">
      <View style={styles.nowTop}>
        <View style={styles.livePill}>
          {anyone ? (
            <Breathe>
              <View style={styles.liveDot} />
            </Breathe>
          ) : (
            <View style={[styles.liveDot, { backgroundColor: 'rgba(255,255,255,0.5)' }]} />
          )}
          <AppText weight="bold" size={11} color={colors.white}>
            {pill}
          </AppText>
        </View>
        <AppText size={12} color="rgba(255,255,255,0.75)">
          {aside}
        </AppText>
      </View>
      <AppText weight="bold" size={20} color={colors.white} numberOfLines={1}>
        {plan.spot.shortName}
      </AppText>
      <AppText size={14} color="rgba(255,255,255,0.8)" numberOfLines={1}>
        {there.length ? (
          <>
            {there.slice(0, 3).map((p, i) => (
              <Fragment key={p.id}>
                {i > 0 && (there.length <= 3 && i === there.length - 1 ? ' & ' : ', ')}
                <PersonName person={p} size={14} color="rgba(255,255,255,0.8)" />
              </Fragment>
            ))}
            {there.length > 3 && ` + ${there.length - 3}`}{there.length === 1 ? ' is there' : ' are there'}
          </>
        ) : `${plan.title} · until ${clock(new Date(plan.endsAt))}`}
      </AppText>
      <Squishy onPress={join} disabled={joining} squish={0.94} accessibilityRole="button" style={styles.join}>
        {joining ? (
          <ActivityIndicator color={colors.forest} />
        ) : (
          <>
            <Ionicons name={active.data ? 'arrow-forward' : 'play'} size={16} color="#183C30" />
            <AppText weight="bold" size={15} color="#183C30">
              {active.data ? 'Go to your session' : there.length ? 'Join them · start timer' : early ? 'Start early' : 'Start timer here'}
            </AppText>
          </>
        )}
      </Squishy>
      {error && (
        <AppText size={13} color="#FFD7CF">
          {error.message}
        </AppText>
      )}
    </Pressable>
  );
}

// An invite you haven't answered: colored outline, Going / Maybe / Can't right on the card
function Invite({ plan, onAnswered }: { plan: Plan; onAnswered: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [sending, setSending] = useState<PlanStatus>();
  const [error, setError] = useState<Error>();

  async function answer(status: Exclude<PlanStatus, 'invited'>) {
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
    <View style={styles.invite}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <PersonAvatar id={plan.host.id} name={plan.host.name} source={plan.host.avatar} size={36} isYou={plan.host.isYou} plain />
        <View style={{ flex: 1 }}>
          <AppText size={14} numberOfLines={1}>
            <PersonName person={plan.host} weight="bold" size={14}>
              {plan.host.name.split(' ')[0]}
            </PersonName>{' '}
            {plan.movedFrom ? 'changed the time' : 'invited you'}
          </AppText>
          <AppText size={12} color={colors.mutedStrong}>
            {relative(plan.invitedAt)}
            {plan.movedFrom ? ` · was ${planDay(plan.movedFrom)}, ${clock(new Date(plan.movedFrom))}` : ''}
          </AppText>
        </View>
      </View>
      <Pressable
        onPress={() => router.push({ pathname: '/plan/[id]', params: { id: plan.id } })}
        accessibilityRole="button"
        style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}
      >
        <SquircleImage source={plan.spot.image} style={{ width: 52, height: 52 }} r={10} />
        <View style={{ flex: 1 }}>
          <AppText weight="bold" size={16} numberOfLines={1}>
            {plan.spot.shortName} · {plan.title}
          </AppText>
          <AppText size={14} color={colors.mutedStrong}>
            {dayAndTime(plan)}
          </AppText>
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['going', 'maybe', 'declined'] as const).map((s) => (
          <Squishy
            key={s}
            onPress={() => answer(s)}
            disabled={!!sending}
            squish={0.92}
            accessibilityRole="button"
            style={[styles.answer, s === 'going' && { backgroundColor: colors.primary }]}
          >
            {sending === s ? (
              <ActivityIndicator color={s === 'going' ? colors.onPrimary : colors.forest} />
            ) : (
              <AppText weight="bold" size={14} color={s === 'going' ? colors.onPrimary : colors.forest}>
                {s === 'going' ? 'Going' : s === 'maybe' ? 'Maybe' : 'Can’t'}
              </AppText>
            )}
          </Squishy>
        ))}
      </View>
      <ErrorMessage error={error} />
    </View>
  );
}

// A plan you've said yes (or maybe) to, or are hosting
function PlanRow({ plan }: { plan: Plan }) {
  const colors = useColors();
  const styles = useStyles();
  const going = plan.people.filter((p) => !p.isYou && p.status === 'going');
  const faces = going.slice(0, 3);
  return (
    <Pressable onPress={() => router.push({ pathname: '/plan/[id]', params: { id: plan.id } })} style={styles.row} accessibilityRole="button">
      <View style={{ flex: 1, gap: 2 }}>
        <AppText weight="semibold" size={12} color={colors.sage}>
          {new Date(plan.startsAt).toLocaleDateString('en-US', { weekday: 'short' })} · {clock(new Date(plan.startsAt))} · {plan.spot.shortName}
        </AppText>
        <AppText weight="bold" size={16} numberOfLines={1}>
          {plan.title}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {faces.length > 0 && (
            <View style={{ flexDirection: 'row' }}>
              {faces.map((p, i) => (
                <View key={p.id} style={[styles.face, i > 0 && { marginLeft: -8 }]}>
                  <PersonAvatar id={p.id} name={p.name} source={p.avatar} size={22} plain />
                </View>
              ))}
            </View>
          )}
          <AppText size={13} color={colors.mutedStrong} numberOfLines={1} style={{ flexShrink: 1 }}>
            {going.length === 0 ? 'Just you so far' : going.slice(0, 2).map((p, i) => (
              <Fragment key={p.id}>
                {i > 0 && ', '}
                <PersonName person={p} size={13} color={colors.mutedStrong}>{p.name.split(' ')[0]}</PersonName>
              </Fragment>
            ))}
            {going.length > 2 && ` + ${going.length - 2}`}
          </AppText>
        </View>
      </View>
      <View style={[styles.status, plan.myStatus === 'maybe' && { backgroundColor: colors.ink(0.06) }]}>
        <AppText weight="bold" size={12} color={plan.myStatus === 'maybe' ? colors.forest : colors.upText}>
          {plan.isHost ? 'Hosting' : plan.myStatus === 'maybe' ? 'Maybe' : 'Going ✓'}
        </AppText>
      </View>
    </Pressable>
  );
}

// "Tomorrow, 2 – 5 PM" / "Thu, Dec 3, 8 – 10:30 PM"
export function dayAndTime(plan: Pick<Plan, 'startsAt' | 'endsAt'>) {
  const d = new Date(plan.startsAt);
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
  const day = sameDay(d, today)
    ? 'Today'
    : sameDay(d, tomorrow)
      ? 'Tomorrow'
      : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return `${day}, ${timeRange(plan.startsAt, plan.endsAt)}`;
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 10, padding: 14, ...squircle(CARD_RADIUS), backgroundColor: colors.surface },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 30 },
  newButton: { height: 30, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, backgroundColor: colors.primary, ...squircle(6) },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: { width: 40, paddingVertical: 6, alignItems: 'center', gap: 2, ...squircle(10) },
  today: { backgroundColor: colors.ink(0.06) },
  weekDot: { width: 5, height: 5, borderRadius: 3 },
  now: { gap: 4, padding: 14, backgroundColor: colors.pine, ...squircle(16) },
  nowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#9DDB7F' },
  join: {
    height: 42,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#E8F0DF',
    ...squircle(12),
  },
  invite: { gap: 12, padding: 12, borderWidth: 2, borderColor: colors.flame, ...squircle(16) },
  answer: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink(0.06), ...squircle(10) },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)', ...squircle(14) },
  face: { borderRadius: 12, borderWidth: 1.5, borderColor: colors.surface },
  status: { paddingHorizontal: 10, height: 26, justifyContent: 'center', backgroundColor: colors.upBg, ...squircle(8) },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
}));
