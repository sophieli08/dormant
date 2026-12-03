// The session running right now (null when none), kept up to date by api.ts whenever it loads,
// starts, pauses, resumes, moves or ends your session. Things that run outside any one screen
// read it: the focus score (focus.ts) and the timer in the tab title (useTabTitle.ts).
import type { StudySession } from '@/types';
import { useSyncExternalStore } from 'react';

let current: StudySession | null = null;
const listeners = new Set<() => void>();

export function noteCurrentSession(session: StudySession | null) {
  current = session && !session.endedAt ? session : null;
  listeners.forEach((l) => l());
}

export const getCurrentSession = () => current;

export function onCurrentSessionChange(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCurrentSession() {
  return useSyncExternalStore(onCurrentSessionChange, getCurrentSession, () => null);
}
