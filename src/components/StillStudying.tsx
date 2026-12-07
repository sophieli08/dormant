import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Wheel } from '@/components/plans/PlanTimeWheels';
import { useColors } from '@/constants/theme';
import { syncPhaseAlerts } from '@/lib/alerts';
import { endSessionAt } from '@/lib/api';
import { getCurrentSession, useCurrentSession } from '@/lib/currentSession';
import { elapsedMs, formatDuration } from '@/lib/format';
import { leftSpotStore } from '@/lib/leftSpot';
import { MovedSpot } from '@/components/MovedSpot';
import type { StudySession } from '@/types';
import { router } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { attempt, attemptSync } from '@/lib/attempt';

const ASK_AFTER_MS = 3 * 60 * 60 * 1000; // 3 hours studied, then every 3 hours after a "Yes"
const STEP_MS = 5 * 60 * 1000;
const asked = (id: string) => `dormant.stillStudying.${id}`;

const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
function timeLabel(t: number) {
  const day = new Date(t);
  const today = new Date();
  if (day.toDateString() === today.toDateString()) return TIME.format(t);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  return `${day.toDateString() === yesterday.toDateString() ? 'Yesterday' : day.toLocaleDateString('en-US', { weekday: 'short' })} ${TIME.format(t)}`;
}

function lastYes(id: string) {
  return attemptSync(() => {
    return Number(localStorage.getItem(asked(id))) || 0;
  }, () => {
    return 0;
  });
}

// Should we ask? Only when you come back to the app (not while you're using it): a running,
// unpaused session with 3+ hours on it, and no "Yes" in the last 3 hours.
function needsAsking(s: StudySession | null) {
  if (!s || s.pausedAt) return false;
  return elapsedMs(s) >= ASK_AFTER_MS && Date.now() - lastYes(s.id) >= ASK_AFTER_MS;
}

// Mounted on the tabs (TabsLayout) and the timer (session.tsx): a sheet shows on the screen you're on.
// "Still studying?" For people who leave the timer running: opening the app with a session that's
// been going 3+ hours asks Yes, or "I stopped earlier" and when, and the session ends then.
export function StillStudying() {
  const colors = useColors();
  const session = useCurrentSession();
  const [open, setOpen] = useState<StudySession | null>(null);
  const [picking, setPicking] = useState(false);
  const [stop, setStop] = useState(0);
  const [now, setNow] = useState(0); // when it asked: the wheel runs from the start to then
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();
  // the app found you away from the spot and doesn't know when you left (leftSpot.ts): ask
  const left = useSyncExternalStore(leftSpotStore.subscribe, leftSpotStore.get, () => null);
  useEffect(() => leftSpotStore.subscribe(() => {
    const next = leftSpotStore.get();
    if (!next) return setOpen(null);
    const t = Date.now();
    setOpen(next.session);
    setNow(t);
    setStop(Math.min(Math.ceil(next.lastThere / STEP_MS) * STEP_MS, t - STEP_MS));
    setPicking(true);
    setError(undefined);
  }), []);

  // when the session first loads, and each time you come back to the app
  const sessionId = session?.id;
  useEffect(() => {
    function check() {
      if (document.visibilityState !== 'visible') return;
      const s = getCurrentSession();
      if (s && needsAsking(s)) {
        setOpen(s);
        setNow(Date.now());
        setPicking(false);
        setError(undefined);
      }
    }
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [sessionId]);

  // the session ended some other way (End, another device): nothing to ask
  if (open && session?.id !== open.id && !saving) setOpen(null);

  const s = open;
  const start = s ? Date.parse(s.startedAt) : 0;
  const times: number[] = [];
  if (s) for (let t = Math.ceil((start + STEP_MS) / STEP_MS) * STEP_MS; t < now; t += STEP_MS) times.push(t);
  const studiedTo = (t: number) => (s ? Math.max(0, (t - start) / 60000 - s.pausedSeconds / 60) : 0);

  function yes() {
    if (left) leftSpotStore.stay();
    if (s) {
      attemptSync(() => {
        localStorage.setItem(asked(s.id), String(Date.now()));
      }, () => {});
    }
    setOpen(null);
  }

  function stoppedEarlier() {
    // start the wheel an hour in (or as close as it gets)
    setStop(times.find((t) => t >= start + 60 * 60 * 1000) ?? times[times.length - 1] ?? now);
    setPicking(true);
  }

  async function end() {
    if (!s) return;
    setSaving(true);
    setError(undefined);
    await attempt(async () => {
      await endSessionAt(s.id, new Date(stop));
      syncPhaseAlerts(null);
      leftSpotStore.done();
      setOpen(null);
      setPicking(false);
      router.push(`/session-recap/${s.id}`); // the recap, like ending it from the timer
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSaving(false);
    });
  }

  return (
    <>
    {/* "Studying at Van Pelt now?" when the app sees you at another spot */}
    <MovedSpot />
    {/* mounted on the tabs and on the timer: a "Yes" in one also answers the other */}
    <BottomSheet
      visible={!!open && (picking || saving || !!left || needsAsking(open))}
      title={left ? `You left ${left.session.spot.name}` : picking ? 'When did you stop?' : 'Still studying?'}
      onClose={yes}
    >
      {s && !picking && (
        <View style={{ gap: 16 }}>
          <AppText size={16} color={colors.mutedStrong}>
            Your timer at {s.spot.name} has been running for {formatDuration(elapsedMs(s) / 60000)}.
          </AppText>
          <View style={{ gap: 10 }}>
            <Button title="Yes, still going" onPress={yes} />
            <Button outline title="I stopped earlier" onPress={stoppedEarlier} />
          </View>
        </View>
      )}
      {s && picking && (
        <View style={{ gap: 16 }}>
          {left && (
            <AppText size={16} color={colors.mutedStrong}>
              Your timer’s still running. When did you stop?
            </AppText>
          )}
          {times.length > 0 && (
            <Wheel label="Stopped at" values={times} labels={times.map(timeLabel)} value={stop} onChange={setStop} colors={colors} />
          )}
          <AppText size={15} color={colors.mutedStrong}>
            Counts as {formatDuration(studiedTo(stop))} at {s.spot.name}.
          </AppText>
          <ErrorMessage error={error} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              {left ? (
                <Button outline height={48} title="I’m still here" onPress={yes} disabled={saving} />
              ) : (
                <Button outline height={48} title="Back" onPress={() => setPicking(false)} disabled={saving} />
              )}
            </View>
            <View style={{ flex: 1 }}><Button height={48} title="End session" onPress={end} loading={saving} /></View>
          </View>
        </View>
      )}
    </BottomSheet>
    </>
  );
}
