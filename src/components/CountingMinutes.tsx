import { useState } from 'react';
import { formatMinutes } from '@/lib/format';
import { useNow } from '@/lib/useNow';

// "1h 14m" for someone studying right now, counting up by itself once a minute: the minutes are
// from when the screen last loaded, plus the time since. (Screens used to reload everything every
// minute just to move this on.) Goes inside an <AppText>. counting = false (on a break): stays put.
export function CountingMinutes({ minutes, counting = true }: { minutes: number; counting?: boolean }) {
  const now = useNow(15_000);
  const [from, setFrom] = useState(() => ({ minutes, at: Date.now() }));
  if (from.minutes !== minutes) setFrom({ minutes, at: now }); // reloaded: start again from the new number
  const extra = counting ? Math.max(0, Math.floor((now - from.at) / 60_000)) : 0;
  return <>{formatMinutes(from.minutes + extra)}</>;
}
