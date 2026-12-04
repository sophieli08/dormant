import { useSyncExternalStore } from 'react';

// Timelapses being posted right now, so posting can carry on after you leave the recap: the recap
// shows the percentage, and anywhere else the tab bar shows a small "Posting timelapse… 40%" pill
// (or "Didn't post", which opens the session to try again). api.ts's shareTimelapse() updates it.

export type Posting = { sessionId: string; progress: number; failed: boolean };

let postings: Posting[] = [];
const listeners = new Set<() => void>();

function changed(next: Posting[]) {
  postings = next;
  listeners.forEach((l) => l());
}

export function notePosting(sessionId: string, update: { progress?: number; failed?: boolean } | null) {
  const rest = postings.filter((p) => p.sessionId !== sessionId);
  if (!update) return changed(rest); // posted (or taken down)
  const current = postings.find((p) => p.sessionId === sessionId) ?? { sessionId, progress: 0, failed: false };
  const next = { ...current, ...update };
  if (postings.includes(current) && next.progress === current.progress && next.failed === current.failed) return;
  changed([...rest, next]);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePostings() {
  return useSyncExternalStore(subscribe, () => postings, () => postings);
}

export function usePosting(sessionId: string) {
  return usePostings().find((p) => p.sessionId === sessionId);
}
