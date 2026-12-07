import type { RealtimeChannel } from '@supabase/supabase-js';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';
import { supabase } from './supabase';

// Live updates for one group, for everyone in it, friends or not (20261205000069): the database
// announces on a private Realtime channel, "group-live:<group id>", that only members can hear:
//   session: someone in the group started, paused, resumed or ended a session
//   read:    someone read the group chat ("Seen by")
//   reaction: someone added, changed or took back a reaction in the chat
// The messages themselves still arrive through useLiveMessages (live.ts).
//
// Several changes close together → one call. A screen you can't see calls once when you're back.

type Events = { onSession?: () => void; onRead?: () => void; onReaction?: () => void };

// A channel being removed stays registered until the server confirms (see live.ts and typing.ts),
// so reopening the same group waits for that.
const removing = new Map<string, Promise<unknown>>();

export function useGroupLive(groupId: string | undefined, events: Events) {
  const latest = useRef(events);
  useEffect(() => {
    latest.current = events;
  });
  const focused = useIsFocused();
  const visible = useRef(focused);
  const missed = useRef<Set<keyof Events>>(new Set());
  useEffect(() => {
    visible.current = focused;
    if (focused && missed.current.size) {
      missed.current.forEach((k) => latest.current[k]?.());
      missed.current.clear();
    }
  }, [focused]);

  useEffect(() => {
    if (!groupId) return;
    const topic = `group-live:${groupId}`;
    let cancelled = false;
    let opened: RealtimeChannel | undefined;
    const timers: Partial<Record<keyof Events, ReturnType<typeof setTimeout>>> = {};
    const fire = (kind: keyof Events) => {
      if (!visible.current) {
        missed.current.add(kind);
        return;
      }
      clearTimeout(timers[kind]);
      timers[kind] = setTimeout(() => latest.current[kind]?.(), 300);
    };

    (removing.get(topic) ?? Promise.resolve()).then(() => {
      if (cancelled) return;
      opened = supabase
        .channel(topic, { config: { private: true } })
        .on('broadcast', { event: 'session' }, () => fire('onSession'))
        .on('broadcast', { event: 'read' }, () => fire('onRead'))
        .on('broadcast', { event: 'reaction' }, () => fire('onReaction'));
      let joined = false;
      opened.subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        if (joined) {
          // reconnected: catch up on anything missed while it was down
          fire('onSession');
          fire('onRead');
          fire('onReaction');
        }
        joined = true;
      });
    });

    return () => {
      cancelled = true;
      Object.values(timers).forEach((t) => clearTimeout(t));
      const ch = opened;
      if (!ch) return;
      const removal = supabase
        .removeChannel(ch)
        .catch(() => {})
        .finally(() => {
          if (removing.get(topic) === removal) removing.delete(topic);
        });
      removing.set(topic, removal);
    };
  }, [groupId]);
}
