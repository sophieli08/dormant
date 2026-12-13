import { AppText } from '@/components/AppText';
import { useColors } from '@/constants/theme';
import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { attempt } from '@/lib/attempt';

const WAIT_SECONDS = 60; // between resends, like Swipe4Impact

// "Resend code" → "Resend code in 59s" → ... Sends a new code and shows whether it worked.
export function ResendCode({ send, disabled }: { send: () => Promise<void>; disabled?: boolean }) {
  const colors = useColors();
  const [wait, setWait] = useState(0);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string }>();

  // count down once a second
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function resend() {
    setSending(true);
    setNote(undefined);
    await attempt(async () => {
      await send();
      setWait(WAIT_SECONDS);
      setNote({ ok: true, text: 'A new 6-digit code is on its way.' });
    }, (e) => {
      setNote({ ok: false, text: (e as Error).message });
    }, () => {
      setSending(false);
    });
  }

  return (
    <>
      <Pressable onPress={resend} disabled={disabled || sending || wait > 0} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'center' }}>
        <AppText weight="bold" size={16} color={wait || sending ? colors.mutedStrong : colors.forest}>
          {sending ? 'Sending…' : wait ? `Resend code in ${wait}s` : 'Resend code'}
        </AppText>
      </Pressable>
      {note && (
        <AppText size={14} color={note.ok ? colors.mutedStrong : colors.error} style={{ textAlign: 'center' }}>
          {note.text}
        </AppText>
      )}
    </>
  );
}
