// While a session runs, the browser tab's title shows it, so you can see your timer in
// the tab bar and tab switcher without opening dormant:
//   "⏱ 1h 24m · Van Pelt Library"   open mode
//   "12m left · Focus 2"             focus mode
//   "Break · 3m left"
//   "⏸ Paused · 1h 24m"
// Minutes, not seconds: browsers only update a hidden tab about once a minute.
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useCurrentSession } from './currentSession';
import { elapsedMs, formatMinutes } from './format';
import { pomodoro } from './pomodoro';
import type { StudySession } from '@/types';

const minutes = (ms: number) => (ms < 60_000 ? '<1m' : formatMinutes(ms / 60_000));

function title(s: StudySession, now = Date.now()) {
  const elapsed = elapsedMs(s, now);
  if (s.pausedAt) return `⏸ Paused · ${minutes(elapsed)}`;
  if (s.mode !== 'focus') return `⏱ ${minutes(elapsed)} · ${s.spot.name}`;
  const p = pomodoro(elapsed, s.focusMinutes, s.breakMinutes);
  const left = formatMinutes(Math.ceil(p.phaseLeftMs / 60_000)); // "12m left" until it's really 0
  return p.phase === 'break' ? `Break · ${left} left` : `${left} left · Focus ${p.block}`;
}

export function useTabTitle() {
  const session = useCurrentSession();
  useEffect(() => {
    if (!session || Platform.OS !== 'web') return; // the iOS app has no tab title
    const before = document.title;
    const show = () => {
      document.title = title(session);
    };
    show();
    // every second: catches the minute ticking over, and puts the title back if a page changes it
    const timer = setInterval(show, 1000);
    return () => {
      clearInterval(timer);
      document.title = before;
    };
  }, [session]);
}
