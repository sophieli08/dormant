import { AppText } from '@/components/AppText';
import { BackButton } from '@/components/IconButton';
import { Button } from '@/components/Button';
import { OptionSheet } from '@/components/OptionSheet';
import { afterSheetCloses } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { Screen } from '@/components/Screen';
import { TimelapseSection } from '@/components/timelapse/TimelapseSection';
import { TimerRing } from '@/components/TimerRing';
import { WorkingNow } from '@/components/WorkingNow';
import { WorkingWith } from '@/components/WorkingWith';
import { TopicChips, TopicSheet } from '@/components/Topics';
import { Squishy } from '@/components/Squishy';
import { desktopLayout, heroNumber, makeStyles, screenPadding, squircle, useColors } from '@/constants/theme';
import {
  endSession,
  getActiveSession,
  getFriendsStudying,
  getSpot,
  getSpots,
  moveSession,
  pauseSession,
  resumeSession,
  skipBreak,
  updateSession,
} from '@/lib/api';
import { StillStudying } from '@/components/StillStudying';
import { syncPhaseAlerts } from '@/lib/alerts';
import { confirm } from '@/lib/confirm';
import { getCurrentSession, onCurrentSessionChange } from '@/lib/currentSession';
import { useLiveSessions, useLiveSpotCounts } from '@/lib/live';
import { elapsedMs as elapsedOf, formatClock, formatCountdown, formatDuration, formatMinutes, placesLabel } from '@/lib/format';
import { pomodoro } from '@/lib/pomodoro';
import { getSettings, useSettings } from '@/lib/settings';
import { milesBetween, plural } from '@/lib/spots';
import { useMyLocation } from '@/lib/useMyLocation';
import { hasTimelapse } from '@/lib/timelapse';
import { stopCamera } from '@/lib/webCamera';
import type { Friend, Spot, StudySession, Topic } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Reanimated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { success } from '@/lib/haptics';
import { ActivityIndicator, useWindowDimensions, Vibration, View } from 'react-native';
import { attempt as attemptTo } from '@/lib/attempt'; // `attempt` here is the retry count
const SESSION_LOAD_TIMEOUT = 10_000;

export default function StudySessionScreen() {
  const colors = useColors();
  const styles = useStyles();
  const [session, setSession] = useState<StudySession | null | undefined>(() => getCurrentSession() ?? undefined);
  const [spot, setSpot] = useState<Spot>(); // for the short name and "others here"
  const [friendsHere, setFriendsHere] = useState<Friend[]>([]);
  const { width } = useWindowDimensions();
  const [now, setNow] = useState(() => Date.now()); // () => : read the clock once, not on every redraw
  const [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState(false); // a pause/resume is in progress: ignore extra taps
  const [actionError, setActionError] = useState<Error>();
  const [loadError, setLoadError] = useState<Error>();
  const [attempt, setAttempt] = useState(0); // bumped by "Tap to try again"

  // Changed outside this screen (moved from the "Studying at Van Pelt now?" sheet): show it here too
  useEffect(() => {
    const stop = onCurrentSessionChange(() => {
      const current = getCurrentSession();
      if (current) setSession((shown) => (shown?.id === current.id ? current : shown));
    });
    return () => {
      stop();
    };
  }, []);

  // Lock in already has a confirmed session. Show it immediately and verify in the background.
  useEffect(() => {
    const request = new AbortController();
    const timer = setTimeout(() => {
      request.abort();
      setLoadError(new Error('This is taking a while. Check your connection and try again.'));
    }, SESSION_LOAD_TIMEOUT);
    getActiveSession(request.signal)
      .then((active) => {
        if (!request.signal.aborted) {
          setLoadError(undefined);
          setSession(active);
          setNow(Date.now());
        }
      })
      .catch((error: Error) => {
        if (!request.signal.aborted) setLoadError(error);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      request.abort();
      clearTimeout(timer);
    };
  }, [attempt]);

  // "Who's here": the spot's count and friends at it. Loaded when the session loads, and again
  // whenever someone starts or ends a session (a friend joining you shows up without leaving the timer).
  const spotId = session?.spot.id;
  const spotName = session?.spot.name;
  const [hereVersion, setHereVersion] = useState(0);
  const refreshHere = useCallback(() => setHereVersion((v) => v + 1), []);
  useLiveSessions(refreshHere);
  useLiveSpotCounts(refreshHere);
  useEffect(() => {
    if (!spotId) return;
    let cancelled = false;
    // extras: if they fail, just leave them out
    getSpot(spotId)
      .then((sp) => !cancelled && setSpot(sp))
      .catch(() => {});
    getFriendsStudying()
      .then((list) => !cancelled && setFriendsHere(list.filter((f) => f.studyingAtId === spotId))) // the spot itself, not its name
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [spotId, spotName, hereVersion]);

  // Ended on your other device (phone ↔ Mac): leave the timer the way that device did. If the
  // timelapse is here (this one was recording), this device shows the recap and posts it.
  const endingHere = useRef(false);
  const sessionIdNow = session?.id;
  useEffect(() => {
    if (!sessionIdNow || hereVersion === 0) return; // the first load already checked
    const request = new AbortController();
    getActiveSession(request.signal)
      .then(async (active) => {
        if (request.signal.aborted || endingHere.current) return;
        if (active?.id === sessionIdNow) {
          setSession(active); // paused, resumed or moved on your other device: show it here too
          return;
        }
        stopCamera();
        syncPhaseAlerts(null);
        if (await hasTimelapse(sessionIdNow)) router.replace(`/session-recap/${sessionIdNow}`);
        else router.dismissTo('/sessions');
      })
      .catch(() => {}); // offline: the next change checks again
    return () => request.abort();
  }, [hereVersion, sessionIdNow]);

  const paused = !!session?.pausedAt;
  const [openedAt] = useState(() => Date.now());

  // Tick once a second while running and on screen. The time is always computed from the clock
  // (below), so it stays right even if the phone pauses the app in the background.
  const focused = useIsFocused();
  useEffect(() => {
    if (paused || !focused) return;
    const frame = requestAnimationFrame(() => setNow(Date.now())); // back on screen: right away
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
    };
  }, [paused, focused]);

  // Under another screen, focus mode wakes only when a block or break ends, so PhaseBuzz still
  // buzzes on time without redrawing this whole screen every second.
  useEffect(() => {
    if (paused || focused || !session || session.mode !== 'focus') return;
    const { phaseLeftMs } = pomodoro(elapsedOf(session, Date.now()), session.focusMinutes, session.breakMinutes);
    const timer = setTimeout(() => setNow(Date.now()), phaseLeftMs + 50);
    return () => clearTimeout(timer);
  }, [paused, focused, session, now]);

  // Focus mode: schedule the "Break time" / "Back to it" notifications for when the phone is locked.
  // Runs again after a pause, resume or skipped break (those change these fields).
  const { alerts } = useSettings();
  useEffect(() => {
    if (session) syncPhaseAlerts(session);
  }, [session?.id, session?.mode, session?.startedAt, session?.pausedAt, session?.pausedSeconds, alerts]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!session) {
    return (
      <Screen style={{ paddingTop: 8 }}>
        <BackButton onPress={goBack} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingBottom: 56 }}>
          {loadError ? (
            <ErrorMessage error={loadError} onRetry={() => {
              setLoadError(undefined);
              setAttempt((a) => a + 1);
            }} />
          ) : session === null ? (
            <>
              <AppText weight="bold" size={25}>No session running</AppText>
              <AppText color={colors.mutedStrong} style={{ textAlign: 'center' }}>Lock in from Home, or pick a spot to study at.</AppText>
              <View style={{ alignSelf: 'stretch', paddingHorizontal: 24, marginTop: 8 }}>
                <Button title="Find a spot" onPress={() => router.replace('/explore')} />
              </View>
            </>
          ) : (
            <>
              <ActivityIndicator color={colors.forest} />
              <AppText color={colors.mutedStrong}>Opening your timer…</AppText>
            </>
          )}
        </View>
      </Screen>
    );
  }

  const s = session; // a const the helper functions below can rely on
  const elapsedMs = elapsedOf(s, now);

  async function togglePause() {
    if (busy) return;
    setBusy(true);
    setActionError(undefined);
    await attemptTo(async () => {
      setSession(paused ? await resumeSession(s.id) : await pauseSession(s.id));
      setNow(Date.now());
    }, (e) => {
      setActionError(e as Error);
    }, () => {
      setBusy(false);
    });
  }

  async function handleEnd() {
    const minutes = Math.floor(elapsedMs / 60000);
    const ok = await confirm('End this session?', `You studied ${minutes < 1 ? 'less than a minute' : formatMinutes(minutes)} at ${placesLabel(s, 'inline')}.`, 'End');
    if (!ok) return;
    endingHere.current = true;
    setEnding(true);
    setActionError(undefined);
    await attemptTo(async () => {
      await endSession(s.id);
      syncPhaseAlerts(null); // no more block/break notifications
      router.replace(`/session-recap/${s.id}`); // the recap: the timelapse if there is one, and a song for the session
    }, (e) => {
      setActionError(e as Error);
      endingHere.current = false;
      setEnding(false);
    });
  }

  function goBack() {
    // the session keeps running; Home's "Lock in" brings you back here
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  const ringSize = Math.min(width - screenPadding * 2 - 20, 300);
  const hourProgress = (elapsedMs % 3_600_000) / 3_600_000; // open mode: the ring goes around once an hour
  const focusMode = s.mode === 'focus';
  // started just before this screen opened (you tapped Lock in): the ring winds up once as it appears
  const justStarted = openedAt - new Date(s.startedAt).getTime() < 10_000;
  const pomo = pomodoro(elapsedMs, s.focusMinutes, s.breakMinutes); // only used in focus mode
  const onBreak = focusMode && pomo.phase === 'break';

  // the line above the big number
  const status = paused
    ? 'Paused'
    : !focusMode
      ? 'You’re locked in.'
      : onBreak
        ? 'Break'
        : `Focus · Block ${pomo.block}`;
  const placeName = spot?.shortName ?? s.spot.name;

  async function handleSkipBreak() {
    if (busy) return;
    setBusy(true);
    setActionError(undefined);
    await attemptTo(async () => {
      setSession(await skipBreak(s.id, Math.ceil(pomo.phaseLeftMs / 1000)));
      setNow(Date.now());
    }, (e) => {
      setActionError(e as Error);
    }, () => {
      setBusy(false);
    });
  }

  return (
    // the whole screen turns soft green during a break
    <View style={{ flex: 1, backgroundColor: onBreak ? colors.breakBg : colors.cream }}>
      <Screen scroll transparent style={{ paddingTop: 8 }}>
        {/* Back arrow + spot pill on one line */}
        <View style={styles.topRow}>
          <BackButton onPress={goBack} />
          <SpotPill session={s} placeName={placeName} onBreak={onBreak} onMoved={setSession} />
          <View style={{ width: 44 }} />{/* as wide as the back arrow, so the pill is centred */}
        </View>

        {/* friends studying right now, anywhere: tap to see who */}
        <WorkingNow />

        {/* Ring: open mode goes around once an hour; focus mode fills through the current focus or break */}
        <View style={{ alignItems: 'center', marginVertical: 8 }}>
          {focusMode && <PhaseBuzz phaseKey={`${pomo.phase}-${pomo.block}`} />}
          <RingMotion still={paused || !focused} pulseKey={focusMode ? `${pomo.phase}-${pomo.block}` : 'open'}>
          <TimerRing
            size={ringSize}
            progress={focusMode ? pomo.phaseProgress : hourProgress}
            color={onBreak ? colors.breakRing : colors.sage}
            windUp={justStarted}
          >
            <AppText weight="medium" size={17} color={colors.mutedStrong}>
              {status}
            </AppText>
            <AppText
              weight="bold"
              size={64}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.clock, heroNumber(64, { timer: true }), { maxWidth: ringSize - 56 }]}
            >
              {focusMode ? formatCountdown(pomo.phaseLeftMs) : formatClock(elapsedMs)}
            </AppText>
            {focusMode && (
              <AppText weight="medium" size={13} color={colors.muted} style={{ fontVariant: ['tabular-nums'] }}>
                {onBreak ? `Block ${pomo.block + 1} next` : `${formatClock(elapsedMs)} total`}
              </AppText>
            )}
          </TimerRing>
          </RingMotion>
        </View>

        {/* Pause | End */}
        <View style={[{ flexDirection: 'row', gap: 12 }, width >= desktopLayout.breakpoint && { width: 320, alignSelf: 'center' }]}>
          <Squishy
            onPress={togglePause}
            disabled={busy}
            squish={0.92}
            accessibilityRole="button"
            style={[styles.action, styles.pause]}
          >
            <Ionicons name={paused ? 'play' : 'pause'} size={18} color={colors.forest} />
            <AppText weight="bold" size={18}>
              {paused ? 'Resume' : 'Pause'}
            </AppText>
          </Squishy>
          <Squishy
            onPress={handleEnd}
            disabled={ending}
            squish={0.92}
            accessibilityRole="button"
            accessibilityLabel="End session"
            style={[styles.action, styles.end]}
          >
            {ending ? (
              <ActivityIndicator color={colors.forest} />
            ) : (
              <>
                <Ionicons name="stop" size={18} color={colors.forest} />
                <AppText weight="bold" size={18}>
                  End
                </AppText>
              </>
            )}
          </Squishy>
        </View>
        <ErrorMessage error={actionError} />

        {/* the timelapse right under the controls, not below every card (it was cut off at the bottom) */}
        <TimelapseSection
          sessionId={s.id}
          paused={paused || ending}
          clock={s}
          onSessionChange={setSession}
          onTogglePause={togglePause}
          onEnd={handleEnd}
          ending={ending}
        />

        <TopicCard session={s} onChange={setSession} />
        <WorkingWith session={s} onChange={setSession} />

        {spot && <HereCard friends={friendsHere} total={spot.studyingCount} placeName={placeName} />}

        {onBreak && (
          <Button
            title={`Skip break, start block ${pomo.block + 1}`}
            icon="play"
            onPress={handleSkipBreak}
            loading={busy}
          />
        )}
      </Screen>
      <StillStudying />
    </View>
  );
}

// The spot at the top: tap to move the session somewhere else (picked the wrong spot, or you moved).
// The timer keeps going. Moving splits the session between the places (posts say both); the wrong
// spot moves all of it.
function SpotPill({ session, placeName, onBreak, onMoved }: { session: StudySession; placeName: string; onBreak: boolean; onMoved: (s: StudySession) => void }) {
  const colors = useColors();
  const styles = useStyles();
  const here = useMyLocation();
  const [choosing, setChoosing] = useState(false);
  const [spots, setSpots] = useState<Spot[]>();
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState<Error>();

  function open() {
    setError(undefined);
    setChoosing(true);
    getSpots()
      .then(setSpots)
      .catch((e) => {
        setChoosing(false);
        setError(e as Error);
      });
  }

  // Picked a new spot: did you move there (the time so far stays where it was), or was the session at
  // the wrong spot all along (all of it moves)? Under a minute in, there's nothing to split: it just moves.
  const [moveTo, setMoveTo] = useState<{ id: string; name: string }>();
  function pick(spotId: string) {
    if (spotId === session.spot.id) return;
    const name = spots?.find((sp) => sp.id === spotId)?.name ?? 'the new spot';
    setChoosing(false);
    if (elapsedOf(session) < 60_000) void move(spotId, true);
    else afterSheetCloses(() => setMoveTo({ id: spotId, name })); // the picker closes first (iPhone)
  }

  async function move(spotId: string, whole: boolean) {
    setMoveTo(undefined);
    setMoving(true);
    setError(undefined);
    await attemptTo(async () => {
      onMoved(await moveSession(session.id, spotId, whole));
    }, (e) => {
      setError(e as Error);
    }, () => {
      setMoving(false);
    });
  }
  const soFar = formatDuration(elapsedOf(session) / 60000);

  // closest first when we know where you are
  const distanceTo = (sp: Spot) =>
    here && sp.latitude != null && sp.longitude != null ? milesBetween(here, { latitude: sp.latitude, longitude: sp.longitude }) : null;
  const options = [...(spots ?? [])]
    .sort((a, b) => (distanceTo(a) ?? Infinity) - (distanceTo(b) ?? Infinity))
    .map((sp) => {
      const d = distanceTo(sp);
      return { value: sp.id, label: sp.name, sub: d !== null ? `${Math.max(0.1, Math.round(d * 10) / 10)} mi away` : undefined };
    });

  return (
    <View style={{ flexShrink: 1, alignItems: 'center', gap: 4 }}>
      <Squishy
        onPress={open}
        disabled={moving}
        squish={0.94}
        accessibilityRole="button"
        accessibilityLabel={`Studying at ${session.spot.name}. Change spot.`}
        style={[styles.pill, onBreak && { backgroundColor: colors.breakPill }]}
      >
        <Ionicons name="location-outline" size={18} color={colors.forest} />
        <AppText weight="semibold" size={18} numberOfLines={1} style={{ flexShrink: 1 }}>
          {placeName}
        </AppText>
        {moving ? <ActivityIndicator size="small" color={colors.forest} /> : <Ionicons name="chevron-down" size={16} color={colors.forest} />}
      </Squishy>
      <ErrorMessage error={error} />
      <OptionSheet
        visible={choosing && !!spots}
        title="Where are you studying now?"
        options={options}
        selected={session.spot.id}
        onSelect={pick}
        onClose={() => setChoosing(false)}
      />
      <OptionSheet
        visible={!!moveTo}
        selected=""
        title={`Move to ${moveTo?.name ?? ''}?`}
        options={[
          { value: 'moved', label: `I moved to ${moveTo?.name ?? 'here'}`, sub: `Your ${soFar} so far stays at ${session.spot.name}. The rest counts at ${moveTo?.name ?? 'the new spot'}.` },
          { value: 'wrong', label: 'I picked the wrong spot', sub: `All ${soFar} counts at ${moveTo?.name ?? 'the new spot'}.` },
        ]}
        onSelect={(how) => moveTo && void move(moveTo.id, how === 'wrong')}
        onClose={() => setMoveTo(undefined)}
      />
    </View>
  );
}

// Buzzes the phone when a focus block or break ends (while the app is open), if alerts are on
// The ring breathes very slowly while the clock runs (still when paused, or when Reduce Motion is
// on), and gives one soft pulse, with a double tap you feel, when a focus block or break ends.
const RING_BREATH_MS = 2000;
function RingMotion({ still, pulseKey, children }: { still: boolean; pulseKey: string; children: ReactNode }) {
  const calm = useReducedMotion();
  const breath = useSharedValue(0);
  const pulse = useSharedValue(1);
  const lastKey = useRef(pulseKey);

  useEffect(() => {
    if (still || calm) {
      cancelAnimation(breath);
      breath.set(withTiming(0, { duration: 400 }));
      return;
    }
    breath.set(withRepeat(withTiming(1, { duration: RING_BREATH_MS, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(breath);
  }, [still, calm, breath]);

  useEffect(() => {
    if (lastKey.current === pulseKey) return;
    lastKey.current = pulseKey;
    success();
    if (calm) return;
    pulse.set(withSequence(withTiming(1.06, { duration: 180, easing: Easing.out(Easing.quad) }), withSpring(1, { damping: 9, stiffness: 160 })));
  }, [pulseKey, calm, pulse]);

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() * (1 + breath.get() * 0.015) }] }));
  return <Reanimated.View style={animated}>{children}</Reanimated.View>;
}

function PhaseBuzz({ phaseKey }: { phaseKey: string }) {
  const last = useRef(phaseKey);
  useEffect(() => {
    if (last.current !== phaseKey && getSettings().alerts) Vibration.vibrate([0, 300, 150, 300]);
    last.current = phaseKey;
  }, [phaseKey]);
  return null;
}

// "Carol and Kevin are here too / plus 38 others at Van Pelt"
function HereCard({ friends, total, placeName }: { friends: Friend[]; total: number; placeName: string }) {
  const colors = useColors();
  const styles = useStyles();
  // the spot's count includes you and your friends, so leave them out
  const others = Math.max(total - friends.length - 1, 0);
  const shown = friends.slice(0, 2);

  return (
    <View style={[styles.card, { paddingVertical: 12 }]}>
      {friends.length > 0 ? (
        <View
          style={{
            width: 28 + 22 * (shown.length - 1) + 8,
            height: 40,
            flexDirection: 'row',
          }}
        >
          {shown.map((f, i) => (
            <View key={f.id} style={[styles.faceSmall, { left: i * 22, zIndex: 2 - i }]}>
              <PersonAvatar id={f.id} username={f.username} name={f.name} source={f.avatar} size={26} plain />
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.friendsIcon}>
          <Ionicons name="people-outline" size={22} color={colors.sage} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        {friends.length > 0 ? (
          <>
            <AppText size={16}>
              <PersonName person={shown[0]} weight="bold" size={16}>{shown[0].name.split(' ')[0]}</PersonName>
              {shown[1] && (
                <> and <PersonName person={shown[1]} weight="bold" size={16}>{shown[1].name.split(' ')[0]}</PersonName></>
              )}
              {friends.length > 2 ? ` +${friends.length - 2}` : ''} {friends.length === 1 ? 'is' : 'are'} here too
            </AppText>
            {others > 0 && (
              <AppText size={13} color={colors.mutedStrong}>
                plus {plural(others, 'other')} at {placeName}
              </AppText>
            )}
          </>
        ) : others > 0 ? (
          <AppText size={16}>
            <AppText weight="bold" size={16}>
              {plural(others, 'other')}
            </AppText>{' '}
            studying at {placeName}
          </AppText>
        ) : (
          <AppText size={16}>You’re the first one at {placeName}</AppText>
        )}
      </View>
    </View>
  );
}

// "What are you working on?": your topics for this session. Tap to pick some or make a new one.
// Older sessions without a topic still show the text typed before topics existed.
function TopicCard({ session, onChange }: { session: StudySession; onChange: (s: StudySession) => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();

  async function choose(topics: Topic[]) {
    setSaving(true);
    setError(undefined);
    await attemptTo(async () => {
      onChange(await updateSession(session.id, { topicIds: topics.map((t) => t.id) }));
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSaving(false);
    });
  }

  return (
    <>
      <Squishy
        onPress={() => setPicking(true)}
        squish={0.97}
        accessibilityRole="button"
        accessibilityLabel={session.topics.length ? `Working on ${session.topics.map((t) => t.name).join(', ')}. Change topics.` : 'Pick what you’re working on'}
        style={styles.card}
      >
        <View style={styles.iconSlot}>
          <Ionicons name="book-outline" size={24} color={colors.sage} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <AppText weight="bold" size={16} numberOfLines={1}>
            What are you working on?
          </AppText>
          {session.topics.length > 0 ? (
            <TopicChips topics={session.topics} />
          ) : (
            <AppText size={15} color={colors.mutedStrong} numberOfLines={1}>
              {session.project || 'Pick a topic'}
            </AppText>
          )}
        </View>
        {saving ? <ActivityIndicator color={colors.forest} /> : <Ionicons name="chevron-forward" size={20} color={colors.mutedStrong} />}
      </Squishy>
      <ErrorMessage error={error} />
      <TopicSheet visible={picking} selected={session.topics} onDone={choose} onClose={() => setPicking(false)} />
    </>
  );
}

const CARD_RADIUS = 22;
const CARD_PADDING = 12;

const useStyles = makeStyles((colors) => ({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  pill: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    height: 40,
    borderRadius: 999,
    backgroundColor: colors.sageTint,
  },
  clock: { marginVertical: 2 },
  action: {
    flex: 1,
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 999, // a pill, like every other button
  },
  pause: { backgroundColor: colors.pauseBg },
  end: { backgroundColor: colors.ink(0.08) },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: CARD_PADDING,
    ...squircle(CARD_RADIUS),
    backgroundColor: colors.surface,
  },
  iconSlot: { width: 32, alignItems: 'center' }, // "What are you working on?": just the icon, no box
  friendsIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  faceSmall: {
    position: 'absolute',
    top: 6,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: colors.surface, // the card behind (white would glow in dark mode)
  },
}));
