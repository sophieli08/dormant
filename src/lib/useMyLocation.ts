import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { getMyLocation } from './location';
import type { LatLng } from './spots';

// Where you are, for "0.3 mi" on spot cards. Never shows the permission pop-up itself
// (that happens once on Home, or from Profile → Lock in suggests); if location isn't allowed,
// this stays null and distances just aren't shown.
export function useMyLocation(): LatLng | null | undefined {
  const [where, setWhere] = useState<LatLng | null>();
  // checked each time the screen is opened (you may have walked somewhere else)
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getMyLocation(false).then((w) => {
        if (!cancelled) setWhere(w);
      });
      return () => {
        cancelled = true;
      };
    }, []),
  );
  return where;
}
