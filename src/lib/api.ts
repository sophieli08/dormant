/**
 * Every data call in the app goes through this file.
 *
 * STATUS: all functions return MOCK data from ./mock.ts
 * Backend: replace each function body with a Supabase query.
 * Keep the function names, arguments, and return types the same.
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
  };
  return activeSession;
}

export async function endSession(sessionId: string, pausedSeconds: number): Promise<void> {
  if (!activeSession || activeSession.id !== sessionId) return;
  mock.recentSessions.unshift({ ...activeSession, endedAt: new Date().toISOString(), pausedSeconds });
  activeSession = null;
}

export async function getRecentSessions(): Promise<StudySession[]> {
  await wait();
  return mock.recentSessions;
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