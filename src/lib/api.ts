/**
 * Every data call in the app goes through this file.
 *
 * REAL (Supabase): getMyProfile, updateAvatar, removeAvatar
 * MOCK (./mock.ts): everything else
 *   Spots:     getSpots, getSpot
 *   Sessions:  startSession, getActiveSession, pauseSession, resumeSession, skipBreak, updateSession,
 *              endSession, getSession, getRecentSessions
 *   Stats:     getHomeStats, getHours (week), getMonthSummary, getAllTimeSummary
 *   Friends:   getFriendsStudying, getFriendActivity, getWeeklyRecap, getLeaderboard
 * Backend: replace each function body with a Supabase query (docs/BACKEND_TASKS.md, Task 6),
 * then move it to a "REAL" line here. Keep the names, arguments, and return types the same.
 */
import type {
  StudyMode,
  AllTimeSummary,
  MonthSummary,
  LeaderboardEntry,
  Profile,
  Friend, FriendActivity, HomeStats, HoursRange, HoursSummary,
  Spot, StudySession, WeeklyRecap,
} from '@/types';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';
import * as mock from './mock';
import { supabase } from './supabase';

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

export async function startSession(spotId: string, project?: string, mode: StudyMode = 'open'): Promise<StudySession> {
  if (activeSession) throw new Error('You already have a session running');
  const spot = await getSpot(spotId);
  activeSession = {
    id: String(Date.now()),
    spot: { id: spot.id, name: spot.name, image: spot.image },
    project,
    mode,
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

// Focus mode: end the current break now. Moves the start time back by the time left in the break,
// so the next focus block begins immediately (and stays in sync if you leave and come back).
export async function skipBreak(sessionId: string, secondsLeft: number): Promise<StudySession> {
  const s = current(sessionId);
  activeSession = { ...s, startedAt: new Date(new Date(s.startedAt).getTime() - secondsLeft * 1000).toISOString() };
  return activeSession;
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

export async function getMonthSummary(): Promise<MonthSummary> {
  await wait();
  const days = [3, 1.5, 1.5, 3, 1.5, 0, 1.5, 3, 4.5, 1, 3, 0, 1.5, 1, 1.5, 3, 4.5, 0, 1.5, 1.5, 1.5, 3, 1.5, 3, 1.5, 3, 4.5, 0, 4.5, 1.5];
  return {
    monthLabel: 'November',
    compareLabel: 'vs October',
    totalHours: 62,
    changePct: 8,
    firstWeekday: 6, // November 1, 2026 is a Sunday
    days,
    // the spot you studied at most each day (fake: rotates through your usual spots)
    daySpots: days.map((h, i) => (h === 0 ? null : ['Tangen', 'Van Pelt', 'Van Pelt', 'Tangen', 'Huntsman', 'Fisher'][i % 6])),
    bySpot: [
      { name: 'Van Pelt', hours: 25 },
      { name: 'Tangen', hours: 25 },
      { name: 'Huntsman', hours: 8 },
      { name: 'Fisher', hours: 4 },
    ],
  };
}

export async function getAllTimeSummary(): Promise<AllTimeSummary> {
  await wait();
  return {
    sinceLabel: 'Since September',
    totalHours: 140,
    sessions: 68,
    longestStreakDays: 12,
    longestSessionHours: 4.1,
    averageSessionHours: 2.1,
    favoriteSpot: { name: 'Van Pelt Library', image: mock.spots[1].image, hours: 58 },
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

// This week's study hours for you and your friends, most first
export async function getLeaderboard(): Promise<LeaderboardEntry[]> {
  await wait();
  return [...mock.leaderboard].sort((a, b) => b.hours - a.hours);
}

export async function getWeeklyRecap(): Promise<WeeklyRecap> {
  await wait();
  return { yourHours: 16.5, friendAverage: 13.9 };
}
// ---------- Profile (REAL: Supabase) ----------

async function currentUserId() {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('You need to log in again');
  return id;
}

export async function getMyProfile(): Promise<Profile> {
  const { data: auth } = await supabase.auth.getSession();
  const user = auth.session?.user;
  if (!user) throw new Error('You need to log in again');
  const { data, error } = await supabase.from('profiles').select('full_name, avatar_url').eq('id', user.id).single();
  if (error) throw new Error("Couldn't load your profile");
  return { id: user.id, email: user.email ?? '', name: data.full_name, avatarUrl: data.avatar_url };
}

// Shrinks the photo, uploads it to the "avatars" bucket, saves its link on your profile,
// and deletes your older pictures. Returns the new picture's link.
export async function updateAvatar(localUri: string): Promise<string> {
  const userId = await currentUserId();

  // 1. square-ish 512px JPEG (~50 KB) instead of a 5 MB phone photo
  const image = await ImageManipulator.manipulate(localUri).resize({ width: 512 }).renderAsync();
  const small = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  const bytes =
    Platform.OS === 'web' ? await (await fetch(small.uri)).arrayBuffer() : await new File(small.uri).bytes();

  // 2. upload under a new name each time, so phones don't keep showing the old cached picture
  const path = `${userId}/${Date.now()}.jpg`;
  const upload = await supabase.storage.from('avatars').upload(path, bytes, { contentType: 'image/jpeg' });
  if (upload.error) throw new Error("Couldn't upload your picture. Try again.");
  const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;

  // 3. point your profile at it
  const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', userId);
  if (error) throw new Error("Couldn't save your picture. Try again.");

  // 4. clean up older pictures (if this fails, nothing breaks)
  await deleteAvatarFiles(userId, path).catch(() => {});
  return url;
}

export async function removeAvatar(): Promise<void> {
  const userId = await currentUserId();
  const { error } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', userId);
  if (error) throw new Error("Couldn't remove your picture. Try again.");
  await deleteAvatarFiles(userId).catch(() => {});
}

// Deletes every file in your avatars folder except `keep`
async function deleteAvatarFiles(userId: string, keep?: string) {
  const { data } = await supabase.storage.from('avatars').list(userId);
  const old = (data ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== keep);
  if (old.length) await supabase.storage.from('avatars').remove(old);
}
