import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { BackButton, IconButton } from '@/components/IconButton';
import { GifSheet } from '@/components/messages/GifSheet';
import { MessageMenu } from '@/components/messages/MessageMenu';
import { PlanCard } from '@/components/messages/PlanCard';
import { TypingDots } from '@/components/messages/TypingDots';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Screen } from '@/components/Screen';
import { Squishy } from '@/components/Squishy';
import { fonts, makeStyles, radius, squircle, textSize, useColors, useDesktopLayout } from '@/constants/theme';
import { deleteMessage, getMessages, getPerson, markChatRead, MESSAGE_PAGE, sendGif, sendMessage, unsendMessage } from '@/lib/api';
import { gifsEnabled } from '@/lib/giphy';
import { useLiveMessages } from '@/lib/live';
import { clock, planDay } from '@/lib/plans';
import { useTyping } from '@/lib/typing';
import { useApi } from '@/lib/useApi';
import type { Gif, Message } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { ComponentRef, Fragment, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, TextInput, View } from 'react-native';

const GAP_FOR_TIME = 30 * 60_000; // a time label above a message sent 30+ minutes after the one before

// A chat with one friend: their messages on the left, yours on the right, plan invites as cards
// you can answer right here. Type and send, or tap GIF. New messages arrive by themselves, and
// dots show while they're typing. Hold a message (or hover it and click ⋯) to copy, unsend or
// delete it.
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
  const [menuFor, setMenuFor] = useState<Message | null>(null);
  // what you unsent or deleted here, shown right away (the reload confirms it; older pages aren't reloaded)
  const [changed, setChanged] = useState<Record<string, 'unsent' | 'deleted'>>({});
  const { theyreTyping, typing } = useTyping(id);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const stickToBottom = useRef(true); // you're at the newest message: keep it in view as more arrive

  useLiveMessages(latest.reload);

  // everything shown here counts as read
  useEffect(() => {
    if (latest.data) markChatRead(id).catch(() => {});
  }, [latest.data, id]);

  const loaded = latest.data ?? [];
  const loadedIds = new Set([...earlier, ...loaded].map((m) => m.id));
  const messages = [...earlier, ...loaded, ...sent.filter((m) => !loadedIds.has(m.id))]
    .filter((m) => changed[m.id] !== 'deleted')
    .map((m) => (changed[m.id] === 'unsent' ? { ...m, unsent: true, body: null, gif: null } : m));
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
    if ('text' in what) typing(''); // stop their dots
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

  async function change(m: Message, to: 'unsent' | 'deleted') {
    setChanged((c) => ({ ...c, [m.id]: to }));
    setError(undefined);
    try {
      await (to === 'unsent' ? unsendMessage(m.id) : deleteMessage(m.id));
    } catch (e) {
      setChanged((c) => {
        const { [m.id]: _undone, ...rest } = c;
        return rest;
      });
      setError(e as Error);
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
                  <Bubble message={m} friendFirst={first} onMenu={() => setMenuFor(m)} />
                </Fragment>
              );
            })}
          </>
        )}
        {theyreTyping && <TypingDots label={`${first || 'They'} is typing`} />}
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
          onChangeText={(t) => {
            setText(t);
            typing(t);
          }}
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

      <MessageMenu
        message={menuFor}
        friendFirst={first}
        onClose={() => setMenuFor(null)}
        onUnsend={(m) => change(m, 'unsent')}
        onDelete={(m) => change(m, 'deleted')}
      />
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

type BubbleProps = { message: Message; friendFirst: string; onMenu: () => void };

// One message, and its ⋯ button: hidden until you hover the message (or tab to it); on a phone, hold
// the message instead.
function Bubble({ message: m, friendFirst, onMenu }: BubbleProps) {
  const colors = useColors();
  const styles = useStyles();
  const desktop = useDesktopLayout();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const showMore = hovered || focused;

  return (
    <Pressable
      onLongPress={onMenu}
      delayLongPress={350}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      focusable={false}
      accessible={false}
      style={[styles.row, m.fromMe ? styles.rowMine : styles.rowTheirs]}
    >
      <View style={{ flexShrink: 1, alignItems: m.fromMe ? 'flex-end' : 'flex-start' }}>
        <Content message={m} friendFirst={friendFirst} selectable={desktop} />
      </View>
      <Pressable
        onPress={onMenu}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityRole="button"
        accessibilityLabel="Message options"
        pointerEvents={showMore ? 'auto' : 'none'}
        style={({ pressed }) => [styles.more, { opacity: showMore ? (pressed ? 0.5 : 1) : 0 }]}
      >
        <Ionicons name="ellipsis-horizontal" size={18} color={colors.mutedStrong} />
      </Pressable>
    </Pressable>
  );
}

function Content({ message: m, friendFirst, selectable }: { message: Message; friendFirst: string; selectable: boolean }) {
  const colors = useColors();
  const styles = useStyles();

  if (m.unsent) {
    return (
      <View style={[styles.bubble, styles.unsent]}>
        <AppText size="caption" color={colors.mutedStrong}>
          {m.fromMe ? 'You unsent a message' : `${friendFirst || 'They'} unsent a message`}
        </AppText>
      </View>
    );
  }
  if (m.kind === 'plan') {
    return (
      <>
        <AppText size="caption" color={colors.mutedStrong} style={{ marginBottom: 4 }}>
          {m.fromMe ? 'You sent a plan invite' : 'Plan invite'}
        </AppText>
        <PlanCard planId={m.planId} fromMe={m.fromMe} />
      </>
    );
  }
  if (m.kind === 'gif' && m.gif) {
    const width = Math.min(220, m.gif.width);
    return (
      <Image
        source={{ uri: m.gif.url }}
        accessibilityLabel={m.gif.title || 'GIF'}
        style={[styles.gif, { width, height: Math.round((width * m.gif.height) / m.gif.width) }]}
      />
    );
  }
  return (
    <View style={[styles.bubble, m.fromMe ? styles.mine : styles.theirs]}>
      {/* on a phone, holding a message opens its menu, so don't start selecting text too */}
      <AppText size="body" color={m.fromMe ? colors.onPrimary : colors.forest} style={selectable ? null : { userSelect: 'none' }}>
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
  row: { maxWidth: '86%', alignItems: 'center', gap: 4 },
  rowMine: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },
  rowTheirs: { alignSelf: 'flex-start', flexDirection: 'row' },
  more: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  bubble: { paddingHorizontal: 14, paddingVertical: 9, ...squircle(18) },
  mine: { backgroundColor: colors.primary },
  theirs: { backgroundColor: colors.surface },
  unsent: { borderWidth: 1, borderColor: colors.line },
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
