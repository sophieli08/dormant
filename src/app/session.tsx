import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { TimelapseSection } from '@/components/timelapse/TimelapseSection';
import { TimerRing } from '@/components/TimerRing';
import { colors, concentric, fonts, screenPadding, squircle, textSize } from '@/constants/theme';
import {
  endSession,
  getActiveSession,
  getFriendsStudying,
  getSpot,
  pauseSession,
  resumeSession,
  updateSession,
} from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { formatClock, formatMinutes } from '@/lib/format';
import { listFrames } from '@/lib/timelapse';
import type { Friend, Spot, StudySession } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';

const DAILY_GOAL_MIN = 120; // today's goal: 2 hours (later: from the user's profile)
const muted = 'rgba(24,60,48,0.7)';

export default function StudySessionScreen() {
  const [session, setSession] = useState<StudySession | null>();  // undefined = loading, null = none running
  const [spot, setSpot] = useState<Spot>();               // for the short name and "others here"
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
        getSpot(s.spot.id).then(setSpot).catch(() => {});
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

  // elapsed = (now, or when the pause started) − start − time spent paused before
  const s = session; // a const the helper functions below can rely on
  const end = s.pausedAt ? new Date(s.pausedAt).getTime() : now;
  const elapsedMs = end - new Date(s.startedAt).getTime() - s.pausedSeconds * 1000;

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
  const goalProgress = elapsedMs / (DAILY_GOAL_MIN * 60000);
  const placeName = spot?.shortName ?? s.spot.name;

  return (
    <Screen scroll style={{ paddingTop: 8, gap: 14 }}>
      {/* Back arrow + spot pill on one line */}
      <View style={styles.topRow}>
        <Pressable onPress={goBack} hitSlop={12} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={28} color={colors.forest} />
        </Pressable>
        <View style={styles.pill}>
          <Ionicons name="location-outline" size={18} color={colors.forest} />
          <AppText weight="semibold" size={18} numberOfLines={1} style={{ flexShrink: 1 }}>
            {placeName}
          </AppText>
        </View>
        <View style={{ width: 28 }} />
      </View>

      {/* Ring: fills toward today's goal */}
      <View style={{ alignItems: 'center', marginVertical: 8 }}>
        <TimerRing size={ringSize} progress={goalProgress}>
          <AppText weight="medium" size={17} color={colors.sage}>
            {paused ? 'Paused' : 'You’re locked in.'}
          </AppText>
          <AppText
            weight="bold"
            size={64}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.clock, { maxWidth: ringSize - 56 }]}
          >
            {formatClock(elapsedMs)}
          </AppText>
          <AppText weight="medium" size={15} color={colors.sage}>
            {goalProgress >= 1
              ? `Today’s ${DAILY_GOAL_MIN / 60}h goal reached`
              : `${Math.floor(goalProgress * 100)}% of today’s ${DAILY_GOAL_MIN / 60}h goal`}
          </AppText>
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

      <TimelapseSection sessionId={s.id} paused={paused} elapsedMs={elapsedMs} />
    </Screen>
  );
}

// "Carol and Kevin are here too / plus 38 others at Van Pelt"
function HereCard({ friends, total, placeName }: { friends: Friend[]; total: number; placeName: string }) {
  const others = Math.max(total - friends.length, 0);
  const names = friends.slice(0, 2).map((f) => f.name.split(' ')[0]);

  return (
    <View style={[styles.card, { paddingVertical: 12 }]}>
      {friends.length > 0 ? (
        <View style={{ width: 28 + 22 * (Math.min(friends.length, 2) - 1) + 8, height: 40, flexDirection: 'row' }}>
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
              <AppText size={13} color={muted}>
                plus {others} others at {placeName}
              </AppText>
            )}
          </>
        ) : (
          <AppText size={16}>
            <AppText weight="bold" size={16}>
              {others}+
            </AppText>{' '}
            others studying at {placeName}
          </AppText>
        )}
      </View>
    </View>
  );
}

// "Dormant / Spark Work" card. Tap the pencil to edit, the check to save.
function ProjectCard({ session, onChange }: { session: StudySession; onChange: (s: StudySession) => void }) {
  const [editing, setEditing] = useState(false);
  const [project, setProject] = useState(session.project ?? '');
  const [tag, setTag] = useState(session.projectTag ?? '');

  async function save() {
    onChange(await updateSession(session.id, { project: project.trim(), projectTag: tag.trim() }));
    setEditing(false);
  }

  return (
    <View style={styles.card}>
      <View style={styles.iconBox}>
        <Ionicons name="code-slash" size={20} color={colors.sage} />
      </View>
      <View style={{ flex: 1 }}>
        {editing ? (
          <>
            <TextInput value={project} onChangeText={setProject} placeholder="Project" placeholderTextColor={colors.sage} style={[styles.input, { fontFamily: fonts.bold }]} autoFocus />
            <TextInput value={tag} onChangeText={setTag} placeholder="Tag (e.g. Spark Work)" placeholderTextColor={colors.sage} style={[styles.input, { fontSize: textSize(15) }]} onSubmitEditing={save} />
          </>
        ) : (
          <>
            <AppText weight="bold" size={18} numberOfLines={1}>
              {session.project || 'What are you working on?'}
            </AppText>
            <AppText size={15} color={muted} numberOfLines={1}>
              {session.projectTag || 'Add a project'}
            </AppText>
          </>
        )}
      </View>
      <Pressable
        onPress={editing ? save : () => setEditing(true)}
        hitSlop={8}
        accessibilityLabel={editing ? 'Save project' : 'Edit project'}
        style={[styles.iconBox, { backgroundColor: 'rgba(24,60,48,0.06)' }]}
      >
        <Ionicons name={editing ? 'checkmark' : 'pencil-outline'} size={20} color={colors.forest} />
      </Pressable>
    </View>
  );
}

const CARD_RADIUS = 22;
const CARD_PADDING = 12;

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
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
  pause: { backgroundColor: 'rgba(108,135,79,0.5)' },
  end: { backgroundColor: 'rgba(24,60,48,0.08)' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: CARD_PADDING,
    ...squircle(CARD_RADIUS),
    backgroundColor: colors.white,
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
  faceSmall: { position: 'absolute', top: 6, width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: colors.white },
  input: { fontFamily: fonts.regular, fontSize: textSize(18), color: colors.forest, paddingVertical: 2 },
});
