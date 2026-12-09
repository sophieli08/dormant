import { whenOnScreen } from '@/lib/onScreen';
import { slide, useSlideTarget } from '@/lib/slide';
import { AppText } from '@/components/AppText';
import { ReportSheet } from '@/components/ReportSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { GroupAvatar } from '@/components/groups/GroupAvatar';
import { BackButton, goBack } from '@/components/IconButton';
import { Bubble, Composer, GAP_FOR_TIME, gap, sameGroup, ShowEarlier, THEIR_AVATAR, TimePill, ToLatest, useChatStyles, useKeepSlidOut } from '@/components/messages/ChatParts';
import { GifSheet } from '@/components/LazySheets';
import { MessageMenu } from '@/components/messages/MessageMenu';
import { TypingDots } from '@/components/messages/TypingDots';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Screen } from '@/components/Screen';
import { Squishy } from '@/components/Squishy';
import { useColors } from '@/constants/theme';
import {
  getGroup, getGroupMessages, NOT_IN_GROUP, getGroupReads, getMyProfile, markGroupRead, MESSAGE_PAGE, reactToGroupMessage, removeGroupReaction, sendGroupGif,
  sendGroupMessage, unsendGroupMessage,
} from '@/lib/api';
import { useGroupLive } from '@/lib/groupLive';
import { inGroupChat, useLiveMessages, useLiveNotifications } from '@/lib/live';
import { listNames } from '@/lib/format';
import { useGroupTyping } from '@/lib/typing';
import { useApi } from '@/lib/useApi';
import type { Gif, Group, GroupMessage, MessageReaction } from '@/types';
import { router, useLocalSearchParams } from 'expo-router';
import { ComponentRef, Fragment, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import Ionicons from '@/components/Ionicons';
import { attempt } from '@/lib/attempt';

const openGroup = (id: string) => router.push({ pathname: '/group/[id]', params: { id } });

// A group chat: the same bubbles as a one-to-one chat (components/messages/ChatParts.tsx), with
// everyone's first name over their messages and their photo by the last one, small lines for what
// happened in the group ("Ryan joined", "Sophie named the group “bome”"), timelapses people shared, "Ryan locked in at Van Pelt" lines
// (unless you muted them on the group's page), and Monday's recap. The header opens the group's page.
// Hold a message (or hover it and click ⋯) to react, reply to it, copy it, or unsend your own.
// Under your last message: "Seen by Ryan, Carol".
export default function GroupChat() {
  useSlideTarget();
  const colors = useColors();
  const styles = useChatStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useApi(() => getGroup(id), [id], 'group');
  const latest = useApi(() => getGroupMessages(id), [id], 'group-messages');
  const me = useApi(() => getMyProfile(), [], 'my-profile');
  const [earlier, setEarlier] = useState<GroupMessage[]>([]);
  useKeepSlidOut(latest.data, earlier, setEarlier); // messages the newest page slid past stay
  const [hasEarlier, setHasEarlier] = useState(true);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [sent, setSent] = useState<GroupMessage[]>([]); // yours, shown before the reload brings them back
  const [text, setText] = useState('');
  const [sending, setSending] = useState(0); // messages on their way
  const queue = useRef<Promise<void>>(Promise.resolve()); // they go out one by one, in order
  const [error, setError] = useState<Error>();
  const [pickingGif, setPickingGif] = useState(false);
  const [menuFor, setMenuFor] = useState<GroupMessage | null>(null);
  const [reporting, setReporting] = useState<GroupMessage | null>(null); // someone else's message, being reported
  const [unsent, setUnsent] = useState<Set<string>>(new Set()); // shown right away; the reload confirms it
  const [replyTo, setReplyTo] = useState<GroupMessage | null>(null);
  const [myReactions, setMyReactions] = useState<Map<string, string | null>>(new Map()); // yours, shown right away
  const reads = useApi(() => getGroupReads(id), [id]);
  const { typers, typing } = useGroupTyping(id, me.data?.name.split(' ')[0] ?? '');
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const stickToBottom = useRef(true);
  const [knownIds, setKnownIds] = useState<Set<string> | null>(null);
  const [awayFrom, setAwayFrom] = useState<number | null>(null);

  useLiveMessages(latest.reload, inGroupChat(id)); // this group's new messages, unsends and reactions
  useLiveNotifications(group.reload); // someone joined or left: names and the header
  useGroupLive(id, { onRead: reads.reload, onReaction: latest.reload }); // "Seen by", and others' reactions

  // You've read up to the newest message. Only when there's a newer one: everyone hears about each
  // read ("Seen by"), and hearing about one shouldn't make you read again.
  const newestId = latest.data?.[latest.data.length - 1]?.id;
  const markedId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!newestId || markedId.current === newestId) return;
    // only once you can see it (not in a hidden tab)
    return whenOnScreen(() => {
      markedId.current = newestId;
      markGroupRead(id).catch(() => {});
    });
  }, [newestId, id]);

  const loaded = latest.data ?? [];
  const loadedIds = new Set([...earlier, ...loaded].map((m) => m.id));
  const g = group.data;
  const messages = [...earlier, ...loaded, ...sent.filter((m) => !loadedIds.has(m.id))]
    .filter((m) => !(m.kind === 'activity' && g?.muteActivity))
    .map((m) => (unsent.has(m.id) ? { ...m, unsent: true, body: null, gif: null, reactions: [] } : m))
    .map((m) => (myReactions.has(m.id) ? { ...m, reactions: withMine(m.reactions, myReactions.get(m.id) ?? null) } : m));
  if (latest.data && knownIds === null) setKnownIds(new Set(latest.data.map((m) => m.id)));
  const newSinceAway = awayFrom === null ? 0 : messages.filter((m, i) => i >= awayFrom && !m.fromMe).length;
  const atStart = !hasEarlier || loaded.length + earlier.length < MESSAGE_PAGE;

  function toLatest() {
    stickToBottom.current = true;
    setAwayFrom(null);
    scroller.current?.scrollToEnd({ animated: true });
  }

  async function showEarlier() {
    const oldest = messages[0];
    if (!oldest || loadingEarlier) return;
    setLoadingEarlier(true);
    stickToBottom.current = false;
    await attempt(async () => {
      const page = await getGroupMessages(id, oldest.at);
      setKnownIds((k) => new Set([...(k ?? []), ...page.map((m) => m.id)]));
      setEarlier((e) => [...page, ...e]);
      setHasEarlier(page.length === MESSAGE_PAGE);
    }, (e) => {
      setError(e as Error);
    }, () => {
      setLoadingEarlier(false);
    });
  }

  // The box clears straight away, so you can type the next one while this one sends.
  // If it fails, what you wrote comes back (unless you've started typing something else).
  function send(what: { text: string } | { gif: Gif }) {
    const answering = replyTo?.id;
    setSending((n) => n + 1);
    setError(undefined);
    stickToBottom.current = true;
    setReplyTo(null);
    if ('text' in what) {
      typing('');
      setText('');
    }
    queue.current = queue.current.then(async () => {
      await attempt(async () => {
        const message = 'gif' in what ? await sendGroupGif(id, what.gif, answering) : await sendGroupMessage(id, what.text, answering);
        setSent((s) => [...s, message]);
      }, (e) => {
        setError(e as Error);
        if ('text' in what) setText((t) => t || what.text);
      }, () => {
        setSending((n) => n - 1);
      });
    });
  }

  async function unsend(m: GroupMessage) {
    setUnsent((u) => new Set(u).add(m.id));
    setError(undefined);
    await attempt(async () => {
      await unsendGroupMessage(m.id);
    }, (e) => {
      setUnsent((u) => {
        const next = new Set(u);
        next.delete(m.id);
        return next;
      });
      setError(e as Error);
    });
  }

  // your emoji on a message (null: take it back), shown right away
  async function react(m: GroupMessage, emoji: string | null) {
    setMyReactions((r) => new Map(r).set(m.id, emoji));
    setError(undefined);
    await attempt(async () => {
      if (emoji) await reactToGroupMessage(id, m.id, emoji);
      else await removeGroupReaction(m.id);
      latest.reload();
    }, (e) => {
      setMyReactions((r) => {
        const next = new Map(r);
        next.delete(m.id);
        return next;
      });
      setError(e as Error);
    });
  }

  function startReply(m: GroupMessage) {
    setReplyTo(m);
    input.current?.focus();
  }

  // hold a message: react, reply, copy a text, or unsend your own
  const hasMenu = (m: GroupMessage) => !m.unsent && m.kind !== 'event' && m.kind !== 'activity';
  const quote = (m: GroupMessage) => ({ senderName: m.fromMe ? 'You' : (m.sender?.name ?? 'Someone').split(' ')[0], preview: oneLine(m) });

  // "Seen by Ryan, Carol" under your last message: everyone else who's read the chat since
  const lastMine = [...messages].reverse().find((m) => m.fromMe && m.kind !== 'event' && m.kind !== 'activity');
  const seenBy =
    lastMine && g
      ? (reads.data ?? [])
          .filter((r) => r.userId !== lastMine.sender?.id && new Date(r.readAt).getTime() >= new Date(lastMine.at).getTime())
          .map((r) => g.members.find((m) => m.id === r.userId && m.status === 'member'))
          .filter((m) => !!m && !m.isYou)
          .map((m) => m!.name.split(' ')[0])
      : [];
  const everyoneSaw = !!g && g.memberCount > 1 && seenBy.length >= g.memberCount - 1;

  if (group.error && (!g || group.error.message === NOT_IN_GROUP)) { // left, removed, or deleted
    return (
      <Screen style={{ paddingTop: 8 }}>
        <BackButton onPress={() => slide('back', () => goBack('/messages'))} />
        <ErrorMessage error={group.error} onRetry={group.reload} />
      </Screen>
    );
  }

  const others = g ? g.memberCount - 1 : 0;
  const typingNames = typers.map((t) => t.name);
  const firstTyper = typers[0] && g?.members.find((m) => m.id === typers[0].id);

  return (
    <Screen desktopWidth="detail" style={{ paddingTop: 8, gap: 0 }}>
      {/* the group: tap for its page */}
      <View style={styles.header}>
        <BackButton onPress={() => slide('back', () => goBack('/messages'))} />
        {g && (
          <Pressable
            onPress={() => openGroup(id)}
            accessibilityRole="link"
            accessibilityLabel={`Open ${g.name}`}
            style={({ pressed }) => [styles.headerPerson, pressed && { opacity: 0.6 }]}
          >
            <GroupAvatar group={g} size={40} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText weight="bold" size={16} numberOfLines={1}>
                {g.name}
              </AppText>
              <AppText size={12} color={colors.mutedStrong} numberOfLines={1}>
                {g.members.filter((m) => m.status === 'member').map((m) => m.name.split(' ')[0]).join(', ')}
              </AppText>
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
          // the keyboard opening makes the chat shorter: keep the newest message in view
          onLayout={() => {
            if (stickToBottom.current) scroller.current?.scrollToEnd({ animated: false });
          }}
        >
          {latest.error ? (
            <ErrorMessage error={latest.error} onRetry={latest.reload} />
          ) : !latest.data ? (
            <ActivityIndicator color={colors.forest} style={{ marginTop: 40 }} />
          ) : (
            <>
              {atStart && g && <GroupIntro group={g} others={others} />}
              {!atStart && <ShowEarlier onPress={showEarlier} loading={loadingEarlier} />}
              {messages.map((m, i) => {
                const before = messages[i - 1];
                const after = messages[i + 1];
                const showTime = !before || gap(before, m) > GAP_FOR_TIME;
                if (m.kind === 'event' || m.kind === 'activity') {
                  return (
                    <Fragment key={m.id}>
                      {showTime && <TimePill at={m.at} />}
                      <EventLine message={m} />
                    </Fragment>
                  );
                }
                if (m.kind === 'recap') {
                  return (
                    <Fragment key={m.id}>
                      {showTime && <TimePill at={m.at} />}
                      <RecapCard message={m} onMenu={() => setMenuFor(m)} />
                    </Fragment>
                  );
                }
                const joinsBefore = !showTime && !!before && sameGroup(before, m);
                const joinsAfter = !!after && gap(m, after) <= GAP_FOR_TIME && sameGroup(m, after);
                return (
                  <Fragment key={m.id}>
                    {showTime && <TimePill at={m.at} />}
                    <Bubble
                      message={m}
                      sender={m.sender ?? undefined}
                      showName
                      group
                      joinsBefore={joinsBefore}
                      joinsAfter={joinsAfter}
                      slideIn={knownIds !== null && !knownIds.has(m.id)}
                      onMenu={() => hasMenu(m) && setMenuFor(m)}
                      replyTo={m.replyTo}
                      reactions={m.reactions}
                    />
                    {m === lastMine && (seenBy.length > 0 || i === messages.length - 1) && (
                      <View style={styles.seen} accessibilityRole="text">
                        {seenBy.length > 0 && <Ionicons name="checkmark-done" size={15} color={colors.primary} aria-hidden />}
                        <AppText size={12} weight={seenBy.length ? 'semibold' : 'regular'} color={seenBy.length ? colors.primary : colors.mutedStrong}>
                          {everyoneSaw ? 'Seen by everyone' : seenBy.length ? `Seen by ${listNames(seenBy)}` : 'Sent'}
                        </AppText>
                      </View>
                    )}
                  </Fragment>
                );
              })}
            </>
          )}
          {typers.length > 0 && (
            <View style={styles.typingRow}>
              {firstTyper ? <PersonAvatar id={firstTyper.id} source={firstTyper.avatar} name={firstTyper.name} size={THEIR_AVATAR} /> : <View style={{ width: THEIR_AVATAR }} />}
              <TypingDots label={`${listNames(typingNames)} ${typingNames.length === 1 ? 'is' : 'are'} typing`} />
            </View>
          )}
        </ScrollView>
        {awayFrom !== null && <ToLatest onPress={toLatest} newCount={newSinceAway} />}
      </View>

      <ErrorMessage error={error} />
      <Composer
        inputRef={input}
        value={text}
        onChange={(t) => {
          setText(t);
          typing(t);
        }}
        onSend={() => send({ text })}
        sending={sending > 0}
        placeholder={g ? `Message ${g.name}` : 'Message'}
        onGif={() => setPickingGif(true)}
        replyingTo={replyTo ? quote(replyTo) : null}
        onCancelReply={() => setReplyTo(null)}
      />

      <MessageMenu
        message={menuFor}
        friendFirst=""
        group
        onClose={() => setMenuFor(null)}
        onUnsend={(m) => unsend(m as GroupMessage)}
        onReply={(m) => startReply(m as GroupMessage)}
        onReact={(m, emoji) => react(m as GroupMessage, emoji)}
        myReaction={menuFor?.reactions.find((r) => r.isYou)?.emoji ?? null}
        onReport={(m) => setReporting(m as GroupMessage)}
      />
      <ReportSheet
        target={reporting?.sender ? { kind: 'group_message', userId: reporting.sender.id, name: reporting.sender.name, itemId: reporting.id, snapshot: reporting.body ?? reporting.gif?.title ?? undefined } : null}
        onClose={() => setReporting(null)}
        onBlocked={() => latest.reload()}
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

// your reaction swapped in (or taken out) before the reload confirms it
function withMine(reactions: MessageReaction[], emoji: string | null): MessageReaction[] {
  const others = reactions.filter((r) => !r.isYou);
  return emoji ? [...others, { userId: 'you', name: 'You', emoji, isYou: true }] : others;
}

// a message in a line, for "Replying to Ryan: …"
function oneLine(m: GroupMessage): string {
  if (m.unsent) return 'Unsent message';
  switch (m.kind) {
    case 'gif': return 'GIF';
    case 'plan': return 'Plan invite';
    case 'post': return 'Timelapse';
    case 'recap': return 'Weekly recap';
    default: return m.body ?? '';
  }
}

// "Ryan joined", "You named the group “bome”", "Carol locked in at Van Pelt": small, centered,
// between messages. Study updates start with the app's own marks, in its greens: a dot when someone
// locks in (like the "studying now" dot on faces), a check when they finish.
function EventLine({ message: m }: { message: GroupMessage }) {
  const colors = useColors();
  const who = m.fromMe ? 'You' : (m.sender?.name ?? 'Someone').split(' ')[0];
  const activity = m.kind === 'activity';
  const finished = activity && m.body?.startsWith('finished');
  return (
    <View style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, maxWidth: '86%' }}>
      {activity && (finished
        ? <Ionicons name="checkmark-circle" size={14} color={colors.sage} aria-hidden />
        : <View aria-hidden style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.sage }} />)}
      <AppText size={12} color={colors.mutedStrong} style={{ textAlign: 'center', flexShrink: 1 }}>
        {activity ? <AppText weight="semibold" size={12} color={colors.mutedStrong}>{who}</AppText> : who} {m.body}
      </AppText>
    </View>
  );
}

// Monday’s recap: "Last week: 41h together. Ryan won with 9h 20m, Carol’s up 3h. 12-day streak."
function RecapCard({ message: m, onMenu }: { message: GroupMessage; onMenu: () => void }) {
  const colors = useColors();
  const styles = useChatStyles();
  const counts = new Map<string, number>();
  m.reactions.forEach((r) => counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + 1));
  return (
    <Pressable onLongPress={onMenu} onPress={onMenu} delayLongPress={350} accessibilityRole="button" accessibilityLabel={`Weekly recap. ${m.body}. React.`} style={styles.recap}>
      <AppText weight="bold" size={12} color={colors.mutedStrong}>
        Weekly recap
      </AppText>
      <AppText size={15} style={{ textAlign: 'center' }}>
        {m.body}
      </AppText>
      {counts.size > 0 && (
        <AppText size={13} color={colors.mutedStrong}>
          {[...counts].map(([emoji, n]) => `${emoji}${n > 1 ? ` ${n}` : ''}`).join('  ')}
        </AppText>
      )}
    </Pressable>
  );
}

// The top of the chat: the group, big, and a way to its page. In a new group it's all there is.
function GroupIntro({ group, others }: { group: Group; others: number }) {
  const colors = useColors();
  const styles = useChatStyles();
  return (
    <View style={styles.intro}>
      <GroupAvatar group={group} size={96} />
      <AppText weight="bold" size={20} style={{ marginTop: 10, textAlign: 'center' }}>
        {group.name}
      </AppText>
      <AppText size={14} color={colors.mutedStrong}>
        {others > 0 ? `You and ${others} ${others === 1 ? 'other' : 'others'}` : 'Just you so far'}
      </AppText>
      <Squishy onPress={() => openGroup(group.id)} squish={0.94} accessibilityRole="link" accessibilityLabel={`View ${group.name}`} style={styles.viewProfile}>
        <AppText weight="semibold" size={14}>
          View group
        </AppText>
      </Squishy>
    </View>
  );
}
