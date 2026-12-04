import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { getMyLocation, onLocationChange } from './location';
import type { LatLng } from './spots';

// Where you are, kept up to date while the screen is open (see location.ts).
// Home can do the first request for its nearest-spot suggestion. Other screens check silently.
export function useMyLocation(askOnFirstUse = false): LatLng | null | undefined {
  const [where, setWhere] = useState<LatLng | null>();
  // checked each time the screen is opened (you may have walked somewhere else)
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getMyLocation(askOnFirstUse ? 'first-use' : 'silent').then((w) => {
        if (!cancelled) setWhere(w);
      });
      return () => {
        cancelled = true;
      };
    }, [askOnFirstUse]),
  );
  // ...and as you move
  useEffect(() => onLocationChange(setWhere), []);
  return where;
}
