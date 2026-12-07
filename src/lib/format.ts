// Turn numbers into the text the screens show.

// 14772000 ms → "4:06:12"
export function formatClock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// 74 → "1h 14m", 38 → "38m"
export function formatMinutes(minutes: number) {
  const total = Math.max(0, Math.floor(minutes)); // whole minutes first, so it never says "1h 60m"
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
// Stats come in hours: 2.9 → "2h 54m", 0.5 → "30m"
export function formatHours(hours: number) {
  return formatMinutes(Math.round(hours * 60));
}

// 45 → "45 min", 80 → "1 hr 20 min", 120 → "2 hr", 0.5 → "<1 min"
export function formatDuration(minutes: number) {
  const total = Math.max(0, Math.floor(minutes));
  if (total < 1) return '<1 min';
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

// A finished session's study time, exactly: "45 min", "1 hr 20 min"
export function sessionDuration(session: { startedAt: string; endedAt: string | null; pausedSeconds: number }) {
  if (!session.endedAt) return formatDuration(0);
  const ms = new Date(session.endedAt).getTime() - new Date(session.startedAt).getTime();
  return formatDuration((ms / 1000 - session.pausedSeconds) / 60);
}

// "Today", "Yesterday", or a date like "Nov 27"
export function dayLabel(iso: string) {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// "Today, Nov 29", "Yesterday, Nov 28", or "Wed, Nov 26"
export function fullDayLabel(iso: string) {
  const date = new Date(iso);
  const day = dayLabel(iso);
  const prefix = day === 'Today' || day === 'Yesterday' ? day : date.toLocaleDateString('en-US', { weekday: 'short' });
  return `${prefix}, ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

// "7:15 PM"
export function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
// 1122000 ms → "18:42" (for countdowns under an hour)
export function formatCountdown(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// How long a session has been studied so far, in ms: (now, or when the pause started) − start − earlier pauses.
// Worked out from the clock, so it stays right after leaving the screen or reopening the app.
export type SessionClock = { startedAt: string; pausedAt: string | null; pausedSeconds: number };
export function elapsedMs(
  session: SessionClock,
  now = Date.now(),
) {
  const end = session.pausedAt ? new Date(session.pausedAt).getTime() : now;
  return end - new Date(session.startedAt).getTime() - session.pausedSeconds * 1000;
}
