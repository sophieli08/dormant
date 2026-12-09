import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import Ionicons from '@/components/Ionicons';
import { PillButton } from '@/components/PillButton';
import { Squishy } from '@/components/Squishy';
import { GuestChip } from './GuestChip';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { getFriends, sendMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { googleCalendarUrl, icsFile, parseEmails, planEvent } from '@/lib/calendar';
import { addToPhoneCalendar } from '@/lib/phoneCalendar';
import { listNames } from '@/lib/plans';
import { useApi } from '@/lib/useApi';
import type { Plan } from '@/types';
import { ReactNode, useState } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { ChatBubble } from '@/components/messages/MessagesButton';
import { attempt } from '@/lib/attempt';

type Props = { plan: Plan; visible: boolean; onClose: () => void };
type Mode = 'menu' | 'email' | 'message';

// "Add to calendar": Google Calendar, an .ics for Apple Calendar and the rest, a Google invite to
// any email, or the Google link sent to friends in a chat.
export function CalendarSheet({ plan, visible, onClose }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const { user } = useAuth();
  const [mode, setMode] = useState<Mode>('menu');
  const [emails, setEmails] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<Error>();
  const friends = useApi(() => (visible && mode === 'message' ? getFriends() : Promise.resolve(null)), [visible, mode]);

  // each time it opens: start over
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setMode('menu');
      setEmails('');
      setPicked([]);
      setSent(false);
      setError(undefined);
    }
  }

  const event = planEvent(plan, { myName: user?.name });

  function go(to: Mode) {
    setError(undefined);
    setSent(false);
    setMode(to);
  }

  function openGoogle(guests: string[] = []) {
    Linking.openURL(googleCalendarUrl(event, guests)); // a new tab on the web
  }

  function google() {
    openGoogle();
    onClose();
  }

  // iPhone Safari opens a text/calendar data link in its own "Add to Calendar" sheet; everywhere
  // else the file downloads and opens in the computer's calendar app
  function ics() {
    if (Platform.OS !== 'web') {
      // the iOS app: iOS's own New Event sheet, filled in
      void addToPhoneCalendar(event).catch(() => {}).finally(onClose);
      return;
    }
    const text = icsFile(event);
    const a = document.createElement('a');
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (ios) {
      a.href = `data:text/calendar;charset=utf-8,${encodeURIComponent(text)}`;
    } else {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
      a.href = url;
      a.download = `${plan.title.replace(/[^\w\- ]+/g, '').trim() || 'plan'}.ics`;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
    document.body.appendChild(a);
    a.click();
    a.remove();
    onClose();
  }

  const parsed = parseEmails(emails);
  function invite() {
    if (parsed.invalid.length) return setError(new Error(`“${parsed.invalid[0]}” isn’t an email`));
    if (!parsed.valid.length) return setError(new Error('Type an email first'));
    openGoogle(parsed.valid);
    onClose();
  }

  function toggle(id: string) {
    setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  // one message per friend, with the Google Calendar link
  async function send() {
    if (sending || !picked.length) return;
    setSending(true);
    setError(undefined);
    const text = `Add “${plan.title}” to your calendar: ${googleCalendarUrl(event)}`;
    await attempt(async () => {
      for (const id of picked) await sendMessage(id, text);
      setSent(true);
      setPicked([]);
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSending(false);
    });
  }

  const list = friends.data ?? [];
  const names = list.filter((f) => picked.includes(f.id)).map((f) => f.name.split(' ')[0]);

  return (
    <BottomSheet
      visible={visible}
      title={mode === 'email' ? 'Invite by email' : mode === 'message' ? 'Send in a message' : 'Add to calendar'}
      onClose={onClose}
    >
      {mode === 'menu' && (
        <View>
          <Row icon="logo-google" label="Google Calendar" onPress={google} />
          <Row icon="logo-apple" label={Platform.OS === 'web' ? 'Apple Calendar / other' : 'iPhone Calendar'} onPress={ics} />
          <Row icon="mail-outline" label="Invite by email" onPress={() => go('email')} chevron />
          <Row icon="chat" label="Send in a message" onPress={() => go('message')} chevron last />
        </View>
      )}

      {mode === 'email' && (
        <View style={{ gap: 10 }}>
          <TextInput
            value={emails}
            onChangeText={(t) => {
              setEmails(t);
              setError(undefined);
            }}
            placeholder="name@upenn.edu, friend@gmail.com"
            placeholderTextColor={colors.placeholder}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            returnKeyType="send"
            onSubmitEditing={invite}
            accessibilityLabel="Emails"
            style={styles.input}
          />
          <AppText size={14} color={colors.mutedStrong}>
            Google sends the invite from your account.
          </AppText>
          <ErrorMessage error={error} />
          <Actions onBack={() => go('menu')}>
            <PillButton tone="primary" onPress={invite} accessibilityRole="button" style={[styles.pill, { flex: 1 }]}>
              <Ionicons name="logo-google" size={18} color={colors.onPrimary} />
              <AppText weight="bold" size={16} color={colors.onPrimary}>
                Open Google Calendar
              </AppText>
            </PillButton>
          </Actions>
        </View>
      )}

      {mode === 'message' && (
        <View style={{ gap: 10 }}>
          {!friends.data ? (
            friends.error ? (
              <ErrorMessage error={friends.error} onRetry={friends.reload} />
            ) : (
              <ActivityIndicator color={colors.forest} style={{ marginVertical: 40 }} />
            )
          ) : list.length === 0 ? (
            <AppText size={15} color={colors.mutedStrong}>
              Add friends to message them.
            </AppText>
          ) : (
            <ScrollView style={{ maxHeight: height * 0.45 }} contentContainerStyle={styles.wrap} showsVerticalScrollIndicator={false}>
              {list.map((f) => (
                <GuestChip key={f.id} friend={f} picked={picked.includes(f.id)} onToggle={() => toggle(f.id)} label={`Send to ${f.name}`} />
              ))}
            </ScrollView>
          )}
          {sent && !picked.length && (
            <AppText size={14} color={colors.mutedStrong}>
              Sent. They’ll get a link to add it.
            </AppText>
          )}
          <ErrorMessage error={error} />
          <Actions onBack={() => go('menu')}>
            <PillButton
              tone="primary"
              onPress={send}
              disabled={sending || !picked.length}
              accessibilityRole="button"
              style={[styles.pill, { flex: 1 }, !picked.length && { opacity: 0.5 }]}
            >
              {sending ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <>
                  <Ionicons name="paper-plane" size={18} color={colors.onPrimary} />
                  <AppText weight="bold" size={16} color={colors.onPrimary} numberOfLines={1} style={{ flexShrink: 1 }}>
                    {names.length ? `Send to ${listNames(names)}` : 'Pick friends'}
                  </AppText>
                </>
              )}
            </PillButton>
          </Actions>
        </View>
      )}
    </BottomSheet>
  );
}

// icon 'chat': the speech bubble used for chat everywhere (MessagesButton.tsx)
function Row({ icon, label, onPress, chevron, last }: { icon: keyof typeof Ionicons.glyphMap | 'chat'; label: string; onPress: () => void; chevron?: boolean; last?: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Squishy onPress={onPress} squish={0.97} accessibilityRole="button" accessibilityLabel={label} style={[styles.row, !last && styles.rowLine]}>
      {icon === 'chat' ? <ChatBubble size={22} color={colors.forest} /> : <Ionicons name={icon} size={22} color={colors.forest} aria-hidden />}
      <AppText weight="semibold" size={17} style={{ flex: 1 }}>
        {label}
      </AppText>
      {chevron && <Ionicons name="chevron-forward" size={18} color={colors.sage} aria-hidden />}
    </Squishy>
  );
}

// Back, and the sheet's main button
function Actions({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
      <PillButton onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" style={[styles.pill, { paddingHorizontal: 18 }]}>
        <AppText weight="semibold" size={16} color={colors.forest}>
          Back
        </AppText>
      </PillButton>
      {children}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.line },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 },
  pill: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  input: {
    height: 48,
    paddingHorizontal: 12,
    fontFamily: fonts.regular,
    fontSize: textSize(16),
    color: colors.forest,
    backgroundColor: colors.surface,
    ...squircle(radius.input),
  },
}));
