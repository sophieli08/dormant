/**
 * Every data call in the app goes through this file.
 *
 * STATUS: every function uses Supabase. No mock data is left.
 * Errors are thrown with messages the screens can show as-is.
 */
import type {
  AllTimeSummary, CollegeHouse, Notification, NotificationKind, TagClaim, PostReaction, Conversation, Feature, FeedPost, Friend, FriendActivity, FriendRequest, FriendStatus, HomeStats,
  HoursRange, HoursSummary, LeaderboardEntry, MonthSummary,
  Gif, Message, PostComment, Profile, ProfileSettings, ProfileStats, Spot, StudyMode, StudySession, Topic, TopicHours, UserSearchResult, PersonToAdd,
  Group, GroupJoinMode, GroupMember, GroupMessage, GroupPreview, GroupSession, GroupStudying, SharedTimelapse,
} from '@/types';
import { Platform } from 'react-native';
import { coverPhoto, frameData, LEGACY_FPS, STAGED, type FrameRef, type FrameSequence, type TimelapseMedia } from './timelapseMedia';
import { makeTimelapseVideo, plainMp4, streamTimelapseVideo, videoSupported } from './video';
import { notePosting } from './postingStatus';
import { startUpload } from './resumableUpload';
import { deleteTimelapse } from './timelapse';
import { deleteFrames, localTimelapseSessions, openThisVisit } from './webFrames';
import { frameBytes } from './frameBytes';
import { forgetVideos, storedVideo } from './videoCache';
import { notice } from './confirm';
import { sessionDuration, titleCaseName } from './format';
import { milesBetween } from './spots';
import { censor } from './censor';
import { cleanUsername, validateUsername } from './validation';
import { getCurrentSession, noteCurrentSession } from './currentSession';
import { supabase } from './supabase';
import { media } from './media';
import type { Song } from './songs';
import type { Badge, BadgeKey } from './badges';

// ---------- Spots ----------

type SpotRow = {
  id: string;
  name: string;
  short_name: string;
  about: string | null;
  image_url: string | null;
  image_credit: string | null; // "Jane Doe, CC BY-SA 4.0, via Wikimedia Commons"
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  opens_at: string | null; // "08:00:00"
  closes_at: string | null;
  hours_url: string | null;
  hours_known: boolean;
  weekly_hours: Record<string, StoredDay> | null; // days that differ: {"sat": ["10:00", "18:00"], "sun": null}
  features: string[];
  building: string | null;
  created_by: string | null; // someone's own spot; null = ours, or its owner deleted their account
  is_public: boolean;         // on everyone's list
  is_dorm: boolean;
  school_id: string;
};
type SpotStatusRow = { spot_id: string; studying_count: number; is_open: boolean | null; week_exceptions: Record<string, StoredDay | 'unknown'> | null };

// Spots are listed closest to College Green first; the app then measures from where you are.
// Several screens ask for the same thing at once (your profile, friends studying, the
// leaderboard...). While one request is on its way, the others share it instead of sending their own.
const inFlight = new Map<string, Promise<unknown>>();
function shared<T>(key: string, load: () => Promise<T>): Promise<T> {
  const running = inFlight.get(key);
  if (running) return running as Promise<T>;
  const request = load().finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}

function campusMiles(center: { latitude: number; longitude: number }, s: { latitude: number | null; longitude: number | null }) {
  return s.latitude != null && s.longitude != null
    ? milesBetween(center, { latitude: s.latitude, longitude: s.longitude })
    : Infinity;
}

// ---------- Your school ----------
// Signing up with a school's email puts you at that school (20261212000121_schools.sql): Explore,
// dorms and "people to add" are your school's. Friends, groups and the feed work across schools.
export type School = {
  id: string; name: string; shortName: string; city: string; latitude: number; longitude: number;
  dormWord: string; // what students call where they live: "college house" (Penn), "residence hall"
  timeZone: string; // "America/New_York": the school's clock, for spot hours and your days
};
type SchoolRow = { id: string; name: string; short_name: string; city: string; latitude: number; longitude: number; dorm_word: string; time_zone: string };
const toSchool = (r: SchoolRow): School => {
  schoolTimeZones.set(r.id, r.time_zone);
  return { id: r.id, name: r.name, shortName: r.short_name, city: r.city, latitude: r.latitude, longitude: r.longitude, dormWord: r.dorm_word, timeZone: r.time_zone };
};
// Each school's clock, as schools load (Penn and Georgia Tech: Eastern; Rice: Central)
const schoolTimeZones = new Map<string, string>();
const EASTERN = 'America/New_York';
const timeZoneOfSchool = (id: string | null | undefined) => (id && schoolTimeZones.get(id)) || EASTERN;
/** "college houses" → "houses": for group titles ("First-year houses") */
export const dormsWord = (school: School | undefined) => `${(school?.dormWord ?? 'dorm').split(' ').pop()}s`;

let mySchool: { userId: string; school: Promise<School> } | null = null;

/** Your school (asked once per login). */
export async function getMySchool(): Promise<School> {
  const me = await myId();
  if (mySchool?.userId !== me) {
    const school = (async () => {
      const { data, error } = await supabase.from('profiles').select('school:schools(id, name, short_name, city, latitude, longitude, dorm_word, time_zone)').eq('id', me).single();
      const row = (data as { school: SchoolRow | SchoolRow[] | null } | null)?.school;
      const one = Array.isArray(row) ? row[0] : row;
      if (error || !one) throw new Error("Couldn’t load your school. Try again.");
      return toSchool(one);
    })();
    school.catch(() => { if (mySchool?.school === school) mySchool = null; });
    mySchool = { userId: me, school };
  }
  return mySchool.school;
}

/** Which school a spot is at. */
export async function getSpotSchool(spotId: string): Promise<string> {
  const { data, error } = await supabase.from('spots').select('school_id').eq('id', spotId).single();
  if (error || !data) throw new Error("Couldn’t load that spot. Try again.");
  return (data as { school_id: string }).school_id;
}

/** Buildings a student can choose for a spot at this campus, including its residences. */
export function getCampusBuildings(schoolId: string): Promise<string[]> {
  return shared(`campus-buildings:${schoolId}`, async () => {
    const [spots, halls] = await Promise.all([
      supabase.from('spots').select('name, building').eq('school_id', schoolId).eq('is_public', true).eq('archived', false),
      supabase.from('college_houses').select('name').eq('school_id', schoolId),
    ]);
    if (spots.error || halls.error) throw new Error('Couldn’t load campus buildings. Try again.');
    return [...new Set([...spots.data.map((s) => s.building ?? s.name), ...halls.data.map((h) => h.name)])].sort();
  });
}

/** Every school dormant knows (for a spot's city: a friend's spot can be at another school). */
export const getSchools = () => shared('schools', loadSchools);
let schoolsLoaded: Map<string, School> | null = null;
async function loadSchools(): Promise<Map<string, School>> {
  if (schoolsLoaded) return schoolsLoaded;
  const { data, error } = await supabase.from('schools').select('id, name, short_name, city, latitude, longitude, dorm_word, time_zone');
  if (error) throw new Error("Couldn’t load schools. Try again.");
  schoolsLoaded = new Map((data as SchoolRow[]).map((r) => [r.id, toSchool(r)]));
  return schoolsLoaded;
}

// "08:00:00" → "8:00 AM"
function formatTime(time: string | null) {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h % 24 < 12 ? 'AM' : 'PM'}`;
}

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// "8:00 AM – 2:00 AM", or "Open 24 hours" when there are no times
function hoursText(open: string | null, close: string | null) {
  if (!open || !close || open === close || (open.startsWith('00:00') && close.startsWith('24:00'))) return 'Open 24 hours';
  return `${formatTime(open)}-${formatTime(close)}`;
}

// One day in weekly_hours: one opening ["07:00", "14:00"], several for a place that closes between
// meals [["07:00", "14:00"], ["17:00", "21:30"]], or null = closed (20261209000101_hours_with_breaks.sql)
type StoredDay = [string, string] | [string, string][] | null;
function openings(day: [string, string] | [string, string][]): [string, string][] {
  return Array.isArray(day[0]) ? (day as [string, string][]) : [day as [string, string]];
}

// One day's hours: that day's entry in weekly_hours if it has one (null = closed), else the usual
// hours. Several openings: "7:00 AM-2:00 PM, 5:00 PM-9:30 PM".
function dayHours(row: SpotRow, key: string, exceptions?: SpotStatusRow['week_exceptions']) {
  const changed = exceptions && key in exceptions;
  if (!changed && !row.hours_known) return 'Hours unavailable';
  const day = changed ? exceptions[key] : row.weekly_hours?.[key];
  if (day === 'unknown') return 'Hours unavailable';
  if (day !== undefined) {
    return day ? openings(day).map(([o, c]) => hoursText(o, c)).join(', ') : 'Closed';
  }
  return hoursText(row.opens_at, row.closes_at);
}

// "sat": today's weekday at the spot's school (whatever the phone is set to)
function todayKey(timeZone: string) {
  return new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(new Date()).toLowerCase().slice(0, 3);
}

// image_url is a file in the 'spot-photos' bucket, or a full URL
function spotImage(imageUrl: string | null) {
  if (!imageUrl) return { uri: undefined };
  if (imageUrl.startsWith('/campuses/')) return { uri: imageUrl };
  if (/^https?:\/\//.test(imageUrl)) return { uri: imageUrl };
  return { uri: media.from('spot-photos').getPublicUrl(imageUrl).data.publicUrl };
}

function toSpot(row: SpotRow, status?: SpotStatusRow): Spot {
  const timeZone = timeZoneOfSchool(row.school_id);
  let today = dayHours(row, todayKey(timeZone), status?.week_exceptions);
  if (status?.is_open && (today === 'Closed' || today === 'Hours unavailable')) today = 'Overnight hours';
  return {
    id: row.id,
    name: row.name,
    shortName: row.short_name,
    image: spotImage(row.image_url),
    imageCreditsUrl: row.image_url?.startsWith(`/campuses/${row.school_id}/`) ? `/campuses/${row.school_id}/credits.txt` : null,
    imageCredit: row.image_credit ?? null,
    timeZone,
    distanceMi: 0, // filled in on the phone from where you are (withDistances in lib/spots.ts)
    studyingCount: status?.studying_count ?? 0,
    about: row.about ?? '',
    features: row.features as Feature[],
    hoursUrl: row.hours_url ?? null,
    todayHours: today === 'Closed' ? 'Closed today' : today,
    week: row.hours_known || status?.week_exceptions ? DAY_KEYS.map((key, i) => ({ day: DAY_LABELS[i], hours: dayHours(row, key, status?.week_exceptions) })) : [],
    isOpen: status?.is_open ?? null,
    address: row.address ?? '',
    latitude: row.latitude,
    longitude: row.longitude,
    // a spot on the list with no building is its own (Kaldi's at Tech Square): spots added inside it group with it
    building: row.building ?? (row.is_public && !row.is_dorm ? row.name : null),
    mine: row.created_by != null,
    isDorm: row.is_dorm,
    schoolId: row.school_id,
  };
}

/** Adds a spot just for you, where you are (`here`), on its own: never inside the nearest building
 *  (20261204000060). pitch: also send it to the Dormant team to consider for everyone's list. */
export async function addMySpot(spot: {
  name: string;
  here?: { latitude: number; longitude: number } | null;
  pitch: boolean;
  note?: string;
  building?: string | null; // inside this building or residence hall (placed there, not where you are)
}): Promise<string> {
  const { data, error } = await supabase.rpc('add_my_spot', {
    spot_name: titleCaseName(spot.name),
    lat: spot.here?.latitude ?? null,
    lng: spot.here?.longitude ?? null,
    pitch: spot.pitch,
    note: spot.note ?? null,
    ...(spot.building ? { in_building: spot.building } : {}),
  });
  // P0001: one of the function's own messages ("Give the spot a name", ...), written for people
  if (error) throw new Error(error.code === 'P0001' ? error.message : "Couldn’t add that spot. Try again.");
  return data as string;
}

/** Moves one of your own spots to where you are, so Lock in suggests it when you're there. */
export async function placeMySpot(spotId: string, here: { latitude: number; longitude: number }): Promise<void> {
  const { error } = await supabase.rpc('place_my_spot', { spot: spotId, lat: here.latitude, lng: here.longitude });
  if (error) throw new Error(error.code === 'P0001' ? error.message : "Couldn’t move that spot. Try again.");
}

/** The team changes a spot's address and where it is on the map (a spot on everyone's list). */
export async function setSpotAddress(spotId: string, address: string, where: { latitude: number; longitude: number } | null): Promise<void> {
  const { error } = await supabase.rpc('set_spot_address', { spot: spotId, address, lat: where?.latitude ?? null, lng: where?.longitude ?? null });
  if (error) throw new Error(error.code === 'P0001' ? error.message : "Couldn’t save the address. Try again.");
}

// ---------- Reviewing spot pitches (developers, 20261204000060) ----------

export type Opening = { opens: string; closes: string };
export type SpotHours = Opening[] | 'open24' | 'closed'; // one or more openings (a dining hall closes between meals)
export type SpotPitch = {
  id: string;
  note: string | null;
  pitchedAt: string;
  by: { id: string; name: string; username: string | null; avatar: import('react-native').ImageSourcePropType };
  spotId: string;
  name: string;
  shortName: string;
  about: string;
  building: string | null;
  address: string;
  latitude: number | null;
  longitude: number | null;
  photo: string | null;   // the file in spot-photos it has now (or a full URL)
  photoUrl: string | undefined;
  week: SpotHours[];      // Mon → Sun
  features: Feature[];
};
type PitchRow = {
  pitch_id: string; note: string | null; pitched_at: string;
  pitcher_id: string; pitcher_name: string | null; pitcher_username: string | null; pitcher_avatar: string | null;
  spot_id: string; name: string; short_name: string; about: string | null; building: string | null; address: string | null;
  latitude: number | null; longitude: number | null; image_url: string | null;
  opens_at: string | null; closes_at: string | null; weekly_hours: SpotRow['weekly_hours']; features: string[];
};

/** Is this account on the Dormant team? (decides whether Profile shows "Spot pitches") */
export async function amDeveloper(): Promise<boolean> {
  const { data, error } = await supabase.rpc('am_developer');
  return !error && data === true;
}

/** The pitches waiting for a decision, oldest first. */
export async function getSpotPitches(): Promise<SpotPitch[]> {
  const { data, error } = await supabase.rpc('spot_pitches_to_review');
  if (error) throw new Error(error.code === 'P0001' ? error.message : "Couldn’t load the pitches. Try again.");
  const hhmm = (t: string) => t.slice(0, 5);
  return (data as PitchRow[]).map((r) => {
    const usual: SpotHours = r.opens_at && r.closes_at ? [{ opens: hhmm(r.opens_at), closes: hhmm(r.closes_at) }] : 'open24';
    const week = DAY_KEYS.map((key): SpotHours => {
      if (r.weekly_hours && key in r.weekly_hours) {
        const d = r.weekly_hours[key];
        return d ? openings(d).map(([o, c]) => ({ opens: hhmm(o), closes: hhmm(c) })) : 'closed';
      }
      return usual;
    });
    return {
      id: r.pitch_id,
      note: r.note,
      pitchedAt: r.pitched_at,
      by: { id: r.pitcher_id, name: r.pitcher_name ?? r.pitcher_username ?? 'Someone', username: r.pitcher_username, avatar: r.pitcher_avatar ? { uri: r.pitcher_avatar } : DEFAULT_AVATAR },
      spotId: r.spot_id,
      name: r.name,
      shortName: r.short_name,
      about: r.about ?? '',
      building: r.building,
      address: r.address ?? '',
      latitude: r.latitude,
      longitude: r.longitude,
      photo: r.image_url,
      photoUrl: spotImage(r.image_url).uri,
      week,
      features: r.features as Feature[],
    };
  });
}

/** Mon → Sun hours as the spots table keeps them: the most common day with one opening is the
 *  usual hours (both null = open 24 hours), and weekly_hours lists the days that differ, including
 *  every day with breaks. Open-24 days other than the usual become 00:00-23:59. */
export function toStoredHours(week: SpotHours[]) {
  if (week.every((h) => h === 'closed')) throw new Error('A spot has to be open at least one day');
  const key = (h: SpotHours) => (typeof h === 'string' ? h : h.map((o) => `${o.opens}-${o.closes}`).join(','));
  const counts = new Map<string, number>();
  week.forEach((h) => (h === 'open24' || (h !== 'closed' && h.length === 1)) && counts.set(key(h), (counts.get(key(h)) ?? 0) + 1));
  const usualKey = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0]; // undefined: every open day has breaks
  const usual = week.find((h) => key(h) === usualKey);
  const weekly: Record<string, StoredDay> = {};
  week.forEach((h, i) => {
    if (usualKey && key(h) === usualKey) return;
    weekly[DAY_KEYS[i]] =
      h === 'closed' ? null
      : h === 'open24' ? ['00:00', '23:59']
      : h.length === 1 ? [h[0].opens, h[0].closes]
      : h.map((o): [string, string] => [o.opens, o.closes]);
  });
  const one = Array.isArray(usual) ? usual[0] : null;
  return {
    opens_at: one?.opens ?? null,
    closes_at: one?.closes ?? null,
    weekly_hours: Object.keys(weekly).length ? weekly : null,
  };
}

// Spot, profile and group photos get a new file name each time they change, so phones can keep one
// for a year without asking again
const FOREVER = String(365 * 24 * 60 * 60);

/** Uploads a spot photo (already a JPEG) to the public spot-photos bucket; gives back its file name. */
export async function uploadSpotPhoto(spotId: string, photo: Blob): Promise<string> {
  const name = `${spotId}-${Date.now()}.jpg`;
  const { error } = await media.from('spot-photos').upload(name, await photo.arrayBuffer(), { contentType: 'image/jpeg', cacheControl: FOREVER });
  if (error) throw new Error("Couldn’t upload the photo. Try again.");
  return name;
}

/** Approve: the pitched spot goes on everyone's list with these details. */
export async function approveSpotPitch(pitch: {
  id: string; name: string; shortName: string; about: string; address: string; building: string | null;
  latitude: number | null; longitude: number | null; week: SpotHours[]; features: Feature[]; photo: string | null;
}): Promise<void> {
  const hours = toStoredHours(pitch.week);
  const { error } = await supabase.rpc('approve_spot_pitch', {
    pitch: pitch.id,
    spot_name: pitch.name,
    short_name: pitch.shortName,
    about: pitch.about,
    address: pitch.address,
    lat: pitch.latitude,
    lng: pitch.longitude,
    opens_at: hours.opens_at,
    closes_at: hours.closes_at,
    weekly_hours: hours.weekly_hours,
    features: pitch.features,
    image_url: pitch.photo,
    building: pitch.building,
  });
  if (error) throw new Error(error.code === 'P0001' ? error.message : "Couldn’t add that spot. Try again.");
}

/** Decline: the spot stays the pitcher's own. */
export async function declineSpotPitch(pitchId: string): Promise<void> {
  const { error } = await supabase.rpc('decline_spot_pitch', { pitch: pitchId });
  if (error) throw new Error(error.code === 'P0001' ? error.message : "Couldn’t decline that pitch. Try again.");
}

/** Removes a spot you added from your list (20261204000052_...remove_spots...sql). One with past
 *  sessions or plans is only put away, so those still show where they were. Not for your dorm. */
export async function removeMySpot(spotId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_my_spot', { spot: spotId });
  if (error) throw new Error(error.code === 'P0001' ? error.message : "Couldn’t remove that spot. Try again.");
}

/** Your school's dorms (Penn's college houses...), A to Z (Profile → Dorm). */
export const getCollegeHouses = () => shared('college-houses', loadCollegeHouses);
async function loadCollegeHouses(): Promise<CollegeHouse[]> {
  const school = await getMySchool();
  const { data, error } = await supabase.from('college_houses').select('name, short_name, years').eq('school_id', school.id).order('name');
  if (error) throw new Error("Couldn’t load the college houses. Try again.");
  return (data as { name: string; short_name: string; years: CollegeHouse['years'] }[]).map((h) => ({ name: h.name, shortName: h.short_name, years: h.years }));
}

/** The house you've set as your dorm, or null. It lives on your private "My dorm" spot. */
export const getMyDorm = () => shared('my-dorm', loadMyDorm);
async function loadMyDorm(): Promise<string | null> {
  const { data, error } = await supabase
    .from('spots')
    .select('building')
    .eq('created_by', await myId())
    .eq('is_dorm', true)
    .eq('archived', false)
    .maybeSingle();
  if (error) throw new Error("Couldn’t load your dorm. Try again.");
  return (data?.building as string | undefined) ?? null;
}

/** Sets where you live (null = clear it). Your "My dorm" spot moves there, or is put away. */
export async function setMyDorm(house: string | null): Promise<void> {
  const { error } = await supabase.rpc('set_my_dorm', { house });
  if (error) throw new Error(error.code === 'P0001' ? error.message : "Couldn’t save your dorm. Try again.");
}

export const getSpots = (search = '') => shared(`spots:${search}`, () => loadSpots(search));
async function loadSpots(search: string): Promise<Spot[]> {
  // Explore lists public spots at your school and your own private spots.
  const school = await getMySchool();
  let query = supabase.from('spots').select('*').eq('archived', false)
    .or(`and(is_public.eq.true,school_id.eq.${school.id}),created_by.eq.${await myId()}`);
  // drop characters that have special meaning in Supabase filters
  const q = search.replace(/[,()*%\\:."]/g, ' ').trim();
  if (q) query = query.or(`name.ilike.%${q}%,short_name.ilike.%${q}%`);

  const [spots, statuses] = await Promise.all([
    query,
    supabase.from('spot_status').select('spot_id, studying_count, is_open, week_exceptions').eq('school_id', school.id),
  ]);
  if (spots.error || statuses.error) throw new Error("Couldn’t load study spots. Check your connection and try again.");

  const byId = new Map((statuses.data as SpotStatusRow[] | null ?? []).map((s) => [s.spot_id, s]));
  return (spots.data as SpotRow[])
    .map((row) => toSpot(row, byId.get(row.id)))
    // closest to campus first; screens re-sort by distance from you when they know where you are
    .sort((a, b) => campusMiles(school, a) - campusMiles(school, b));
}

export async function getSpot(id: string): Promise<Spot> {
  const [spot, status] = await Promise.all([
    supabase.from('spots').select('*').eq('id', id).maybeSingle(),
    supabase.from('spot_status').select('*').eq('spot_id', id).maybeSingle(),
    getSchools().catch(() => null), // the spot's school's clock, for its hours today
  ]);
  if (spot.error || status.error) throw new Error("Couldn’t load this spot. Check your connection and try again.");
  if (!spot.data) throw new Error('Spot not found');
  const row = spot.data as SpotRow;
  return toSpot(row, (status.data as SpotStatusRow | null) ?? undefined);
}

// ---------- Study sessions ----------

const DEFAULT_AVATAR = require('@/assets/images/profile.png');
const FORGOTTEN_AFTER_MS = 12 * 60 * 60 * 1000; // sessions running longer are treated as forgotten (and count nothing)

type SessionRow = {
  id: string;
  user_id: string;
  profile?: { username?: string | null } | null;
  project: string | null;
  project_tag: string | null;
  topics: { topic: { id: string; name: string; color: string } | null }[] | null;
  note: { body: string } | null; // session_notes: only ever comes back on your own sessions
  caption: string | null;
  started_at: string;
  ended_at: string | null;
  paused_seconds: number;
  paused_at: string | null;
  mode: StudyMode;
  focus_minutes: number;
  break_minutes: number;
  timelapse_frames: number | null;
  spot: { id: string; name: string; is_public: boolean; is_dorm: boolean; image_url: string | null; latitude?: number | null; longitude?: number | null } | null;
  mates: { user_id: string; created_at: string; profile: ProfileRow | null }[] | null;
  stops?: { spot_id: string; studied_from: number; spot: { name: string } | null }[] | null;
};

const SESSION_COLUMNS =
  'id, user_id, project, project_tag, caption, started_at, ended_at, paused_seconds, paused_at, mode, focus_minutes, break_minutes, timelapse_frames, spot:session_spots(id, name, is_public, is_dorm, image_url, latitude, longitude), topics:session_topics(topic:topics(id, name, color)), mates:session_mates(user_id, created_at, profile:profiles(id, full_name, avatar_url, username)), stops:session_stops(spot_id, studied_from, spot:session_spots(name))';
// Your private notes: a separate table friends can't read (so they never see them). Only on
// queries for your own sessions; on anyone else's the embed would come back empty anyway.
const MY_SESSION_COLUMNS = `${SESSION_COLUMNS}, note:session_notes(body)`;

function toSession(row: SessionRow): StudySession {
  return {
    id: row.id,
    userId: row.user_id,
    username: row.profile?.username,
    spot: {
      id: row.spot?.id ?? '',
      name: row.spot?.name ?? 'a personal spot',
      isPublic: row.spot?.is_public ?? false,
      isDorm: row.spot?.is_dorm ?? false,
      image: spotImage(row.spot?.image_url ?? null),
      latitude: row.spot?.latitude ?? null,
      longitude: row.spot?.longitude ?? null,
    },
    topics: (row.topics ?? []).map((t) => t.topic).filter((t): t is Topic => !!t).sort((a, b) => a.name.localeCompare(b.name)),
    stops: (row.stops ?? [])
      .map((st) => ({ spotId: st.spot_id, name: st.spot?.name ?? 'a personal spot', studiedFrom: st.studied_from }))
      .sort((a, b) => a.studiedFrom - b.studiedFrom),
    project: row.project ?? undefined,
    projectTag: row.project_tag ?? undefined,
    notes: row.note?.body ?? undefined,
    caption: row.caption ?? undefined,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    pausedSeconds: row.paused_seconds,
    pausedAt: row.paused_at,
    mode: row.mode ?? 'open',
    focusMinutes: row.focus_minutes ?? 25,
    breakMinutes: row.break_minutes ?? 5,
    sharedFrames: row.timelapse_frames ?? null,
    mates: [...(row.mates ?? [])]
      .sort((a, b) => a.created_at.localeCompare(b.created_at)) // in the order they were tagged
      .map((m) => ({ id: m.user_id, username: m.profile?.username, name: m.profile?.full_name || 'A friend', avatar: avatarOf(m.profile) })),
  };
}

async function myId() {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('You are logged out. Log in again.');
  return id;
}

/** One session (yours, or a friend's) with its spot. Used by session detail and recap. */
export async function getSession(id: string): Promise<StudySession> {
  const { data, error } = await supabase.from('study_sessions').select(`${MY_SESSION_COLUMNS}, profile:profiles(username)`).eq('id', id).maybeSingle();
  if (error) throw new Error("Couldn’t load this session. Try again.");
  if (!data) throw new Error('Session not found');
  return toSession(data as unknown as SessionRow);
}

function sessionError(error: { message: string }) {
  return new Error(/already ended/i.test(error.message)
    ? 'This session has already ended'
    : "Couldn’t update your session. Check your connection and try again.");
}

export function getActiveSession(signal?: AbortSignal): Promise<StudySession | null> {
  return signal ? loadActiveSession(signal) : shared('active-session', () => loadActiveSession());
}

// One request: your running session. One left running for 12+ hours was forgotten: end it
// (capped at 12 hours) and say there's none.
async function loadActiveSession(signal?: AbortSignal): Promise<StudySession | null> {
  const previous = getCurrentSession();
  const me = await myId();
  if (signal?.aborted) return getCurrentSession();

  const query = supabase
    .from('study_sessions')
    .select(MY_SESSION_COLUMNS)
    .eq('user_id', me)
    .is('ended_at', null);
  if (signal) query.abortSignal(signal);
  const { data, error } = await query.maybeSingle();
  // A read started before Lock in or End can finish after it. Keep the newer session state.
  if (signal?.aborted || getCurrentSession() !== previous) return getCurrentSession();
  if (error) throw new Error("Couldn’t load your session. Try again.");
  let session = data ? toSession(data as unknown as SessionRow) : null;
  if (session && Date.now() - Date.parse(session.startedAt) > FORGOTTEN_AFTER_MS) {
    // forgotten for 12+ hours: taken off, with no hours counted (20261205000078)
    const { data: removed } = await supabase.rpc('end_my_stale_sessions');
    if (removed) {
      void notice(
        'Your timer was still running',
        `You locked in at ${session.spot.name} over 12 hours ago and didn’t end it, so it wasn’t counted. Next time, end it when you stop.`,
      );
    }
    session = null;
    if (getCurrentSession() !== previous) return getCurrentSession();
  }
  noteCurrentSession(session);
  return session;
}

/** Lock in: starts your session (with its topics) in one request (start_session, 20261203000043). */
export async function startSession(spotId: string, project?: string, mode: StudyMode = 'open', topicIds: string[] = []): Promise<StudySession> {
  const { data, error } = await supabase
    .rpc('start_session', { spot_id: spotId, project: project || null, mode, topic_ids: topicIds })
    .select(MY_SESSION_COLUMNS)
    .single();
  if (error) {
    if (/already have a session running|pick a spot|logged out/i.test(error.message)) throw new Error(error.message);
    throw new Error("Couldn’t start your session. Check your connection and try again.");
  }
  const session = toSession(data as unknown as SessionRow);
  // this device locked in: it's the one whose camera starts by itself (TimelapseSection.tsx)
  try { localStorage.setItem('dormant.lockedInHere', session.id); } catch {}
  return noted(session);
}

// pause_session, resume_session, skip_break, pause_while_away and move_session return the session:
// read it, with its spot and topics, from that same request (one trip instead of two)
async function sessionAction(fn: string, args: Record<string, unknown>): Promise<StudySession> {
  const { data, error } = await supabase.rpc(fn, args).select(MY_SESSION_COLUMNS).single();
  if (error) throw sessionError(error);
  return noted(toSession(data as unknown as SessionRow));
}

// Replaces a session's topics (your own session and topics only; at most 5)
async function setSessionTopics(sessionId: string, topicIds: string[]) {
  const { error } = await supabase.rpc('set_session_topics', { session_id: sessionId, topic_ids: topicIds });
  if (error) throw new Error(/at most 5/i.test(error.message) ? 'Pick at most 5 topics' : "Couldn’t save your topics. Try again.");
}

export function pauseSession(sessionId: string): Promise<StudySession> {
  return sessionAction('pause_session', { session_id: sessionId });
}

export function resumeSession(sessionId: string): Promise<StudySession> {
  return sessionAction('resume_session', { session_id: sessionId });
}

// Focus mode: end the current break now so the next focus block starts. The server
// checks how much break is actually left, so this can't add study time.
export function skipBreak(sessionId: string, secondsLeft: number): Promise<StudySession> {
  return sessionAction('skip_break', { session_id: sessionId, seconds_left: Math.round(secondsLeft) });
}

/** Changes a session's topics, notes or (older) project text: the running one or a finished one (your own only). */
export async function updateSession(
  sessionId: string,
  changes: { project?: string; projectTag?: string; notes?: string; topicIds?: string[] },
): Promise<StudySession> {
  if (changes.topicIds !== undefined) {
    await setSessionTopics(sessionId, changes.topicIds);
    if (changes.project === undefined && changes.projectTag === undefined && changes.notes === undefined) {
      return getSession(sessionId); // only the topics changed
    }
  }
  const failed = "Couldn’t save your changes. Check your connection and try again.";
  if (changes.notes !== undefined) {
    const body = changes.notes.trim();
    const { error } = body
      ? await supabase.from('session_notes').upsert({ session_id: sessionId, body, updated_at: new Date().toISOString() })
      : await supabase.from('session_notes').delete().eq('session_id', sessionId);
    if (error) throw new Error(failed);
    if (changes.project === undefined && changes.projectTag === undefined) return getSession(sessionId);
  }
  const update: { project?: string | null; project_tag?: string | null } = {};
  if (changes.project !== undefined) update.project = changes.project || null;
  if (changes.projectTag !== undefined) update.project_tag = changes.projectTag || null;
  const { data, error } = await supabase
    .from('study_sessions')
    .update(update)
    .eq('id', sessionId)
    .eq('user_id', await myId())
    .select(MY_SESSION_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(failed);
  if (!data) throw new Error('Session not found');
  return toSession(data as unknown as SessionRow);
}

/** Who you were working with on one of your sessions (running or finished): replaces the list.
 *  Friends only, at most 10. They're tagged on your post, and you on theirs if they were timing too. */
export async function setSessionMates(sessionId: string, friendIds: string[]): Promise<StudySession> {
  const { error } = await supabase.rpc('set_session_mates', { session_id: sessionId, user_ids: friendIds });
  if (error) throw new Error(/at most 10/i.test(error.message) ? 'Tag at most 10 friends' : "Couldn’t save who you’re with. Try again.");
  const session = await getSession(sessionId);
  return session.endedAt ? session : noted(session);
}

/** You were tagged on a friend's session but weren't timing yourself: add it to your own hours. */
export async function joinTaggedSession(tagId: string): Promise<void> {
  const { error } = await supabase.rpc('join_tagged_session', { tag_id: tagId });
  if (error) {
    const known = /tag is gone|once they end|more than a week|already in your hours/i;
    throw new Error(known.test(error.message) ? error.message : "Couldn’t add it to your hours. Try again.");
  }
}

/** Takes you off a friend's session (you weren't there). */
export async function removeMyTag(tagId: string): Promise<void> {
  const { error } = await supabase.from('session_mates').delete().eq('id', tagId).eq('user_id', await myId());
  if (error) throw new Error("Couldn’t remove the tag. Try again.");
}

/** Timelapse recording: you left at `since` and you're back, so that time counts as paused (it can only take time off). */
export function pauseWhileAway(sessionId: string, since: number, until: number): Promise<StudySession> {
  return sessionAction('pause_while_away', {
    session_id: sessionId,
    away_since: new Date(since).toISOString(),
    away_until: new Date(until).toISOString(),
  });
}

/** Moves your running session to another spot. You moved: the time so far stays where it was and the
 *  rest counts at the new spot (20261207000095_session_stops.sql). whole: it was the wrong spot, so all of it moves. */
export function moveSession(sessionId: string, spotId: string, whole = false): Promise<StudySession> {
  return sessionAction('move_session', { session_id: sessionId, spot_id: spotId, whole });
}

export async function endSession(sessionId: string): Promise<void> {
  const { error } = await supabase.rpc('end_session', { session_id: sessionId });
  if (error) throw sessionError(error);
  noteCurrentSession(null);
  void clearSync(sessionId).catch(() => {}); // photos sent between your devices: not needed now
}

/** "Still studying?": you left the timer running, so the session ends when you say you stopped
 *  (end_session_at, 20261205000071). The server keeps it between the start and now. */
export async function endSessionAt(sessionId: string, stoppedAt: Date): Promise<void> {
  const { error } = await supabase.rpc('end_session_at', { session_id: sessionId, stopped_at: stoppedAt.toISOString() });
  if (error) throw sessionError(error);
  noteCurrentSession(null);
  void clearSync(sessionId).catch(() => {});
}

// Your running session just changed: remember it (currentSession.ts), and pass it on
function noted(session: StudySession) {
  noteCurrentSession(session);
  return session;
}

/** The 10 latest finished sessions: yours, or a friend's (userId). */
export async function getRecentSessions(userId?: string): Promise<StudySession[]> {
  const { data, error } = await supabase
    .from('study_sessions')
    .select(MY_SESSION_COLUMNS)
    .eq('user_id', userId ?? (await myId()))
    .not('ended_at', 'is', null)
    .order('started_at', { ascending: false })
    .limit(10);
  if (error) throw new Error("Couldn’t load your sessions. Try again.");
  return (data as unknown as SessionRow[]).map(toSession);
}

// "2026-11-05" for a moment, on a school's clock
function localDay(when: string | Date, timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(when));
}

// The clock someone's days are counted on: their school's (you, or a friend you're looking at)
async function timeZoneOf(userId?: string): Promise<string> {
  const me = await myId();
  if (!userId || userId === me) return (await getMySchool().catch(() => null))?.timeZone ?? EASTERN;
  const { data } = await supabase.from('profiles').select('school_id').eq('id', userId).maybeSingle();
  await getSchools().catch(() => null);
  return timeZoneOfSchool((data as { school_id: string | null } | null)?.school_id);
}

/** Deletes one of your finished sessions for good. */
export async function deleteSession(id: string): Promise<void> {
  await stopPosting(id);
  const { data, error } = await supabase
    .from('study_sessions')
    .delete()
    .eq('id', id)
    .eq('user_id', await myId())
    .not('ended_at', 'is', null)
    .select('id');
  if (error) throw new Error("Couldn’t delete this session. Try again.");
  if (data.length === 0) throw new Error('Session not found');
  await removeSharedTimelapse(await myId(), id).catch(() => {}); // storage isn't cleaned up by the database
}

// ---------- Sharing timelapses with friends ----------
// Posting runs here, not in a screen, so it carries on when you leave the recap; its progress is in
// postingStatus.ts (the recap's bar, and the tab bar's pill everywhere else).
const posting = new Map<string, { result: Promise<number>; controller: AbortController }>();

export function shareTimelapse(sessionId: string, sequence: FrameSequence) {
  const active = posting.get(sessionId);
  if (active) return active.result;
  const controller = new AbortController();
  notePosting(sessionId, { progress: 0, failed: false });
  const result = postTimelapse(sessionId, sequence, (done) => notePosting(sessionId, { progress: Math.floor(done * 100) / 100 }), controller.signal)
    .then(
      (count) => {
        notePosting(sessionId, null);
        // it's on the server now: the photos don't need the phone's space any more. The screen that
        // posted it is still playing them (each photo is read as it's shown), so then they're cleared
        // on the next visit instead (freeUpPostedTimelapses); afterwards the posted video plays.
        if (!openThisVisit(sessionId)) void deleteTimelapse(sessionId).catch(() => {});
        return count;
      },
      (error) => {
        notePosting(sessionId, controller.signal.aborted ? null : { failed: true });
        if (!controller.signal.aborted) void notePostingFailure(sessionId, sequence, error);
        throw error;
      },
    )
    .finally(() => posting.delete(sessionId));
  posting.set(sessionId, { result, controller });
  return result;
}

async function stopPosting(sessionId: string) {
  const active = posting.get(sessionId);
  active?.controller.abort();
  await active?.result.catch(() => {});
  notePosting(sessionId, null);
}

// The video posting makes, kept in this page for "Save video" (videoToSave): saving then takes a
// moment instead of making the same video again, or making a second one at the same time (both at
// half speed). Only the newest is kept.
type MadeClip = { ready: Promise<Blob | null>; progress: number; listeners: Set<(fraction: number) => void> };
const madeClips = new Map<string, MadeClip>();

// The video uploads while it's being made (resumableUpload.ts): by the time the last frame is
// encoded, all but the last few MB are already up. Returns false when this browser can't do that
// (no H.264 encoder, or the upload couldn't start); then it's posted the normal way.
async function streamClip(sessionId: string, path: string, sequence: FrameSequence, progress: (n: number) => void, signal: AbortSignal) {
  let made: (clip: Blob | null) => void = () => {};
  const clip: MadeClip = { ready: new Promise((resolve) => { made = resolve; }), progress: 0, listeners: new Set() };
  madeClips.clear();
  madeClips.set(sessionId, clip);
  const kept: Uint8Array[] = [];
  let upload: Awaited<ReturnType<typeof startUpload>> | undefined;
  try {
    upload = await startUpload('timelapses', path, 'video/mp4', signal);
    const started = upload;
    await streamTimelapseVideo(sequence, (fraction) => {
      progress(fraction * 0.95);
      clip.progress = fraction;
      clip.listeners.forEach((listener) => listener(fraction));
    }, (bytes) => {
      kept.push(bytes.slice()); // the encoder may reuse its buffer
      return started.push(bytes);
    }, signal);
    made(new Blob(kept as BlobPart[], { type: 'video/mp4' })); // whole now: Save can have it while the end uploads
    await upload.finish();
    return true;
  } catch (error) {
    made(null);
    if ((await clip.ready) === null) madeClips.delete(sessionId); // (a finished video stays, even if the upload failed)
    await upload?.cancel();
    if (signal.aborted) throw error;
    postingSteps.set(sessionId, [...(postingSteps.get(sessionId) ?? []), `stream: ${describe(error)}`]);
    return false;
  }
}

// ---------- Why a post failed ----------
// Every step that went wrong on the way (the streamed upload, then the whole video...), so a failure
// can say what really happened instead of "check your connection", and is written down for the team
// (timelapse_post_failures, 20261204000065).
const postingSteps = new Map<string, string[]>();

function describe(error: unknown) {
  const e = error as { name?: string; message?: string; statusCode?: string | number; status?: number };
  return [e?.name && e.name !== 'Error' ? e.name : '', e?.message ?? String(error), e?.statusCode ?? e?.status ?? '']
    .filter(Boolean).join(' · ').slice(0, 300);
}

const outOfSpace = (error: unknown) =>
  (error as { name?: string })?.name === 'QuotaExceededError' || /quota|space|storage full/i.test(String((error as Error)?.message));

async function notePostingFailure(sessionId: string, sequence: FrameSequence, error: unknown) {
  const steps = [...(postingSteps.get(sessionId) ?? []), `final: ${describe(error)}`];
  postingSteps.delete(sessionId);
  let space: { usage?: number; quota?: number } = {};
  try { space = (await navigator.storage?.estimate?.()) ?? {}; } catch {}
  await supabase.from('timelapse_post_failures').insert({
    session_id: sessionId,
    steps,
    frames: sequence.frames.length,
    browser: (navigator.userAgent ?? `${Platform.OS} ${Platform.Version} app`).slice(0, 300),
    storage_used_mb: space.usage !== undefined ? Math.round(space.usage / 1e6) : null,
    storage_quota_mb: space.quota !== undefined ? Math.round(space.quota / 1e6) : null,
    online: navigator.onLine,
  }).then(() => {}, () => {});
}

/**
 * "Save video": the quickest way to the video, all giving the same video.
 *   1. it's being posted from this page: wait for posting's video (its percentage), no second encode
 *   2. it was posted: download the posted video
 *   3. otherwise (or if those fail): make it here from the photos
 */
export async function videoToSave(sessionId: string, sequence: FrameSequence | undefined, shared: boolean, onProgress: (fraction: number) => void) {
  const clip = madeClips.get(sessionId);
  if (clip) {
    clip.listeners.add(onProgress);
    onProgress(clip.progress);
    try {
      const made = await clip.ready;
      if (made) return await plainMp4(made);
    } finally {
      clip.listeners.delete(onProgress);
    }
  }
  if (shared && !posting.has(sessionId)) {
    const media = await getSharedTimelapse(sessionId).catch(() => null);
    if (media && 'video' in media) {
      const posted = await downloadPostedVideo(media.video, onProgress).catch(() => null);
      if (posted) return await plainMp4(posted);
    } else if (media && !sequence) {
      sequence = media; // older posts store individual photos instead of a video
    }
  }
  if (!sequence) throw new Error("Couldn’t download your timelapse. Try again.");
  return makeTimelapseVideo(sequence, onProgress);
}

async function downloadPostedVideo(url: string, onProgress: (fraction: number) => void) {
  const stored = await storedVideo(url).catch(() => undefined); // watched on this phone already
  if (stored) return stored;
  const response = await fetch(url);
  if (!response.ok || !response.body) return null;
  const total = Number(response.headers.get('Content-Length')) || 0;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    if (total) onProgress(Math.min(0.99, received / total));
  }
  const type = response.headers.get('Content-Type')?.split(';')[0] || 'video/mp4';
  return new Blob(chunks as BlobPart[], { type });
}

// How long a phone or the CDN may keep a posted file without asking again: a year. A posted file
// doesn't change (posting again after taking a post down forgets the old one: forgetTimelapseLinks).
const TIMELAPSE_CACHE = String(365 * 24 * 60 * 60);

async function postTimelapse(sessionId: string, sequence: FrameSequence, progress: (n: number) => void, signal: AbortSignal) {
  const me = await myId();
  const { frames } = sequence;
  if (!frames.length) throw new Error('This session has no timelapse');
  const bucket = media.from('timelapses');
  // left from moving it between your devices (normally gone when the session ended): friends can
  // see this folder once it's posted
  await clearSync(sessionId, me).catch(() => {});
  async function upload(name: string, ref: FrameRef | Blob) {
    signal.throwIfAborted();
    const blob = await frameBytes(await frameData(ref));
    const { error } = await bucket.upload(`${me}/${sessionId}/${name}`, blob.body, { contentType: blob.type, upsert: true, cacheControl: TIMELAPSE_CACHE });
    if (error) {
      postingSteps.set(sessionId, [...(postingSteps.get(sessionId) ?? []), `upload ${name} (${Math.round(blob.size / 1e5) / 10} MB): ${describe(error)}`]);
      // the server answered (a status): it was there, so don't blame the connection
      const status = (error as { statusCode?: string | number; status?: number }).statusCode ?? (error as { status?: number }).status;
      throw new Error(status
        ? `The server couldn't take your timelapse (${status}). It's saved on this device: try again in a moment.`
        : "Couldn’t reach the server. Your timelapse is saved on this device: try again when you’re connected.");
    }
  }

  let count = 1;
  let filename: string | null = null;
  const cover = frames[Math.floor(frames.length / 2)];
  // Fastest: upload while encoding, with the cover photo going up alongside
  // the cover: made smaller in a browser; the iOS app uploads the photo as it is (already 720 × 960)
  const coverFor = () => (Platform.OS === 'web' ? coverPhoto(cover) : frameData(cover));
  // (the iOS app makes the whole video with its own encoder, then uploads it: video.native.ts)
  const streamed = videoSupported && Platform.OS === 'web'
    ? await Promise.all([streamClip(sessionId, `${me}/${sessionId}/clip.mp4`, sequence, progress, signal), coverFor().then((photo) => upload('0001.jpg', photo))]).then(([ok]) => ok)
    : false;
  // Otherwise make the whole video, then upload it. Some browsers expose an encoder but have no
  // usable codec for this device.
  const made = streamed || !videoSupported
    ? null
    : await makeTimelapseVideo(sequence, (fraction) => progress(fraction * 0.75)).catch((error) => {
      postingSteps.set(sessionId, [...(postingSteps.get(sessionId) ?? []), `make video: ${describe(error)}`]);
      if (outOfSpace(error)) throw new Error('Your phone is out of space, so the video couldn’t be made. Free up some space and try again.');
      return null;
    });
  // Only an MP4 plays everywhere. A browser that can only make WebM (no H.264 encoder) posts the
  // photos instead (below): iPhones, in Safari and in the app, can't play WebM.
  const clip = made?.type.startsWith('video/mp4') ? made : null;
  if (made && !clip) postingSteps.set(sessionId, [...(postingSteps.get(sessionId) ?? []), `made ${made.type}: posting photos instead`]);
  if (streamed) {
    filename = 'clip.mp4';
  } else if (clip) {
    filename = 'clip.mp4';
    // the video and its cover photo upload side by side
    await Promise.all([upload(filename, clip), coverFor().then((photo) => upload('0001.jpg', photo))]);
    progress(0.95);
  } else {
    // Browsers without an encoder can still post a bounded, evenly sampled photo sequence.
    count = Math.min(frames.length, 360);
    for (let i = 0; i < count; i += 4) {
      const batch = Array.from({ length: Math.min(4, count - i) }, (_, j) => {
        const index = Math.round((i + j) * (frames.length - 1) / Math.max(1, count - 1));
        return upload(`${String(i + j + 1).padStart(4, '0')}.jpg`, frames[index]);
      });
      const results = await Promise.allSettled(batch);
      for (const result of results) if (result.status === 'rejected') throw result.reason;
      progress((i + batch.length) / count * 0.99);
    }
  }

  signal.throwIfAborted();
  const { error } = await supabase.from('study_sessions')
    .update({ timelapse_frames: count, timelapse_video: filename })
    .eq('id', sessionId).eq('user_id', me).select('id').single();
  if (error) throw new Error("Couldn’t finish sharing. Try again.");
  progress(1);
  return count;
}

// ---------- Moving a running timelapse to another device (handoff.ts) ----------
// The device giving it up uploads what it has as a short video next to where the post will go;
// the device taking over downloads it and deletes it. Only you (and friends, by exact name) can open it.

/** Uploads the timelapse so far, for your other device. Returns its path in the bucket. */
// ---------- Moving a running timelapse between your devices (frameSync.ts) ----------
// timelapses/<you>/<session>/sync/: bundles of photos, and list.json (which photos count right now)
const syncFolder = (me: string, sessionId: string) => `${me}/${sessionId}/sync`;

/** Uploads one bundle (or the list) to this session's sync folder. */
export async function uploadSyncFile(sessionId: string, name: string, body: Uint8Array | string): Promise<void> {
  const path = `${syncFolder(await myId(), sessionId)}/${name}`;
  const contentType = typeof body === 'string' ? 'application/json' : 'application/octet-stream';
  // supabase-js wants a whole ArrayBuffer (on iPhone too) for binary uploads
  const data = typeof body === 'string' ? body : (body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer);
  const { error } = await media.from('timelapses').upload(path, data, { contentType, upsert: true });
  if (error) throw new Error('Couldn’t send your timelapse over. Check your connection.');
}

/** The names in this session's sync folder. */
export async function listSyncFiles(sessionId: string): Promise<string[]> {
  return listAllNames('timelapses', syncFolder(await myId(), sessionId));
}

/** One file from this session's sync folder (through a short link: the same on iPhone and the web). */
export async function downloadSyncFile(sessionId: string, name: string, as: 'text'): Promise<string>;
export async function downloadSyncFile(sessionId: string, name: string): Promise<ArrayBuffer>;
export async function downloadSyncFile(sessionId: string, name: string, as?: 'text'): Promise<ArrayBuffer | string> {
  const path = `${syncFolder(await myId(), sessionId)}/${name}`;
  const { data, error } = await media.from('timelapses').createSignedUrl(path, 120);
  if (error || !data) throw new Error('Couldn’t get your timelapse. Check your connection.');
  const response = await fetch(data.signedUrl, { cache: 'no-store' }).catch(() => null);
  if (!response?.ok) throw new Error('Couldn’t get your timelapse. Check your connection.');
  return as === 'text' ? response.text() : response.arrayBuffer();
}

/** Deletes this session's sync folder (the session ended, or it's being posted). */
export async function clearSync(sessionId: string, userId?: string): Promise<void> {
  const folder = syncFolder(userId ?? (await myId()), sessionId);
  await removeAll('timelapses', (await listAllNames('timelapses', folder)).map((n) => `${folder}/${n}`));
}

/** Stops sharing: deletes the uploaded photos (the ones on your phone stay). */
/** The caption on your timelapse (blank removes it). Returns what was saved. */
export async function setCaption(sessionId: string, caption: string): Promise<string | undefined> {
  const text = caption.trim().slice(0, CAPTION_MAX) || null;
  const { error } = await supabase.from('study_sessions').update({ caption: text }).eq('id', sessionId).eq('user_id', await myId());
  if (error) throw new Error("Couldn’t save the caption. Try again.");
  return text ?? undefined;
}
export const CAPTION_MAX = 300;

export async function unshareTimelapse(sessionId: string): Promise<void> {
  await stopPosting(sessionId);
  const me = await myId();
  const { error } = await supabase
    .from('study_sessions')
    .update({ timelapse_frames: null, timelapse_video: null })
    .eq('id', sessionId)
    .eq('user_id', me);
  if (error) throw new Error("Couldn’t stop sharing. Try again.");
  await removeSharedTimelapse(me, sessionId).catch(() => {});
}

/** Sign the shared video, or the ordered photos of a legacy post, for one hour. */
export async function getSharedTimelapse(sessionId: string): Promise<TimelapseMedia> {
  // through the database (20261205000069): a friend's, or one shared into one of your groups
  const { data: info, error } = await supabase.rpc('shared_timelapse', { session_id: sessionId });
  if (error) throw new Error("Couldn’t load this timelapse. Try again.");
  const row = info as { user_id: string; frames: number | null; video: string | null } | null;
  const data = row && { user_id: row.user_id, timelapse_frames: row.frames, timelapse_video: row.video };
  if (!data?.timelapse_frames) throw new Error('This timelapse isn’t shared');
  if (data.timelapse_video) {
    const [url] = (await signTimelapseLinks([`${data.user_id}/${sessionId}/${data.timelapse_video}`])).urls;
    if (!url) throw new Error("Couldn’t open this timelapse. Try again.");
    return { video: url };
  }
  const paths = Array.from(
    { length: data.timelapse_frames },
    (_, i) => `${data.user_id}/${sessionId}/${String(i + 1).padStart(4, '0')}.jpg`,
  );
  const signed = await media.from('timelapses').createSignedUrls(paths, 60 * 60);
  if (signed.error || signed.data.some((s) => !s.signedUrl)) {
    throw new Error('You can only watch timelapses your friends shared');
  }
  return { frames: signed.data.map((s) => s.signedUrl as string), fps: LEGACY_FPS };
}

/** Frees the phone's space: photos of your own timelapses that are already posted (and the session
 *  is over) are deleted from this browser; the posted video plays instead. Runs once a visit. A
 *  session that isn’t posted, still running, someone else’s (a shared computer) or playing on a screen
 *  right now is kept. */
let freed = false;
export async function freeUpPostedTimelapses() {
  if (freed) return;
  freed = true;
  try {
    const all = await localTimelapseSessions();
    const ids = all.filter((id) => !id.startsWith(STAGED));
    const staged = all.filter((id) => id.startsWith(STAGED)).map((id) => id.slice(STAGED.length));
    const me = await myId();
    // your other device's photos, kept aside while this one watched: not needed once the session is over
    for (let i = 0; i < staged.length; i += 80) {
      const { data, error } = await supabase.from('study_sessions').select('id').in('id', staged.slice(i, i + 80)).is('ended_at', null);
      if (error) throw error;
      const running = new Set((data ?? []).map((r) => r.id as string));
      for (const id of staged.slice(i, i + 80)) if (!running.has(id)) await deleteFrames(`${STAGED}${id}`).catch(() => {});
    }
    for (let i = 0; i < ids.length; i += 80) { // a page of ids at a time (they go in the address)
      const { data, error } = await supabase.from('study_sessions')
        .select('id')
        .in('id', ids.slice(i, i + 80))
        .eq('user_id', me)
        .not('ended_at', 'is', null)
        .gt('timelapse_frames', 0);
      if (error) throw error;
      for (const { id } of data ?? []) {
        if (!posting.has(id) && !openThisVisit(id)) await deleteTimelapse(id).catch(() => {});
      }
    }
  } catch {
    freed = false; // try again next time
  }
}

// Deletes one session's uploaded photos
async function removeSharedTimelapse(userId: string, sessionId: string) {
  const folder = `${userId}/${sessionId}`;
  forgetTimelapseLinks(userId, sessionId);
  const { data } = await media.from('timelapses').list(folder, { limit: 1000 });
  const files = (data ?? []).map((f) => `${folder}/${f.name}`);
  if (files.length) await media.from('timelapses').remove(files);
  await clearSync(sessionId, userId).catch(() => {});
}

// Every name in a storage folder (a page at a time: list gives at most 1000)
async function listAllNames(bucket: string, folder: string): Promise<string[]> {
  const names: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await media.from(bucket).list(folder, { limit: 1000, offset });
    if (error) throw error;
    names.push(...(data ?? []).map((f) => f.name));
    if ((data?.length ?? 0) < 1000) return names;
  }
}

async function removeAll(bucket: string, paths: string[]) {
  for (let i = 0; i < paths.length; i += 500) {
    const { error } = await media.from(bucket).remove(paths.slice(i, i + 500));
    if (error) throw error;
  }
}

// Deletes your profile photos and every timelapse you've shared (when deleting your account), and
// checks that nothing is left. Throws if anything couldn't be deleted.
async function emptyMyStorage(userId: string) {
  await removeAll('avatars', (await listAllNames('avatars', userId)).map((n) => `${userId}/${n}`));
  for (const sessionId of await listAllNames('timelapses', userId)) {
    forgetTimelapseLinks(userId, sessionId);
    const folder = `${userId}/${sessionId}`;
    await clearSync(sessionId, userId);
    await removeAll('timelapses', (await listAllNames('timelapses', folder)).map((n) => `${folder}/${n}`));
  }
  const left = [...(await listAllNames('avatars', userId)), ...(await listAllNames('timelapses', userId))];
  if (left.length) throw new Error(`${left.length} files are left`);
}

/** Your finished sessions that started on `day` ("2026-11-05", on their school’s clock), earliest first. */
export async function getSessionsOnDay(day: string, userId?: string): Promise<StudySession[]> {
  // fetch a 3-day window, then keep the ones that fall on `day` on that clock
  const from = new Date(`${day}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 1);
  const to = new Date(`${day}T00:00:00Z`);
  to.setUTCDate(to.getUTCDate() + 2);
  const { data, error } = await supabase
    .from('study_sessions')
    .select(MY_SESSION_COLUMNS)
    .eq('user_id', userId ?? (await myId()))
    .not('ended_at', 'is', null)
    .gte('started_at', from.toISOString())
    .lt('started_at', to.toISOString())
    .order('started_at', { ascending: true });
  if (error) throw new Error("Couldn’t load that day’s sessions. Try again.");
  const timeZone = await timeZoneOf(userId);
  return (data as unknown as SessionRow[]).map(toSession).filter((s) => localDay(s.startedAt, timeZone) === day);
}

/** All finished sessions (yours, or a friend's: userId), newest first, 20 at a time. Pass the last page's `next` to get the following one. */
export async function getSessionHistory(next?: string, userId?: string): Promise<{ sessions: StudySession[]; next: string | null }> {
  let query = supabase
    .from('study_sessions')
    .select(MY_SESSION_COLUMNS)
    .eq('user_id', userId ?? (await myId()))
    .not('ended_at', 'is', null);
  if (next) query = query.lt('started_at', next);
  const { data, error } = await query.order('started_at', { ascending: false }).limit(20);
  if (error) throw new Error("Couldn’t load your sessions. Try again.");
  const sessions = (data as unknown as SessionRow[]).map(toSession);
  return { sessions, next: sessions.length === 20 ? sessions[19].startedAt : null };
}

// ---------- Topics ----------
// Your own reusable labels for what you work on. New topics get the first 8 colors in turn;
// you can change a topic to any of these (TopicSheet: hold a topic).
export const TOPIC_COLORS = [
  '#6C874F', '#4F7CA8', '#C0392B', '#8A5FA8', '#B88A2E', '#3C7A5E', '#C05B7A', '#5E8C8A',
  '#D2691E', '#1F4E8C', '#9C6B4E', '#6B6F76',
];
const STARTING_COLORS = 8;

/** Your topics, most recently used first (never-used ones after, newest first). */
export const getMyTopics = () => shared('my-topics', loadMyTopics);
async function loadMyTopics(): Promise<Topic[]> {
  const { data, error } = await supabase
    .from('topics')
    .select('id, name, color, last_used_at, created_at')
    .eq('user_id', await myId())
    .order('last_used_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (error) throw new Error("Couldn’t load your topics. Try again.");
  return (data as (Topic & { last_used_at: string | null })[]).map(({ id, name, color }) => ({ id, name, color }));
}

/** Makes a new topic (or returns the one you already have with that name). */
export async function createTopic(name: string): Promise<Topic> {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) throw new Error('Give your topic a name');
  if (clean.length > 30) throw new Error('Topic names are at most 30 characters');
  const mine = await getMyTopics();
  const existing = mine.find((t) => t.name.toLowerCase() === clean.toLowerCase());
  if (existing) return existing;
  const color = TOPIC_COLORS[mine.length % STARTING_COLORS];
  const { data, error } = await supabase.from('topics').insert({ name: clean, color }).select('id, name, color').single();
  if (error) throw new Error("Couldn’t add that topic. Try again.");
  return data as Topic;
}

/** Changes a topic's color (everywhere it shows: sessions, charts). */
export async function setTopicColor(id: string, color: string): Promise<void> {
  const { error } = await supabase.from('topics').update({ color }).eq('id', id).eq('user_id', await myId());
  if (error) throw new Error("Couldn’t change that color. Try again.");
}

/** Deletes a topic. Its sessions stay; they just won't have a topic any more. */
export async function deleteTopic(id: string): Promise<void> {
  const { error } = await supabase.from('topics').delete().eq('id', id).eq('user_id', await myId());
  if (error) throw new Error("Couldn’t delete that topic. Try again.");
}

/** Hours per topic for the Sessions tab ('week' Mon–Sun, 'month', 'all'), most first; no-topic time last. */
/** Hours per topic in a range: yours, or a friend's (userId). */
export async function getTopicHours(range: HoursRange, userId?: string): Promise<TopicHours[]> {
  const { data, error } = await supabase.rpc('get_topic_hours', { range, who: userId ?? null });
  if (error) throw statsError(error, "Couldn’t load hours by topic. Try again.");
  return (data as { id: string | null; name: string | null; color: string | null; hours: number }[]).map((r) => ({
    topic: r.id ? { id: r.id, name: r.name ?? '', color: r.color ?? TOPIC_COLORS[0] } : null,
    hours: Number(r.hours),
  }));
}

// "CIS 1200, Group project" for Friend activity (or the typed text on older sessions)
function topicText(row: SessionRow) {
  const names = (row.topics ?? []).map((t) => t.topic?.name).filter(Boolean);
  return names.length ? names.join(', ') : row.project;
}

// ---------- Stats ----------

export const getHomeStats = () => shared('home-stats', loadHomeStats);
async function loadHomeStats(): Promise<HomeStats> {
  const { data, error } = await supabase.rpc('get_home_stats');
  if (error) throw new Error("Couldn’t load your stats. Try again.");
  return { streakDays: data.streak_days, hoursThisWeek: Number(data.hours_this_week) };
}

// The Sessions tab's numbers, for you or (userId) a friend: their profile shows the same views.
// The database checks it's you or a friend (20261203000024_friend_profiles.sql).
function statsError(error: { message: string }, fallback: string) {
  return new Error(/only see your friends/i.test(error.message) ? 'You can only see your friends’ sessions' : fallback);
}

export async function getHours(range: HoursRange, userId?: string): Promise<HoursSummary> {
  const { data, error } = await supabase.rpc('get_hours', { range, who: userId ?? null });
  if (error) throw statsError(error, "Couldn’t load the hours. Try again.");
  return {
    totalHours: Number(data.total_hours),
    changePct: data.change_pct,
    bars: (data.bars as { label: string; hours: number }[]).map((b) => ({ label: b.label, hours: Number(b.hours) })),
  };
}

export async function getMonthSummary(userId?: string): Promise<MonthSummary> {
  const [{ data, error }, timeZone] = await Promise.all([
    supabase.rpc('get_month_summary', { who: userId ?? null }),
    timeZoneOf(userId),
  ]);
  if (error) throw statsError(error, "Couldn’t load this month. Try again.");
  return {
    month: localDay(new Date(), timeZone).slice(0, 7), // "2026-11"
    monthLabel: data.month_label,
    compareLabel: data.compare_label,
    totalHours: Number(data.total_hours),
    changePct: data.change_pct,
    firstWeekday: data.first_weekday,
    days: (data.days as number[]).map(Number),
    daySpots: data.day_spots as (string | null)[],
    bySpot: (data.by_spot as { name: string; hours: number }[]).map((s) => ({ name: s.name, hours: Number(s.hours) })),
  };
}

export async function getAllTimeSummary(userId?: string): Promise<AllTimeSummary> {
  const { data, error } = await supabase.rpc('get_all_time_summary', { who: userId ?? null });
  if (error) throw statsError(error, "Couldn’t load the all-time stats. Try again.");
  const fav = data.favorite_spot as { name: string; image_url: string | null; hours: number } | null;
  return {
    sinceLabel: data.since_label,
    totalHours: Number(data.total_hours),
    sessions: data.sessions,
    longestStreakDays: data.longest_streak_days,
    longestSessionHours: Number(data.longest_session_hours),
    averageSessionHours: Number(data.average_session_hours),
    favoriteSpot: fav ? { name: fav.name, image: spotImage(fav.image_url), hours: Number(fav.hours) } : null,
  };
}

// ---------- Friends ----------

type ProfileRow = { id: string; full_name: string; avatar_url: string | null; username?: string | null };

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
  if (error) throw new Error("Couldn’t load your friends. Try again.");
  return data.map((f) => (f.user_id === me ? f.friend_id : f.user_id));
}

type FriendSessionRow = SessionRow & { profile: ProfileRow | null };
const FRIEND_SESSION_COLUMNS = `${SESSION_COLUMNS}, profile:profiles(id, full_name, avatar_url, username)`;

function minutesStudied(row: SessionRow) {
  const end = row.paused_at ? new Date(row.paused_at).getTime() : Date.now();
  return Math.max(0, Math.floor((end - new Date(row.started_at).getTime()) / 60000 - row.paused_seconds / 60));
}

/** Every accepted friend; studyingAt/studyingForMin are set for the ones studying now. */
export const getFriends = () => shared('friends', loadFriends);
async function loadFriends(): Promise<Friend[]> {
  // One round trip: your friendships with both people's profiles, and the running sessions you can
  // see that aren't yours (exactly your friends studying now, see loadFriendsStudying), side by side.
  const me = await myId();
  const [friendships, sessions] = await Promise.all([
    supabase
      .from('friendships')
      .select('user_id, friend_id, user:profiles!friendships_user_id_fkey(id, full_name, avatar_url, username), friend:profiles!friendships_friend_id_fkey(id, full_name, avatar_url, username)')
      .eq('status', 'accepted'),
    supabase
      .from('study_sessions')
      .select(FRIEND_SESSION_COLUMNS)
      .neq('user_id', me)
      .is('ended_at', null)
      .is('paused_at', null) // on a break isn't studying
      .gt('started_at', new Date(Date.now() - FORGOTTEN_AFTER_MS).toISOString()),
  ]);
  if (friendships.error || sessions.error) throw new Error("Couldn’t load your friends. Try again.");
  const rows = friendships.data as unknown as { user_id: string; user: ProfileRow | null; friend: ProfileRow | null }[];
  const active = new Map((sessions.data as unknown as FriendSessionRow[]).map((s) => [s.user_id, s]));
  return rows
    .map((f) => (f.user_id === me ? f.friend : f.user))
    .filter((p): p is ProfileRow => !!p)
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
    .map((p) => {
      const s = active.get(p.id);
      return {
        id: p.id,
        name: p.full_name,
        username: p.username ?? null,
        avatar: avatarOf(p),
        studyingAt: s ? s.spot?.name ?? 'a personal spot' : undefined,
        studyingAtId: s?.spot?.is_public ? s.spot.id : undefined,
        studyingForMin: s ? minutesStudied(s) : undefined,
      };
    });
}

export const getFriendsStudying = () => shared('friends-studying', loadFriendsStudying);
async function loadFriendsStudying(): Promise<Friend[]> {
  // One trip: the database only lets you read your own running session and your friends' (the ones
  // who share where they study), so "running, and not mine" is exactly your friends studying now.
  const { data, error } = await supabase
    .from('study_sessions')
    .select(FRIEND_SESSION_COLUMNS)
    .neq('user_id', await myId())
    .is('ended_at', null)
    .is('paused_at', null) // on a break isn't studying
    .gt('started_at', new Date(Date.now() - FORGOTTEN_AFTER_MS).toISOString());
  if (error) throw new Error("Couldn’t load your friends. Try again.");
  return (data as unknown as FriendSessionRow[])
    .map((s) => ({
      id: s.user_id,
      name: s.profile?.full_name ?? '',
      username: s.profile?.username,
      avatar: avatarOf(s.profile),
      studyingAt: s.spot?.name ?? 'a personal spot',
      studyingAtId: s.spot?.is_public ? s.spot.id : undefined,
      studyingForMin: minutesStudied(s),
    }))
    .sort((a, b) => b.studyingForMin - a.studyingForMin);
}

export async function getFriendActivity(): Promise<FriendActivity[]> {
  // one trip: the database only lets you read your own sessions and your friends', so "finished,
  // and not mine" is exactly your friends' (no need to look up who your friends are first)
  const { data, error } = await supabase
    .from('study_sessions')
    .select(FRIEND_SESSION_COLUMNS)
    .neq('user_id', await myId())
    .not('ended_at', 'is', null)
    .order('ended_at', { ascending: false })
    .limit(20);
  if (error) throw new Error("Couldn’t load friend activity. Try again.");
  const sessions = data as unknown as FriendSessionRow[];

  // Friends who tagged each other ("with Evan") on sessions at the same time become one "studied
  // together" item. Nothing is guessed: two friends at the same spot at the same time who didn't
  // tag each other are two separate items, each with their own time, topic and timelapse.
  const used = new Set<string>();
  const together = (a: FriendSessionRow, b: FriendSessionRow) =>
    a.user_id !== b.user_id
    && ((a.mates ?? []).some((m) => m.user_id === b.user_id) || (b.mates ?? []).some((m) => m.user_id === a.user_id))
    && new Date(a.started_at) < new Date(b.ended_at!) && new Date(b.started_at) < new Date(a.ended_at!);
  const items: (FriendActivity & { at: string })[] = [];
  for (const s of sessions) {
    if (used.has(s.id)) continue;
    used.add(s.id);
    const partner = sessions.find((o) => !used.has(o.id) && together(s, o));
    if (partner) used.add(partner.id);
    const both = [s, partner].filter((x): x is FriendSessionRow => !!x);
    const people = both.map((x) => ({
      id: x.user_id,
      name: x.profile?.full_name || 'A friend',
      username: x.profile?.username,
      avatar: avatarOf(x.profile),
      sessionId: x.id,
      duration: sessionDuration({ startedAt: x.started_at, endedAt: x.ended_at, pausedSeconds: x.paused_seconds }),
      timelapse: !!x.timelapse_frames,
    }));
    // each person's own time: "Ryan 3h 10m · Carol 2h", or "2h each"
    const durations = people.length === 1 || people[0].duration === people[1].duration
      ? `${people[0].duration}${people.length > 1 ? ' each' : ''}`
      : people.map((p) => `${p.name.split(' ')[0]} ${p.duration}`).join(' · ');
    const where = s.spot?.name ? ` @ ${s.spot.name}` : '';
    items.push({
      id: s.id,
      timelapse: people.some((p) => p.timelapse),
      people,
      action: 'completed a study session',
      detail: `${durations}${where}${topicText(s) ? ` · ${topicText(s)}` : ''}`,
      ago: timeAgo(s.ended_at!),
      at: s.ended_at!,
    });
  }

  return items
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .map(({ at: _at, ...item }) => item);
}

type LeaderboardRow = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  is_you: boolean;
  hours: number;
};

async function usernamesById(ids: string[]) {
  const names = new Map<string, string>();
  if (!ids.length) return names;
  const { data } = await supabase.from('profiles').select('id, username').in('id', [...new Set(ids)]);
  for (const profile of data ?? []) {
    if (profile.username) names.set(profile.id, profile.username);
  }
  return names;
}

async function leaderboardRows(): Promise<LeaderboardRow[]> {
  const { data, error } = await supabase.rpc('get_leaderboard');
  if (error) throw new Error("Couldn’t load the leaderboard. Try again.");
  return data as LeaderboardRow[];
}

/** You and your friends with study hours this week (Monday–Sunday, like the rest of the app), most first. */
export const getLeaderboard = () => shared('leaderboard', loadLeaderboard);
async function loadLeaderboard(): Promise<LeaderboardEntry[]> {
  const rows = await leaderboardRows();
  const usernames = await usernamesById(rows.map((p) => p.id));
  return rows
    .map((p) => ({
      id: p.id,
      username: usernames.get(p.id),
      name: p.is_you ? 'You' : p.full_name.split(' ')[0] || 'Friend',
      avatar: avatarOf(p),
      hours: Math.round(Number(p.hours) * 60) / 60, // whole minutes, so two people showing the same time tie for the crown
      isYou: p.is_you,
    }))
    .sort((a, b) => b.hours - a.hours);
}

// ---------- Adding friends ----------

/** People whose username contains the search ("@" optional), with how you're connected to each. */
/** Add friends → People at your school: everyone there you aren't friends with and have no request with yet,
 *  the ones you share the most friends with first, a page at a time (20261204000064_people_to_add.sql). */
export const PEOPLE_PAGE = 30;
export async function getPeopleToAdd(offset = 0): Promise<{ people: PersonToAdd[]; total: number }> {
  const { data, error } = await supabase.rpc('people_to_add', { page_offset: offset, page_size: PEOPLE_PAGE });
  if (error) throw new Error("Couldn’t load people. Try again.");
  const result = data as { total: number; people: (ProfileRow & { mutuals: number; mutual_names: string[]; group_names?: string[] })[] };
  return {
    total: result.total,
    people: result.people.map((p) => ({
      id: p.id,
      name: p.full_name || 'Someone',
      username: p.username ?? null,
      avatar: avatarOf(p),
      status: 'none',
      mutuals: p.mutuals,
      mutualNames: p.mutual_names.map((n) => n.split(' ')[0]),
      groupNames: (p.group_names ?? []).map(censor),
    })),
  };
}

export async function searchUsers(query: string): Promise<UserSearchResult[]> {
  const q = cleanUsername(query).replace(/[^a-z0-9_.]/g, ''); // only characters a username can have
  if (q.length < 2) return [];
  const me = await myId();
  const [people, links] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, avatar_url, username')
      .ilike('username', `%${q.replace(/_/g, '\\_')}%`) // "_" means "any letter" in a search: match it literally
      .neq('id', me)
      .order('username')
      .limit(20),
    supabase.from('friendships').select('user_id, friend_id, status'),
  ]);
  if (people.error || links.error) throw new Error("Couldn’t search right now. Try again.");

  const statusById = new Map<string, FriendStatus>();
  for (const f of links.data) {
    const other = f.user_id === me ? f.friend_id : f.user_id;
    statusById.set(other, f.status === 'accepted' ? 'friends' : f.user_id === me ? 'requested' : 'incoming');
  }
  return (people.data as ProfileRow[])
    .map((p) => ({
      id: p.id,
      name: p.full_name,
      username: p.username ?? null,
      avatar: avatarOf(p),
      status: statusById.get(p.id) ?? 'none',
    }))
    .sort((a, b) => Number(b.username === q) - Number(a.username === q)); // exact match first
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
  if (error && error.code !== '23505') throw new Error("Couldn’t send the request. Try again."); // 23505 = already sent
}

/** Requests you sent that the other person hasn't accepted yet, newest first. */
export async function getSentRequests(): Promise<FriendRequest[]> {
  const { data, error } = await supabase
    .from('friendships')
    .select('created_at, receiver:profiles!friendships_friend_id_fkey(id, full_name, avatar_url, username)')
    .eq('user_id', await myId())
    .eq('status', 'pending')
    .order('created_at', { ascending: false });
  if (error) throw new Error("Couldn’t load your sent requests. Try again.");
  return (data as unknown as { created_at: string; receiver: ProfileRow }[]).map((r) => ({
    id: r.receiver.id,
    name: r.receiver.full_name,
    username: r.receiver.username ?? null,
    avatar: avatarOf(r.receiver),
    ago: timeAgo(r.created_at),
  }));
}

/** Requests other people sent you that you haven't accepted yet, newest first. */
export const getFriendRequests = () => shared('friend-requests', loadFriendRequests);
async function loadFriendRequests(): Promise<FriendRequest[]> {
  const { data, error } = await supabase
    .from('friendships')
    .select('created_at, sender:profiles!friendships_user_id_fkey(id, full_name, avatar_url, username)')
    .eq('friend_id', await myId())
    .eq('status', 'pending')
    .order('created_at', { ascending: false });
  if (error) throw new Error("Couldn’t load friend requests. Try again.");
  return (data as unknown as { created_at: string; sender: ProfileRow }[]).map((r) => ({
    id: r.sender.id,
    name: r.sender.full_name,
    username: r.sender.username ?? null,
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
  if (error) throw new Error("Couldn’t accept the request. Try again.");
  if (data.length === 0) throw new Error('That friend request no longer exists');
}

/** Declines a request, cancels one you sent, or unfriends — whichever applies. */
export async function removeFriend(userId: string): Promise<void> {
  const me = await myId();
  const { error } = await supabase
    .from('friendships')
    .delete()
    .or(`and(user_id.eq.${me},friend_id.eq.${userId}),and(user_id.eq.${userId},friend_id.eq.${me})`);
  if (error) throw new Error("Couldn’t update this friend. Try again.");
}

// ---------- Report & block (20261209000110_report_and_block.sql) ----------

export type ReportKind = 'person' | 'post' | 'comment' | 'message' | 'group_message';
export type ReportReason = 'harassment' | 'hate' | 'sexual' | 'violence' | 'spam' | 'other';

/** Reports a person, or something they posted (itemId), to the dormant team. snapshot: what it said. */
export async function reportContent(report: { kind: ReportKind; userId: string; itemId?: string; reason: ReportReason; details?: string; snapshot?: string }): Promise<void> {
  const { error } = await supabase.from('reports').insert({
    reporter_id: await myId(),
    reported_user_id: report.userId,
    kind: report.kind,
    item_id: report.itemId ?? null,
    reason: report.reason,
    details: report.details?.trim().slice(0, 1000) || null,
    snapshot: report.snapshot?.slice(0, 4000) || null,
  });
  if (error) throw new Error("Couldn’t send your report. Try again.");
}

/** Blocks someone: unfriends you both, and keeps them (their requests, comments and group messages) away from you. */
export async function blockUser(userId: string): Promise<void> {
  const { error } = await supabase.rpc('block_user', { target: userId });
  if (error) throw new Error("Couldn’t block them. Try again.");
}

export async function unblockUser(userId: string): Promise<void> {
  const { error } = await supabase.from('blocks').delete().eq('blocker_id', await myId()).eq('blocked_id', userId);
  if (error) throw new Error("Couldn’t unblock them. Try again.");
}

export type BlockedPerson = { id: string; name: string; username: string | null; avatar: import('react-native').ImageSourcePropType };

/** The people you've blocked, most recent first. */
export async function getBlocked(): Promise<BlockedPerson[]> {
  const { data, error } = await supabase
    .from('blocks')
    .select('blocked_id, created_at, profile:profiles!blocks_blocked_id_fkey(id, full_name, avatar_url, username)')
    .eq('blocker_id', await myId())
    .order('created_at', { ascending: false });
  if (error) throw new Error("Couldn’t load who you blocked. Try again.");
  return (data as unknown as { blocked_id: string; profile: ProfileRow | null }[]).map((r) => ({
    id: r.blocked_id,
    name: r.profile?.full_name || r.profile?.username || 'Someone',
    username: r.profile?.username ?? null,
    avatar: avatarOf(r.profile),
  }));
}

/** Did you block this person? */
export async function isBlocked(userId: string): Promise<boolean> {
  const { data, error } = await supabase.from('blocks').select('blocked_id').eq('blocker_id', await myId()).eq('blocked_id', userId).maybeSingle();
  if (error) throw new Error("Couldn’t load this person. Try again.");
  return !!data;
}

export type Report = {
  id: string;
  kind: ReportKind;
  itemId: string | null;
  reason: ReportReason;
  details: string | null;
  snapshot: string | null;
  createdAt: string;
  ago: string;
  reporter: BlockedPerson | null;
  reported: BlockedPerson | null;
};

type ReportRow = {
  id: string; kind: ReportKind; item_id: string | null; reason: ReportReason; details: string | null; snapshot: string | null; created_at: string;
  reporter: ProfileRow | null; reported: ProfileRow | null;
};

const personOf = (p: ProfileRow | null): BlockedPerson | null =>
  p ? { id: p.id, name: p.full_name || p.username || 'Someone', username: p.username ?? null, avatar: avatarOf(p) } : null;

/** The dormant team only: reports nobody has handled yet, oldest first. */
export async function getOpenReports(): Promise<Report[]> {
  const { data, error } = await supabase
    .from('reports')
    .select('id, kind, item_id, reason, details, snapshot, created_at, reporter:profiles!reports_reporter_id_fkey(id, full_name, avatar_url, username), reported:profiles!reports_reported_user_id_fkey(id, full_name, avatar_url, username)')
    .is('resolved_at', null)
    .order('created_at', { ascending: true });
  if (error) throw new Error("Couldn’t load the reports. Try again.");
  return (data as unknown as ReportRow[]).map((r) => ({
    id: r.id,
    kind: r.kind,
    itemId: r.item_id,
    reason: r.reason,
    details: r.details,
    snapshot: r.snapshot,
    createdAt: r.created_at,
    ago: timeAgo(r.created_at),
    reporter: personOf(r.reporter),
    reported: personOf(r.reported),
  }));
}

/** The dormant team only: takes down what was reported (deletes the comment, unsends the message, or
 *  stops sharing the timelapse and deletes its files) and marks the report handled. */
export async function takeDownReported(report: Report): Promise<void> {
  const { error } = await supabase.rpc('take_down_reported', { report_id: report.id });
  if (error) throw new Error(error.code === 'P0001' ? error.message : "Couldn’t take that down. Try again.");
  if (report.kind === 'post' && report.itemId && report.reported) {
    const folder = `${report.reported.id}/${report.itemId}`;
    await removeAll('timelapses', (await listAllNames('timelapses', folder)).map((n) => `${folder}/${n}`)).catch(() => {}); // the post is already down
  }
}

/** The dormant team only: marks a report handled. */
export async function resolveReport(id: string): Promise<void> {
  const { error } = await supabase.from('reports').update({ resolved_at: new Date().toISOString(), resolved_by: await myId() }).eq('id', id);
  if (error) throw new Error("Couldn’t update that report. Try again.");
}

export type PersonProfile = UserSearchResult & { isYou: boolean; school: string | null };

/** Resolve the profile first so friendship checks always use its database ID. */
export async function getPerson(value: string, by: 'id' | 'username' = 'id'): Promise<PersonProfile> {
  const [me, person, schools] = await Promise.all([
    myId(),
    supabase.from('profiles').select('id, full_name, avatar_url, username, school_id')
      .eq(by, by === 'username' ? cleanUsername(value) : value).maybeSingle(),
    getSchools().catch(() => null),
  ]);
  if (person.error) throw new Error("Couldn’t load this person. Try again.");
  if (!person.data) throw new Error('No one on dormant has this profile link.');
  const p = person.data;
  const link = await supabase.from('friendships').select('user_id, status')
    .or(`and(user_id.eq.${me},friend_id.eq.${p.id}),and(user_id.eq.${p.id},friend_id.eq.${me})`)
    .maybeSingle();
  if (link.error) throw new Error("Couldn’t load this person. Try again.");
  const status: FriendStatus = !link.data
    ? 'none'
    : link.data.status === 'accepted'
      ? 'friends'
      : link.data.user_id === me
        ? 'requested'
        : 'incoming';
  const schoolId = p.school_id;
  return {
    id: p.id, name: p.full_name, username: p.username ?? null, avatar: avatarOf(p), status, isYou: p.id === me,
    school: (schoolId && schools?.get(schoolId)?.name) || null,
  };
}

/** The people you and `userId` are both friends with, by name (20261203000030_mutual_friends.sql). */
export async function getMutualFriends(userId: string): Promise<Friend[]> {
  const { data, error } = await supabase.rpc('get_mutual_friends', { other: userId });
  if (error) throw new Error("Couldn’t load mutual friends. Try again.");
  return (data as ProfileRow[]).map((p) => ({ id: p.id, name: p.full_name, username: p.username ?? null, avatar: avatarOf(p) }));
}

// ---------- Feed ----------
// Friends' shared timelapses on Home, and all of your finished sessions on Sessions.
// Shared timelapses have comment threads (20261203000028_feed.sql).

type FeedRow = FriendSessionRow & { ended_at: string; timelapse_video: string | null; song: SongRow | SongRow[] | null; comments: { count: number }[] | null; reactions: ReactionRow[] | null };
export type FeedCursor = { endedAt: string; id: string };
const PAGE = 8;

/** One page of the feed. Pass the last page's `next` to get the following one. */
const POST_COLUMNS = `${FRIEND_SESSION_COLUMNS}, timelapse_video, song:session_songs(apple_id, title, artist, artwork_url, preview_url, apple_url), comments:post_comments(count), reactions:post_reactions(user_id, emoji, created_at, profile:profiles(id, full_name, avatar_url, username))`;

/** own: your sessions, all of them. userId: one friend's sessions, all of them (their profile).
 *  Otherwise: your friends' sessions, with or without a timelapse. Newest first, a page at a time. */
export async function getFeed(own: boolean, next?: FeedCursor, userId?: string): Promise<{ posts: FeedPost[]; next: FeedCursor | null }> {
  const me = await myId();
  let query = supabase
    .from('study_sessions')
    .select(POST_COLUMNS)
    .not('ended_at', 'is', null);
  query = own ? query.eq('user_id', me) : userId ? query.eq('user_id', userId) : query.neq('user_id', me);
  if (next) query = query.or(`ended_at.lt.${next.endedAt},and(ended_at.eq.${next.endedAt},id.lt.${next.id})`);
  const { data, error } = await query.order('ended_at', { ascending: false }).order('id', { ascending: false }).limit(PAGE + 1);
  if (error) throw new Error("Couldn’t load the feed. Try again.");
  const rows = (data as unknown as FeedRow[]).slice(0, PAGE);
  const posts = await toPosts(rows, me);
  const last = rows[rows.length - 1];
  return { posts, next: data.length > PAGE && last ? { endedAt: last.ended_at, id: last.id } : null };
}

/** One post, for its own page (opened from a notification). */
export async function getPost(sessionId: string): Promise<FeedPost> {
  const me = await myId();
  const { data, error } = await supabase.from('study_sessions').select(POST_COLUMNS).eq('id', sessionId).maybeSingle();
  if (error) throw new Error("Couldn’t load this timelapse. Try again.");
  if (!data || !(data as unknown as FeedRow).timelapse_frames) throw new Error('This timelapse was taken down');
  return (await toPosts([data as unknown as FeedRow], me))[0];
}

async function toPosts(rows: FeedRow[], me: string): Promise<FeedPost[]> {
  // Sign the covers and the videos in one request, so a post can start playing as soon as it
  // scrolls into view (before, each one asked for its video link first).
  const covers = rows.flatMap((r) => r.timelapse_frames
    ? [{ id: r.id, path: `${r.user_id}/${r.id}/${String(Math.ceil(r.timelapse_frames / 2)).padStart(4, '0')}.jpg` }]
    : []);
  const videos = rows.flatMap((r) => r.timelapse_frames && r.timelapse_video ? [{ id: r.id, path: `${r.user_id}/${r.id}/${r.timelapse_video}` }] : []);
  const { urls, until: linksUntil } = await signTimelapseLinks([...covers, ...videos].map((x) => x.path));
  const coverById = new Map(covers.map((cover, i) => [cover.id, urls[i]]));
  const videoById = new Map(videos.map((video, i) => [video.id, urls[covers.length + i]]));

  return rows.map((r) => ({
    session: withYou(toSession(r), me),
    author: {
      id: r.user_id,
      name: r.user_id === me ? 'You' : r.profile?.full_name || 'A friend',
      username: r.profile?.username,
      avatar: avatarOf(r.profile),
      isYou: r.user_id === me,
    },
    cover: coverById.get(r.id) ?? null,
    video: videoById.get(r.id) ?? null,
    linksUntil,
    song: toSong(Array.isArray(r.song) ? r.song[0] : r.song),
    comments: r.comments?.[0]?.count ?? 0,
    reactions: toReactions(r.reactions ?? [], me),
    ago: timeAgo(r.ended_at),
  }));
}

// Signed links to timelapse files, kept (on the phone, across visits) while they have a while left.
// A link signed again is a new address, so the browser would download the file again: every cover
// and video in the feed, each time the app was opened, and every download counts against the
// Supabase plan's bandwidth. (Videos are also kept on the phone by what they are: videoCache.ts.)
// A day, not longer: a link keeps working until it runs out, even after the post is taken down or
// you're unfriended. (Videos are kept by file, not by link, so a new link doesn't download one again.)
const LINK_LIFE = 24 * 60 * 60; // seconds
const REUSE_FOR = 6 * 60 * 60_000; // reuse a link only if it works for at least this much longer
const LINKS_KEY = 'dormant.timelapseLinks';
const links = new Map<string, { url: string; until: number }>(loadLinks());

function loadLinks(): [string, { url: string; until: number }][] {
  try {
    const now = Date.now();
    const saved = JSON.parse(localStorage.getItem(LINKS_KEY) ?? '[]') as [string, { url: string; until: number }][];
    return saved.filter(([, link]) => link.until - now > REUSE_FOR);
  } catch {
    return [];
  }
}

function saveLinks() {
  try { localStorage.setItem(LINKS_KEY, JSON.stringify([...links].slice(-400))); } catch {}
}

async function signTimelapseLinks(paths: string[]): Promise<{ urls: (string | null)[]; until: number }> {
  const now = Date.now();
  const missing = [...new Set(paths.filter((p) => !((links.get(p)?.until ?? 0) - now > REUSE_FOR)))];
  if (missing.length) {
    const signed = await media.from('timelapses').createSignedUrls(missing, LINK_LIFE);
    const until = now + (LINK_LIFE - 60 * 60) * 1000; // a little early, for slow clocks
    signed.data?.forEach((s, i) => {
      if (!s.signedUrl) return;
      links.delete(missing[i]); // to the end: the newest are the ones kept
      links.set(missing[i], { url: s.signedUrl, until });
    });
    saveLinks();
  }
  const urls = paths.map((p) => links.get(p)?.url ?? null);
  const until = Math.min(now + (LINK_LIFE - 60 * 60) * 1000, ...paths.map((p) => links.get(p)?.until ?? Infinity));
  return { urls, until };
}

function forgetTimelapseLinks(userId: string, sessionId: string) {
  for (const path of links.keys()) if (path.startsWith(`${userId}/${sessionId}/`)) links.delete(path);
  saveLinks();
  void forgetVideos(`${userId}/${sessionId}/`).catch(() => {});
}

// A friend's post that tagged you says "with you"
function withYou(session: StudySession, me: string): StudySession {
  return { ...session, mates: session.mates.map((m) => (m.id === me ? { ...m, name: 'You', isYou: true } : m)) };
}

type ReactionRow = { user_id: string; emoji: string; created_at: string; profile: ProfileRow | null };

function toReactions(rows: ReactionRow[], me: string): PostReaction[] {
  return [...rows]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((r) => ({
      userId: r.user_id,
      name: r.user_id === me ? 'You' : r.profile?.full_name || 'A friend',
      username: r.profile?.username,
      avatar: avatarOf(r.profile),
      emoji: r.emoji,
      isYou: r.user_id === me,
    }));
}

/** Adds your reaction with this emoji to a post (Slack-style: you can add several different ones).
 *  Double tap sends ❤️. (20261204000047_slack_style_reactions.sql) */
export async function reactToPost(sessionId: string, emoji: string): Promise<void> {
  const { error } = await supabase.from('post_reactions').insert({ session_id: sessionId, emoji });
  if (error && error.code !== '23505') { // 23505: you'd already reacted with it
    throw new Error(error.message.includes('a lot of reactions') ? 'That’s the most reactions you can add' : "Couldn’t react. Try again.");
  }
}

/** Takes back your reaction with this emoji. */
export async function removeReaction(sessionId: string, emoji: string): Promise<void> {
  const { error } = await supabase.from('post_reactions').delete().eq('session_id', sessionId).eq('user_id', await myId()).eq('emoji', emoji);
  if (error) throw new Error("Couldn’t remove your reaction. Try again.");
}

type CommentRow = {
  id: string; user_id: string; body: string; created_at: string; parent_id: string | null; reply_to_id: string | null;
  profile: ProfileRow | null; likes: { user_id: string }[] | null;
};

/** A post's comments: top-level oldest first, each followed by its replies (oldest first).
 *  postOwnerId: who posted it (they can delete any comment on it, and their likes show as "♥ by"). */
export async function getPostComments(sessionId: string, postOwnerId: string): Promise<PostComment[]> {
  const me = await myId();
  const { data, error } = await supabase
    .from('post_comments')
    .select('id, user_id, body, created_at, parent_id, reply_to_id, profile:profiles(id, full_name, avatar_url, username), likes:comment_likes(user_id)')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: true });
  if (error) throw new Error("Couldn’t load comments. Try again.");
  const rows = data as unknown as CommentRow[];
  const byId = new Map(rows.map((c) => [c.id, c]));
  const firstName = (c: CommentRow) => (c.user_id === me ? 'You' : (c.profile?.full_name || 'A friend').split(' ')[0]);
  const toComment = (c: CommentRow): PostComment => {
    // a reply to the thread's own comment is plain from where it sits; only a reply to another reply names who it answers
    const answered = c.reply_to_id && c.reply_to_id !== c.parent_id ? byId.get(c.reply_to_id) : undefined;
    const likes = c.likes ?? [];
    return {
      id: c.id,
      author: { id: c.user_id, username: c.profile?.username, name: firstName(c), avatar: avatarOf(c.profile) },
      body: c.body,
      ago: timeAgo(c.created_at).replace(' ago', ''),
      isYou: c.user_id === me,
      canDelete: c.user_id === me || postOwnerId === me,
      parentId: c.parent_id,
      replyTo: answered ? { name: firstName(answered), body: answered.body } : null,
      likes: likes.length,
      likedByMe: likes.some((l) => l.user_id === me),
      likedByCreator: likes.some((l) => l.user_id === postOwnerId),
    };
  };
  const top = rows.filter((c) => !c.parent_id || !byId.has(c.parent_id));
  return top.flatMap((c) => [toComment(c), ...rows.filter((r) => r.parent_id === c.id).map(toComment)]);
}

/** Adds a comment, or a reply (replyTo: the comment it answers; it joins that comment's thread). */
export async function addPostComment(sessionId: string, body: string, replyTo?: string): Promise<void> {
  const clean = body.trim();
  if (!clean) return;
  if (clean.length > 280) throw new Error('Comments are at most 280 characters');
  const { error } = await supabase.from('post_comments').insert({ session_id: sessionId, body: clean, reply_to_id: replyTo ?? null });
  if (error) throw new Error(error.message === 'That comment is gone' ? 'That comment was deleted' : "Couldn’t post your comment. Try again.");
}

/** Hearts a comment (or takes the heart back). */
export async function likeComment(commentId: string, like: boolean): Promise<void> {
  const { error } = like
    ? await supabase.from('comment_likes').insert({ comment_id: commentId })
    : await supabase.from('comment_likes').delete().eq('comment_id', commentId).eq('user_id', await myId());
  if (error && error.code !== '23505') throw new Error("Couldn’t like that comment. Try again."); // 23505: already liked
}

export async function deletePostComment(commentId: string): Promise<void> {
  const { data, error } = await supabase.from('post_comments').delete().eq('id', commentId).select('id');
  if (error) throw new Error("Couldn’t delete the comment. Try again.");
  if (data.length === 0) throw new Error('You can only delete your own comments');
}

// ---------- Notifications ----------
// Comments, replies, likes on your comments, reactions to your timelapses and friend requests
// (20261204000046_likes_replies_reactions.sql, 20261204000050_notifications_page.sql).

type NotificationRow = {
  id: string; kind: NotificationKind; session_id: string | null; comment_id: string | null; body: string | null; emoji: string | null;
  created_at: string; unread: boolean; actor_id: string; actor_name: string | null; actor_avatar_url: string | null;
  post_owner_id: string | null; post_owner_name: string | null; minutes: number | null; claim: TagClaim | null;
};

/** Your newest notifications, newest first (the Notifications page and the count on its bell). */
export const getNotifications = () => shared('notifications', loadNotifications);
async function loadNotifications(): Promise<Notification[]> {
  const me = await myId();
  const { data, error } = await supabase.rpc('my_notifications', { max_rows: 40 });
  if (error) throw new Error("Couldn’t load notifications. Try again.");
  const rows = data as NotificationRow[];
  const usernames = await usernamesById(rows.map((r) => r.actor_id));
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    sessionId: r.session_id,
    commentId: r.comment_id,
    author: {
      id: r.actor_id,
      username: usernames.get(r.actor_id),
      name: r.actor_name || 'A friend',
      avatar: avatarOf({ id: r.actor_id, full_name: r.actor_name ?? '', avatar_url: r.actor_avatar_url }),
    },
    body: r.body,
    emoji: r.emoji,
    ago: timeAgo(r.created_at),
    unread: r.unread,
    post: r.post_owner_id ? { ownerId: r.post_owner_id, ownerName: r.post_owner_name || 'a friend', isYours: r.post_owner_id === me } : null,
    tagId: r.kind === 'tagged' ? r.id.slice(2) : null, // 'm:' + the tag's id
    minutes: r.minutes,
    claim: r.claim,
    // 'g:' + the group's id (an invite), 'q:' + the group's id + ':' + theirs (a request)
    groupId: r.kind === 'group_invite' || r.kind === 'group_request' ? r.id.split(':')[1] : null,
  }));
}

/** You opened Notifications: everything in it is read. */
export async function markNotificationsRead(): Promise<void> {
  const { error } = await supabase.rpc('mark_notifications_read');
  if (error) throw new Error("Couldn’t mark them read. Try again.");
}


// ---------- Profile ----------

export const getMyProfile = () => shared('my-profile', loadMyProfile);
async function loadMyProfile(): Promise<Profile> {
  const { data: auth } = await supabase.auth.getSession();
  const user = auth.session?.user;
  if (!user) throw new Error('You need to log in again');
  const { data, error } = await supabase
    .from('profiles')
    .select('full_name, avatar_url, username, created_at, focus_minutes, break_minutes, default_spot_id, share_studying, onboarded_at')
    .eq('id', user.id)
    .single();
  if (error) throw new Error("Couldn’t load your profile");
  return {
    id: user.id,
    email: user.email ?? '',
    name: data.full_name,
    avatarUrl: data.avatar_url,
    username: data.username,
    memberSince: data.created_at,
    focusMinutes: data.focus_minutes,
    breakMinutes: data.break_minutes,
    defaultSpotId: data.default_spot_id,
    shareStudying: data.share_studying,
    onboarded: data.onboarded_at !== null,
  };
}

/** Marks onboarding as done (true), or not done yet so it shows again (false: the team's replay). */
export async function setOnboarded(done: boolean): Promise<void> {
  const { error } = await supabase.from('profiles').update({ onboarded_at: done ? new Date().toISOString() : null }).eq('id', await myId());
  if (error) throw new Error("Couldn’t save that. Try again.");
}

/** Saves any of the settings kept on your profile. */
export async function updateMySettings(changes: Partial<ProfileSettings>): Promise<void> {
  const update: Record<string, unknown> = {};
  if (changes.focusMinutes !== undefined) update.focus_minutes = changes.focusMinutes;
  if (changes.breakMinutes !== undefined) update.break_minutes = changes.breakMinutes;
  if (changes.defaultSpotId !== undefined) update.default_spot_id = changes.defaultSpotId;
  if (changes.shareStudying !== undefined) update.share_studying = changes.shareStudying;
  const { error } = await supabase.from('profiles').update(update).eq('id', await myId());
  if (error) throw new Error("Couldn’t save that setting. Try again.");
}

/** Total hours studied, current day streak, and number of friends (top of Profile). */
export const getProfileStats = () => shared('profile-stats', loadProfileStats);
async function loadProfileStats(): Promise<ProfileStats> {
  const me = await myId();
  const [allTime, home, friends] = await Promise.all([
    supabase.rpc('get_all_time_summary'),
    supabase.rpc('get_home_stats'),
    friendIds(me),
  ]);
  if (allTime.error || home.error) throw new Error("Couldn’t load your stats. Try again.");
  return {
    totalHours: Number(allTime.data.total_hours),
    streakDays: home.data.streak_days,
    friends: friends.length,
  };
}

/** Deletes your account for good: pictures, sessions, friends and profile. Logs you out. */
export async function deleteMyAccount(): Promise<void> {
  const userId = await myId();
  // The database can't delete files, so the app does it first, and stops if any are left: the
  // account goes only once your profile photos and timelapses are gone (App Store 5.1.1(v)).
  try {
    await emptyMyStorage(userId);
  } catch {
    throw new Error("Couldn’t delete your photos and timelapses, so your account is still here. Try again.");
  }
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw new Error("Couldn’t delete your account. Try again.");
  await supabase.auth.signOut({ scope: 'local' }); // the login no longer exists
}

/** Is this username free? Works before logging in (the sign-up form uses it). */
export async function usernameAvailable(username: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('username_available', { name: cleanUsername(username) });
  if (error) throw new Error("Couldn’t check that username. Try again.");
  return data as boolean;
}

/** Pick or change your username. Returns it as saved (lowercase). */
export async function updateMyUsername(username: string): Promise<string> {
  const problem = validateUsername(username);
  if (problem) throw new Error(problem);
  const clean = cleanUsername(username);
  const { error } = await supabase.from('profiles').update({ username: clean }).eq('id', await myId());
  if (error) {
    if (error.code === '23505') throw new Error(`@${clean} is taken. Try another.`); // someone else has it
    throw new Error("Couldn’t save your username. Try again.");
  }
  return clean;
}

// Change your name: on your profile (what friends see) and your login (the Home greeting)
export async function updateMyName(name: string): Promise<string> {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) throw new Error('Enter your name');
  if (clean.length > 60) throw new Error('That name is too long');
  const { error } = await supabase.from('profiles').update({ full_name: clean }).eq('id', await myId());
  if (error) throw new Error("Couldn’t save your name. Try again.");
  await supabase.auth.updateUser({ data: { full_name: clean } });
  return clean;
}

// Uploads the cropped 400px JPEG, saves it on your profile, and deletes older pictures.
export async function updateAvatar(photo: Blob): Promise<string> {
  const userId = await myId();
  const bytes = await photo.arrayBuffer();

  // 2. upload under a new name each time, so phones don't keep showing the old cached picture
  const path = `${userId}/${Date.now()}.jpg`;
  const upload = await media.from('avatars').upload(path, bytes, { contentType: 'image/jpeg', cacheControl: FOREVER });
  if (upload.error) throw new Error("Couldn’t upload your picture. Try again.");
  const url = media.from('avatars').getPublicUrl(path).data.publicUrl;

  // 3. point your profile at it
  const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', userId);
  if (error) throw new Error("Couldn’t save your picture. Try again.");

  // 4. clean up older pictures in the background: no need to wait (if it fails, nothing breaks)
  deleteAvatarFiles(userId, path).catch(() => {});
  return url;
}

export async function removeAvatar(): Promise<void> {
  const userId = await myId();
  const { error } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', userId);
  if (error) throw new Error("Couldn’t remove your picture. Try again.");
  await deleteAvatarFiles(userId).catch(() => {});
}

// Deletes every file in your avatars folder except `keep`
async function deleteAvatarFiles(userId: string, keep?: string) {
  const { data } = await media.from('avatars').list(userId);
  const old = (data ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== keep);
  if (old.length) await media.from('avatars').remove(old);
}

// ---------- Messages ----------
// One-to-one chats between friends (20261203000033_messages.sql). The app sends text and GIFs;
// 'plan' messages are old invites from when the app had study plans.

type MessageRow = {
  id: string;
  sender_id: string;
  kind: Message['kind'];
  body: string | null;
  gif: Gif | null;
  plan_id: string | null;
  session_id: string | null;
  created_at: string;
  unsent_at: string | null;
  shared?: boolean; // a 'post' card sent with Send to friends (not a tag). DMs only
};
const MESSAGE_COLUMNS = 'id, sender_id, kind, body, gif, plan_id, session_id, created_at, unsent_at, shared';
export const MESSAGE_PAGE = 60;

function toMessage(row: MessageRow, me: string): Message {
  return {
    id: row.id,
    fromMe: row.sender_id === me,
    kind: row.kind,
    body: row.body === null ? null : censor(row.body),
    gif: row.gif,
    planId: row.plan_id,
    sessionId: row.session_id ?? null,
    shared: row.shared ?? false,
    at: row.created_at,
    unsent: row.unsent_at !== null,
  };
}

function shortAgo(iso: string) {
  return timeAgo(iso).replace(' ago', '');
}

/** Everyone you've messaged with, newest chat first. */
export const getConversations = () => shared('conversations', loadConversations);
async function loadConversations(): Promise<Conversation[]> {
  // one request: the chats with each friend's name and photo (20261203000042_conversations_with_names.sql)
  const { data, error } = await supabase.rpc('my_conversations');
  if (error) throw new Error("Couldn’t load your messages. Try again.");
  const rows = data as {
    friend_id: string; last_kind: Message['kind']; last_body: string | null; last_from_me: boolean; last_at: string; unread: number; last_unsent: boolean; last_shared?: boolean;
    friend_name: string | null; friend_username: string | null; friend_avatar_url: string | null;
  }[];
  return rows.map((r) => {
    const p: ProfileRow | null = r.friend_name == null ? null : { id: r.friend_id, full_name: r.friend_name, avatar_url: r.friend_avatar_url, username: r.friend_username };
    const first = p?.full_name.trim().split(/\s+/)[0] || (r.last_from_me ? 'them' : 'They');
    const what =
      r.last_unsent ? (r.last_from_me ? 'You unsent a message' : `${first} unsent a message`)
      : r.last_kind === 'gif' ? (r.last_from_me ? 'Sent a GIF' : `${first} sent a GIF`)
      : r.last_kind === 'plan' ? (r.last_from_me ? `You invited ${first} to a plan` : `${first} invited you to a plan`)
      : r.last_kind === 'post' && r.last_shared === false
        ? (r.last_from_me ? `You tagged ${first} in a timelapse` : `${first} tagged you in a timelapse`)
      : r.last_kind === 'post' ? (r.last_from_me ? `You sent ${first} a timelapse` : `${first} sent a timelapse`)
      : `${r.last_from_me ? 'You: ' : ''}${censor(r.last_body ?? '')}`;
    return {
      friend: { id: r.friend_id, name: p?.full_name ?? 'Someone', username: p?.username ?? null, avatar: avatarOf(p) },
      preview: what,
      lastAt: r.last_at,
      ago: shortAgo(r.last_at),
      unread: r.unread,
    };
  });
}

/** How many chats (one-to-one and group chats) have messages you haven't read (the badge on Messages). */
export const getUnreadChats = () => shared('unread', loadUnreadChats);
async function loadUnreadChats(): Promise<number> {
  const [chats, groups] = await Promise.all([supabase.rpc('my_conversations'), supabase.rpc('unread_group_chats')]);
  const dms = chats.error ? 0 : (chats.data as { unread: number }[]).filter((r) => r.unread > 0).length;
  const gcs = groups.error ? 0 : Number(groups.data ?? 0);
  return dms + gcs;
}

/** Your chat with one friend, oldest first: the newest MESSAGE_PAGE, or the ones before `before`. */
export async function getMessages(friendId: string, before?: string): Promise<Message[]> {
  const me = await myId();
  let query = supabase
    .from('messages')
    .select(MESSAGE_COLUMNS)
    .or(`and(sender_id.eq.${me},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${me})`)
    .order('created_at', { ascending: false })
    .limit(MESSAGE_PAGE);
  if (before) query = query.lt('created_at', before);
  const { data, error } = await query;
  if (error) throw new Error("Couldn’t load this chat. Try again.");
  return (data as MessageRow[]).map((r) => toMessage(r, me)).reverse();
}

/** Sends a text (swear words starred out first). */
export async function sendMessage(friendId: string, text: string): Promise<Message> {
  const body = censor(text.trim());
  if (!body) throw new Error('Type a message first');
  if (body.length > 1000) throw new Error('Messages are at most 1000 characters');
  return insertMessage({ recipient_id: friendId, kind: 'text', body });
}

export async function sendGif(friendId: string, gif: Gif): Promise<Message> {
  return insertMessage({ recipient_id: friendId, kind: 'gif', gif });
}

async function insertMessage(row: { recipient_id: string; kind: 'text' | 'gif'; body?: string; gif?: Gif }): Promise<Message> {
  const me = await myId();
  const { data, error } = await supabase.from('messages').insert(row).select(MESSAGE_COLUMNS).single();
  if (error) {
    throw new Error(/row-level security/i.test(error.message)
      ? 'You can only message friends'
      : "Couldn’t send that. Check your connection and try again.");
  }
  return toMessage(data as MessageRow, me);
}

/** Takes back one of your texts or GIFs: it's erased, and both of you see "unsent a message". */
export async function unsendMessage(id: string): Promise<void> {
  const { error } = await supabase.rpc('unsend_message', { message_id: id });
  if (error) throw new Error("Couldn’t unsend that. Try again.");
}

/** Removes a message from your side of the chat only. */
export async function deleteMessage(id: string): Promise<void> {
  const { error } = await supabase.rpc('delete_message', { message_id: id });
  if (error) throw new Error("Couldn’t delete that. Try again.");
}

/** You've seen everything in this chat up to now (clears its unread count). */
export async function markChatRead(friendId: string): Promise<void> {
  await supabase.from('message_reads').upsert({ user_id: await myId(), friend_id: friendId, read_at: new Date().toISOString() });
}

/** When this friend last read your chat with them (null = never opened it), for "Seen". */
export async function getSeenAt(friendId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('message_reads')
    .select('read_at')
    .eq('user_id', friendId)
    .eq('friend_id', await myId())
    .maybeSingle();
  if (error) return null; // "Seen" is a nicety: never fail the chat over it
  return (data as { read_at: string } | null)?.read_at ?? null;
}

export type TeamRole = 'developer' | 'designer' | 'developer & designer';

/** The Dormant team's accounts and what each does (for the badge, 20261203000036 and …37). */
export async function getTeam(): Promise<Map<string, TeamRole>> {
  type Row = { id: string; team_role?: TeamRole | null };
  const withRoles = await supabase.from('profiles').select('id, team_role').eq('is_developer', true);
  // roles not added yet (…37 not run): everyone on the team is a developer
  const result = withRoles.error ? await supabase.from('profiles').select('id').eq('is_developer', true) : withRoles;
  if (result.error) throw result.error;
  return new Map((result.data as Row[]).map((p) => [p.id, p.team_role ?? 'developer']));
}

// ---------- Groups ----------
// A named circle of people: its page (who's studying, a leaderboard, everyone's sessions)
// and its group chat. You're invited and join; anyone in it invites their own friends.
// Rules and functions: 20261205000068_groups.sql.

type GroupMemberJson = {
  id: string; full_name: string | null; username: string | null; avatar_url: string | null;
  status: GroupMember['status']; invited_by: string | null; asked_at: string | null; friend: GroupMember['friend'];
};
type GroupJson = {
  id: string; name: string; owner_id: string | null; status: Group['myStatus'];
  photo_url: string | null; join_mode: GroupJoinMode; owner_only_invites: boolean; can_invite: boolean; mute_activity: boolean;
  invited_at: string; invited_by: string | null; invited_by_name: string | null;
  members: GroupMemberJson[] | null;
  last: { kind: Message['kind']; body: string | null; sender_id: string; sender_name: string | null; at: string; unsent: boolean } | null;
  unread: number;
};

function groupError(error: { message: string }, fallback: string) {
  // the database's own messages are written for people ("Give your group a name"); others aren't
  const known = /give your group|at most|only invite|join the group|invite is gone|only the group|leave the group instead|not in that group|logged out|invite link|group is full|request is gone|have to be in the group|photo isn|only share your own/i;
  return new Error(known.test(error.message) ? error.message : fallback);
}

// "Ryan: see you there", "You sent a GIF", "Sophie made a plan", "Ryan joined"
function groupPreview(last: GroupJson['last'], me: string): string | null {
  if (!last) return null;
  const who = last.sender_id === me ? 'You' : (last.sender_name || 'Someone').split(' ')[0];
  if (last.unsent) return `${who} unsent a message`;
  switch (last.kind) {
    case 'event':
    case 'activity': return `${who} ${last.body ?? ''}`;
    case 'recap': return last.body ?? 'Last week’s recap';
    case 'gif': return `${who} sent a GIF`;
    case 'plan': return `${who} made a plan`;
    case 'post': return `${who} shared a timelapse`;
    default: return `${who}: ${censor(last.body ?? '')}`;
  }
}

function toGroup(g: GroupJson, me: string): Group {
  const members: GroupMember[] = (g.members ?? []).map((m) => ({
    id: m.id,
    name: m.id === me ? 'You' : m.full_name || 'Someone',
    username: m.username,
    avatar: avatarOf({ id: m.id, full_name: m.full_name ?? '', avatar_url: m.avatar_url }),
    status: m.status,
    isYou: m.id === me,
    isOwner: m.id === g.owner_id,
    invitedByYou: m.status === 'invited' && m.invited_by === me,
    friend: m.id === me ? null : m.friend ?? 'none',
    askedAgo: m.asked_at ? timeAgo(m.asked_at) : null,
  }));
  return {
    id: g.id,
    name: censor(g.name),
    photo: g.photo_url,
    myStatus: g.status,
    isOwner: g.owner_id === me,
    canInvite: !!g.can_invite,
    joinMode: g.join_mode ?? 'approve',
    ownerOnlyInvites: !!g.owner_only_invites,
    muteActivity: !!g.mute_activity,
    invitedBy: g.invited_by && g.invited_by !== me ? { id: g.invited_by, name: g.invited_by_name || 'A friend' } : null,
    invitedAt: g.invited_at,
    members,
    memberCount: members.filter((m) => m.status === 'member').length,
    preview: groupPreview(g.last, me),
    lastAt: g.last?.at ?? null,
    ago: g.last ? shortAgo(g.last.at) : null,
    unread: g.status === 'member' ? Number(g.unread ?? 0) : 0,
  };
}

/** Your groups and group invites, the most recent chat first. */
export const getMyGroups = () => shared('my-groups', loadMyGroups);
async function loadMyGroups(): Promise<Group[]> {
  const me = await myId();
  const { data, error } = await supabase.rpc('my_groups');
  if (error) throw new Error("Couldn’t load your groups. Try again.");
  return ((data ?? []) as GroupJson[]).map((g) => toGroup(g, me));
}

/** One of your groups (or one you're invited to). */
export const NOT_IN_GROUP = 'You’re not in this group';
export const getGroup = (id: string) => shared(`group:${id}`, () => loadGroup(id));
async function loadGroup(id: string): Promise<Group> {
  const me = await myId();
  const { data, error } = await supabase.rpc('my_groups_where', { only_group: id });
  if (error) throw new Error("Couldn’t load this group. Try again.");
  const group = ((data ?? []) as GroupJson[])[0];
  if (!group) throw new Error(NOT_IN_GROUP);
  return toGroup(group, me);
}

/** Makes a group with you in it and invites friends. Returns its id. */
export async function createGroup(name: string, memberIds: string[]): Promise<string> {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) throw new Error('Give your group a name');
  if (clean.length > 40) throw new Error('Group names are at most 40 characters');
  const { data, error } = await supabase.rpc('create_group', { name: clean, member_ids: memberIds });
  if (error) throw groupError(error, "Couldn’t make your group. Check your connection and try again.");
  return data as string;
}

/** Invites more of your friends (anyone in the group can). Returns how many were invited. */
export async function inviteToGroup(groupId: string, userIds: string[]): Promise<number> {
  if (userIds.length === 0) return 0;
  const { data, error } = await supabase.rpc('invite_to_group', { group_id: groupId, user_ids: userIds });
  if (error) throw groupError(error, "Couldn’t send your invites. Try again.");
  return Number(data ?? 0);
}

/** Join a group you were invited to, or decline. */
export async function respondToGroup(groupId: string, join: boolean): Promise<void> {
  const { error } = await supabase.rpc('respond_to_group', { group_id: groupId, join_group: join });
  if (error) throw groupError(error, join ? "Couldn’t join. Try again." : "Couldn’t decline. Try again.");
}

export async function leaveGroup(groupId: string): Promise<void> {
  const { error } = await supabase.rpc('leave_group', { group_id: groupId });
  if (error) throw groupError(error, "Couldn’t leave the group. Try again.");
}

/** The owner removes someone; whoever invited someone can take the invite back. */
export async function removeFromGroup(groupId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_from_group', { group_id: groupId, user_id: userId });
  if (error) throw groupError(error, "Couldn’t remove them. Try again.");
}

/** Anyone in the group renames it. Returns the name as saved. */
export async function renameGroup(groupId: string, name: string): Promise<string> {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) throw new Error('Give your group a name');
  if (clean.length > 40) throw new Error('Group names are at most 40 characters');
  const { data, error } = await supabase.rpc('rename_group', { group_id: groupId, name: clean });
  if (error) throw groupError(error, "Couldn’t rename the group. Try again.");
  return censor(data as string);
}

/** Who in the group is studying right now (people who share where they study), longest first. */
export async function getGroupStudying(group: Group): Promise<GroupStudying[]> {
  const { data, error } = await supabase.rpc('group_studying', { group_id: group.id });
  if (error) throw new Error("Couldn’t see who’s studying. Try again.");
  type Row = { user_id: string; spot_id: string; spot_name: string | null; minutes: number };
  return (data as Row[])
    .map((r) => {
      const m = group.members.find((x) => x.id === r.user_id);
      return {
        id: r.user_id,
        name: m?.name ?? 'Someone',
        username: m?.username,
        avatar: m?.avatar ?? DEFAULT_AVATAR,
        spot: r.spot_name ?? 'Somewhere',
        spotId: r.spot_id,
        minutes: r.minutes,
        isYou: !!m?.isYou,
      };
    })
    .sort((a, b) => b.minutes - a.minutes);
}

/** Everyone in the group with their hours this week, this month or all time, most first. */
export async function getGroupLeaderboard(groupId: string, range: HoursRange): Promise<LeaderboardEntry[]> {
  const { data, error } = await supabase.rpc('group_leaderboard', { group_id: groupId, period: range });
  if (error) throw groupError(error, "Couldn’t load the leaderboard. Try again.");
  type Row = { user_id: string; full_name: string | null; avatar_url: string | null; is_you: boolean; hours: number };
  const rows = data as Row[];
  const usernames = await usernamesById(rows.map((r) => r.user_id));
  return rows
    .map((p) => ({
      id: p.user_id,
      username: usernames.get(p.user_id),
      name: p.is_you ? 'You' : (p.full_name || 'Someone').split(' ')[0],
      avatar: avatarOf({ id: p.user_id, full_name: p.full_name ?? '', avatar_url: p.avatar_url }),
      hours: Math.round(Number(p.hours) * 60) / 60, // whole minutes, so equal times tie for the crown
      isYou: p.is_you,
    }))
    .sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name));
}

const GROUP_HISTORY_PAGE = 20;

/** Everyone's finished sessions, newest first, a page at a time (pass the last page's `next`). */
export async function getGroupHistory(groupId: string, before?: string): Promise<{ sessions: GroupSession[]; next: string | null }> {
  const me = await myId();
  const { data, error } = await supabase.rpc('group_history', { group_id: groupId, before_at: before ?? null, max_rows: GROUP_HISTORY_PAGE });
  if (error) throw groupError(error, "Couldn’t load the group’s sessions. Try again.");
  type Row = {
    session_id: string; user_id: string; full_name: string | null; avatar_url: string | null; spot_name: string | null;
    started_at: string; ended_at: string; paused_seconds: number; topics: Topic[] | null; timelapse: boolean; can_watch: boolean;
  };
  const rows = data as Row[];
  const usernames = await usernamesById(rows.map((r) => r.user_id));
  const sessions = rows.map((r) => ({
    sessionId: r.session_id,
    person: {
      id: r.user_id,
      username: usernames.get(r.user_id),
      name: r.user_id === me ? 'You' : r.full_name || 'Someone',
      avatar: avatarOf({ id: r.user_id, full_name: r.full_name ?? '', avatar_url: r.avatar_url }),
      isYou: r.user_id === me,
    },
    spot: r.spot_name ?? 'Somewhere',
    duration: sessionDuration({ startedAt: r.started_at, endedAt: r.ended_at, pausedSeconds: r.paused_seconds }),
    topics: r.topics ?? [],
    endedAt: r.ended_at,
    ago: timeAgo(r.ended_at),
    timelapse: r.timelapse,
    canWatch: r.can_watch,
  }));
  return { sessions, next: rows.length === GROUP_HISTORY_PAGE ? rows[rows.length - 1].ended_at : null };
}

type GroupMessageRow = Omit<MessageRow, 'sender_id'> & {
  sender_id: string | null;
  sender: ProfileRow | null;
  reply: { id: string; kind: Message['kind']; body: string | null; unsent_at: string | null; sender_id: string | null; sender: { full_name: string | null } | null } | null;
  reactions: { user_id: string; emoji: string; created_at: string; profile: { full_name: string | null } | null }[] | null;
};
// sender: hinted, because the reactions table also links messages to people
const GROUP_MESSAGE_COLUMNS =
  'id, sender_id, kind, body, gif, plan_id, session_id, created_at, unsent_at, ' +
  'sender:profiles!group_messages_sender_id_fkey(id, full_name, avatar_url, username), ' +
  // reply_to_id itself names the link, so it's always the message this one answers ("group_messages!reply_to_id"
  // can be read the other way round, as the replies to this one: an empty list showed "Someone: Unsent message")
  'reply:reply_to_id(id, kind, body, unsent_at, sender_id, sender:profiles!group_messages_sender_id_fkey(full_name)), ' +
  'reactions:group_message_reactions(user_id, emoji, created_at, profile:profiles(full_name))';

// "see you there", "GIF", "Plan", "Timelapse": a message in one line, for replies
function oneLine(m: { kind: Message['kind']; body: string | null; unsent: boolean }): string {
  if (m.unsent) return 'Unsent message';
  switch (m.kind) {
    case 'gif': return 'GIF';
    case 'plan': return 'Plan invite';
    case 'post': return 'Timelapse';
    default: return censor(m.body ?? '');
  }
}

function toGroupMessage(row: GroupMessageRow, me: string): GroupMessage {
  const reply = row.reply;
  return {
    ...toMessage({ ...row, sender_id: row.sender_id ?? '' }, me),
    sender: row.sender_id
      ? { id: row.sender_id, username: row.sender?.username, name: row.sender_id === me ? 'You' : row.sender?.full_name || 'Someone', avatar: avatarOf(row.sender) }
      : null,
    replyTo: reply
      ? {
          id: reply.id,
          senderName: reply.sender_id === me ? 'You' : (reply.sender?.full_name || 'Someone').split(' ')[0],
          preview: oneLine({ kind: reply.kind, body: reply.body, unsent: reply.unsent_at !== null }),
        }
      : null,
    reactions: [...(row.reactions ?? [])]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((r) => ({
        userId: r.user_id,
        name: r.user_id === me ? 'You' : (r.profile?.full_name || 'Someone').split(' ')[0],
        emoji: r.emoji,
        isYou: r.user_id === me,
      })),
  };
}

/** A group chat, oldest first: the newest MESSAGE_PAGE, or the ones before `before`. */
export async function getGroupMessages(groupId: string, before?: string): Promise<GroupMessage[]> {
  const me = await myId();
  let query = supabase
    .from('group_messages')
    .select(GROUP_MESSAGE_COLUMNS)
    .eq('group_id', groupId)
    .order('created_at', { ascending: false })
    .limit(MESSAGE_PAGE);
  if (before) query = query.lt('created_at', before);
  const { data, error } = await query;
  if (error) throw new Error("Couldn’t load this chat. Try again.");
  return (data as unknown as GroupMessageRow[]).map((r) => toGroupMessage(r, me)).reverse();
}

/** replyTo: the message it answers (one in the same chat). */
export async function sendGroupMessage(groupId: string, text: string, replyTo?: string): Promise<GroupMessage> {
  const body = censor(text.trim());
  if (!body) throw new Error('Type a message first');
  if (body.length > 1000) throw new Error('Messages are at most 1000 characters');
  return insertGroupMessage({ group_id: groupId, kind: 'text', body, ...(replyTo ? { reply_to_id: replyTo } : {}) });
}

export async function sendGroupGif(groupId: string, gif: Gif, replyTo?: string): Promise<GroupMessage> {
  return insertGroupMessage({ group_id: groupId, kind: 'gif', gif, ...(replyTo ? { reply_to_id: replyTo } : {}) });
}

async function insertGroupMessage(row: { group_id: string; kind: 'text' | 'gif'; body?: string; gif?: Gif; reply_to_id?: string }): Promise<GroupMessage> {
  const me = await myId();
  const { data, error } = await supabase.from('group_messages').insert(row).select(GROUP_MESSAGE_COLUMNS).single();
  if (error) {
    throw new Error(/row-level security/i.test(error.message)
      ? 'You’re not in this group anymore'
      : "Couldn’t send that. Check your connection and try again.");
  }
  return toGroupMessage(data as unknown as GroupMessageRow, me);
}

/** Takes back one of your texts or GIFs in a group chat: everyone sees "unsent a message". */
export async function unsendGroupMessage(id: string): Promise<void> {
  const { error } = await supabase.rpc('unsend_group_message', { message_id: id });
  if (error) throw new Error("Couldn’t unsend that. Try again.");
}

/** You've seen everything in this group chat up to now. */
export async function markGroupRead(groupId: string): Promise<void> {
  await supabase.from('group_reads').upsert({ group_id: groupId, user_id: await myId(), read_at: new Date().toISOString() });
}

/** When everyone in the group last read its chat, for "Seen by Ryan, Carol". */
export async function getGroupReads(groupId: string): Promise<{ userId: string; readAt: string }[]> {
  const { data, error } = await supabase.from('group_reads').select('user_id, read_at').eq('group_id', groupId);
  if (error) throw new Error("Couldn’t see who’s read the chat.");
  return (data as { user_id: string; read_at: string }[]).map((r) => ({ userId: r.user_id, readAt: r.read_at }));
}

/** Your reaction on a group chat message: one per message, so this replaces the one you had. */
export async function reactToGroupMessage(groupId: string, messageId: string, emoji: string): Promise<void> {
  const { error } = await supabase
    .from('group_message_reactions')
    .upsert({ group_id: groupId, message_id: messageId, user_id: await myId(), emoji, created_at: new Date().toISOString() });
  if (error) throw new Error("Couldn’t react. Try again.");
}

export async function removeGroupReaction(messageId: string): Promise<void> {
  const { error } = await supabase.from('group_message_reactions').delete().eq('message_id', messageId).eq('user_id', await myId());
  if (error) throw new Error("Couldn’t remove your reaction. Try again.");
}

/** Shares your posted timelapse into group chats. Returns how many it went to (0: already there). */
export async function shareToGroups(sessionId: string, groupIds: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('share_post_to_groups', { session_id: sessionId, group_ids: groupIds });
  if (error) throw groupError(error, "Couldn’t share it. Try again.");
  return Number(data ?? 0);
}

// ---------- invite links, requests, owner controls, photo, streak ----------

/** The group's invite link code (for people who can invite). */
export async function getGroupLink(groupId: string): Promise<string> {
  const { data, error } = await supabase.rpc('group_link', { group_id: groupId });
  if (error) throw groupError(error, "Couldn’t get the invite link. Try again.");
  return data as string;
}

/** The owner makes a new link; the old one stops working. */
export async function resetGroupLink(groupId: string): Promise<string> {
  const { data, error } = await supabase.rpc('reset_group_link', { group_id: groupId });
  if (error) throw groupError(error, "Couldn’t reset the link. Try again.");
  return data as string;
}

/** What an invite link shows before you join. null: the link doesn't work. */
export async function getGroupByCode(code: string): Promise<GroupPreview | null> {
  const { data, error } = await supabase.rpc('group_by_code', { code });
  if (error) throw new Error("Couldn’t open this invite. Try again.");
  if (!data) return null;
  type Row = {
    id: string; name: string; photo_url: string | null; join_mode: GroupJoinMode; member_count: number;
    members: { id: string; full_name: string | null; avatar_url: string | null }[];
    friend_names: string[]; my_status: GroupPreview['myStatus'];
  };
  const g = data as Row;
  return {
    id: g.id,
    name: censor(g.name),
    photo: g.photo_url,
    joinMode: g.join_mode,
    memberCount: Number(g.member_count),
    members: g.members.map((m) => ({ id: m.id, name: m.full_name || 'Someone', avatar: avatarOf({ id: m.id, full_name: m.full_name ?? '', avatar_url: m.avatar_url }) })),
    friendNames: g.friend_names,
    myStatus: g.my_status,
  };
}

/** Join with an invite link: you're in ('member'), or you asked and wait for a yes ('requested'). */
export async function joinGroupByCode(code: string): Promise<{ groupId: string; status: 'member' | 'requested' }> {
  const { data, error } = await supabase.rpc('join_group_by_code', { code });
  if (error) throw groupError(error, "Couldn’t join. Try again.");
  const r = data as { group_id: string; status: 'member' | 'requested' };
  return { groupId: r.group_id, status: r.status };
}

/** Let someone who asked to join in, or say no. */
export async function answerJoinRequest(groupId: string, userId: string, accept: boolean): Promise<void> {
  const { error } = await supabase.rpc('answer_join_request', { group_id: groupId, user_id: userId, accept });
  if (error) throw groupError(error, "Couldn’t answer. Try again.");
}

/** The owner's settings (leave one out to keep it). */
export async function updateGroupSettings(groupId: string, settings: { joinMode?: GroupJoinMode; ownerOnlyInvites?: boolean }): Promise<void> {
  const { error } = await supabase.rpc('update_group_settings', {
    group_id: groupId,
    join_mode: settings.joinMode ?? null,
    owner_only_invites: settings.ownerOnlyInvites ?? null,
  });
  if (error) throw groupError(error, "Couldn’t save that. Try again.");
}

/** "Make Ryan the owner" */
export async function transferGroup(groupId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('transfer_group', { group_id: groupId, user_id: userId });
  if (error) throw groupError(error, "Couldn’t hand the group on. Try again.");
}

/** The owner deletes the group, its chat and its photo. */
export async function deleteGroup(groupId: string): Promise<void> {
  const { data } = await media.from('group-photos').list(groupId);
  const { error } = await supabase.rpc('delete_group', { group_id: groupId });
  if (error) throw groupError(error, "Couldn’t delete the group. Try again.");
  const files = (data ?? []).map((f) => `${groupId}/${f.name}`);
  if (files.length) media.from('group-photos').remove(files).catch(() => {});
}

/** Hide (or show) "Ryan locked in" lines in this group's chat, for you. */
export async function muteGroupActivity(groupId: string, mute: boolean): Promise<void> {
  const { error } = await supabase.rpc('mute_group_activity', { group_id: groupId, mute });
  if (error) throw new Error("Couldn’t save that. Try again.");
}

/** A new group photo (already cropped square). Returns its link. */
export async function setGroupPhoto(groupId: string, photo: Blob): Promise<string> {
  const path = `${groupId}/${Date.now()}.jpg`;
  const upload = await media.from('group-photos').upload(path, await photo.arrayBuffer(), { contentType: 'image/jpeg', cacheControl: FOREVER });
  if (upload.error) throw new Error("Couldn’t upload the photo. Try again.");
  const url = media.from('group-photos').getPublicUrl(path).data.publicUrl;
  const { error } = await supabase.rpc('set_group_photo', { group_id: groupId, url });
  if (error) throw groupError(error, "Couldn’t save the photo. Try again.");
  deleteGroupPhotos(groupId, path).catch(() => {});
  return url;
}

export async function removeGroupPhoto(groupId: string): Promise<void> {
  const { error } = await supabase.rpc('set_group_photo', { group_id: groupId, url: null });
  if (error) throw groupError(error, "Couldn’t remove the photo. Try again.");
  deleteGroupPhotos(groupId).catch(() => {});
}

// every photo in the group's folder except `keep`
async function deleteGroupPhotos(groupId: string, keep?: string) {
  const { data } = await media.from('group-photos').list(groupId);
  const old = (data ?? []).map((f) => `${groupId}/${f.name}`).filter((p) => p !== keep);
  if (old.length) await media.from('group-photos').remove(old);
}

/** Days in a row someone in the group studied (today: someone has today already). */
export async function getGroupStreak(groupId: string): Promise<{ days: number; today: boolean }> {
  const { data, error } = await supabase.rpc('group_streak', { group_id: groupId });
  if (error) throw groupError(error, "Couldn’t load the streak.");
  return data as { days: number; today: boolean };
}

/** Groups you and they are both in ("In bome with you"). */
export async function getSharedGroups(userId: string): Promise<{ id: string; name: string }[]> {
  const { data, error } = await supabase.rpc('shared_groups', { user_id: userId });
  if (error) return [];
  return ((data ?? []) as { id: string; name: string }[]).map((g) => ({ id: g.id, name: censor(g.name) }));
}

/** A timelapse you can watch (yours, a friend's, or shared into one of your groups). null: you can't. */
export async function getSharedTimelapseInfo(sessionId: string): Promise<SharedTimelapse | null> {
  const me = await myId();
  const { data, error } = await supabase.rpc('shared_timelapse', { session_id: sessionId });
  if (error) throw new Error("Couldn’t load this timelapse. Try again.");
  if (!data) return null;
  type Row = {
    session_id: string; user_id: string; full_name: string | null; avatar_url: string | null; spot_name: string | null;
    started_at: string; ended_at: string | null; paused_seconds: number; topics: Topic[] | null; friend: boolean;
    frames: number | null;
  };
  const r = data as Row;
  const usernames = await usernamesById([r.user_id]);
  const cover = r.frames
    ? (await signTimelapseLinks([`${r.user_id}/${r.session_id}/${String(Math.ceil(r.frames / 2)).padStart(4, '0')}.jpg`])).urls[0]
    : null;
  return {
    cover,
    sessionId: r.session_id,
    author: {
      id: r.user_id,
      username: usernames.get(r.user_id),
      name: r.user_id === me ? 'You' : r.full_name || 'Someone',
      avatar: avatarOf({ id: r.user_id, full_name: r.full_name ?? '', avatar_url: r.avatar_url }),
      isYou: r.user_id === me,
    },
    spot: r.spot_name ?? 'Somewhere',
    duration: r.ended_at ? sessionDuration({ startedAt: r.started_at, endedAt: r.ended_at, pausedSeconds: r.paused_seconds }) : '',
    startedAt: r.started_at,
    topics: r.topics ?? [],
    friend: r.friend,
  };
}

// ---------- badges ----------

/** Every badge for you (no id) or a friend: tier 0 = not earned yet. See src/lib/badges.ts. */
export async function getBadges(userId?: string): Promise<Badge[]> {
  const { data, error } = await supabase.rpc('badges_for', userId ? { person: userId } : {});
  if (error) throw new Error("Couldn’t load badges. Try again.");
  type Row = { key: BadgeKey; tier: number; progress: number | string; next_at: number | null; earned_on: string | null; tier_on: string | null };
  return ((data ?? []) as Row[]).map((r) => ({
    key: r.key,
    tier: r.tier,
    progress: Number(r.progress),
    nextAt: r.next_at,
    earnedOn: r.earned_on,
    tierOn: r.tier_on,
  }));
}

// ---------- session songs (session-recap) ----------
// The song picked for a session after it ended (20261205000076_session_song.sql). Optional.

type SongRow = { apple_id: number | null; title: string; artist: string; artwork_url: string | null; preview_url: string | null; apple_url: string | null };

/** A session's song, or null when none was picked. */
export async function getSessionSong(sessionId: string): Promise<Song | null> {
  const { data, error } = await supabase
    .from('session_songs')
    .select('apple_id, title, artist, artwork_url, preview_url, apple_url')
    .eq('session_id', sessionId)
    .maybeSingle();
  if (error) throw new Error("Couldn’t load the session’s song. Try again.");
  return toSong(data as SongRow | null);
}

function toSong(r: SongRow | null | undefined): Song | null {
  return r ? { appleId: r.apple_id, title: r.title, artist: r.artist, artwork: r.artwork_url, preview: r.preview_url, appleUrl: r.apple_url } : null;
}

/** Saves the song with your session (null takes it off). */
export async function setSessionSong(sessionId: string, song: Song | null): Promise<void> {
  const { error } = await supabase.rpc('set_session_song', {
    session_id: sessionId,
    song: song && {
      apple_id: song.appleId,
      title: song.title,
      artist: song.artist,
      artwork_url: song.artwork,
      preview_url: song.preview,
      apple_url: song.appleUrl,
    },
  });
  if (error) throw new Error(/apple music/i.test(error.message) ? error.message : "Couldn’t save the song. Try again.");
}

// ---------- send a timelapse to friends (session-recap share card) ----------

/** Sends your posted timelapse to friends' DMs as a card (20261205000077). Returns how many it went
 *  to (someone who already has it, from a tag or an earlier send, isn't counted). */
export async function shareToFriends(sessionId: string, friendIds: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('share_post_to_friends', { session_id: sessionId, friend_ids: friendIds });
  if (error) {
    throw new Error(/only send|friends/i.test(error.message) && !/fewer/i.test(error.message)
      ? error.message.replace(/^.*?(You can only)/, '$1')
      : "Couldn’t send it. Try again.");
  }
  return Number(data ?? 0);
}
