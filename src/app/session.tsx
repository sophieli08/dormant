import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { TimelapseSection } from '@/components/timelapse/TimelapseSection';
import { TimerRing } from '@/components/TimerRing';
import { concentric, fonts, makeStyles, screenPadding, squircle, textSize, useColors } from '@/constants/theme';
import {
  endSession,
  getActiveSession,
  getFriendsStudying,
  getSpot,
  pauseSession,
  resumeSession,
  skipBreak,
  updateSession,
} from '@/lib/api';
import { syncPhaseAlerts } from '@/lib/alerts';
import { confirm } from '@/lib/confirm';
import { elapsedMs as elapsedOf, formatClock, formatCountdown, formatMinutes } from '@/lib/format';
import { pomodoro } from '@/lib/pomodoro';
import { getSettings, useSettings } from '@/lib/settings';
import { plural } from '@/lib/spots';
import { listFrames } from '@/lib/timelapse';
import type { Friend, Spot, StudySession } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, TextInput, useWindowDimensions, Vibration, View } from 'react-native';


export default function StudySessionScreen() {
  const colors = useColors();
  const styles = useStyles();
  const [session, setSession] = useState<StudySession | null>(); // undefined = loading, null = none running
  const [spot, setSpot] = useState<Spot>(); // for the short name and "others here"
  const [friendsHere, setFriendsHere] = useState<Friend[]>([]);
  const { width } = useWindowDimensions();
  const [now, setNow] = useState(() => Date.now()); // () => : read the clock once, not on every redraw
  const [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState(false); // a pause/resume is in progress: ignore extra taps
  const [actionError, setActionError] = useState<Error>();
  const [loadError, setLoadError] = useState<Error>();
  const [attempt, setAttempt] = useState(0); // bumped by "Tap to try again"

  // Load the running session, then its spot (for "10+ others studying here")
  useEffect(() => {
    getActiveSession()
      .then((s) => {
        setLoadError(undefined);
        setSession(s);
        if (!s) return;
        // the spot's short name and "who's here" are extras: if they fail, just leave them out
        getSpot(s.spot.id)
          .then(setSpot)
          .catch(() => {});
        getFriendsStudying()
          .then((list) => setFriendsHere(list.filter((f) => f.studyingAt === s.spot.name)))
          .catch(() => {});
      })
      .catch((e) => setLoadError(e as Error));
  }, [attempt]);

  const paused = !!session?.pausedAt;

  // Tick once a second while running. The time is always computed from the clock (below),
  // so it stays right even if the phone pauses the app in the background.
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [paused]);

  // Focus mode: schedule the "Break time" / "Back to it" notifications for when the phone is locked.
  // Runs again after a pause, resume or skipped break (those change these fields).
  const { alerts } = useSettings();
  useEffect(() => {
    if (session) syncPhaseAlerts(session);
  }, [session?.id, session?.mode, session?.startedAt, session?.pausedAt, session?.pausedSeconds, alerts]); // eslint-disable-line react-hooks/exhaustive-deps

  if (session === undefined) {
    return (
      <Screen style={{ justifyContent: 'center' }}>
        {loadError ? (
          <ErrorMessage error={loadError} onRetry={() => setAttempt((a) => a + 1)} />
        ) : (
          <ActivityIndicator color={colors.forest} />
        )}
      </Screen>
    );
  }

  if (session === null) {
    return (
      <Screen style={{ justifyContent: 'center', alignItems: 'center' }}>
        <AppText weight="bold" size={25}>
          No session running
        </AppText>
        <Button title="Find a spot" onPress={() => router.replace('/explore')} />
      </Screen>
    );
  }

  const s = session; // a const the helper functions below can rely on
  const elapsedMs = elapsedOf(s, now);

  async function togglePause() {
    if (busy) return;
    setBusy(true);
    setActionError(undefined);
    try {
      setSession(paused ? await resumeSession(s.id) : await pauseSession(s.id));
      setNow(Date.now());
    } catch (e) {
      setActionError(e as Error);
    } finally {
      setBusy(false);
    }
  }

  async function handleEnd() {
    const minutes = Math.floor(elapsedMs / 60000);
    const ok = await confirm('End this session?', `You studied ${formatMinutes(minutes)} at ${s.spot.name}.`, 'End');
    if (!ok) return;
    setEnding(true);
    setActionError(undefined);
    try {
      await endSession(s.id);
      syncPhaseAlerts(null); // no more block/break notifications
      if (listFrames(s.id).length > 0) {
        router.replace(`/session-recap/${s.id}`); // show the timelapse first
      } else {
        router.dismissTo('/sessions'); // close the timer and open the Sessions tab
      }
    } catch (e) {
      setActionError(e as Error);
      setEnding(false);
    }
  }

  function goBack() {
    // the session keeps running; Home's "Lock in" brings you back here
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  const ringSize = Math.min(width - screenPadding * 2 - 20, 300);
  const hourProgress = (elapsedMs % 3_600_000) / 3_600_000; // open mode: the ring goes around once an hour
  const focusMode = s.mode === 'focus';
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
    try {
      setSession(await skipBreak(s.id, Math.ceil(pomo.phaseLeftMs / 1000)));
      setNow(Date.now());
    } catch (e) {
      setActionError(e as Error);
    } finally {
      setBusy(false);
    }
  }

  return (
    // the whole screen turns soft green during a break
    <View style={{ flex: 1, backgroundColor: onBreak ? colors.breakBg : colors.cream }}>
      <Screen scroll transparent style={{ paddingTop: 8, gap: 14 }}>
        {/* Back arrow + spot pill on one line */}
        <View style={styles.topRow}>
          <Pressable onPress={goBack} hitSlop={12} accessibilityLabel="Back">
            <Ionicons name="arrow-back" size={28} color={colors.forest} />
          </Pressable>
          <View style={[styles.pill, onBreak && { backgroundColor: colors.breakPill }]}>
            <Ionicons name="location-outline" size={18} color={colors.forest} />
            <AppText weight="semibold" size={18} numberOfLines={1} style={{ flexShrink: 1 }}>
              {placeName}
            </AppText>
          </View>
          <View style={{ width: 28 }} />
        </View>

        {/* Ring: open mode goes around once an hour; focus mode fills through the current focus or break */}
        <View style={{ alignItems: 'center', marginVertical: 8 }}>
          {focusMode && <PhaseBuzz phaseKey={`${pomo.phase}-${pomo.block}`} />}
          <TimerRing
            size={ringSize}
            progress={focusMode ? pomo.phaseProgress : hourProgress}
            color={onBreak ? colors.breakRing : colors.sage}
          >
            <AppText weight="medium" size={17} color={onBreak ? colors.breakText : colors.sage}>
              {status}
            </AppText>
            <AppText
              weight="bold"
              size={64}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.clock, { maxWidth: ringSize - 56 }]}
            >
              {focusMode ? formatCountdown(pomo.phaseLeftMs) : formatClock(elapsedMs)}
            </AppText>
            {focusMode && (
              <AppText weight="medium" size={13} color={colors.muted}>
                {onBreak ? `Block ${pomo.block + 1} next` : `${formatClock(elapsedMs)} total`}
              </AppText>
            )}
          </TimerRing>
        </View>

        {/* Pause | End */}
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Pressable
            onPress={togglePause}
            disabled={busy}
            style={({ pressed }) => [styles.action, styles.pause, pressed && { opacity: 0.8 }]}
          >
            <Ionicons name={paused ? 'play' : 'pause'} size={20} color={colors.forest} />
            <AppText weight="bold" size={18}>
              {paused ? 'Resume' : 'Pause'}
            </AppText>
          </Pressable>
          <Pressable
            onPress={handleEnd}
            disabled={ending}
            style={({ pressed }) => [styles.action, styles.end, pressed && { opacity: 0.8 }]}
          >
            {ending ? (
              <ActivityIndicator color={colors.forest} />
            ) : (
              <>
                <Ionicons name="stop" size={16} color={colors.forest} />
                <AppText weight="bold" size={18}>
                  End
                </AppText>
              </>
            )}
          </Pressable>
        </View>
        <ErrorMessage error={actionError} />

        <ProjectCard session={s} onChange={setSession} />

        {spot && <HereCard friends={friendsHere} total={spot.studyingCount} placeName={placeName} />}

        {onBreak && (
          <Button
            title={`Skip break, start block ${pomo.block + 1}`}
            icon="play"
            onPress={handleSkipBreak}
            loading={busy}
          />
        )}

        <TimelapseSection sessionId={s.id} paused={paused} elapsedMs={elapsedMs} />
      </Screen>
    </View>
  );
}

// Buzzes the phone when a focus block or break ends (while the app is open), if alerts are on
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
  const names = friends.slice(0, 2).map((f) => f.name.split(' ')[0]);

  return (
    <View style={[styles.card, { paddingVertical: 12 }]}>
      {friends.length > 0 ? (
        <View
          style={{
            width: 28 + 22 * (Math.min(friends.length, 2) - 1) + 8,
            height: 40,
            flexDirection: 'row',
          }}
        >
          {friends.slice(0, 2).map((f, i) => (
            <Image key={f.id} source={f.avatar} style={[styles.faceSmall, { left: i * 22, zIndex: 2 - i }]} />
          ))}
        </View>
      ) : (
        <View style={styles.iconBox}>
          <Ionicons name="people-outline" size={22} color={colors.sage} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        {friends.length > 0 ? (
          <>
            <AppText size={16}>
              <AppText weight="bold" size={16}>
                {names[0]}
              </AppText>
              {names[1] ? ' and ' : ''}
              {names[1] && (
                <AppText weight="bold" size={16}>
                  {names[1]}
                </AppText>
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

// "Dormant / Spark Work" card. Tap the pencil to edit; ✓ saves, ✕ cancels.
function ProjectCard({ session, onChange }: { session: StudySession; onChange: (s: StudySession) => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();
  const [project, setProject] = useState(session.project ?? '');
  const [tag, setTag] = useState(session.projectTag ?? '');

  function startEditing() {
    setProject(session.project ?? '');
    setTag(session.projectTag ?? '');
    setError(undefined);
    setEditing(true);
  }

  function cancel() {
    setError(undefined);
    setEditing(false);
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    setError(undefined);
    try {
      onChange(await updateSession(session.id, { project: project.trim(), projectTag: tag.trim() }));
      setEditing(false);
    } catch (e) {
      setError(e as Error); // stay in edit mode so nothing typed is lost
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <View style={styles.card}>
        <View style={styles.iconBox}>
          <Ionicons name="code-slash" size={20} color={colors.sage} />
        </View>
        <View style={{ flex: 1 }}>
          {editing ? (
            <>
              <TextInput
                value={project}
                onChangeText={setProject}
                placeholder="Project"
                placeholderTextColor={colors.sage}
                style={[styles.input, { fontFamily: fonts.bold }]}
                autoFocus
                returnKeyType="next"
                editable={!saving}
              />
              <TextInput
                value={tag}
                onChangeText={setTag}
                placeholder="Tag (e.g. Spark Work)"
                placeholderTextColor={colors.sage}
                style={[styles.input, { fontSize: textSize(15) }]}
                returnKeyType="done"
                onSubmitEditing={save}
                editable={!saving}
              />
            </>
          ) : (
            <>
              <AppText weight="bold" size={18} numberOfLines={1}>
                {session.project || 'What are you working on?'}
              </AppText>
              <AppText size={15} color={colors.mutedStrong} numberOfLines={1}>
                {session.projectTag || 'Add a project'}
              </AppText>
            </>
          )}
        </View>
        {editing ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={cancel}
              disabled={saving}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Cancel editing"
              style={[styles.iconBox, { backgroundColor: colors.ink(0.06) }]}
            >
              <Ionicons name="close" size={20} color={colors.forest} />
            </Pressable>
            <Pressable
              onPress={save}
              disabled={saving}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Save project"
              style={[styles.iconBox, { backgroundColor: colors.primary }]}
            >
              {saving ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Ionicons name="checkmark" size={20} color={colors.onPrimary} />
              )}
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={startEditing}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Edit project"
            style={[styles.iconBox, { backgroundColor: colors.ink(0.06) }]}
          >
            <Ionicons name="pencil-outline" size={20} color={colors.forest} />
          </Pressable>
        )}
      </View>
      <ErrorMessage error={error} />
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
  clock: { fontVariant: ['tabular-nums'], marginVertical: 2 }, // tabular = digits don't jiggle
  action: {
    flex: 1,
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    ...squircle(16),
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
  // boxes in the card's corners: radius 22 − 12 padding = 10
  iconBox: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    ...squircle(concentric(CARD_RADIUS, CARD_PADDING)),
    backgroundColor: colors.sageTint,
  },
  faceSmall: {
    position: 'absolute',
    top: 6,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: colors.white,
  },
  input: {
    fontFamily: fonts.regular,
    fontSize: textSize(18),
    color: colors.forest,
    paddingVertical: 2,
  },
}));
