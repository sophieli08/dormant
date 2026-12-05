import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';

// The data hooks already load on mount. Refresh only when a mounted tab becomes active again.
// minGapMs: skip it if the last refresh was this recent (popping in and out of a page, e.g. Profile
// and back twice, shouldn't reload the whole screen each time).
export function useRefreshOnReturn(refresh: () => void, minGapMs = 0) {
  const focused = useIsFocused();
  const previous = useRef(focused);
  const last = useRef(0);
  useEffect(() => {
    const returned = focused && !previous.current;
    previous.current = focused;
    const now = Date.now();
    if (!last.current) last.current = now; // the first load (on mount) counts
    if (!returned || now - last.current < minGapMs) return;
    last.current = now;
    refresh();
  }, [focused, refresh, minGapMs]);
}
