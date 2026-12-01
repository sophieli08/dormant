/**
 * Every data call in the app goes through this file.
 *
 * STATUS: every function uses Supabase. No mock data is left.
 * Errors are thrown with messages the screens can show as-is.
 */
import type {
  Feature, Friend, FriendActivity, FriendRequest, FriendStatus, HomeStats, HoursRange,
  HoursSummary, Spot, StudySession, UserSearchResult, WeeklyRecap,
} from '@/types';
import { sessionHours } from './format';
import { supabase } from './supabase';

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

const DEFAULT_AVATAR = require('@/assets/images/profile.png');
const FORGOTTEN_AFTER_MS = 12 * 60 * 60 * 1000; // sessions running longer are treated as forgotten

type SessionRow = {
  id: string;
  user_id: string;
  project: string | null;
  project_tag: string | null;
  notes: string | null;
  started_at: string;
  ended_at: string | null;
  paused_seconds: number;
  paused_at: string | null;
  spot: { id: string; name: string; image_url: string | null } | null;
};

const SESSION_COLUMNS =
  'id, user_id, project, project_tag, notes, started_at, ended_at, paused_seconds, paused_at, spot:spots(id, name, image_url)';

function toSession(row: SessionRow): StudySession {
  return {
    id: row.id,
    spot: {
      id: row.spot?.id ?? '',
      name: row.spot?.name ?? 'Unknown spot',
      image: spotImage(row.spot?.image_url ?? null),
    },
    project: row.project ?? undefined,
    projectTag: row.project_tag ?? undefined,
    notes: row.notes ?? undefined,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    pausedSeconds: row.paused_seconds,
    pausedAt: row.paused_at,
  };
}

async function myId() {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('You are logged out. Log in again.');
  return id;
}

// Session RPCs return a bare row; fetch it again with its spot attached.
async function getSession(id: string): Promise<StudySession> {
  const { data, error } = await supabase.from('study_sessions').select(SESSION_COLUMNS).eq('id', id).single();
  if (error) throw new Error("Couldn't load your session. Try again.");
  return toSession(data as unknown as SessionRow);
}

function sessionError(error: { message: string }) {
  return new Error(/already ended/i.test(error.message)
    ? 'This session has already ended'
    : "Couldn't update your session. Check your connection and try again.");
}

export async function getActiveSession(): Promise<StudySession | null> {
  await supabase.rpc('end_my_stale_sessions'); // end a session left running for 12+ hours
  const { data, error } = await supabase
    .from('study_sessions')
    .select(SESSION_COLUMNS)
    .eq('user_id', await myId())
    .is('ended_at', null)
    .maybeSingle();
  if (error) throw new Error("Couldn't load your session. Try again.");
  return data ? toSession(data as unknown as SessionRow) : null;
}

export async function startSession(spotId: string, project?: string): Promise<StudySession> {
  await supabase.rpc('end_my_stale_sessions');
  const { data, error } = await supabase
    .from('study_sessions')
    .insert({ spot_id: spotId, project: project || null })
    .select(SESSION_COLUMNS)
    .single();
  if (error) {
    // the database allows only one running session per person
    if (error.code === '23505') throw new Error('You already have a session running');
    throw new Error("Couldn't start your session. Check your connection and try again.");
  }
  return toSession(data as unknown as SessionRow);
}

export async function pauseSession(sessionId: string): Promise<StudySession> {
  const { error } = await supabase.rpc('pause_session', { session_id: sessionId });
  if (error) throw sessionError(error);
  return getSession(sessionId);
}

export async function resumeSession(sessionId: string): Promise<StudySession> {
  const { error } = await supabase.rpc('resume_session', { session_id: sessionId });
  if (error) throw sessionError(error);
  return getSession(sessionId);
}

export async function updateSession(
  sessionId: string,
  changes: { project?: string; projectTag?: string },
): Promise<StudySession> {
  const update: { project?: string | null; project_tag?: string | null } = {};
  if (changes.project !== undefined) update.project = changes.project || null;
  if (changes.projectTag !== undefined) update.project_tag = changes.projectTag || null;
  const { data, error } = await supabase
    .from('study_sessions')
    .update(update)
    .eq('id', sessionId)
    .select(SESSION_COLUMNS)
    .single();
  if (error) throw sessionError(error);
  return toSession(data as unknown as SessionRow);
}

export async function endSession(sessionId: string): Promise<void> {
  const { error } = await supabase.rpc('end_session', { session_id: sessionId });
  if (error) throw sessionError(error);
}

export async function getRecentSessions(): Promise<StudySession[]> {
  const { data, error } = await supabase
    .from('study_sessions')
    .select(SESSION_COLUMNS)
    .eq('user_id', await myId())
    .not('ended_at', 'is', null)
    .order('started_at', { ascending: false })
    .limit(10);
  if (error) throw new Error("Couldn't load your sessions. Try again.");
  return (data as unknown as SessionRow[]).map(toSession);
}

// ---------- Stats ----------

export async function getHomeStats(): Promise<HomeStats> {
  const { data, error } = await supabase.rpc('get_home_stats');
  if (error) throw new Error("Couldn't load your stats. Try again.");
  return { streakDays: data.streak_days, hoursThisWeek: Number(data.hours_this_week) };
}

export async function getHours(range: HoursRange): Promise<HoursSummary> {
  const { data, error } = await supabase.rpc('get_hours', { range });
  if (error) throw new Error("Couldn't load your hours. Try again.");
  return {
    totalHours: Number(data.total_hours),
    changePct: data.change_pct,
    bars: (data.bars as { label: string; hours: number }[]).map((b) => ({ label: b.label, hours: Number(b.hours) })),
  };
}

// ---------- Friends ----------

type ProfileRow = { id: string; full_name: string; avatar_url: string | null };

function avatarOf(profile: ProfileRow | null | undefined) {
  return profile?.avatar_url ? { uri: profile.avatar_url } : DEFAULT_AVATAR;
}

// "just now", "5m ago", "4h ago", "3d ago"
function timeAgo(iso: string) {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / (60 * 24))}d ago`;
}

// ids of everyone you have an accepted friendship with
async function friendIds(me: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('friendships')
    .select('user_id, friend_id')
    .eq('status', 'accepted');
  if (error) throw new Error("Couldn't load your friends. Try again.");
  return data.map((f) => (f.user_id === me ? f.friend_id : f.user_id));
}

type FriendSessionRow = SessionRow & { profile: ProfileRow | null };
const FRIEND_SESSION_COLUMNS = `${SESSION_COLUMNS}, profile:profiles(id, full_name, avatar_url)`;

async function friendsActiveSessions(ids: string[]): Promise<FriendSessionRow[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from('study_sessions')
    .select(FRIEND_SESSION_COLUMNS)
    .in('user_id', ids)
    .is('ended_at', null)
    .gt('started_at', new Date(Date.now() - FORGOTTEN_AFTER_MS).toISOString());
  if (error) throw new Error("Couldn't load your friends. Try again.");
  return data as unknown as FriendSessionRow[];
}

function minutesStudied(row: SessionRow) {
  const end = row.paused_at ? new Date(row.paused_at).getTime() : Date.now();
  return Math.max(0, Math.floor((end - new Date(row.started_at).getTime()) / 60000 - row.paused_seconds / 60));
}

/** Every accepted friend; studyingAt/studyingForMin are set for the ones studying now. */
export async function getFriends(): Promise<Friend[]> {
  const ids = await friendIds(await myId());
  if (ids.length === 0) return [];
  const [profiles, sessions] = await Promise.all([
    supabase.from('profiles').select('id, full_name, avatar_url').in('id', ids).order('full_name'),
    friendsActiveSessions(ids),
  ]);
  if (profiles.error) throw new Error("Couldn't load your friends. Try again.");
  const active = new Map(sessions.map((s) => [s.user_id, s]));
  return (profiles.data as ProfileRow[]).map((p) => {
    const s = active.get(p.id);
    return {
      id: p.id,
      name: p.full_name,
      avatar: avatarOf(p),
      studyingAt: s?.spot?.name,
      studyingForMin: s ? minutesStudied(s) : undefined,
    };
  });
}

export async function getFriendsStudying(): Promise<Friend[]> {
  const sessions = await friendsActiveSessions(await friendIds(await myId()));
  return sessions
    .map((s) => ({
      id: s.user_id,
      name: s.profile?.full_name ?? '',
      avatar: avatarOf(s.profile),
      studyingAt: s.spot?.name,
      studyingForMin: minutesStudied(s),
    }))
    .sort((a, b) => b.studyingForMin - a.studyingForMin);
}

export async function getFriendActivity(): Promise<FriendActivity[]> {
  const ids = await friendIds(await myId());
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from('study_sessions')
    .select(FRIEND_SESSION_COLUMNS)
    .in('user_id', ids)
    .not('ended_at', 'is', null)
    .order('ended_at', { ascending: false })
    .limit(20);
  if (error) throw new Error("Couldn't load friend activity. Try again.");
  return (data as unknown as FriendSessionRow[]).map((s) => {
    const hours = sessionHours({ startedAt: s.started_at, endedAt: s.ended_at, pausedSeconds: s.paused_seconds });
    const where = s.spot?.name ? ` @ ${s.spot.name}` : '';
    return {
      id: s.id,
      avatar: avatarOf(s.profile),
      text: `${s.profile?.full_name || 'A friend'} completed a study session`,
      detail: `${hours}h${where}${s.project ? ` · ${s.project}` : ''}`,
      ago: timeAgo(s.ended_at!),
    };
  });
}

export async function getWeeklyRecap(): Promise<WeeklyRecap> {
  const { data, error } = await supabase.rpc('get_weekly_recap');
  if (error) throw new Error("Couldn't load your weekly recap. Try again.");
  return { yourHours: Number(data.your_hours), friendAverage: Number(data.friend_average) };
}

// ---------- Adding friends ----------

/** People whose name matches the search, with how you're connected to each. */
export async function searchUsers(query: string): Promise<UserSearchResult[]> {
  const q = query.replace(/[,()*%\\:."]/g, ' ').trim();
  if (q.length < 2) return [];
  const me = await myId();
  const [people, links] = await Promise.all([
    supabase.from('profiles').select('id, full_name, avatar_url').ilike('full_name', `%${q}%`).neq('id', me).order('full_name').limit(20),
    supabase.from('friendships').select('user_id, friend_id, status'),
  ]);
  if (people.error || links.error) throw new Error("Couldn't search right now. Try again.");

  const statusById = new Map<string, FriendStatus>();
  for (const f of links.data) {
    const other = f.user_id === me ? f.friend_id : f.user_id;
    statusById.set(other, f.status === 'accepted' ? 'friends' : f.user_id === me ? 'requested' : 'incoming');
  }
  return (people.data as ProfileRow[]).map((p) => ({
    id: p.id,
    name: p.full_name,
    avatar: avatarOf(p),
    status: statusById.get(p.id) ?? 'none',
  }));
}

/** Sends a request. If they already sent you one, this accepts it instead. */
export async function sendFriendRequest(userId: string): Promise<void> {
  const me = await myId();
  const incoming = await supabase
    .from('friendships')
    .select('status')
    .eq('user_id', userId)
    .eq('friend_id', me)
    .maybeSingle();
  if (incoming.data) {
    if (incoming.data.status === 'pending') return acceptFriendRequest(userId);
    return; // already friends
  }
  const { error } = await supabase.from('friendships').insert({ user_id: me, friend_id: userId });
  if (error && error.code !== '23505') throw new Error("Couldn't send the request. Try again."); // 23505 = already sent
}

/** Requests other people sent you that you haven't accepted yet, newest first. */
export async function getFriendRequests(): Promise<FriendRequest[]> {
  const { data, error } = await supabase
    .from('friendships')
    .select('created_at, sender:profiles!friendships_user_id_fkey(id, full_name, avatar_url)')
    .eq('friend_id', await myId())
    .eq('status', 'pending')
    .order('created_at', { ascending: false });
  if (error) throw new Error("Couldn't load friend requests. Try again.");
  return (data as unknown as { created_at: string; sender: ProfileRow }[]).map((r) => ({
    id: r.sender.id,
    name: r.sender.full_name,
    avatar: avatarOf(r.sender),
    ago: timeAgo(r.created_at),
  }));
}

export async function acceptFriendRequest(userId: string): Promise<void> {
  const { data, error } = await supabase
    .from('friendships')
    .update({ status: 'accepted' })
    .eq('user_id', userId)
    .eq('friend_id', await myId())
    .select();
  if (error) throw new Error("Couldn't accept the request. Try again.");
  if (data.length === 0) throw new Error('That friend request no longer exists');
}

/** Declines a request, cancels one you sent, or unfriends — whichever applies. */
export async function removeFriend(userId: string): Promise<void> {
  const me = await myId();
  const { error } = await supabase
    .from('friendships')
    .delete()
    .or(`and(user_id.eq.${me},friend_id.eq.${userId}),and(user_id.eq.${userId},friend_id.eq.${me})`);
  if (error) throw new Error("Couldn't update this friend. Try again.");
}
