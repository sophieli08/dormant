/**
 * Every data call in the app goes through this file.
 *
 * STATUS
 *   Supabase: getSpots, getSpot
 *   MOCK (./mock.ts): sessions, stats, friends
 * Backend: replace each function body with a Supabase query.
 * Keep the function names, arguments, and return types the same.
 */
import type {
  Feature, Friend, FriendActivity, HomeStats, HoursRange, HoursSummary,
  Spot, StudySession, WeeklyRecap,
} from '@/types';
import * as mock from './mock';
import { supabase } from './supabase';

// pretend the internet takes 0.3s, so loading spinners get tested
const wait = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------- Spots ----------

type SpotRow = {
  id: string;
  name: string;
  short_name: string;
  about: string | null;
  image_url: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  opens_at: string | null; // "08:00:00"
  closes_at: string | null;
  features: string[];
};
type SpotStatusRow = { spot_id: string; studying_count: number; is_open: boolean };

// Until the app asks for the user's location (stretch goal), distances are from College Green.
const CAMPUS_CENTER = { latitude: 39.9522, longitude: -75.1932 };

function milesBetween(a: typeof CAMPUS_CENTER, b: typeof CAMPUS_CENTER) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h)); // Earth's radius in miles
}

// "08:00:00" → "8:00 AM"
function formatTime(time: string | null) {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

// image_url is a file in the 'spot-photos' bucket, or a full URL
function spotImage(imageUrl: string | null) {
  if (!imageUrl) return { uri: undefined };
  if (/^https?:\/\//.test(imageUrl)) return { uri: imageUrl };
  return { uri: supabase.storage.from('spot-photos').getPublicUrl(imageUrl).data.publicUrl };
}

function toSpot(row: SpotRow, status?: SpotStatusRow): Spot {
  const hasLocation = row.latitude != null && row.longitude != null;
  return {
    id: row.id,
    name: row.name,
    shortName: row.short_name,
    image: spotImage(row.image_url),
    distanceMi: hasLocation
      ? Math.round(milesBetween(CAMPUS_CENTER, { latitude: row.latitude!, longitude: row.longitude! }) * 10) / 10
      : 0,
    studyingCount: status?.studying_count ?? 0,
    about: row.about ?? '',
    features: row.features as Feature[],
    hours: row.opens_at && row.closes_at
      ? { open: formatTime(row.opens_at), close: formatTime(row.closes_at) }
      : { open: 'Open 24 hours', close: '' },
    isOpen: status?.is_open ?? true,
    address: row.address ?? '',
  };
}

export async function getSpots(search = ''): Promise<Spot[]> {
  let query = supabase.from('spots').select('*');
  // drop characters that have special meaning in Supabase filters
  const q = search.replace(/[,()*%\\:."]/g, ' ').trim();
  if (q) query = query.or(`name.ilike.%${q}%,short_name.ilike.%${q}%`);

  const [spots, statuses] = await Promise.all([
    query,
    supabase.from('spot_status').select('*'),
  ]);
  if (spots.error) throw new Error("Couldn't load study spots. Check your connection and try again.");

  const byId = new Map((statuses.data as SpotStatusRow[] | null ?? []).map((s) => [s.spot_id, s]));
  return (spots.data as SpotRow[])
    .map((row) => toSpot(row, byId.get(row.id)))
    .sort((a, b) => a.distanceMi - b.distanceMi); // closest first
}

export async function getSpot(id: string): Promise<Spot> {
  const [spot, status] = await Promise.all([
    supabase.from('spots').select('*').eq('id', id).maybeSingle(),
    supabase.from('spot_status').select('*').eq('spot_id', id).maybeSingle(),
  ]);
  if (spot.error) throw new Error("Couldn't load this spot. Check your connection and try again.");
  if (!spot.data) throw new Error('Spot not found');
  return toSpot(spot.data as SpotRow, (status.data as SpotStatusRow | null) ?? undefined);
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
  changes: { project?: string; projectTag?: string },
): Promise<StudySession> {
  activeSession = { ...current(sessionId), ...changes };
  return activeSession;
}

export async function endSession(sessionId: string): Promise<void> {
  const s = await resumeSession(sessionId); // if paused, count the pause first
  mock.recentSessions.unshift({ ...s, endedAt: new Date().toISOString() });
  activeSession = null;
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