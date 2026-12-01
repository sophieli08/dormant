/**
 * Every data call in the app goes through this file.
 *
 * STATUS: every function below still returns MOCK data from ./mock.ts
 *   Spots:     getSpots, getSpot
 *   Sessions:  startSession, getActiveSession, pauseSession, resumeSession, updateSession,
 *              endSession, getSession, getRecentSessions
 *   Stats:     getHomeStats, getHours
 *   Friends:   getFriendsStudying, getFriendActivity, getWeeklyRecap
 * Backend: replace each function body with a Supabase query (docs/BACKEND_TASKS.md, Task 6),
 * then move it to a "REAL" line here. Keep the names, arguments, and return types the same.
 */
import type {
  Friend, FriendActivity, HomeStats, HoursRange, HoursSummary,
  Spot, StudySession, WeeklyRecap,
} from '@/types';
import * as mock from './mock';

// pretend the internet takes 0.3s, so loading spinners get tested
const wait = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------- Spots ----------

export async function getSpots(search = ''): Promise<Spot[]> {
  await wait();
  const q = search.trim().toLowerCase();
  return mock.spots.filter((s) => s.name.toLowerCase().includes(q));
}

export async function getSpot(id: string): Promise<Spot> {
  await wait();
  const spot = mock.spots.find((s) => s.id === id);
  if (!spot) throw new Error('Spot not found');
  return spot;
}

// ---------- Study sessions ----------

let activeSession: StudySession | null = null; // fake "database" for the running session

export async function getActiveSession(): Promise<StudySession | null> {
  return activeSession;
}

export async function startSession(spotId: string, project?: string): Promise<StudySession> {
  if (activeSession) throw new Error('You already have a session running');
  const spot = await getSpot(spotId);
  activeSession = {
    id: String(Date.now()),
    spot: { id: spot.id, name: spot.name, image: spot.image },
    project,
    startedAt: new Date().toISOString(),
    endedAt: null,
    pausedSeconds: 0,
    pausedAt: null,
  };
  return activeSession;
}

// helper: the running session, or an error if the id doesn't match
function current(sessionId: string) {
  if (!activeSession || activeSession.id !== sessionId) throw new Error('This session has already ended');
  return activeSession;
}

export async function pauseSession(sessionId: string): Promise<StudySession> {
  const s = current(sessionId);
  if (!s.pausedAt) activeSession = { ...s, pausedAt: new Date().toISOString() };
  return activeSession!;
}

export async function resumeSession(sessionId: string): Promise<StudySession> {
  const s = current(sessionId);
  if (s.pausedAt) {
    const pausedFor = Math.round((Date.now() - new Date(s.pausedAt).getTime()) / 1000);
    activeSession = { ...s, pausedAt: null, pausedSeconds: s.pausedSeconds + pausedFor };
  }
  return activeSession!;
}

export async function updateSession(
  sessionId: string,
  changes: { project?: string; projectTag?: string; notes?: string },
): Promise<StudySession> {
  // the running session
  if (activeSession?.id === sessionId) {
    activeSession = { ...activeSession, ...changes };
    return activeSession;
  }
  // or a finished one
  const i = mock.recentSessions.findIndex((s) => s.id === sessionId);
  if (i === -1) throw new Error('Session not found');
  mock.recentSessions[i] = { ...mock.recentSessions[i], ...changes };
  return mock.recentSessions[i];
}

export async function endSession(sessionId: string): Promise<void> {
  const s = await resumeSession(sessionId); // if paused, count the pause first
  mock.recentSessions.unshift({ ...s, endedAt: new Date().toISOString() });
  activeSession = null;
}

export async function getSession(id: string): Promise<StudySession> {
  await wait();
  const session = mock.recentSessions.find((s) => s.id === id);
  if (!session) throw new Error('Session not found');
  return session;
}

export async function getRecentSessions(): Promise<StudySession[]> {
  await wait();
  return [...mock.recentSessions]; // a new array each time, so React sees the change
}

// ---------- Stats ----------

export async function getHomeStats(): Promise<HomeStats> {
  await wait();
  return { streakDays: 8, hoursThisWeek: 16.5 };
}

export async function getHours(range: HoursRange): Promise<HoursSummary> {
  await wait();
  if (range === 'week') {
    return {
      totalHours: 16.5,
      changePct: -13,
      bars: [
        { label: 'Mon', hours: 2.6 }, { label: 'Tue', hours: 1.5 }, { label: 'Wed', hours: 3.6 },
        { label: 'Thu', hours: 2.4 }, { label: 'Fri', hours: 0.9 }, { label: 'Sat', hours: 1.1 },
        { label: 'Sun', hours: 4.0 },
      ],
    };
  }
  if (range === 'month') {
    return {
      totalHours: 62,
      changePct: 8,
      bars: [
        { label: 'Wk 1', hours: 14 }, { label: 'Wk 2', hours: 18 },
        { label: 'Wk 3', hours: 13.5 }, { label: 'Wk 4', hours: 16.5 },
      ],
    };
  }
  return {
    totalHours: 140,
    changePct: 0,
    bars: [
      { label: 'Sep', hours: 30 }, { label: 'Oct', hours: 48 }, { label: 'Nov', hours: 62 },
    ],
  };
}

// ---------- Friends ----------

export async function getFriendsStudying(): Promise<Friend[]> {
  await wait();
  return mock.friends.filter((f) => f.studyingAt);
}

export async function getFriendActivity(): Promise<FriendActivity[]> {
  await wait();
  return mock.friendActivity;
}

export async function getWeeklyRecap(): Promise<WeeklyRecap> {
  await wait();
  return { yourHours: 16.5, friendAverage: 13.9 };
}