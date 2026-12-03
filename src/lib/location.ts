import type { LatLng } from './spots';

const MAX_AGE = 60_000;
let pending: Promise<LatLng | null> | undefined;
let last: { at: number; where: LatLng } | undefined;

async function locationPermission() {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state;
  } catch {
    return undefined;
  }
}

// Only callers that pass ask can prompt. All screens share a recent fix and any pending request.
export async function getMyLocation(ask: boolean): Promise<LatLng | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  if (pending) return pending;
  const permission = ask ? undefined : await locationPermission();
  if (pending) return pending;
  if (!ask && permission !== 'granted') return null;
  if (last && Date.now() - last.at < MAX_AGE) return last.where;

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
  return (await locationPermission()) === 'denied';
}
