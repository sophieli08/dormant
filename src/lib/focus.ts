// Focus score: how often you left dormant during a session, and how much of your study time you
// were actually in it. "Left 3 times · 92% focused" on the recap and on the session's page.
//
// Leaving = the app goes to the background (on the website: the tab is hidden). Only study time
// counts: time away during a focus-mode break or while paused isn't held against you, and a quick
// look away (under 10 seconds) isn't counted. It's kept on this device only, per session.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { getCurrentSession, onCurrentSessionChange } from './currentSession';
import { elapsedMs } from './format';
import { BREAK_MIN, FOCUS_MIN } from './pomodoro';
import type { StudySession } from '@/types';

type Record = { leaves: number; awayMs: number; leftAt?: number };

const MIN_AWAY_MS = 10_000;
const key = (sessionId: string) => `dormant.focus.${sessionId}`;

async function read(sessionId: string): Promise<Record | null> {
  try {
    const raw = await AsyncStorage.getItem(key(sessionId));
    return raw ? (JSON.parse(raw) as Record) : null;
  } catch {
    return null;
  }
}

function write(sessionId: string, record: Record) {
  return AsyncStorage.setItem(key(sessionId), JSON.stringify(record)).catch(() => {});
}

// Study time in the first `elapsed` ms of a session: all of it in open mode; in focus mode,
// only the focus blocks (not the breaks)
function studyTime(session: StudySession, elapsed: number) {
  if (session.mode !== 'focus') return Math.max(0, elapsed);
  const focusMin = session.focusMinutes ?? FOCUS_MIN;
  const focus = focusMin * 60_000;
  const block = (focusMin + (session.breakMinutes ?? BREAK_MIN)) * 60_000;
  const t = Math.max(0, elapsed);
  return Math.floor(t / block) * focus + Math.min(t % block, focus);
}

// Back from being away: add it up (if it was long enough to count)
function settle(session: StudySession, record: Record, now = Date.now()) {
  if (record.leftAt === undefined) return record;
  const away = studyTime(session, elapsedMs(session, now)) - studyTime(session, elapsedMs(session, record.leftAt));
  const next = { leaves: record.leaves, awayMs: record.awayMs };
  if (away >= MIN_AWAY_MS) {
    next.leaves += 1;
    next.awayMs += away;
  }
  return next;
}

let started = false;

/** Starts watching for leaving the app (once, from the root layout). */
export function startFocusTracking() {
  if (started) return;
  started = true;

  AppState.addEventListener('change', async (state) => {
    const session = getCurrentSession();
    if (!session) return;
    const record = (await read(session.id)) ?? { leaves: 0, awayMs: 0 };
    if (state === 'background') {
      if (session.pausedAt || record.leftAt !== undefined) return; // paused: leaving doesn't count
      await write(session.id, { ...record, leftAt: Date.now() });
    } else if (state === 'active') {
      if (record.leftAt !== undefined) await write(session.id, settle(session, record));
    }
  });

  // A running session (just started, or found when the app opens): make sure it has a record,
  // and if you closed the app while away and came back to it, count that time away now
  onCurrentSessionChange(async () => {
    const session = getCurrentSession();
    if (!session || AppState.currentState !== 'active') return;
    const record = await read(session.id);
    if (!record) await write(session.id, { leaves: 0, awayMs: 0 });
    else if (record.leftAt !== undefined) await write(session.id, settle(session, record));
  });
}

export type FocusScore = { leaves: number; percent: number };

/** A finished session's focus score, or null if it wasn't tracked on this device. */
export async function getFocusScore(session: StudySession): Promise<FocusScore | null> {
  const record = await read(session.id);
  if (!record) return null;
  const total = studyTime(session, elapsedMs(session, new Date(session.endedAt ?? Date.now()).getTime()));
  if (total <= 0) return null;
  // rounded down, so any time away shows under 100% ("100% focused · left the app once" would contradict itself)
  const percent = Math.floor(Math.max(0, Math.min(1, 1 - record.awayMs / total)) * 100);
  return { leaves: record.leaves, percent };
}

/** "100% focused · never left the app", "92% focused · left the app 3 times" */
export function focusLine({ leaves, percent }: FocusScore) {
  const left = leaves === 0 ? 'never left the app' : leaves === 1 ? 'left the app once' : `left the app ${leaves} times`;
  return `${percent}% focused · ${left}`;
}
