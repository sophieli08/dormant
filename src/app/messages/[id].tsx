import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { DevBadge } from '@/components/DevBadge';
import { ErrorMessage } from '@/components/ErrorMessage';
import { BackButton } from '@/components/IconButton';
import { GifSheet } from '@/components/messages/GifSheet';
import { MessageMenu } from '@/components/messages/MessageMenu';
import { PlanCard } from '@/components/messages/PlanCard';
import { TypingDots } from '@/components/messages/TypingDots';
import { profileHref } from '@/components/PersonLink';
import { Screen } from '@/components/Screen';
import { Squishy } from '@/components/Squishy';
import { fonts, makeStyles, squircle, textSize, useColors, useDesktopLayout } from '@/constants/theme';
import { deleteMessage, getMessages, getPerson, markChatRead, MESSAGE_PAGE, sendGif, sendMessage, unsendMessage } from '@/lib/api';
import { gifsEnabled } from '@/lib/giphy';
import { useLiveMessages } from '@/lib/live';
import { clock, planDay } from '@/lib/plans';
import { useSeenAt } from '@/lib/seen';
import { useTyping } from '@/lib/typing';
import { useApi } from '@/lib/useApi';
import type { Gif, Message } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { ComponentRef, Fragment, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ImageSourcePropType, Pressable, ScrollView, TextInput, View } from 'react-native';

const GAP_FOR_TIME = 30 * 60_000; // a time label above a message sent 30+ minutes after the one before
const GROUP_WITHIN = 5 * 60_000; // messages this close together, from the same person, stack as one group
const THEIR_AVATAR = 28; // their photo beside the last message of each of their groups

// A chat with one friend, laid out like Instagram: their messages on the left with their photo by
// the last one in each group, yours on the right, plan invites as cards you can answer right here.
// The start of the chat shows who it's with (and is all there is in a new chat). "Seen" / "Sent"
// under your last message. Type and send, or tap GIF. New messages arrive by themselves, and dots
// show while they're typing. Hold a message (or hover it and click ⋯) to copy, unsend or delete it.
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
  const seenAt = useSeenAt(id);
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
  const atStart = !hasEarlier || loaded.length + earlier.length < MESSAGE_PAGE; // nothing older to load
  const last = messages[messages.length - 1];
  const seen = !!last?.fromMe && !!seenAt && new Date(seenAt).getTime() >= new Date(last.at).getTime();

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
      {/* who you're talking to: tap their photo or name for their profile */}
      <View style={styles.header}>
        <BackButton />
        {person.data && (
          <Pressable
            onPress={() => openProfile(id)}
            accessibilityRole="link"
            accessibilityLabel={`Open ${person.data.name}’s profile`}
            style={({ pressed }) => [styles.headerPerson, pressed && { opacity: 0.6 }]}
          >
            <Avatar source={person.data.avatar} size={36} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText weight="bold" size={16} numberOfLines={1}>
                {person.data.name}
                <DevBadge id={id} size={15} />
              </AppText>
              {person.data.username && (
                <AppText size={12} color={colors.mutedStrong} numberOfLines={1}>
                  @{person.data.username}
                </AppText>
              )}
            </View>
          </Pressable>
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
        ) : (
          <>
            {atStart && person.data && (
              <ChatIntro id={id} name={person.data.name} username={person.data.username ?? null} avatar={person.data.avatar} />
            )}
            {!atStart && (
              <Squishy onPress={showEarlier} disabled={loadingEarlier} squish={0.92} accessibilityRole="button" style={styles.earlier}>
                {loadingEarlier ? (
                  <ActivityIndicator color={colors.forest} />
                ) : (
                  <AppText weight="semibold" size={13}>
                    Show earlier
                  </AppText>
                )}
              </Squishy>
            )}
            {messages.map((m, i) => {
              const before = messages[i - 1];
              const after = messages[i + 1];
              const showTime = !before || gap(before, m) > GAP_FOR_TIME;
              const joinsBefore = !showTime && !!before && sameGroup(before, m);
              const joinsAfter = !!after && gap(m, after) <= GAP_FOR_TIME && sameGroup(m, after);
              return (
                <Fragment key={m.id}>
                  {showTime && (
                    <AppText size={12} weight="semibold" color={colors.mutedStrong} style={styles.time}>
                      {planDay(m.at)}, {clock(new Date(m.at))}
                    </AppText>
                  )}
                  <Bubble
                    message={m}
                    friendFirst={first}
                    avatar={person.data?.avatar}
                    joinsBefore={joinsBefore}
                    joinsAfter={joinsAfter || (!m.fromMe && !after && theyreTyping)}
                    onMenu={() => setMenuFor(m)}
                  />
                </Fragment>
              );
            })}
            {last?.fromMe && (
              <AppText size={12} color={colors.mutedStrong} style={styles.seen}>
                {seen ? 'Seen' : 'Sent'}
              </AppText>
            )}
          </>
        )}
        {theyreTyping && (
          <View style={styles.typingRow}>
            {person.data ? <Avatar source={person.data.avatar} size={THEIR_AVATAR} /> : <View style={{ width: THEIR_AVATAR }} />}
            <TypingDots label={`${first || 'They'} is typing`} />
          </View>
        )}
      </ScrollView>

      <ErrorMessage error={error} />
      {/* GIF, the text box, and send */}
      {/* one rounded box, like Instagram: type here; "Send" appears once there's something to send,
          and GIF sits there until then */}
      <View style={styles.composer}>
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
        {text.trim() ? (
          <Pressable
            onPress={() => send({ text })}
            disabled={sending}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={({ pressed }) => [styles.send, (pressed || sending) && { opacity: 0.5 }]}
          >
            {sending ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <AppText weight="bold" size={16} color={colors.primary}>
                Send
              </AppText>
            )}
          </Pressable>
        ) : (
          <Squishy
            onPress={() => setPickingGif(true)}
            disabled={!gifsEnabled}
            squish={0.9}
            accessibilityRole="button"
            accessibilityLabel={gifsEnabled ? 'Send a GIF' : 'GIFs aren’t set up yet'}
            style={[styles.gifButton, !gifsEnabled && { opacity: 0.4 }]}
          >
            <AppText weight="bold" size={12}>
              GIF
            </AppText>
          </Squishy>
        )}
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

const openProfile = (id: string) => router.push(profileHref({ id, isYou: false }));

const gap = (a: Message, b: Message) => new Date(b.at).getTime() - new Date(a.at).getTime();
// plan cards stand alone; texts and GIFs from the same person close together stack
const sameGroup = (a: Message, b: Message) => a.fromMe === b.fromMe && a.kind !== 'plan' && b.kind !== 'plan' && gap(a, b) <= GROUP_WITHIN;

// The top of the chat: who it's with, big, and a way to their profile. In a new chat it's all there is.
function ChatIntro({ id, name, username, avatar }: { id: string; name: string; username: string | null; avatar: ImageSourcePropType }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.intro}>
      <Avatar source={avatar} size={96} />
      <AppText weight="bold" size={20} style={{ marginTop: 10, textAlign: 'center' }}>
        {name}
        <DevBadge id={id} size={18} />
      </AppText>
      {username && (
        <AppText size={14} color={colors.mutedStrong}>
          @{username} · Friends on Dormant
        </AppText>
      )}
      <Squishy onPress={() => openProfile(id)} squish={0.94} accessibilityRole="link" accessibilityLabel={`View ${name}’s profile`} style={styles.viewProfile}>
        <AppText weight="semibold" size={14}>
          View profile
        </AppText>
      </Squishy>
    </View>
  );
}

type BubbleProps = {
  message: Message;
  friendFirst: string;
  avatar?: ImageSourcePropType;
  joinsBefore: boolean; // the message above is from the same person, moments earlier
  joinsAfter: boolean;
  onMenu: () => void;
};

// One message, and its ⋯ button: hidden until you hover the message (or tab to it); on a phone, hold
// the message instead. Their messages get their photo beside the last one in a group.
function Bubble({ message: m, friendFirst, avatar, joinsBefore, joinsAfter, onMenu }: BubbleProps) {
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
      style={[styles.row, m.fromMe ? styles.rowMine : styles.rowTheirs, { marginTop: joinsBefore ? 2 : 10 }]}
    >
      {!m.fromMe && (
        <View style={{ width: THEIR_AVATAR, alignSelf: 'flex-end' }}>
          {!joinsAfter && avatar && <Avatar source={avatar} size={THEIR_AVATAR} />}
        </View>
      )}
      <View style={{ flexShrink: 1, alignItems: m.fromMe ? 'flex-end' : 'flex-start' }}>
        <Content message={m} friendFirst={friendFirst} selectable={desktop} joinsBefore={joinsBefore} joinsAfter={joinsAfter} />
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

type ContentProps = { message: Message; friendFirst: string; selectable: boolean; joinsBefore: boolean; joinsAfter: boolean };

function Content({ message: m, friendFirst, selectable, joinsBefore, joinsAfter }: ContentProps) {
  const colors = useColors();
  const styles = useStyles();
  // round all over, except where it stacks onto the message above or below on its own side
  const side = m.fromMe ? 'Right' : 'Left';
  const shape = {
    borderRadius: BUBBLE_RADIUS,
    [`borderTop${side}Radius`]: joinsBefore ? JOINED_RADIUS : BUBBLE_RADIUS,
    [`borderBottom${side}Radius`]: joinsAfter ? JOINED_RADIUS : BUBBLE_RADIUS,
  };

  if (m.unsent) {
    return (
      <View style={[styles.bubble, shape, styles.unsent]}>
        <AppText size={14} color={colors.mutedStrong}>
          {m.fromMe ? 'You unsent a message' : `${friendFirst || 'They'} unsent a message`}
        </AppText>
      </View>
    );
  }
  if (m.kind === 'plan') {
    return (
      <>
        <AppText size={12} color={colors.mutedStrong} style={{ marginBottom: 4 }}>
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
        style={[styles.gif, shape, { width, height: Math.round((width * m.gif.height) / m.gif.width) }]}
      />
    );
  }
  return (
    <View style={[styles.bubble, shape, m.fromMe ? styles.mine : styles.theirs]}>
      {/* on a phone, holding a message opens its menu, so don't start selecting text too */}
      <AppText size={16} color={m.fromMe ? colors.onPrimary : colors.forest} style={selectable ? null : { userSelect: 'none' }}>
        {m.body}
      </AppText>
    </View>
  );
}

const BUBBLE_RADIUS = 20;
const JOINED_RADIUS = 5;

const useStyles = makeStyles((colors) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  headerPerson: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  thread: { paddingVertical: 12 },
  intro: { alignItems: 'center', gap: 2, paddingTop: 24, paddingBottom: 20 },
  viewProfile: { marginTop: 12, height: 34, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: colors.ink(0.06), ...squircle(10) },
  time: { alignSelf: 'center', marginTop: 18, marginBottom: 2 },
  seen: { alignSelf: 'flex-end', marginTop: 4, marginRight: 4 },
  typingRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, marginTop: 10 },
  earlier: { alignSelf: 'center', height: 32, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: colors.ink(0.06), ...squircle(10) },
  row: { maxWidth: '86%', alignItems: 'center', gap: 4 },
  rowMine: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },
  rowTheirs: { alignSelf: 'flex-start', flexDirection: 'row' },
  more: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  bubble: { paddingHorizontal: 14, paddingVertical: 9 },
  mine: { backgroundColor: colors.primary },
  theirs: { backgroundColor: colors.surface },
  unsent: { borderWidth: 1, borderColor: colors.line },
  gif: { backgroundColor: colors.ink(0.06) },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 48,
    paddingLeft: 16,
    paddingRight: 6,
    marginTop: 8,
    marginBottom: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 24,
  },
  input: { flex: 1, height: '100%', fontFamily: fonts.regular, fontSize: textSize(16), color: colors.forest },
  send: { height: 36, paddingHorizontal: 10, justifyContent: 'center' },
  gifButton: { height: 30, paddingHorizontal: 9, justifyContent: 'center', borderWidth: 1.5, borderColor: colors.forest, borderRadius: 8 },
}));
