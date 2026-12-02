import type { RealtimeChannel } from '@supabase/supabase-js';
import { useEffect, useRef } from 'react';
import { supabase } from './supabase';

// Live updates (Supabase Realtime, see 20261201000017_live_updates.sql).
//   useLiveSessions:   your or a friend's session started, paused, resumed or ended
//   useLiveSpotCounts: the number of people studying at some spot changed
// Screens pass a reload function; it's called (at most about once a second) when something changes.

type Kind = 'sessions' | 'spot-counts';

const listeners: Record<Kind, Set<() => void>> = { sessions: new Set(), 'spot-counts': new Set() };
const channels: Partial<Record<Kind, RealtimeChannel>> = {};

// One channel per kind, shared by every screen that listens; closed when the last one stops.
function open(kind: Kind) {
  if (channels[kind]) return;
  const notify = () => listeners[kind].forEach((l) => l());
  const channel =
    kind === 'sessions'
      ? supabase
          .channel('live-sessions')
          // RLS decides which rows you hear about: yours and your friends'
          .on('postgres_changes', { event: '*', schema: 'public', table: 'study_sessions' }, notify)
      : supabase.channel('spot-counts').on('broadcast', { event: 'spot_changed' }, notify);
  channels[kind] = channel.subscribe();
}

function close(kind: Kind) {
  const channel = channels[kind];
  if (!channel || listeners[kind].size > 0) return;
  delete channels[kind];
  supabase.removeChannel(channel);
}

function useLive(kind: Kind, onChange: () => void) {
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });

  useEffect(() => {
    // several changes close together (e.g. a few people locking in at once) → one reload
    let timer: ReturnType<typeof setTimeout> | undefined;
    const listener = () => {
      clearTimeout(timer);
      timer = setTimeout(() => latest.current(), 800);
    };
    listeners[kind].add(listener);
    open(kind);
    return () => {
      clearTimeout(timer);
      listeners[kind].delete(listener);
      close(kind);
    };
  }, [kind]);
}

export const useLiveSessions = (onChange: () => void) => useLive('sessions', onChange);
export const useLiveSpotCounts = (onChange: () => void) => useLive('spot-counts', onChange);
