// The iOS app's version of location.ts, with the same exports and the same rules: where you are,
// for the nearest spot on Lock in, "0.3 mi" on spots, and ending your session when you leave a spot
// (leftSpot.ts). The website asks the browser; here iOS's own location (expo-location), only while
// dormant is open ("While Using the App"), never in the background.
//
// Asking: Home may ask (until you say no); Profile's "Nearest spot" choice always may. iOS asks once
// and remembers; after a no it can't ask again, so then it's Settings → Apps → Dormant → Location.
import * as Location from 'expo-location';
import type { LatLng } from './spots';
import { milesBetween } from './spots';
import { getSettings, updateSettings } from './settings';
import { isVisible, onVisibilityChange } from './visibility';

const MAX_AGE = 60_000;
const MOVED_MILES = 0.006; // about 10 meters: smaller changes are GPS jitter
let pending: Promise<LatLng | null> | undefined;
let last: { at: number; where: LatLng } | undefined;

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

function refused() {
  stopWatching();
  updateSettings({ locationAllowed: false, locationDeclined: true });
}

const fromFix = ({ coords, timestamp }: Location.LocationObject) => {
  const where = { latitude: coords.latitude, longitude: coords.longitude };
  remember(where, timestamp, coords.accuracy ?? Infinity);
  return where;
};

export async function getMyLocation(access: 'silent' | 'first-use' | 'manual'): Promise<LatLng | null> {
  if (pending) return pending;
  pending = (async () => {
    let permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted) {
      const { locationAllowed, locationDeclined } = getSettings();
      const mayAsk = locationAllowed || access === 'manual' || (access === 'first-use' && !locationDeclined);
      if (!mayAsk || !permission.canAskAgain) {
        if (permission.status === 'denied') refused();
        return null;
      }
      if (!getSettings().locationAsked) updateSettings({ locationAsked: true });
      permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        refused();
        return null;
      }
    }
    if (last && Date.now() - last.at < MAX_AGE) return last.where;
    const fix = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 10_000)),
    ]);
    return fix ? fromFix(fix) : last?.where ?? null;
  })().catch(() => last?.where ?? null).finally(() => {
    pending = undefined;
  });
  return pending;
}

export async function locationBlocked() {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    return permission.status === 'denied' && !permission.canAskAgain;
  } catch {
    return false;
  }
}

// ---------- following your position while dormant is open ----------

const listeners = new Set<(where: LatLng) => void>();
let watch: Location.LocationSubscription | null = null;
let starting = false;
let watchingApp = false;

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
  if (watch || starting || listeners.size === 0 || !last || !isVisible()) return; // only once you've allowed it
  watchApp();
  starting = true;
  Location.watchPositionAsync(
    { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 5 },
    fromFix,
    () => {},
  ).then((subscription) => {
    starting = false;
    if (listeners.size === 0 || !isVisible()) subscription.remove();
    else watch = subscription;
  }, () => {
    starting = false;
  });
}

function stopWatching() {
  watch?.remove();
  watch = null;
}

// In the background: stop. Back: start again, with a fresh position right away.
function watchApp() {
  if (watchingApp) return;
  watchingApp = true;
  onVisibilityChange(() => {
    if (!isVisible()) stopWatching();
    else startWatching();
  });
}
