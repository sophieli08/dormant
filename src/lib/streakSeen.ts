// The day streak this device last showed on Home. When it's gone up since (your first session of
// the day), Home rolls the number over from the old one. The first time there's nothing saved, so
// nothing rolls.
import { attemptSync } from '@/lib/attempt';

const KEY = 'dormant.streakSeen';

export function readStreakSeen(): number | null {
  return attemptSync(() => {
    const v = localStorage.getItem(KEY);
    return v === null ? null : Number(v);
  }, () => null);
}

export function saveStreakSeen(days: number) {
  attemptSync(() => localStorage.setItem(KEY, String(days)), () => {});
}
