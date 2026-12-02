/**
 * Every data call in the app goes through this file.
 *
 * REAL (Supabase): getMyProfile, updateMyName, updateAvatar, removeAvatar
 * MOCK (./mock.ts): everything else
 *   Spots:     getSpots, getSpot
 *   Sessions:  startSession, getActiveSession, pauseSession, resumeSession, skipBreak, updateSession,
 *              endSession, getSession, getRecentSessions, getSessionsOnDay, getSessionHistory, deleteSession
 *   Stats:     getHomeStats, getHours (week), getMonthSummary, getAllTimeSummary
 *   Friends:   getFriendsStudying, getFriendActivity, getLeaderboard,
 *              searchUsers, getFriends, getFriendRequests, sendFriendRequest, acceptFriendRequest,
 *              declineFriendRequest, removeFriend
 * Backend: replace each function body with a Supabase query (docs/BACKEND_TASKS.md, Task 6),
 * then move it to a "REAL" line here. Keep the names, arguments, and return types the same.
 */
import type {
  StudyMode,
  AllTimeSummary,
  MonthSummary,
  LeaderboardEntry,
  Profile,
  Friend, FriendActivity, HomeStats, HoursRange, HoursSummary, Person,
  Spot, StudySession,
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
  const i = mock.sessions.findIndex((s) => s.id === sessionId);
  if (i === -1) throw new Error('Session not found');
  mock.sessions[i] = { ...mock.sessions[i], ...changes };
  return mock.sessions[i];
}

export async function endSession(sessionId: string): Promise<void> {
  const s = await resumeSession(sessionId); // if paused, count the pause first
  mock.sessions.unshift({ ...s, endedAt: new Date().toISOString() });
  activeSession = null;
}

// Delete one of your finished sessions for good (its hours come off your stats)
export async function deleteSession(id: string): Promise<void> {
  await wait();
  const i = mock.sessions.findIndex((s) => s.id === id);
  if (i === -1) throw new Error('Session not found');
  mock.sessions.splice(i, 1);
}

export async function getSession(id: string): Promise<StudySession> {
  await wait();
  const session = mock.sessions.find((s) => s.id === id);
  if (!session) throw new Error('Session not found');
  return session;
}

export async function getRecentSessions(): Promise<StudySession[]> {
  await wait();
  return mock.sessions.slice(0, 10); // the 10 newest (a new array each time, so React sees the change)
}

// Your sessions that started on one day, earliest first. `day` is "2026-11-05" (Philadelphia time).
export async function getSessionsOnDay(day: string): Promise<StudySession[]> {
  await wait();
  return mock.sessions.filter((s) => localDay(s.startedAt) === day).reverse();
}

// All your finished sessions, newest first, 20 at a time.
// Pass the `next` value from the last page to get the one after it; `next` is null on the last page.
export async function getSessionHistory(next?: string): Promise<{ sessions: StudySession[]; next: string | null }> {
  await wait();
  const start = next ? Number(next) : 0;
  const page = mock.sessions.slice(start, start + 20);
  return { sessions: page, next: start + 20 < mock.sessions.length ? String(start + 20) : null };
}

// "2026-11-05" for a date, in the phone's time zone
function localDay(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---------- Stats ----------

export async function getHomeStats(): Promise<HomeStats> {
  await wait();
  return { streakDays: 8, hoursThisWeek: mock.myWeekHours() }; // same number as the Sessions chart and leaderboard
}

export async function getHours(range: HoursRange): Promise<HoursSummary> {
  await wait();
  if (range === 'week') {
    // Monday to Sunday; days still to come are 0 (the chart leaves them empty)
    return { totalHours: mock.myWeekHours(), changePct: -13, bars: mock.myWeekBars() };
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
  const days = mock.monthDays;
  return {
    month: '2026-11',
    monthLabel: 'November',
    compareLabel: 'vs October',
    totalHours: 62,
    changePct: 8,
    firstWeekday: 6, // November 1, 2026 is a Sunday
    days,
    daySpots: mock.monthDaySpots, // the spot you studied at most each day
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
  return mock.leaderboard().sort((a, b) => b.hours - a.hours);
}

// ---------- Adding friends ----------
// Real version: the `friendships` table (user_id = who asked, friend_id = who was asked, status
// 'pending' or 'accepted') joined with `profiles`. Only signed-up users exist in `profiles`, so
// search only finds confirmed Penn accounts.

// People whose name or Penn email contains `query` (at least 2 letters), not including you
export async function searchUsers(query: string): Promise<Person[]> {
  await wait();
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  return mock.people.filter((p) => p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q));
}

// Your accepted friends, A to Z
export async function getFriends(): Promise<Person[]> {
  await wait();
  return mock.people.filter((p) => p.status === 'friends').sort((a, b) => a.name.localeCompare(b.name));
}

// People who asked to be your friend and are waiting for you
export async function getFriendRequests(): Promise<Person[]> {
  await wait();
  return mock.people.filter((p) => p.status === 'received');
}

function person(userId: string) {
  const p = mock.people.find((x) => x.id === userId);
  if (!p) throw new Error('That person no longer has an account');
  return p;
}

// Ask someone to be your friend. If they already asked you, this accepts instead.
export async function sendFriendRequest(userId: string): Promise<Person> {
  await wait();
  const p = person(userId);
  p.status = p.status === 'received' ? 'friends' : p.status === 'none' ? 'sent' : p.status;
  return { ...p };
}

export async function acceptFriendRequest(userId: string): Promise<Person> {
  await wait();
  const p = person(userId);
  if (p.status !== 'received') throw new Error('This request was cancelled');
  p.status = 'friends';
  return { ...p };
}

// Say no to a request (they aren't told)
export async function declineFriendRequest(userId: string): Promise<Person> {
  await wait();
  const p = person(userId);
  if (p.status === 'received') p.status = 'none';
  return { ...p };
}

// Unfriend, or take back a request you sent
export async function removeFriend(userId: string): Promise<Person> {
  await wait();
  const p = person(userId);
  p.status = 'none';
  return { ...p };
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

// Change your name. Saved on your profile (what friends see) and on your login (the Home greeting).
export async function updateMyName(name: string): Promise<string> {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) throw new Error('Enter your name');
  if (clean.length > 60) throw new Error('That name is too long');
  const userId = await currentUserId();
  const { error } = await supabase.from('profiles').update({ full_name: clean }).eq('id', userId);
  if (error) throw new Error("Couldn't save your name. Try again.");
  await supabase.auth.updateUser({ data: { full_name: clean } }); // updates `user.name` everywhere
  return clean;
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
