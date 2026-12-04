import type { Notification } from '@/types';
import { useEffect, useSyncExternalStore } from 'react';
import { getNotifications, markNotificationsRead } from './api';
import { onLiveNotifications } from './live';
import { supabase } from './supabase';

// Notifications (comments, replies, likes on your comments, reactions to your timelapses, friend
// requests), shared by the bell on Home (its red count) and the Notifications page. Like Instagram:
// opening the page marks everything read; the ones that were new stay under "New" while you're there.
//   useWatchNotifications()  the tab bar (always on screen): loads them, and again on every new one
//   refreshNotifications()   load them again now (pull to refresh, after accepting a request)
//   markAllNotificationsRead() the page opened: the count goes, and the server remembers
//   useNotifications()       { notes, error, unread }

type State = { notes?: Notification[]; error?: Error; unread: number };

let state: State = { unread: 0 };
let readAt = 0; // marked read on this phone: newer loads keep anything already listed as read
let loadedFor: string | undefined;
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  const notes = next.notes ?? state.notes;
  state = { ...state, ...next, notes, unread: (notes ?? []).filter((n) => n.unread).length };
  listeners.forEach((l) => l());
}

supabase.auth.onAuthStateChange((_event, session) => {
  const id = session?.user.id;
  if (id === loadedFor) return;
  loadedFor = id; // logged out, or someone else logged in
  readAt = 0;
  state = { unread: 0 };
  listeners.forEach((l) => l());
});

export async function refreshNotifications() {
  const started = Date.now();
  try {
    const notes = await getNotifications();
    // marked read while this was loading: what it brought was read too
    set({ notes: readAt > started ? notes.map((n) => ({ ...n, unread: false })) : notes, error: undefined });
  } catch (e) {
    set({ error: e as Error });
  }
}

export function markAllNotificationsRead() {
  if (!state.unread) return;
  readAt = Date.now();
  set({ notes: state.notes?.map((n) => (n.unread ? { ...n, unread: false } : n)) });
  markNotificationsRead().catch(() => {}); // worst case they show as new again next time
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useWatchNotifications() {
  useEffect(() => {
    void refreshNotifications();
    return onLiveNotifications(refreshNotifications);
  }, []);
}

export function useNotifications() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}
