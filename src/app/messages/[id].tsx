import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { BackButton, IconButton } from '@/components/IconButton';
import { GifSheet } from '@/components/messages/GifSheet';
import { PlanCard } from '@/components/messages/PlanCard';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Screen } from '@/components/Screen';
import { Squishy } from '@/components/Squishy';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { getMessages, getPerson, markChatRead, MESSAGE_PAGE, sendGif, sendMessage } from '@/lib/api';
import { gifsEnabled } from '@/lib/giphy';
import { useLiveMessages } from '@/lib/live';
import { clock, planDay } from '@/lib/plans';
import { useApi } from '@/lib/useApi';
import type { Gif, Message } from '@/types';
import { useLocalSearchParams } from 'expo-router';
import { ComponentRef, Fragment, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, TextInput, View } from 'react-native';

const GAP_FOR_TIME = 30 * 60_000; // a time label above a message sent 30+ minutes after the one before

// A chat with one friend: their messages on the left, yours on the right, plan invites as cards
// you can answer right here. Type and send, or tap GIF. New messages arrive by themselves.
export default function Chat() {
  const colors = useColors();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const person = useApi(() => getPerson(id), [id]);
  const latest = useApi(() => getMessages(id), [id]);
  const [earlier, setEarlier] = useState<Message[]>([]); // pages loaded with "Show earlier"
  const [hasEarlier, setHasEarlier] = useState(true);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [sent, setSent] = useState<Message[]>([]); // yours, shown before the reload brings them back
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<Error>();
  const [pickingGif, setPickingGif] = useState(false);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const stickToBottom = useRef(true); // you're at the newest message: keep it in view as more arrive

  useLiveMessages(latest.reload);

  // everything shown here counts as read
  useEffect(() => {
    if (latest.data) markChatRead(id).catch(() => {});
  }, [latest.data, id]);

  const loaded = latest.data ?? [];
  const loadedIds = new Set([...earlier, ...loaded].map((m) => m.id));
  const messages = [...earlier, ...loaded, ...sent.filter((m) => !loadedIds.has(m.id))];
  const first = person.data?.name.split(' ')[0] ?? '';

  async function showEarlier() {
    const oldest = messages[0];
    if (!oldest || loadingEarlier) return;
    setLoadingEarlier(true);
    stickToBottom.current = false;
    try {
      const page = await getMessages(id, oldest.at);
      setEarlier((e) => [...page, ...e]);
      setHasEarlier(page.length === MESSAGE_PAGE);
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoadingEarlier(false);
    }
  }

  async function send(what: { text: string } | { gif: Gif }) {
    if (sending) return;
    setSending(true);
    setError(undefined);
    stickToBottom.current = true;
    try {
      const message = 'gif' in what ? await sendGif(id, what.gif) : await sendMessage(id, what.text);
      setSent((s) => [...s, message]);
      if ('text' in what) setText('');
    } catch (e) {
      setError(e as Error);
    } finally {
      setSending(false);
    }
  }

  if (person.error) {
    return (
      <Screen style={{ paddingTop: 8 }}>
        <BackButton />
        <ErrorMessage error={person.error} onRetry={person.reload} />
      </Screen>
    );
  }

  return (
    <Screen desktopWidth="detail" style={{ paddingTop: 8, gap: 0 }}>
      {/* who you're talking to: tap the photo for their profile */}
      <View style={styles.header}>
        <BackButton />
        {person.data && (
          <>
            <PersonAvatar id={id} source={person.data.avatar} name={person.data.name} size={44} />
            <View style={{ flex: 1 }}>
              <AppText weight="bold" size="title" numberOfLines={1}>
                {person.data.name}
              </AppText>
              {person.data.username && (
                <AppText size="caption" color={colors.mutedStrong} numberOfLines={1}>
                  @{person.data.username}
                </AppText>
              )}
            </View>
          </>
        )}
      </View>

      <ScrollView
        ref={scroller}
        style={{ flex: 1 }}
        contentContainerStyle={styles.thread}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          stickToBottom.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - 80;
        }}
        scrollEventThrottle={100}
        onContentSizeChange={() => {
          if (stickToBottom.current) scroller.current?.scrollToEnd({ animated: false });
        }}
      >
        {latest.error ? (
          <ErrorMessage error={latest.error} onRetry={latest.reload} />
        ) : !latest.data ? (
          <ActivityIndicator color={colors.forest} style={{ marginTop: 40 }} />
        ) : messages.length === 0 ? (
          <AppText size="caption" color={colors.mutedStrong} style={{ textAlign: 'center', marginTop: 40 }}>
            No messages yet. Say hi to {first}, or send a GIF.
          </AppText>
        ) : (
          <>
            {hasEarlier && loaded.length + earlier.length >= MESSAGE_PAGE && (
              <Squishy onPress={showEarlier} disabled={loadingEarlier} squish={0.92} accessibilityRole="button" style={styles.earlier}>
                {loadingEarlier ? (
                  <ActivityIndicator color={colors.forest} />
                ) : (
                  <AppText weight="semibold" size="caption">
                    Show earlier
                  </AppText>
                )}
              </Squishy>
            )}
            {messages.map((m, i) => {
              const before = messages[i - 1];
              const showTime = !before || new Date(m.at).getTime() - new Date(before.at).getTime() > GAP_FOR_TIME;
              return (
                <Fragment key={m.id}>
                  {showTime && (
                    <AppText size="caption" color={colors.mutedStrong} style={styles.time}>
                      {planDay(m.at)}, {clock(new Date(m.at))}
                    </AppText>
                  )}
                  <Bubble message={m} />
                </Fragment>
              );
            })}
          </>
        )}
      </ScrollView>

      <ErrorMessage error={error} />
      {/* GIF, the text box, and send */}
      <View style={styles.composer}>
        <Squishy
          onPress={() => setPickingGif(true)}
          disabled={!gifsEnabled}
          squish={0.9}
          accessibilityRole="button"
          accessibilityLabel={gifsEnabled ? 'Send a GIF' : 'GIFs aren’t set up yet'}
          style={[styles.gifButton, !gifsEnabled && { opacity: 0.4 }]}
        >
          <AppText weight="bold" size="caption">
            GIF
          </AppText>
        </Squishy>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={first ? `Message ${first}` : 'Message'}
          placeholderTextColor={colors.sage}
          maxLength={1000}
          returnKeyType="send"
          submitBehavior="submit"
          onSubmitEditing={() => text.trim() && send({ text })}
          accessibilityLabel="Message"
          style={styles.input}
        />
        <IconButton icon="arrow-up" label="Send" onPress={() => send({ text })} busy={sending} disabled={!text.trim()} />
      </View>

      <GifSheet
        visible={pickingGif}
        onClose={() => setPickingGif(false)}
        onPick={(gif) => {
          setPickingGif(false);
          send({ gif });
        }}
      />
    </Screen>
  );
}

function Bubble({ message: m }: { message: Message }) {
  const colors = useColors();
  const styles = useStyles();
  const side = { alignSelf: m.fromMe ? 'flex-end' : 'flex-start' } as const;

  if (m.kind === 'plan') {
    return (
      <View style={[side, { gap: 4, alignItems: m.fromMe ? 'flex-end' : 'flex-start' }]}>
        <AppText size="caption" color={colors.mutedStrong}>
          {m.fromMe ? 'You sent a plan invite' : 'Plan invite'}
        </AppText>
        <PlanCard planId={m.planId} fromMe={m.fromMe} />
      </View>
    );
  }
  if (m.kind === 'gif' && m.gif) {
    const width = Math.min(220, m.gif.width);
    return (
      <Image
        source={{ uri: m.gif.url }}
        accessibilityLabel={m.gif.title || 'GIF'}
        style={[side, styles.gif, { width, height: Math.round((width * m.gif.height) / m.gif.width) }]}
      />
    );
  }
  return (
    <View style={[side, styles.bubble, m.fromMe ? styles.mine : styles.theirs]}>
      <AppText size="body" color={m.fromMe ? colors.onPrimary : colors.forest}>
        {m.body}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  thread: { gap: 6, paddingVertical: 12 },
  time: { alignSelf: 'center', marginTop: 10, marginBottom: 2 },
  earlier: { alignSelf: 'center', height: 32, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: colors.ink(0.06), ...squircle(10) },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 9, ...squircle(18) },
  mine: { backgroundColor: colors.primary },
  theirs: { backgroundColor: colors.surface },
  gif: { borderRadius: 14, backgroundColor: colors.ink(0.06) },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, paddingBottom: 12 },
  gifButton: { height: 44, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: colors.surface, ...squircle(radius.input) },
  input: {
    flex: 1,
    height: 44,
    paddingHorizontal: 14,
    fontFamily: fonts.regular,
    fontSize: textSize('body'),
    color: colors.forest,
    backgroundColor: colors.surface,
    ...squircle(radius.input),
  },
}));
