import { useEffect, useState } from 'react';

// The time now, updated every 30 s, so "studying · 12m" moves on by itself
export function useNow(everyMs = 30_000) {
  const [now, setNow] = useState(() => Date.now()); // () => : read the clock once, not on every redraw
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
