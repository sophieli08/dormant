import type { RealtimeChannel } from '@supabase/supabase-js';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { supabase } from './supabase';

// Live updates (Supabase Realtime, see 20261201000017_live_updates.sql).
//   useLiveSessions:   your or a friend's session started, paused, resumed or ended
//   useLiveSpotCounts: the number of people studying at some spot changed
//   useLiveMessages:   a message arrived in one of your chats or group chats (or you sent one from
//                      another tab), or one was unsent
//   onLiveNotifications: a comment, like, reaction, friend request or tag for you (see notifications.ts)
// Screens pass a reload function; it's called (at most a few times a second) when something changes,
// and also, so a screen never sits on old data:
//   - when you come back to the tab after at least 30 seconds away (phones cut the live connection
//     while you're away, and changes made meanwhile aren't sent again); a glance at another app
//     doesn't reload every screen
//   - when the live connection reconnects after dropping
// ("studying · 12m" counts up by itself on the phone: CountingMinutes, not by reloading.)
// Screens you can't see right now skip these and reload once when you're back on them.

type Kind = 'sessions' | 'spot-counts' | 'messages' | 'notifications';

const listeners: Record<Kind, Set<() => void>> = { sessions: new Set(), 'spot-counts': new Set(), messages: new Set(), notifications: new Set() };
const notifyAll = (kind: Kind) => listeners[kind].forEach((l) => l());
const channels: Partial<Record<Kind, RealtimeChannel>> = {};
// A channel being removed stays registered in the client until the server confirms, and
// supabase.channel(topic) hands back that same, already-joined channel; adding postgres_changes
// to it throws. So reopening waits for the removal to finish.
let opened = 0;
const removing: Partial<Record<Kind, Promise<unknown>>> = {};

// One channel per kind, shared by every screen that listens; closed when the last one stops.
function open(kind: Kind) {
  if (channels[kind] || listeners[kind].size === 0) return;
  const pending = removing[kind];
  if (pending) {
    pending.then(() => open(kind));
    return;
  }
  const notify = () => notifyAll(kind);
  const channel =
    kind === 'sessions'
      ? supabase
          // a fresh topic each time, so a slow or failed removal can't hand back the old channel
          .channel(`live-sessions-${++opened}`)
          // RLS decides which rows you hear about: yours and your friends'
          .on('postgres_changes', { event: '*', schema: 'public', table: 'study_sessions' }, notify)
      : kind === 'messages'
        ? supabase
            .channel(`live-messages-${++opened}`)
            // RLS: only messages you sent or received (20261203000033_messages.sql). Updates are unsends.
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, notify)
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, notify)
            // group chats (RLS: groups you're in, 20261205000068_groups.sql)
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'group_messages' }, notify)
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'group_messages' }, notify)
        : kind === 'notifications'
          ? supabase
              .channel(`live-notifications-${++opened}`)
              // RLS: comments, likes and reactions on posts you can see (20261204000046)
              .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'post_comments' }, notify)
              .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comment_likes' }, notify)
              .on('postgres_changes', { event: '*', schema: 'public', table: 'post_reactions' }, notify)
              // friend requests to you, and yours being accepted (RLS: only your own friendships)
              .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, notify)
              // friends tagging you on their sessions (RLS: tags on sessions you can see, and of you)
              .on('postgres_changes', { event: '*', schema: 'public', table: 'session_mates' }, notify)
              // group invites to you, and people joining or leaving your groups
              .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members' }, notify)
          : supabase.channel('spot-counts').on('broadcast', { event: 'spot_changed' }, notify);
  let joined = false;
  channels[kind] = channel.subscribe((status) => {
    if (status !== 'SUBSCRIBED') return;
    if (joined) notify(); // reconnected: catch up on anything missed while it was down
    joined = true;
  });
}

function close(kind: Kind) {
  const channel = channels[kind];
  if (!channel || listeners[kind].size > 0) return;
  delete channels[kind];
  const removal = supabase
    .removeChannel(channel)
    .catch(() => {})
    .finally(() => delete removing[kind]);
  removing[kind] = removal;
}

function useLive(kind: Kind, onChange: () => void) {
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });

  // A screen you can't see (another tab, or one under the page you opened) doesn't reload on
  // every change: it notes that something changed and reloads once when you come back to it.
  const focused = useIsFocused();
  const visible = useRef(focused);
  const missed = useRef(false);
  useEffect(() => {
    visible.current = focused;
    if (focused && missed.current) {
      missed.current = false;
      latest.current();
    }
  }, [focused]);

  useEffect(() => {
    // several changes close together (e.g. a few people locking in at once) → one reload
    let timer: ReturnType<typeof setTimeout> | undefined;
    const listener = () => {
      if (!visible.current) {
        missed.current = true;
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(() => (visible.current ? latest.current() : (missed.current = true)), 250);
    };
    listeners[kind].add(listener);
    open(kind);
    watchComingBack();
    return () => {
      clearTimeout(timer);
      listeners[kind].delete(listener);
      close(kind);
    };
  }, [kind]);
}

// Back in the tab after a while: reload every live screen
const AWAY_FOR_MS = 30_000;
let watching = false;
function watchComingBack() {
  if (watching) return;
  watching = true;
  const refreshAll = () => (['sessions', 'spot-counts', 'messages', 'notifications'] as Kind[]).forEach(notifyAll);
  let leftAt: number | undefined;
  AppState.addEventListener('change', (state) => {
    if (state !== 'active') {
      leftAt ??= Date.now();
      return;
    }
    const away = leftAt === undefined ? 0 : Date.now() - leftAt;
    leftAt = undefined;
    if (away >= AWAY_FOR_MS) refreshAll();
  });
}

export const useLiveSessions = (onChange: () => void) => useLive('sessions', onChange);
export const useLiveSpotCounts = (onChange: () => void) => useLive('spot-counts', onChange);
export const useLiveMessages = (onChange: () => void) => useLive('messages', onChange);
export const useLiveNotifications = (onChange: () => void) => useLive('notifications', onChange);

// Notifications, for something that's always on screen (the tab bar's count): no screen focus to
// wait for, so it hears every new one, and coming back to the app. Returns a stop function.
export function onLiveNotifications(onChange: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listener = () => {
    clearTimeout(timer);
    timer = setTimeout(onChange, 250);
  };
  listeners.notifications.add(listener);
  open('notifications');
  watchComingBack();
  return () => {
    clearTimeout(timer);
    listeners.notifications.delete(listener);
    close('notifications');
  };
}
