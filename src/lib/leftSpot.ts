// Leaving the building ends your session: you can't be studying in two places, and it stops
// sessions left running for hours after you've gone home.
//
// Browsers only give a web app your position while it's open, so:
//   - the app saw you at the spot and then, with the app still open, saw you walk away: the
//     session ends by itself at the last moment you were there, and says so
//   - you open the app somewhere else and the last time it saw you there was a while ago: it
//     doesn't know when you left, so it asks (StillStudying.tsx shows "You left Van Pelt")
// Only once the app has actually seen you at the spot during this session: locking in for a spot
// you're not at (or a spot without a location) never ends anything. Paused sessions are left alone
// (you paused, then went for lunch). Needs location to be allowed; without it, nothing happens.
import { syncPhaseAlerts } from './alerts';
import { endSessionAt } from './api';
import { notice } from './confirm';
import { getCurrentSession, onCurrentSessionChange } from './currentSession';
import { formatDuration } from './format';
import { getMyLocation, onLocationChange, onLocationFix, type Fix } from './location';
import { milesBetween } from './spots';
import { hasTimelapse } from './timelapse';
import type { StudySession } from '@/types';
import { router } from 'expo-router';

const NEAR_MILES = 0.12; // about 200 m: still in or right by the building
const AWAY_MILES = 0.3; // about 500 m: well away, even with indoor GPS drift
const WORST_ACCURACY_M = 150; // fixes vaguer than this don't count either way
const SAW_YOU_LEAVE_MS = 15 * 60 * 1000; // last seen there this recently: end it right away

const nearKey = (id: string) => `dormant.nearSpot.${id}`;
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
  if (!s || s.pausedAt || s.spot.latitude == null || s.spot.longitude == null) return;
  if (fix.accuracy > WORST_ACCURACY_M || read(stayKey(s.id))) return;
  const miles = milesBetween(fix.where, { latitude: s.spot.latitude, longitude: s.spot.longitude });
  if (miles <= NEAR_MILES) {
    write(nearKey(s.id), fix.at);
    if (asking?.session.id === s.id) set(null); // back again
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
  if (started || typeof document === 'undefined') return;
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
    }
  };
  follow();
  onCurrentSessionChange(follow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && getCurrentSession()) void getMyLocation('silent');
  });
}
