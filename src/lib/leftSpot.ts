import { Platform } from 'react-native';
import { isVisible, onVisibilityChange } from './visibility';
// Leaving the building ends your session: you can't be studying in two places, and it stops
// sessions left running for hours after you've gone home.
//
// Browsers only give a web app your position while it's open, so:
//   - the app saw you at the spot and then, with the app still open, saw you walk away: the
//     session ends by itself at the last moment you were there, and says so
//   - you open the app somewhere else and the last time it saw you there was a while ago: it
//     doesn't know when you left, so it asks (StillStudying.tsx shows "You left Van Pelt")
//   - the app sees you at a different spot (well away from yours, right by the other one): it asks
//     "Studying at Van Pelt now?" instead, and moving splits the session there (MovedSpot.tsx).
//     Paused sessions too: you paused, walked over, and are about to resume.
// Only once the app has actually seen you at the spot during this session: locking in for a spot
// you're not at (or a spot without a location) never ends anything. Paused sessions are left alone
// (you paused, then went for lunch). Needs location to be allowed; without it, nothing happens.
import { syncPhaseAlerts } from './alerts';
import { endSessionAt, getSpots } from './api';
import { notice } from './confirm';
import { getCurrentSession, onCurrentSessionChange } from './currentSession';
import { formatDuration } from './format';
import { getMyLocation, onLocationChange, onLocationFix, type Fix } from './location';
import { milesBetween } from './spots';
import { hasTimelapse } from './timelapse';
import type { Spot, StudySession } from '@/types';
import { router } from 'expo-router';

const NEAR_MILES = 0.12; // about 200 m: still in or right by the building
const AWAY_MILES = 0.3; // about 500 m: well away, even with indoor GPS drift
const WORST_ACCURACY_M = 150; // fixes vaguer than this don't count either way
const SAW_YOU_LEAVE_MS = 15 * 60 * 1000; // last seen there this recently: end it right away

const nearKey = (id: string) => `dormant.nearSpot.${id}`;
const notMovedKey = (sessionId: string, spotId: string) => `dormant.notAt.${sessionId}.${spotId}`;
const stayKey = (id: string) => `dormant.stillHere.${id}`;
const read = (key: string) => {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
};
const write = (key: string, value: number) => {
  try {
    localStorage.setItem(key, String(value));
  } catch {}
};

// ---------- "You left" questions for StillStudying ----------
export type LeftSpot = { session: StudySession; lastThere: number } | null;
let asking: LeftSpot = null;
const listeners = new Set<() => void>();
export const leftSpotStore = {
  get: () => asking,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  /** "I'm still here": GPS is off, or the spot's pin is wrong. Don't ask again this session. */
  stay() {
    if (asking) write(stayKey(asking.session.id), 1);
    set(null);
  },
  done: () => set(null),
};
function set(next: LeftSpot) {
  asking = next;
  listeners.forEach((l) => l());
}

// ---------- "Studying at Van Pelt now?" for MovedSpot ----------
export type MovedSpot = { session: StudySession; spot: Pick<Spot, 'id' | 'name'> } | null;
let movedTo: MovedSpot = null;
const movedListeners = new Set<() => void>();
export const movedSpotStore = {
  get: () => movedTo,
  subscribe(listener: () => void) {
    movedListeners.add(listener);
    return () => {
      movedListeners.delete(listener);
    };
  },
  /** "No, I'm not there": don't ask about that spot again this session. */
  notThere() {
    if (movedTo) write(notMovedKey(movedTo.session.id, movedTo.spot.id), 1);
    setMoved(null);
  },
  done: () => setMoved(null),
};
function setMoved(next: MovedSpot) {
  movedTo = next;
  movedListeners.forEach((l) => l());
}

// The public spots with a location, loaded at most every 10 minutes (each fix checks them)
let spotList: { at: number; spots: Spot[] } | null = null;
let loadingSpots = false;
function knownSpots(): Spot[] {
  if ((!spotList || Date.now() - spotList.at > 10 * 60_000) && !loadingSpots) {
    loadingSpots = true;
    getSpots()
      .then((spots) => {
        spotList = { at: Date.now(), spots: spots.filter((sp) => sp.latitude != null && sp.longitude != null) };
      })
      .catch(() => {})
      .finally(() => {
        loadingSpots = false;
      });
  }
  return spotList?.spots ?? [];
}

// Right by another spot and well away from the session's: the spot you're at now
function otherSpotHere(s: StudySession, fix: Fix): Spot | null {
  if (s.spot.latitude != null && s.spot.longitude != null
    && milesBetween(fix.where, { latitude: s.spot.latitude, longitude: s.spot.longitude }) < AWAY_MILES) return null;
  let best: { spot: Spot; miles: number } | null = null;
  for (const sp of knownSpots()) {
    if (sp.id === s.spot.id) continue;
    const miles = milesBetween(fix.where, { latitude: sp.latitude!, longitude: sp.longitude! });
    if (miles <= NEAR_MILES && (!best || miles < best.miles)) best = { spot: sp, miles };
  }
  return best && !read(notMovedKey(s.id, best.spot.id)) ? best.spot : null;
}

let ending = false;
async function endAt(s: StudySession, at: number) {
  if (ending) return;
  ending = true;
  try {
    await endSessionAt(s.id, new Date(at));
    syncPhaseAlerts(null);
    const minutes = Math.max(0, (at - Date.parse(s.startedAt)) / 60000 - s.pausedSeconds / 60);
    const when = new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    if (await hasTimelapse(s.id)) router.push(`/session-recap/${s.id}`);
    void notice(`You left ${s.spot.name}`, `Your session ended at ${when}, when you left. ${formatDuration(minutes)} counted.`);
  } catch {
    // ended some other way meanwhile, or offline: the next fix tries again
  } finally {
    ending = false;
  }
}

function onFix(fix: Fix) {
  const s = getCurrentSession();
  if (!s || fix.accuracy > WORST_ACCURACY_M) return;
  if (movedTo && movedTo.session.id !== s.id) setMoved(null);
  // at another spot: ask to move there (before anything ends the session)
  const other = otherSpotHere(s, fix);
  if (other) {
    if (movedTo?.spot.id !== other.id) {
      if (asking?.session.id === s.id) set(null);
      setMoved({ session: s, spot: { id: other.id, name: other.name } });
    }
    return;
  }
  if (s.pausedAt || s.spot.latitude == null || s.spot.longitude == null) return;
  if (read(stayKey(s.id))) return;
  const miles = milesBetween(fix.where, { latitude: s.spot.latitude, longitude: s.spot.longitude });
  if (miles <= NEAR_MILES) {
    write(nearKey(s.id), fix.at);
    if (asking?.session.id === s.id) set(null); // back again
    if (movedTo?.session.id === s.id) setMoved(null);
    return;
  }
  if (miles < AWAY_MILES) return;
  const lastThere = read(nearKey(s.id));
  if (!lastThere || lastThere < Date.parse(s.startedAt)) return; // never seen there this session
  if (fix.at - lastThere <= SAW_YOU_LEAVE_MS) void endAt(s, lastThere);
  else if (asking?.session.id !== s.id) set({ session: s, lastThere });
}

let started = false;
/** Once, when you're logged in (_layout.tsx). */
export function watchForLeavingSpots() {
  if (started || (Platform.OS === 'web' && typeof document === 'undefined')) return;
  started = true;
  onLocationFix(onFix);
  // follow your position while a session runs (location.ts only watches while someone listens)
  let stopFollowing: (() => void) | null = null;
  const follow = () => {
    const s = getCurrentSession();
    if (s && !stopFollowing) {
      stopFollowing = onLocationChange(() => {});
      void getMyLocation('silent'); // a fresh fix now (also starts the watch once allowed)
    } else if (!s && stopFollowing) {
      stopFollowing();
      stopFollowing = null;
      if (asking) set(null);
      if (movedTo) setMoved(null);
    }
  };
  follow();
  onCurrentSessionChange(follow);
  onVisibilityChange(() => {
    if (isVisible() && getCurrentSession()) void getMyLocation('silent');
  });
}
