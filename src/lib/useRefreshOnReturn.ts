import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';

// The data hooks already load on mount. Refresh only when a mounted tab becomes active again.
export function useRefreshOnReturn(refresh: () => void) {
  const focused = useIsFocused();
  const previous = useRef(focused);
  useEffect(() => {
    const returned = focused && !previous.current;
    previous.current = focused;
    if (returned) refresh();
  }, [focused, refresh]);
}
