import { useEffect, useState } from 'react';

// Returns `value`, but only after it has stopped changing for `ms` milliseconds.
// Used for search: wait until the user pauses typing instead of searching on every letter.
export function useDebounce<T>(value: T, ms = 300) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer); // typed again before the time was up? cancel and restart
  }, [value, ms]);

  return debounced;
}