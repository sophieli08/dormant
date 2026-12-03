import type { LatLng } from './spots';
import { browserPermission } from './browserPermissions';
import { getSettings, updateSettings } from './settings';

const MAX_AGE = 60_000;
let pending: Promise<LatLng | null> | undefined;
let last: { at: number; where: LatLng } | undefined;

// Home may ask once. After that, only the explicit location choice in Profile may prompt.
export async function getMyLocation(access: 'silent' | 'first-use' | 'manual'): Promise<LatLng | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  if (pending) return pending;
  const permission = await browserPermission('geolocation');
  if (pending) return pending;
  if (permission === 'denied') return null;
  const asked = getSettings().locationAsked;
  if (permission !== 'granted' && access !== 'manual' && (access !== 'first-use' || asked)) return null;
  if (permission === 'granted' && last && Date.now() - last.at < MAX_AGE) return last.where;
  if (!asked) updateSettings({ locationAsked: true });

  pending = new Promise<LatLng | null>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords, timestamp }) => {
        const where = { latitude: coords.latitude, longitude: coords.longitude };
        last = { at: timestamp, where };
        resolve(where);
      },
      () => resolve(null),
      { maximumAge: MAX_AGE, timeout: 8_000 },
    );
  }).catch(() => null).finally(() => {
    pending = undefined;
  });
  return pending;
}

export async function locationBlocked() {
  return (await browserPermission('geolocation')) === 'denied';
}
