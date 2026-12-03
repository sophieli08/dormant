import { useEffect, useState } from 'react';
import { getSeenAt } from './api';
import { supabase } from './supabase';

// When a friend last read your chat with them, kept live: their read marker changing (they opened
// the chat, or a message arrived while they had it open) updates it straight away
// (20261203000035_seen.sql). Only their marker: listening to yours would reload on every read.
let opened = 0;

export function useSeenAt(friendId: string): string | null {
  const [seenAt, setSeenAt] = useState<string | null>(null);
  useEffect(() => {
    if (!friendId) return;
    let cancelled = false;
    const load = () => getSeenAt(friendId).then((at) => !cancelled && setSeenAt(at));
    load();
    const channel = supabase
      // a fresh topic each time, so a slow removal can't hand back the old channel (see live.ts)
      .channel(`seen-${++opened}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reads', filter: `user_id=eq.${friendId}` }, load)
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(channel).catch(() => {});
    };
  }, [friendId]);
  return seenAt;
}
