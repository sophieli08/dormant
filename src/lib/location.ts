import type { LatLng } from './spots';
import { browserPermission } from './browserPermissions';
import { milesBetween } from './spots';
import { getSettings, updateSettings } from './settings';

// Where you are, for the nearest spot on Lock in and "0.3 mi" on spots.
//
// Asking: Home may ask (until you say no); Profile's "Nearest spot" choice always may. Once you've
// said yes, the app keeps using it. A home-screen app on iPhone can forget that yes between
// launches (the browser reports "not asked yet" again), so having said yes before is enough to ask
// again, instead of going without.
//
// Keeping up: while dormant is open and you've allowed it, it follows your position (GPS
// accuracy) and tells every screen showing distances when you've moved. Browsers stop sending
// positions to a page in the background, so it stops then and gets a fresh fix when you're back.

const MAX_AGE = 60_000;
const MOVED_MILES = 0.006; // about 10 meters: smaller changes are GPS jitter
let pending: Promise<LatLng | null> | undefined;
let last: { at: number; where: LatLng } | undefined;

// Every fix as it comes in, with how sure it is (meters), for leaving a spot (leftSpot.ts)
export type Fix = { where: LatLng; at: number; accuracy: number };
const fixListeners = new Set<(fix: Fix) => void>();
export function onLocationFix(listener: (fix: Fix) => void) {
  fixListeners.add(listener);
  return () => fixListeners.delete(listener);
}

function remember(where: LatLng, at: number, accuracy = Infinity) {
  const moved = !last || milesBetween(last.where, where) >= MOVED_MILES;
  last = { at, where };
  fixListeners.forEach((l) => l({ where, at, accuracy }));
  const s = getSettings();
  if (!s.locationAllowed || s.locationDeclined || !s.locationAsked) {
    updateSettings({ locationAllowed: true, locationDeclined: false, locationAsked: true });
  }
  if (moved) listeners.forEach((l) => l(where));
  startWatching();
}

function refused(error: GeolocationPositionError) {
  if (error.code !== error.PERMISSION_DENIED) return;
  stopWatching();
  updateSettings({ locationAllowed: false, locationDeclined: true });
}

export async function getMyLocation(access: 'silent' | 'first-use' | 'manual'): Promise<LatLng | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  if (pending) return pending;
  const permission = await browserPermission('geolocation');
  if (pending) return pending;
  if (permission === 'denied') return null;
  const { locationAllowed, locationDeclined } = getSettings();
  const mayAsk =
    permission === 'granted' ||
    locationAllowed ||
    access === 'manual' ||
    (access === 'first-use' && !locationDeclined);
  if (!mayAsk) return null;
  if (last && Date.now() - last.at < MAX_AGE) return last.where;
  if (!getSettings().locationAsked) updateSettings({ locationAsked: true });

  pending = new Promise<LatLng | null>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords, timestamp }) => {
        const where = { latitude: coords.latitude, longitude: coords.longitude };
        remember(where, timestamp, coords.accuracy);
        resolve(where);
      },
      (error) => {
        refused(error);
        resolve(last?.where ?? null);
      },
      { maximumAge: MAX_AGE, timeout: 10_000, enableHighAccuracy: true },
    );
  }).catch(() => null).finally(() => {
    pending = undefined;
  });
  return pending;
}

export async function locationBlocked() {
  return (await browserPermission('geolocation')) === 'denied';
}

// ---------- following your position while dormant is open ----------

const listeners = new Set<(where: LatLng) => void>();
let watchId: number | null = null;
let watchingPage = false;

/** Called with your new position whenever you've moved (while some screen shows distances). */
export function onLocationChange(listener: (where: LatLng) => void) {
  listeners.add(listener);
  startWatching();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stopWatching();
  };
}

function startWatching() {
  if (watchId !== null || listeners.size === 0 || !last) return; // only once you've allowed it
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  if (typeof navigator === 'undefined' || !navigator.geolocation) return;
  watchPage();
  watchId = navigator.geolocation.watchPosition(
    ({ coords, timestamp }) => remember({ latitude: coords.latitude, longitude: coords.longitude }, timestamp, coords.accuracy),
    refused,
    { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
  );
}

function stopWatching() {
  if (watchId === null) return;
  navigator.geolocation.clearWatch(watchId);
  watchId = null;
}

// In the background: stop. Back: start again, which gets a fresh position right away.
function watchPage() {
  if (watchingPage || typeof document === 'undefined') return;
  watchingPage = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') stopWatching();
    else startWatching();
  });
}
