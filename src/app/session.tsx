import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { TimelapseSection } from '@/components/timelapse/TimelapseSection';
import { colors, fonts } from '@/constants/theme';
import { endSession, getActiveSession, getSpot, pauseSession, resumeSession, updateSession } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { formatClock, formatMinutes } from '@/lib/format';
import { listFrames } from '@/lib/timelapse';
import type { StudySession } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

export default function StudySessionScreen() {
  const [session, setSession] = useState<StudySession | null>();  // undefined = loading, null = none running
  const [othersStudying, setOthersStudying] = useState<number>();
  const [now, setNow] = useState(() => Date.now()); // () => : read the clock once, not on every redraw
  const [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState(false); // a pause/resume is in progress: ignore extra taps
  const [actionError, setActionError] = useState<Error>();

  // Load the running session, then its spot (for "10+ others studying here")
  useEffect(() => {
    getActiveSession().then((s) => {
      setSession(s);
      if (s) getSpot(s.spot.id).then((spot) => setOthersStudying(spot.studyingCount));
    });
  }, []);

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
        <ActivityIndicator color={colors.forest} />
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

  return (
    <Screen style={{ paddingTop: 8, paddingBottom: 24 }}>
      <Pressable onPress={goBack} hitSlop={12} style={{ alignSelf: 'flex-start' }}>
        <Ionicons name="arrow-back" size={28} color={colors.forest} />
      </Pressable>

      {/* Spot pill */}
      <View style={styles.pill}>
        <Ionicons name="location-outline" size={20} color={colors.forest} />
        <AppText weight="semibold" size={20} numberOfLines={1} style={{ flexShrink: 1 }}>
          {s.spot.name}
        </AppText>
      </View>

      {/* Timer */}
      <View style={{ alignItems: 'center' }}>
        <AppText weight="medium" size={18} color={colors.sage}>
          {paused ? 'Paused' : 'You’re locked in.'}
        </AppText>
        <AppText weight="bold" size={115} numberOfLines={1} adjustsFontSizeToFit style={styles.clock}>
          {formatClock(elapsedMs)}
        </AppText>
        <AppText weight="medium" size={18}>
          Time elapsed
        </AppText>
      </View>

      <Pressable onPress={togglePause} disabled={busy} style={({ pressed }) => [styles.pauseButton, pressed && { opacity: 0.8 }]}>
        <Ionicons name={paused ? 'play' : 'pause'} size={60} color={colors.forest} />
      </Pressable>

      <ProjectCard session={s} onChange={setSession} />

      {othersStudying !== undefined && (
        <View style={styles.others}>
          <Ionicons name="people-outline" size={30} color={colors.forest} />
          <AppText weight="medium" size={18}>
            {othersStudying}+ others studying here
          </AppText>
        </View>
      )}

      <TimelapseSection sessionId={s.id} paused={paused} />

      <View style={{ flex: 1 }} />
      <ErrorMessage error={actionError} />
      <Button big title="End Session" icon="stop-circle-outline" onPress={handleEnd} loading={ending} />
    </Screen>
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
      <Ionicons name="code-slash" size={32} color={colors.forest} />
      <View style={styles.cardDivider} />
      <View style={{ flex: 1 }}>
        {editing ? (
          <>
            <TextInput value={project} onChangeText={setProject} placeholder="Project" placeholderTextColor={colors.sage} style={[styles.input, { fontFamily: fonts.bold }]} autoFocus />
            <TextInput value={tag} onChangeText={setTag} placeholder="Tag (e.g. Spark Work)" placeholderTextColor={colors.sage} style={styles.input} onSubmitEditing={save} />
          </>
        ) : (
          <>
            <AppText weight="bold" size={18} numberOfLines={1}>
              {session.project || 'What are you working on?'}
            </AppText>
            <AppText size={18} numberOfLines={1}>
              {session.projectTag || 'Add a project'}
            </AppText>
          </>
        )}
      </View>
      <Pressable onPress={editing ? save : () => setEditing(true)} hitSlop={12}>
        <Ionicons name={editing ? 'checkmark' : 'pencil-outline'} size={26} color={colors.forest} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'center',
    maxWidth: '90%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    height: 37,
    borderRadius: 999,
    backgroundColor: colors.sageTint,
  },
  clock: { fontVariant: ['tabular-nums'], lineHeight: 130 }, // tabular = digits don't jiggle
  pauseButton: {
    alignSelf: 'center',
    width: 107,
    height: 107,
    borderRadius: 54,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.sageLight,
  },
  card: {
    minHeight: 78,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 15,
    borderWidth: 0.5,
    borderColor: colors.sage,
    backgroundColor: colors.sageTint,
  },
  cardDivider: { width: 1, alignSelf: 'stretch', backgroundColor: colors.forest },
  input: { fontFamily: fonts.regular, fontSize: 18, color: colors.forest, paddingVertical: 2 },
  others: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
});