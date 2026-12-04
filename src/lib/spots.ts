import type { Spot, SpotFilter } from '@/types';

// Does a spot pass every chosen filter? (Open now AND Quiet AND ...)
// Runs on the phone, so tapping a filter chip updates the list instantly.
export function matchesFilters(spot: Spot, filters: SpotFilter[]) {
  return filters.every((f) => (f === 'open_now' ? spot.isOpen : spot.features.includes(f)));
}

// "0.4 mi · 12 studying". Leaves out the distance until we know it (0 = unknown)
// and says "Nobody here yet" instead of "0 studying". Your dorm is only yours, so nobody else can
// ever be there: it says "Your own spot" (or "You're here") instead.
export function spotMeta(spot: Pick<Spot, 'distanceMi' | 'studyingCount' | 'isDorm'>) {
  const people = spot.isDorm
    ? (spot.studyingCount > 0 ? 'You’re here' : 'Your own spot')
    : spot.studyingCount > 0 ? `${spot.studyingCount} studying` : 'Nobody here yet';
  return spot.distanceMi > 0 ? `${spot.distanceMi} mi · ${people}` : people;
}

// 1 → "1 other", 3 → "3 others"
export function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export type LatLng = { latitude: number; longitude: number };

// Straight-line distance in miles between two points on Earth (the "haversine" formula)
export function milesBetween(a: LatLng, b: LatLng) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h)); // Earth's radius in miles
}

// The spot closest to `here`, and how far it is (null if no spot has a location)
export function nearestSpot(spots: Spot[], here: LatLng): { spot: Spot; miles: number } | null {
  let best: { spot: Spot; miles: number } | null = null;
  for (const spot of spots) {
    if (spot.latitude == null || spot.longitude == null) continue;
    const miles = milesBetween(here, { latitude: spot.latitude, longitude: spot.longitude });
    if (!best || miles < best.miles) best = { spot, miles };
  }
  return best;
}

// The spots with real distances from `here` (where you are), closest first.
// Without a location, distances stay 0, which the cards don't show.
export function withDistances(spots: Spot[], here: LatLng | null | undefined): Spot[] {
  if (!here) return spots;
  return spots
    .map((s) =>
      s.latitude != null && s.longitude != null
        ? { ...s, distanceMi: Math.max(0.1, Math.round(milesBetween(here, { latitude: s.latitude, longitude: s.longitude }) * 10) / 10) }
        : s,
    )
    .sort((a, b) => (a.distanceMi || Infinity) - (b.distanceMi || Infinity));
}
