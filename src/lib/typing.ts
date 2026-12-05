import type { RealtimeChannel } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './auth';
import { supabase } from './supabase';

// "Alex is typing…" in a chat. Nothing is stored: each side broadcasts on a private Realtime channel,
// "typing:<id>:<id>" (the two ids sorted), that only the two of you can join while you're friends
// (20261203000034_unsend_and_typing.sql).
//
// While you type, a "typing" ping goes out every few seconds; clearing the box or sending says
// "stopped". The other side hides the dots if the pings stop (they closed the chat, lost signal).

const PING_EVERY = 2500;
const HIDE_AFTER = 6000; // a couple of missed pings
type Payload = { from: string; typing: boolean };

// A channel being removed stays registered in the client until the server confirms, and
// supabase.channel(topic) hands back that same channel (see live.ts). The topic can't change here,
// so reopening a chat waits for the last removal to finish.
const removing = new Map<string, Promise<unknown>>();

/** theyreTyping: show the dots. typing(text): call with the box's text whenever it changes. */
export function useTyping(friendId: string) {
  const me = useAuth().user?.id;
  const [theyreTyping, setTheyreTyping] = useState(false);
  const channel = useRef<RealtimeChannel | null>(null);
  const lastPing = useRef(0); // 0 = not typing as far as they know

  useEffect(() => {
    if (!me || !friendId || me === friendId) return;
    const topic = `typing:${[me, friendId].sort().join(':')}`;
    let cancelled = false;
    let opened: RealtimeChannel | undefined;
    let hide: ReturnType<typeof setTimeout> | undefined;

    (removing.get(topic) ?? Promise.resolve()).then(() => {
      if (cancelled) return;
      opened = supabase
        .channel(topic, { config: { private: true } })
        .on('broadcast', { event: 'typing' }, ({ payload }: { payload: Payload }) => {
          if (payload?.from !== friendId) return; // you, typing in another tab
          clearTimeout(hide);
          setTheyreTyping(!!payload.typing);
          if (payload.typing) hide = setTimeout(() => setTheyreTyping(false), HIDE_AFTER);
        });
      const ch = opened;
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED' && !cancelled) channel.current = ch;
      });
    });

    return () => {
      cancelled = true;
      clearTimeout(hide);
      setTheyreTyping(false);
      const ch = opened;
      if (!ch) return;
      if (channel.current === ch && lastPing.current) {
        ch.send({ type: 'broadcast', event: 'typing', payload: { from: me, typing: false } satisfies Payload });
      }
      channel.current = null;
      lastPing.current = 0;
      const removal = supabase
        .removeChannel(ch)
        .catch(() => {})
        .finally(() => {
          if (removing.get(topic) === removal) removing.delete(topic);
        });
      removing.set(topic, removal);
    };
  }, [me, friendId]);

  const typing = useCallback(
    (text: string) => {
      const ch = channel.current;
      if (!ch || !me) return;
      const now = Date.now();
      if (text.trim()) {
        if (now - lastPing.current < PING_EVERY) return;
        lastPing.current = now;
        ch.send({ type: 'broadcast', event: 'typing', payload: { from: me, typing: true } satisfies Payload });
      } else if (lastPing.current) {
        lastPing.current = 0;
        ch.send({ type: 'broadcast', event: 'typing', payload: { from: me, typing: false } satisfies Payload });
      }
    },
    [me],
  );

  return { theyreTyping, typing };
}

// ---------- group chats ----------
// The same, on "group-typing:<group id>", which only the group's members can join
// (20261205000068_groups.sql). Several people can be typing at once.

type GroupPayload = { from: string; name: string; typing: boolean };

/** typers: first names of everyone typing now. typing(text): call with the box's text whenever it changes. */
export function useGroupTyping(groupId: string, myName: string) {
  const me = useAuth().user?.id;
  const [typers, setTypers] = useState<{ id: string; name: string }[]>([]);
  const channel = useRef<RealtimeChannel | null>(null);
  const lastPing = useRef(0);
  const name = useRef(myName);
  useEffect(() => {
    name.current = myName;
  });

  useEffect(() => {
    if (!me || !groupId) return;
    const topic = `group-typing:${groupId}`;
    let cancelled = false;
    let opened: RealtimeChannel | undefined;
    const hide = new Map<string, ReturnType<typeof setTimeout>>();
    const drop = (id: string) => {
      clearTimeout(hide.get(id));
      hide.delete(id);
      setTypers((t) => t.filter((x) => x.id !== id));
    };

    (removing.get(topic) ?? Promise.resolve()).then(() => {
      if (cancelled) return;
      opened = supabase
        .channel(topic, { config: { private: true } })
        .on('broadcast', { event: 'typing' }, ({ payload }: { payload: GroupPayload }) => {
          if (!payload?.from || payload.from === me) return; // you, typing in another tab
          if (!payload.typing) return drop(payload.from);
          clearTimeout(hide.get(payload.from));
          hide.set(payload.from, setTimeout(() => drop(payload.from), HIDE_AFTER));
          setTypers((t) => (t.some((x) => x.id === payload.from) ? t : [...t, { id: payload.from, name: payload.name || 'Someone' }]));
        });
      const ch = opened;
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED' && !cancelled) channel.current = ch;
      });
    });

    return () => {
      cancelled = true;
      hide.forEach((t) => clearTimeout(t));
      setTypers([]);
      const ch = opened;
      if (!ch) return;
      if (channel.current === ch && lastPing.current) {
        ch.send({ type: 'broadcast', event: 'typing', payload: { from: me, name: name.current, typing: false } satisfies GroupPayload });
      }
      channel.current = null;
      lastPing.current = 0;
      const removal = supabase
        .removeChannel(ch)
        .catch(() => {})
        .finally(() => {
          if (removing.get(topic) === removal) removing.delete(topic);
        });
      removing.set(topic, removal);
    };
  }, [me, groupId]);

  const typing = useCallback(
    (text: string) => {
      const ch = channel.current;
      if (!ch || !me) return;
      const now = Date.now();
      if (text.trim()) {
        if (now - lastPing.current < PING_EVERY) return;
        lastPing.current = now;
        ch.send({ type: 'broadcast', event: 'typing', payload: { from: me, name: name.current, typing: true } satisfies GroupPayload });
      } else if (lastPing.current) {
        lastPing.current = 0;
        ch.send({ type: 'broadcast', event: 'typing', payload: { from: me, name: name.current, typing: false } satisfies GroupPayload });
      }
    },
    [me],
  );

  return { typers, typing };
}
