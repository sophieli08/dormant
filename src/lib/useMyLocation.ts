import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { getMyLocation } from './location';
import type { LatLng } from './spots';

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
  return where;
}
