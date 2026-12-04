import type { CommentNote } from '@/types';
import { useEffect, useSyncExternalStore } from 'react';
import { getCommentNotes, markCommentsRead } from './api';
import { onLiveComments } from './live';
import { supabase } from './supabase';

// Comment notifications, shared by the Friends tab's Comments card and the red count on its tab
// icon (the tab bar is always there, so this lives outside any one screen).
//   useWatchCommentNotes() the tab bar: loads them, and again on every new comment you can see
//   refreshCommentNotes()  load them again now (pull to refresh)
//   markCommentNotesSeen() the Friends tab is open: the count goes away now, the dots on the card
//                          stay until you next come back, so you can still see which ones are new
//   useCommentNotes()      { notes, error, unread }

type State = { notes?: CommentNote[]; error?: Error; unread: number };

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

export async function refreshCommentNotes() {
  try {
    set({ notes: await getCommentNotes(), error: undefined });
  } catch (e) {
    set({ error: e as Error });
  }
}

export function markCommentNotesSeen() {
  const fresh = (state.notes ?? []).filter((n) => n.unread && !seen.has(n.id));
  if (!fresh.length) return;
  fresh.forEach((n) => seen.add(n.id));
  set({});
  markCommentsRead().catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useWatchCommentNotes() {
  useEffect(() => {
    void refreshCommentNotes();
    return onLiveComments(refreshCommentNotes);
  }, []);
}

export function useCommentNotes() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}
