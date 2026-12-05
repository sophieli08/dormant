import Svg, { Path } from 'react-native-svg';
import { slide, useSlideTarget } from '@/lib/slide';
import { AppText } from '@/components/AppText';
import { PersonAvatar } from '@/components/PersonAvatar';
import { DevBadge } from '@/components/DevBadge';
import { ErrorMessage } from '@/components/ErrorMessage';
import { BackButton } from '@/components/IconButton';
import { GifSheet } from '@/components/messages/GifSheet';
import { MessageMenu } from '@/components/messages/MessageMenu';
import { PlanCard } from '@/components/messages/PlanCard';
import { TaggedPostCard } from '@/components/messages/TaggedPostCard';
import { TypingDots } from '@/components/messages/TypingDots';
import { profileHref } from '@/components/PersonLink';
import { Screen } from '@/components/Screen';
import { Squishy } from '@/components/Squishy';
import { fonts, makeStyles, squircle, textSize, useColors, useDesktopLayout } from '@/constants/theme';
import { deleteMessage, getFriendsStudying, getMessages, getPerson, markChatRead, MESSAGE_PAGE, sendGif, sendMessage, unsendMessage } from '@/lib/api';
import { gifsEnabled } from '@/lib/giphy';
import { useLiveMessages, useLiveSessions } from '@/lib/live';
import { clock, planDay } from '@/lib/plans';
import { useSeenAt } from '@/lib/seen';
import { useTyping } from '@/lib/typing';
import { useApi } from '@/lib/useApi';
import type { Gif, Message } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { ComponentRef, Fragment, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ImageSourcePropType, Pressable, ScrollView, TextInput, View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { GlassButton } from '@/components/GlassButton';

const GAP_FOR_TIME = 30 * 60_000; // a time label above a message sent 30+ minutes after the one before
const GROUP_WITHIN = 5 * 60_000; // messages this close together, from the same person, stack as one group
const THEIR_AVATAR = 28; // their photo beside the last message of each of their groups

// A chat with one friend. Their messages on the left with their photo by the last one in each
// group, yours on the right, plan invites as cards you can answer right here.
//   - the header says where they're studying right now, if they are
//   - the start of the chat shows who it's with (and is all there is in a new chat)
//   - days and times sit in small pills between messages
//   - ✓ Sent / ✓✓ Seen under your last message
//   - new messages slide in; scrolled up, a button takes you back down (with a count of new ones)
//   - type and the send button pops up; GIF is on the left
// Dots show while they're typing. Hold a message (or hover it and click ⋯) to copy, unsend or delete it.
export default function Chat() {
  useSlideTarget();
  const colors = useColors();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const person = useApi(() => getPerson(id), [id], 'person');
  const latest = useApi(() => getMessages(id), [id], 'messages');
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
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const stickToBottom = useRef(true); // you're at the newest message: keep it in view as more arrive

  const studying = useApi(getFriendsStudying, [], 'friends-studying');
  const [knownIds, setKnownIds] = useState<Set<string> | null>(null); // here on arrival: no slide-in
  const [awayFrom, setAwayFrom] = useState<number | null>(null); // scrolled up: how many messages there were then

  useLiveMessages(latest.reload);
  useLiveSessions(studying.reload);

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
  const now = studying.data?.find((f) => f.id === id);
  if (latest.data && knownIds === null) setKnownIds(new Set(latest.data.map((m) => m.id)));
  const newSinceAway = awayFrom === null ? 0 : messages.filter((m, i) => i >= awayFrom && !m.fromMe).length;

  function toLatest() {
    stickToBottom.current = true;
    setAwayFrom(null);
    scroller.current?.scrollToEnd({ animated: true });
  }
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
      setKnownIds((k) => new Set([...(k ?? []), ...page.map((m) => m.id)])); // older ones don't slide in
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
        <BackButton onPress={() => slide('back', () => router.back())} />
        {person.data && (
          <PersonAvatar id={id} source={person.data.avatar} name={person.data.name} size={40} />
        )}
        {person.data && (
          <Pressable
            onPress={() => openProfile(id)}
            accessibilityRole="link"
            accessibilityLabel={`Open ${person.data.name}’s profile`}
            style={({ pressed }) => [styles.headerPerson, pressed && { opacity: 0.6 }]}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText weight="bold" size={16} numberOfLines={1}>
                {person.data.name}
                <DevBadge id={id} size={15} />
              </AppText>
              {now ? (
                <AppText size={12} weight="semibold" color={colors.sage} numberOfLines={1}>
                  Studying{now.studyingAt ? ` at ${now.studyingAt}` : ''} now
                </AppText>
              ) : person.data.username ? (
                <AppText size={12} color={colors.mutedStrong} numberOfLines={1}>
                  @{person.data.username}
                </AppText>
              ) : null}
            </View>
          </Pressable>
        )}
      </View>

      <View style={{ flex: 1 }}>
      <ScrollView
        ref={scroller}
        style={{ flex: 1 }}
        contentContainerStyle={styles.thread}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          const fromBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);
          stickToBottom.current = fromBottom <= 80;
          if (fromBottom > 320 && awayFrom === null) setAwayFrom(messages.length);
          else if (fromBottom <= 80 && awayFrom !== null) setAwayFrom(null);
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
                    <View style={styles.time}>
                      <AppText size={12} weight="semibold" color={colors.mutedStrong}>
                        {planDay(m.at)} · {clock(new Date(m.at))}
                      </AppText>
                    </View>
                  )}
                  <Bubble
                    message={m}
                    friendId={id}
                    friendFirst={first}
                    avatar={person.data?.avatar}
                    joinsBefore={joinsBefore}
                    joinsAfter={joinsAfter || (!m.fromMe && !after && theyreTyping)}
                    slideIn={knownIds !== null && !knownIds.has(m.id)}
                    onMenu={() => setMenuFor(m)}
                  />
                </Fragment>
              );
            })}
            {last?.fromMe && (
              <View style={styles.seen} accessibilityRole="text" accessibilityLabel={seen ? 'Seen' : 'Sent'}>
                <Ionicons name={seen ? 'checkmark-done' : 'checkmark'} size={15} color={seen ? colors.primary : colors.mutedStrong} aria-hidden />
                <AppText size={12} weight={seen ? 'semibold' : 'regular'} color={seen ? colors.primary : colors.mutedStrong}>
                  {seen ? 'Seen' : 'Sent'}
                </AppText>
              </View>
            )}
          </>
        )}
        {theyreTyping && (
          <View style={styles.typingRow}>
            {person.data ? <PersonAvatar id={id} source={person.data.avatar} name={person.data.name} size={THEIR_AVATAR} /> : <View style={{ width: THEIR_AVATAR }} />}
            <TypingDots label={`${first || 'They'} is typing`} />
          </View>
        )}
      </ScrollView>
      {/* scrolled up: back to the newest message, with how many came in meanwhile */}
      {awayFrom !== null && (
        <View style={styles.toLatest}>
          <GlassButton onPress={toLatest} label={newSinceAway ? `${newSinceAway} new, go to the newest message` : 'Go to the newest message'} size={44}>
            <Ionicons name="chevron-down" size={22} color={colors.forest} aria-hidden />
          </GlassButton>
          {newSinceAway > 0 && (
            <View style={styles.newCount} pointerEvents="none">
              <AppText weight="bold" size={11} color={colors.onPrimary}>
                {newSinceAway > 9 ? '9+' : newSinceAway}
              </AppText>
            </View>
          )}
        </View>
      )}
      </View>

      <ErrorMessage error={error} />
      {/* one rounded box: GIF on the left, the text, and a round send button that pops up once
          there's something to send */}
      <View style={styles.composer}>
        <Squishy
          onPress={() => setPickingGif(true)}
          disabled={!gifsEnabled}
          squish={0.9}
          accessibilityRole="button"
          accessibilityLabel={gifsEnabled ? 'Send a GIF' : 'GIFs aren’t set up yet'}
          style={[styles.gifButton, !gifsEnabled && { opacity: 0.4 }]}
        >
          <AppText weight="bold" size={11}>
            GIF
          </AppText>
        </Squishy>
        <TextInput
          ref={input}
          value={text}
          onChangeText={(t) => {
            setText(t);
            typing(t);
          }}
          placeholder={first ? `Message ${first}` : 'Message'}
          placeholderTextColor={colors.placeholder}
          maxLength={1000}
          returnKeyType="send"
          submitBehavior="submit"
          onSubmitEditing={() => text.trim() && send({ text })}
          accessibilityLabel="Message"
          style={[styles.input, { outlineStyle: 'none' } as object]} // no blue focus box: the composer's own border is enough
        />
        <SendButton
          ready={!!text.trim()}
          sending={sending}
          onPress={() => {
            input.current?.focus(); // keep the keyboard up, like iMessage
            send({ text });
          }}
        />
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
const card = (m: Message) => m.kind === 'plan' || m.kind === 'post';
const sameGroup = (a: Message, b: Message) => a.fromMe === b.fromMe && !card(a) && !card(b) && gap(a, b) <= GROUP_WITHIN;

// The top of the chat: who it's with, big, and a way to their profile. In a new chat it's all there is.
function ChatIntro({ id, name, username, avatar }: { id: string; name: string; username: string | null; avatar: ImageSourcePropType }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.intro}>
      <PersonAvatar id={id} source={avatar} name={name} size={96} />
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
  friendId: string;
  friendFirst: string;
  avatar?: ImageSourcePropType;
  joinsBefore: boolean; // the message above is from the same person, moments earlier
  joinsAfter: boolean;
  slideIn: boolean; // arrived while you're here: slide up into place
  onMenu: () => void;
};

// One message, and its ⋯ button: hidden until you hover the message (or tab to it); on a phone, hold
// the message instead. Their messages get their photo beside the last one in a group.
function Bubble({ message: m, friendId, friendFirst, avatar, joinsBefore, joinsAfter, slideIn, onMenu }: BubbleProps) {
  const colors = useColors();
  const styles = useStyles();
  const desktop = useDesktopLayout();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const showMore = hovered || focused;
  const [arriving] = useState(slideIn);

  return (
    <View {...{ dataSet: { motion: arriving ? 'appear' : undefined } }} style={[styles.row, m.fromMe ? styles.rowMine : styles.rowTheirs, { marginTop: joinsBefore ? 2 : 10 }]}>
    <Pressable
      onLongPress={onMenu}
      delayLongPress={350}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      focusable={false}
      accessible={false}
      style={[styles.rowInner, { flexDirection: m.fromMe ? 'row-reverse' : 'row' }]}
    >
      {!m.fromMe && (
        <View style={{ width: THEIR_AVATAR, alignSelf: 'flex-end' }}>
          {!joinsAfter && avatar && <PersonAvatar id={friendId} source={avatar} name={friendFirst} size={THEIR_AVATAR} />}
        </View>
      )}
      <View style={{ flexShrink: 1, alignItems: m.fromMe ? 'flex-end' : 'flex-start', marginLeft: m.fromMe ? 0 : 4 }}>
        <Content message={m} friendFirst={friendFirst} selectable={desktop} joinsAfter={joinsAfter} />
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
    </View>
  );
}

// The round send button: pops up (grows and fades in) once there's something to send.
function SendButton({ ready, sending, onPress }: { ready: boolean; sending: boolean; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const p = useSharedValue(ready ? 1 : 0);
  useEffect(() => {
    p.set(withTiming(ready ? 1 : 0, { duration: ready ? 150 : 110, easing: Easing.out(Easing.cubic) }));
  }, [ready, p]);
  const pop = useAnimatedStyle(() => ({ opacity: p.get(), transform: [{ scale: 0.92 + 0.08 * p.get() }] }));

  // Tapping a button normally moves focus to it, which takes it away from the message box and
  // closes the phone's keyboard. Cancelling the mousedown keeps focus (and the keyboard) where it is.
  const wrap = useRef<ComponentRef<typeof Reanimated.View>>(null);
  useEffect(() => {
    const node = wrap.current as unknown as HTMLElement | null;
    if (!node?.addEventListener) return;
    const keepFocus = (e: Event) => e.preventDefault();
    node.addEventListener('mousedown', keepFocus);
    return () => node.removeEventListener('mousedown', keepFocus);
  }, []);

  return (
    <Reanimated.View ref={wrap} style={pop} pointerEvents={ready ? 'auto' : 'none'} aria-hidden={!ready}>
      <Squishy onPress={onPress} disabled={!ready || sending} squish={0.86} accessibilityRole="button" accessibilityLabel="Send" style={styles.send}>
        {sending ? <ActivityIndicator color={colors.onPrimary} /> : <Ionicons name="arrow-up" size={20} color={colors.onPrimary} aria-hidden />}
      </Squishy>
    </Reanimated.View>
  );
}

type ContentProps = { message: Message; friendFirst: string; selectable: boolean; joinsAfter: boolean };

function Content({ message: m, friendFirst, selectable, joinsAfter }: ContentProps) {
  const colors = useColors();
  const styles = useStyles();
  // like iMessage: round all over, and the last message of each group has a tail on the sender's side
  const shape = { borderRadius: BUBBLE_RADIUS };
  const tail = !joinsAfter;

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
  if (m.kind === 'post') {
    return (
      <>
        <AppText size={12} color={colors.mutedStrong} style={{ marginBottom: 4 }}>
          {m.fromMe ? `You tagged ${friendFirst || 'them'} in your timelapse` : `${friendFirst || 'They'} tagged you in their timelapse`}
        </AppText>
        <TaggedPostCard sessionId={m.sessionId} />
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
      {tail && <BubbleTail mine={m.fromMe} color={m.fromMe ? colors.primary : colors.surface} />}
      {/* on a phone, holding a message opens its menu, so don't start selecting text too */}
      <AppText size={16} color={m.fromMe ? colors.onPrimary : colors.forest} style={{ userSelect: selectable ? 'text' : 'none' }}>
        {m.body}
      </AppText>
    </View>
  );
}

const BUBBLE_RADIUS = 18;

// The little curl at the bottom corner of a bubble, pointing at whoever sent it (like iMessage).
// It fills the bubble's bottom corner and sticks out 6pt past its edge, curving down to a point.
function BubbleTail({ mine, color }: { mine: boolean; color: string }) {
  return (
    <Svg
      width={26}
      height={20}
      viewBox="0 0 26 20"
      aria-hidden
      style={[{ position: 'absolute', bottom: 0 }, mine ? { right: -6 } : { left: -6, transform: [{ scaleX: -1 }] }]}
    >
      <Path d="M0 0H20V8C20 14 22.5 18 26 20C21 20.5 16.5 19.5 13 17C10 19 5 20 0 20Z" fill={color} />
    </Svg>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  headerPerson: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  thread: { paddingVertical: 12 },
  intro: { alignItems: 'center', gap: 2, paddingTop: 24, paddingBottom: 20 },
  viewProfile: { marginTop: 12, height: 34, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: colors.ink(0.06), ...squircle(10) },
  time: { alignSelf: 'center', marginTop: 18, marginBottom: 4, height: 24, paddingHorizontal: 10, justifyContent: 'center', borderRadius: 12, backgroundColor: colors.ink(0.05) },
  seen: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4, marginRight: 2 },
  toLatest: { position: 'absolute', right: 0, bottom: 10 },
  newCount: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  typingRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, marginTop: 10 },
  earlier: { alignSelf: 'center', height: 32, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: colors.ink(0.06), ...squircle(10) },
  row: { maxWidth: '86%' },
  rowMine: { alignSelf: 'flex-end' },
  rowTheirs: { alignSelf: 'flex-start' },
  rowInner: { alignItems: 'center', gap: 4 },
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
    paddingLeft: 7,
    paddingRight: 7,
    marginTop: 8,
    marginBottom: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 24,
  },
  input: { flex: 1, height: '100%', paddingHorizontal: 6, fontFamily: fonts.regular, fontSize: textSize(16), color: colors.forest },
  send: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  gifButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink(0.06) },
}));
