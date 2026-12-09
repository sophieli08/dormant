import { Platform } from 'react-native';
import { isVisible, onVisibilityChange } from './visibility';
import { hydrateStorage } from './storageShim';
// While a phone records a timelapse, leaving dormant pauses your session (TimelapseSection.tsx).
// Phones freeze the page as soon as you leave, so the app writes down when you left, and when you're
// back (the page shows again, or the app opens again after being closed) it writes down that too.
// Only that gap counts as paused, however long it takes to tell the server: the app might open
// on Home after being closed, and the timer screen might not open until much later.
import { pauseWhileAway } from './api';
import type { StudySession } from '@/types';

const PREFIX = 'dormant.awaySince.';
const MIN_PAUSE_MS = 5_000; // shorter than this (a glance at a notification) isn't worth pausing for

type Away = { since: number; until?: number };

function read(sessionId: string): Away | null {
  try {
    const raw = localStorage.getItem(PREFIX + sessionId);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'number') return { since: parsed }; // saved by an older version
    return typeof parsed?.since === 'number' ? parsed : null;
  } catch {
    return null;
  }
}

function write(sessionId: string, away: Away) {
  try {
    localStorage.setItem(PREFIX + sessionId, JSON.stringify(away));
  } catch {}
}

function pendingIds() {
  const ids: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(PREFIX)) ids.push(key.slice(PREFIX.length));
    }
  } catch {}
  return ids;
}

/** You just left dormant while it was recording this session. */
export function noteAway(sessionId: string) {
  write(sessionId, { since: Date.now() });
}

// You're back: the page shows again, or the app just opened (this module loads at startup)
function markBack() {
  const now = Date.now();
  for (const id of pendingIds()) {
    const away = read(id);
    if (away && away.until === undefined) write(id, { ...away, until: now });
  }
}
// (the iOS app keeps these in storageShim.native.ts: wait for it to load what was saved)
if (Platform.OS !== 'web' || typeof document !== 'undefined') {
  if (Platform.OS === 'web') markBack();
  else void hydrateStorage().then(markBack);
  onVisibilityChange(() => {
    if (isVisible()) markBack();
  });
}

export type Settled = { session: StudySession; awayMs: number; at: number };
const inFlight = new Map<string, Promise<Settled | null>>();
const unclaimed = new Map<string, Settled>(); // settled before the timer screen was open to show it

/** Counts the time away as paused. Shared: the app opening and the timer screen can both ask. */
export function settleAway(sessionId: string): Promise<Settled | null> {
  const running = inFlight.get(sessionId);
  if (running) return running;
  const away = read(sessionId);
  try {
    localStorage.removeItem(PREFIX + sessionId);
  } catch {}
  if (!away) return Promise.resolve(null);
  const until = away.until ?? Date.now();
  const awayMs = until - away.since;
  if (awayMs < MIN_PAUSE_MS) return Promise.resolve(null);
  const done = pauseWhileAway(sessionId, away.since, until)
    .then((session) => {
      const settled = { session, awayMs, at: Date.now() };
      unclaimed.set(sessionId, settled);
      return settled;
    })
    .catch(() => null) // couldn't reach the server, or the session ended: the time counts as studied
    .finally(() => inFlight.delete(sessionId));
  inFlight.set(sessionId, done);
  return done;
}

/** The timer screen shows "paused while you were away" once, even if the app settled it first. */
export async function claimAway(sessionId: string): Promise<Settled | null> {
  await settleAway(sessionId);
  const settled = unclaimed.get(sessionId);
  unclaimed.delete(sessionId);
  return settled && Date.now() - settled.at < 10 * 60_000 ? settled : null; // not hours later
}

/** At startup (logged in): settle every session left away, wherever the app opened. */
export function settleAllAway() {
  for (const id of pendingIds()) void settleAway(id);
}
