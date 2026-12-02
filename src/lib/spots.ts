import type { Spot, SpotFilter } from '@/types';

// Does a spot pass every chosen filter? (Open now AND Quiet AND ...)
// Runs on the phone, so tapping a filter chip updates the list instantly.
export function matchesFilters(spot: Spot, filters: SpotFilter[]) {
  return filters.every((f) => (f === 'open_now' ? spot.isOpen : spot.features.includes(f)));
}

// "0.4 mi · 12 studying". Leaves out the distance until we know it (0 = unknown)
// and says "Nobody here yet" instead of "0 studying".
export function spotMeta(spot: Pick<Spot, 'distanceMi' | 'studyingCount'>) {
  const people = spot.studyingCount > 0 ? `${spot.studyingCount} studying` : 'Nobody here yet';
  return spot.distanceMi > 0 ? `${spot.distanceMi} mi · ${people}` : people;
}

// 1 → "1 other", 3 → "3 others"
export function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}
