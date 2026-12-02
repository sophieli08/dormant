import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { getMyLocation } from './location';
import type { LatLng } from './spots';

// Where you are, for "0.3 mi" on spot cards. Never shows the permission pop-up itself
// (that happens once on Home, or from Profile → Lock in suggests); if location isn't allowed,
// this stays null and distances just aren't shown.
// One answer is shared by every screen for a minute, so switching tabs doesn't keep asking the GPS.

const FRESH_MS = 60_000;
let last: { at: number; where: LatLng } | undefined;
let asking: Promise<LatLng | null> | undefined;

function locate(): Promise<LatLng | null> {
  if (last && Date.now() - last.at < FRESH_MS) return Promise.resolve(last.where);
  asking ??= getMyLocation(false).then((where) => {
    asking = undefined;
    if (where) last = { at: Date.now(), where }; // "no location" isn't remembered: allowing it later works right away
    return where;
  });
  return asking;
}

export function useMyLocation(): LatLng | null | undefined {
  const [where, setWhere] = useState<LatLng | null | undefined>(last?.where);
  // checked each time the screen is opened (you may have walked somewhere else)
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      locate().then((w) => {
        if (!cancelled) setWhere(w);
      });
      return () => {
        cancelled = true;
      };
    }, []),
  );
  return where;
}
