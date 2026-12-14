import Svg, { Path } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { GlassButton } from '@/components/GlassButton';
import { PersonAvatar } from '@/components/PersonAvatar';
import { GroupPostCard } from '@/components/messages/GroupPostCard';
import { TaggedPostCard } from '@/components/messages/TaggedPostCard';
import { Squishy } from '@/components/Squishy';
import { fonts, makeStyles, squircle, textSize, useColors, useDesktopLayout, radius } from '@/constants/theme';
import { gifsEnabled } from '@/lib/giphy';
import { clock, relativeDay } from '@/lib/format';
import type { Message, MessageReaction } from '@/types';
import Ionicons from '@/components/Ionicons';
import { ComponentRef, RefObject, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ImageSourcePropType, Pressable, TextInput, View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

// The pieces both chats share: a one-to-one chat (app/messages/[id].tsx) and a group chat
// (app/messages/group/[id].tsx). They look the same: iMessage-style bubbles with tails, their
// photo by the last message of each of their groups, time pills, and the composer.

export const GAP_FOR_TIME = 30 * 60_000; // a time label above a message sent 30+ minutes after the one before
const GROUP_WITHIN = 5 * 60_000; // messages this close together, from the same person, stack as one group
export const THEIR_AVATAR = 28; // their photo beside the last message of each of their groups
const BUBBLE_RADIUS = 18;

type Sender = { id: string; username?: string | null; name: string; avatar?: ImageSourcePropType };
type Sent = Pick<Message, 'fromMe' | 'kind' | 'at'> & { sender?: { id: string } | null };

export const gap = (a: Pick<Message, 'at'>, b: Pick<Message, 'at'>) => new Date(b.at).getTime() - new Date(a.at).getTime();
// cards and group events stand alone; texts and GIFs from the same person close together stack
const standsAlone = (m: Sent) => m.kind !== 'text' && m.kind !== 'gif';
export const sameGroup = (a: Sent, b: Sent) =>
  a.fromMe === b.fromMe && a.sender?.id === b.sender?.id && !standsAlone(a) && !standsAlone(b) && gap(a, b) <= GROUP_WITHIN;

// "Today · 8:14 PM" between messages
export function TimePill({ at }: { at: string }) {
  const colors = useColors();
  const styles = useChatStyles();
  return (
    <View style={styles.time}>
      <AppText size={12} weight="semibold" color={colors.mutedStrong}>
        {relativeDay(at)} · {clock(new Date(at))}
      </AppText>
    </View>
  );
}

export function ShowEarlier({ onPress, loading }: { onPress: () => void; loading: boolean }) {
  const colors = useColors();
  const styles = useChatStyles();
  return (
    <Squishy onPress={onPress} disabled={loading} squish={0.92} accessibilityRole="button" style={styles.earlier}>
      {loading ? (
        <ActivityIndicator color={colors.forest} />
      ) : (
        <AppText weight="semibold" size={13}>
          Show earlier
        </AppText>
      )}
    </Squishy>
  );
}

// Scrolled up: back to the newest message, with how many came in meanwhile
export function ToLatest({ onPress, newCount }: { onPress: () => void; newCount: number }) {
  const colors = useColors();
  const styles = useChatStyles();
  return (
    <View style={styles.toLatest}>
      <GlassButton onPress={onPress} label={newCount ? `${newCount} new, go to the newest message` : 'Go to the newest message'} size={44}>
        <Ionicons name="chevron-down" size={22} color={colors.forest} aria-hidden />
      </GlassButton>
      {newCount > 0 && (
        <View style={styles.newCount} pointerEvents="none">
          <AppText weight="bold" size={11} color={colors.onPrimary}>
            {newCount > 9 ? '9+' : newCount}
          </AppText>
        </View>
      )}
    </View>
  );
}

type BubbleProps = {
  message: Message;
  sender?: Sender; // theirs: whose photo goes beside it (and whose name, in a group)
  showName?: boolean; // group chats: their first name above the first message of each of their groups
  group?: boolean; // in a group chat (old plan invites say so)
  joinsBefore: boolean; // the message above is from the same person, moments earlier
  joinsAfter: boolean;
  slideIn: boolean; // arrived while you're here: slide up into place
  onMenu: () => void;
  replyTo?: { senderName: string; preview: string } | null; // group chats: the message it answers
  reactions?: MessageReaction[]; // group chats: one emoji per person
};

// One message, and its ⋯ button: hidden until you hover the message (or tab to it); on a phone, hold
// the message instead. Their messages get their photo beside the last one in a group.
export function Bubble({ message: m, sender, showName = false, group = false, joinsBefore, joinsAfter, slideIn, onMenu, replyTo, reactions = [] }: BubbleProps) {
  const colors = useColors();
  const styles = useChatStyles();
  const desktop = useDesktopLayout();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const showMore = hovered || focused;
  const [arriving] = useState(slideIn);
  const first = sender?.name.split(' ')[0] ?? '';

  return (
    <View {...{ dataSet: { motion: arriving ? 'appear' : undefined } }} style={[styles.row, m.fromMe ? styles.rowMine : styles.rowTheirs, { marginTop: joinsBefore ? 2 : 10 }]}>
      {showName && !m.fromMe && (!joinsBefore || !!replyTo) && first && (
        <AppText size={12} color={colors.mutedStrong} style={{ marginLeft: THEIR_AVATAR + 4 + 12, marginBottom: 2 }} numberOfLines={1}>
          {first}
        </AppText>
      )}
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
            {!joinsAfter && sender?.avatar && <PersonAvatar id={sender.id} username={sender.username} source={sender.avatar} name={sender.name} size={THEIR_AVATAR} />}
          </View>
        )}
        <View style={{ flexShrink: 1, alignItems: m.fromMe ? 'flex-end' : 'flex-start', marginLeft: m.fromMe ? 0 : 4 }}>
          {replyTo && <ReplyQuote reply={replyTo} mine={m.fromMe} />}
          <Content message={m} senderFirst={first} group={group} selectable={desktop} joinsAfter={joinsAfter && reactions.length === 0} />
          {reactions.length > 0 && <Reactions reactions={reactions} mine={m.fromMe} onPress={onMenu} />}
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

type ContentProps = { message: Message; senderFirst: string; group: boolean; selectable: boolean; joinsAfter: boolean };

function Content({ message: m, senderFirst, group, selectable, joinsAfter }: ContentProps) {
  const colors = useColors();
  const styles = useChatStyles();
  // like iMessage: round all over, and the last message of each group has a tail on the sender's side
  const shape = { borderRadius: BUBBLE_RADIUS };
  const tail = !joinsAfter;

  if (m.unsent) {
    return (
      <View style={[styles.bubble, shape, styles.unsent]}>
        <AppText size={14} color={colors.mutedStrong}>
          {m.fromMe ? 'You unsent a message' : `${senderFirst || 'They'} unsent a message`}
        </AppText>
      </View>
    );
  }
  if (m.kind === 'plan') {
    // an invite from when Dormant had study plans: kept as a line, since plans can't be opened anymore
    return (
      <View style={[styles.bubble, shape, styles.unsent]}>
        <AppText size={14} color={colors.mutedStrong}>
          {group ? (m.fromMe ? 'You made a plan for the group' : 'A plan for the group') : m.fromMe ? 'You sent a plan invite' : `${senderFirst || 'They'} sent a plan invite`}
        </AppText>
      </View>
    );
  }
  if (m.kind === 'post' && group) {
    return (
      <>
        <AppText size={12} color={colors.mutedStrong} style={{ marginBottom: 4 }}>
          {m.fromMe ? 'You shared your timelapse' : `${senderFirst || 'Someone'} shared a timelapse`}
        </AppText>
        <GroupPostCard sessionId={m.sessionId} />
      </>
    );
  }
  if (m.kind === 'post') {
    return (
      <>
        <AppText size={12} color={colors.mutedStrong} style={{ marginBottom: 4 }}>
          {m.shared
            ? m.fromMe ? `You sent ${senderFirst || 'them'} your timelapse` : `${senderFirst || 'They'} sent you their timelapse`
            : m.fromMe ? `You tagged ${senderFirst || 'them'} in your timelapse` : `${senderFirst || 'They'} tagged you in their timelapse`}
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

// Above a reply: the message it answers, small ("Ryan: see you there")
function ReplyQuote({ reply, mine }: { reply: { senderName: string; preview: string }; mine: boolean }) {
  const colors = useColors();
  const styles = useChatStyles();
  return (
    <View style={[styles.quote, { alignSelf: mine ? 'flex-end' : 'flex-start' }]} accessibilityLabel={`Replying to ${reply.senderName}: ${reply.preview}`}>
      <Ionicons name="return-down-forward" size={13} color={colors.mutedStrong} aria-hidden />
      <AppText size={13} color={colors.mutedStrong} numberOfLines={2} style={{ flexShrink: 1 }}>
        <AppText weight="semibold" size={13} color={colors.mutedStrong}>
          {reply.senderName}
        </AppText>
        : {reply.preview}
      </AppText>
    </View>
  );
}

// Under a message: its reactions, each emoji once with how many ("❤️ 2 😂"). Tap to react too.
function Reactions({ reactions, mine, onPress }: { reactions: MessageReaction[]; mine: boolean; onPress: () => void }) {
  const colors = useColors();
  const styles = useChatStyles();
  const counts = new Map<string, number>();
  reactions.forEach((r) => counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + 1));
  const label = reactions.map((r) => `${r.name} ${r.emoji}`).join(', ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Reactions: ${label}. React.`}
      style={({ pressed }) => [styles.reactions, mine ? { alignSelf: 'flex-end', marginRight: 6 } : { alignSelf: 'flex-start', marginLeft: 6 }, pressed && { opacity: 0.6 }]}
    >
      {[...counts].map(([emoji, n]) => (
        <AppText key={emoji} size={13} color={colors.forest}>
          {emoji}
          {n > 1 ? ` ${n}` : ''}
        </AppText>
      ))}
    </Pressable>
  );
}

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

type ComposerProps = {
  inputRef: RefObject<ComponentRef<typeof TextInput> | null>;
  value: string;
  onChange: (text: string) => void;
  onSend: () => void;
  sending: boolean;
  placeholder: string;
  onGif: () => void;
  replyingTo?: { senderName: string; preview: string } | null; // group chats: what you're answering
  onCancelReply?: () => void;
};

// One rounded box: GIF on the left, the text, and a round send button that pops up once there's
// something to send. The keyboard stays up after sending, like iMessage.
export function Composer({ inputRef, value, onChange, onSend, sending, placeholder, onGif, replyingTo, onCancelReply }: ComposerProps) {
  const colors = useColors();
  const styles = useChatStyles();
  return (
    <>
      {replyingTo && (
        <View style={styles.replying}>
          <Ionicons name="return-down-forward" size={16} color={colors.mutedStrong} aria-hidden />
          <AppText size={13} color={colors.mutedStrong} numberOfLines={1} style={{ flex: 1 }}>
            Replying to{' '}
            <AppText weight="semibold" size={13} color={colors.forest}>
              {replyingTo.senderName === 'You' ? 'yourself' : replyingTo.senderName}
            </AppText>
            : {replyingTo.preview}
          </AppText>
          <Pressable onPress={onCancelReply} hitSlop={8} accessibilityRole="button" accessibilityLabel="Don’t reply">
            <Ionicons name="close" size={18} color={colors.mutedStrong} />
          </Pressable>
        </View>
      )}
      <View style={styles.composer}>
        <Squishy
          onPress={onGif}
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
          ref={inputRef}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.placeholder}
          maxLength={1000}
          returnKeyType="send"
          submitBehavior="submit"
          onSubmitEditing={() => value.trim() && onSend()}
          accessibilityLabel="Message"
          style={[styles.input, { outlineStyle: 'none' } as object]} // no blue focus box: the composer's own border is enough
        />
        <SendButton
          ready={!!value.trim()}
          sending={sending}
          onPress={() => {
            inputRef.current?.focus(); // keep the keyboard up, like iMessage
            onSend();
          }}
        />
      </View>
    </>
  );
}

// The round send button: pops up (grows and fades in) once there's something to send.
function SendButton({ ready, sending, onPress }: { ready: boolean; sending: boolean; onPress: () => void }) {
  const colors = useColors();
  const styles = useChatStyles();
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
      <Squishy onPress={onPress} disabled={!ready} squish={0.86} accessibilityRole="button" accessibilityLabel="Send" style={styles.send}>
        {sending && !ready ? <ActivityIndicator color={colors.onPrimary} /> : <Ionicons name="arrow-up" size={20} color={colors.onPrimary} aria-hidden />}
      </Squishy>
    </Reanimated.View>
  );
}

export const useChatStyles = makeStyles((colors) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  headerPerson: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  thread: { paddingVertical: 12 },
  intro: { alignItems: 'center', gap: 2, paddingTop: 24, paddingBottom: 20 },
  viewProfile: { marginTop: 12, height: 34, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: colors.ink(0.06), borderRadius: 999 },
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
  earlier: { alignSelf: 'center', height: 32, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: colors.ink(0.06), borderRadius: 999 },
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
  quote: { flexDirection: 'row', alignItems: 'flex-start', gap: 4, maxWidth: 260, marginBottom: 3, paddingVertical: 5, paddingHorizontal: 10, borderRadius: radius.input, backgroundColor: colors.ink(0.05) },
  reactions: {
    flexDirection: 'row',
    gap: 6,
    marginTop: -6,
    paddingHorizontal: 7,
    height: 24,
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  replying: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingTop: 8 },
  recap: { alignSelf: 'center', alignItems: 'center', gap: 4, maxWidth: 320, marginTop: 14, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: colors.surface, ...squircle(16) },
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
    borderRadius: radius.sheet,
  },
  input: { flex: 1, height: '100%', paddingHorizontal: 6, fontFamily: fonts.regular, fontSize: textSize(16), color: colors.forest },
  send: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  gifButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink(0.06) },
}));

// The newest page of a chat reloads as messages arrive, and slides forward: after "Show earlier",
// the messages that slid out of it were in neither the newest page nor the earlier ones, and
// vanished. They join the earlier pages instead. (Runs while drawing, React's way to adjust state
// to new data without drawing the gap first.)
export function useKeepSlidOut<T extends { id: string; at: string }>(
  latest: T[] | undefined,
  earlier: T[],
  setEarlier: (messages: T[]) => void,
) {
  const [shown, setShown] = useState(latest);
  if (latest === shown) return;
  setShown(latest);
  if (!shown || !latest || !earlier.length) return;
  const now = new Set(latest.map((m) => m.id));
  const kept = new Set(earlier.map((m) => m.id));
  const start = latest[0]?.at;
  const slid = shown.filter((m) => !now.has(m.id) && !kept.has(m.id) && (!start || m.at < start));
  if (slid.length) setEarlier([...earlier, ...slid]);
}
