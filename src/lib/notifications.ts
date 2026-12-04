import type { Notification } from '@/types';
import { useEffect, useSyncExternalStore } from 'react';
import { getNotifications, markNotificationsRead } from './api';
import { onLiveNotifications } from './live';
import { supabase } from './supabase';

// Notifications (comments, replies, likes on your comments, reactions to your timelapses), shared
// by the Friends tab's Notifications card and the red count on its tab icon (the tab bar is always
// there, so this lives outside any one screen).
//   useWatchNotifications()  the tab bar: loads them, and again on every new one you can see
//   refreshNotifications()   load them again now (pull to refresh, after replying)
//   markNotificationsSeen()  the Friends tab is open: the count goes away now, the dots on the card
//                            stay until the list next reloads, so you can still see which ones are new
//   useNotifications()       { notes, error, unread }

type State = { notes?: Notification[]; error?: Error; unread: number };

let state: State = { unread: 0 };
let seen = new Set<string>(); // unread ones already counted as seen on this phone
let loadedFor: string | undefined;
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  const notes = next.notes ?? state.notes;
  state = { ...state, ...next, unread: (notes ?? []).filter((n) => n.unread && !seen.has(n.id)).length };
  listeners.forEach((l) => l());
}

supabase.auth.onAuthStateChange((_event, session) => {
  const id = session?.user.id;
  if (id === loadedFor) return;
  loadedFor = id; // logged out, or someone else logged in
  seen = new Set();
  state = { unread: 0 };
  listeners.forEach((l) => l());
});

export async function refreshNotifications() {
  try {
    set({ notes: await getNotifications(), error: undefined });
  } catch (e) {
    set({ error: e as Error });
  }
}

export function markNotificationsSeen() {
  const fresh = (state.notes ?? []).filter((n) => n.unread && !seen.has(n.id));
  if (!fresh.length) return;
  fresh.forEach((n) => seen.add(n.id));
  set({});
  markNotificationsRead().catch(() => {});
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
