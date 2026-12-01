import type { Spot, SpotFilter } from '@/types';

// Does a spot pass every chosen filter? (Open now AND Quiet AND ...)
// Runs on the phone, so tapping a filter chip updates the list instantly.
export function matchesFilters(spot: Spot, filters: SpotFilter[]) {
  return filters.every((f) => (f === 'open_now' ? spot.isOpen : spot.features.includes(f)));
}
