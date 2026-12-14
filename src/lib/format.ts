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

/** Where a session's time went: each place it moved to, in order, with its minutes (pauses left out,
 *  split where you moved: 20261207000095_session_stops.sql). One entry when it never moved. */
export function spotTimes(
  session: SessionClock & { endedAt: string | null; spot: { id: string; name: string }; stops?: { spotId: string; name: string; studiedFrom: number }[] },
  now = Date.now(),
): { id: string; name: string; minutes: number }[] {
  const end = session.endedAt ? new Date(session.endedAt).getTime() : now;
  const totalSec = Math.max(0, elapsedMs(session, end) / 1000);
  const stops = session.stops ?? [];
  if (stops.length < 2) return [{ id: session.spot.id, name: session.spot.name, minutes: totalSec / 60 }];
  const out: { id: string; name: string; minutes: number }[] = [];
  stops.forEach((st, i) => {
    const from = Math.min(st.studiedFrom, totalSec);
    const to = Math.min(stops[i + 1]?.studiedFrom ?? totalSec, totalSec);
    const seen = out.find((o) => o.id === st.spotId);
    if (seen) seen.minutes += Math.max(0, to - from) / 60;
    else out.push({ id: st.spotId, name: st.name, minutes: Math.max(0, to - from) / 60 });
  });
  return out;
}

/** Sentence case for Dormant's private-place labels at the start of a line. */
export function spotHeading(name: string) {
  if (name === 'their dorm') return 'Their dorm';
  if (name === 'a personal spot') return 'A personal spot';
  return name;
}

/** "Hill Atrium", or "Hill Atrium & Van Pelt" for a session that moved (every place it was). */
export function placesLabel(session: Parameters<typeof spotTimes>[0], position: 'heading' | 'inline' = 'heading') {
  const names = spotTimes(session).map((p, i) => i === 0 && position === 'heading' ? spotHeading(p.name) : p.name);
  return names.length <= 2 ? names.join(' & ') : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

// "Today", "Tomorrow", "Thu, Dec 3"
export function relativeDay(iso: string, now = new Date()) {
  const d = new Date(iso);
  if (d.toDateString() === now.toDateString()) return 'Today';
  if (d.toDateString() === new Date(now.getTime() + 24 * 60 * 60 * 1000).toDateString()) return 'Tomorrow';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

// 20:00 → "8 PM", 22:30 → "10:30 PM"; withPeriod false → "8"
export function clock(d: Date, withPeriod = true) {
  const h = d.getHours() % 12 || 12;
  const m = d.getMinutes();
  const time = m ? `${h}:${String(m).padStart(2, '0')}` : `${h}`;
  return withPeriod ? `${time} ${d.getHours() < 12 ? 'AM' : 'PM'}` : time;
}

// "Kevin & Carol", "Kevin, Carol & Ryan", "Kevin, Carol + 3"
export function listNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
  return `${names.slice(0, 2).join(', ')} + ${names.length - 2}`;
}

const SMALL_WORDS = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to']);

/** A spot name in title case: "van pelt 3rd floor" → "Van Pelt 3rd Floor". Words someone already
 *  capitalized are left alone ("McNeil", "GSR"), and short joining words stay lowercase mid-name. */
export function titleCaseName(name: string) {
  return name.trim().replace(/\s+/g, ' ').replace(/[^\s/(-]+/g, (word, at: number) => {
    if (word !== word.toLowerCase()) return word;
    if (at > 0 && SMALL_WORDS.has(word)) return word;
    return word.charAt(0).toUpperCase() + word.slice(1);
  });
}
