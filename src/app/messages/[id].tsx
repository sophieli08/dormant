import { slide, useSlideTarget } from '@/lib/slide';
import { AppText } from '@/components/AppText';
import { ReportSheet } from '@/components/ReportSheet';
import { PersonAvatar } from '@/components/PersonAvatar';
import { DevBadge } from '@/components/DevBadge';
import { ErrorMessage } from '@/components/ErrorMessage';
import { BackButton, goBack } from '@/components/IconButton';
import { Bubble, Composer, GAP_FOR_TIME, gap, sameGroup, ShowEarlier, THEIR_AVATAR, TimePill, ToLatest, useChatStyles, useKeepSlidOut } from '@/components/messages/ChatParts';
import { GifSheet } from '@/components/LazySheets';
import { MessageMenu } from '@/components/messages/MessageMenu';
import { TypingDots } from '@/components/messages/TypingDots';
import { profileHref } from '@/components/PersonLink';
import { Screen } from '@/components/Screen';
import { Squishy } from '@/components/Squishy';
import { useColors } from '@/constants/theme';
import { deleteMessage, getFriendsStudying, getMessages, getPerson, markChatRead, MESSAGE_PAGE, sendGif, sendMessage, unsendMessage } from '@/lib/api';
import { inChatWith, useLiveMessages, useLiveSessions } from '@/lib/live';
import { useSeenAt } from '@/lib/seen';
import { whenOnScreen } from '@/lib/onScreen';
import { useTyping } from '@/lib/typing';
import { useApi } from '@/lib/useApi';
import type { Gif, Message } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { ComponentRef, Fragment, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ImageSourcePropType, Pressable, ScrollView, TextInput, View } from 'react-native';
import { attempt } from '@/lib/attempt';

// A chat with one friend. Their messages on the left with their photo by the last one in each
// group, yours on the right.
//   - the header says where they're studying right now, if they are
//   - the start of the chat shows who it's with (and is all there is in a new chat)
//   - days and times sit in small pills between messages
//   - ✓ Sent / ✓✓ Seen under your last message
//   - new messages slide in; scrolled up, a button takes you back down (with a count of new ones)
//   - type and the send button pops up; GIF is on the left
// Dots show while they're typing. Hold a message (or hover it and click ⋯) to copy, unsend or delete it.
// The bubbles, composer and the rest are shared with group chats (components/messages/ChatParts.tsx).
export default function Chat() {
  useSlideTarget();
  const colors = useColors();
  const styles = useChatStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const person = useApi(() => getPerson(id), [id], 'person');
  const latest = useApi(() => getMessages(id), [id], 'messages');
  const [earlier, setEarlier] = useState<Message[]>([]); // pages loaded with "Show earlier"
  useKeepSlidOut(latest.data, earlier, setEarlier);
  const [hasEarlier, setHasEarlier] = useState(true);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [sent, setSent] = useState<Message[]>([]); // yours, shown before the reload brings them back
  const [text, setText] = useState('');
  const [sending, setSending] = useState(0); // messages on their way
  const queue = useRef<Promise<void>>(Promise.resolve()); // they go out one by one, in order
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

  useLiveMessages(latest.reload, inChatWith(id)); // only this chat's messages
  useLiveSessions(studying.reload);

  // everything shown here counts as read, once you can see it (not in a hidden tab). Only when
  // there's a newer message: they hear about each read ("Seen"), and a reload with nothing new
  // shouldn't count as reading again.
  const newestId = latest.data?.[latest.data.length - 1]?.id;
  const markedId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!latest.data || markedId.current === (newestId ?? '')) return;
    return whenOnScreen(() => {
      markedId.current = newestId ?? '';
      markChatRead(id).catch(() => {});
    });
  }, [latest.data, newestId, id]);

  const loaded = latest.data ?? [];
  const loadedIds = new Set([...earlier, ...loaded].map((m) => m.id));
  const messages = [...earlier, ...loaded, ...sent.filter((m) => !loadedIds.has(m.id))]
    .filter((m) => changed[m.id] !== 'deleted')
    .map((m) => (changed[m.id] === 'unsent' ? { ...m, unsent: true, body: null, gif: null } : m));
  const first = person.data?.name.split(' ')[0] ?? '';
  const [reporting, setReporting] = useState<Message | null>(null);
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
    await attempt(async () => {
      const page = await getMessages(id, oldest.at);
      setKnownIds((k) => new Set([...(k ?? []), ...page.map((m) => m.id)])); // older ones don't slide in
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
    setSending((n) => n + 1);
    setError(undefined);
    stickToBottom.current = true;
    if ('text' in what) {
      typing(''); // stop their dots
      setText('');
    }
    queue.current = queue.current.then(async () => {
      await attempt(async () => {
        const message = 'gif' in what ? await sendGif(id, what.gif) : await sendMessage(id, what.text);
        setSent((s) => [...s, message]);
      }, (e) => {
        setError(e as Error);
        if ('text' in what) setText((t) => t || what.text);
      }, () => {
        setSending((n) => n - 1);
      });
    });
  }

  async function change(m: Message, to: 'unsent' | 'deleted') {
    setChanged((c) => ({ ...c, [m.id]: to }));
    setError(undefined);
    await attempt(async () => {
      await (to === 'unsent' ? unsendMessage(m.id) : deleteMessage(m.id));
    }, (e) => {
      setChanged((c) => {
        const rest = { ...c };
        delete rest[m.id];
        return rest;
      });
      setError(e as Error);
    });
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
        <BackButton onPress={() => slide('back', () => goBack('/messages'))} />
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
                <AppText size={12} weight="semibold" color={colors.mutedStrong} numberOfLines={1}>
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
            {atStart && person.data && (
              <ChatIntro id={id} name={person.data.name} username={person.data.username ?? null} avatar={person.data.avatar} />
            )}
            {!atStart && <ShowEarlier onPress={showEarlier} loading={loadingEarlier} />}
            {messages.map((m, i) => {
              const before = messages[i - 1];
              const after = messages[i + 1];
              const showTime = !before || gap(before, m) > GAP_FOR_TIME;
              const joinsBefore = !showTime && !!before && sameGroup(before, m);
              const joinsAfter = !!after && gap(m, after) <= GAP_FOR_TIME && sameGroup(m, after);
              return (
                <Fragment key={m.id}>
                  {showTime && <TimePill at={m.at} />}
                  <Bubble
                    message={m}
                    sender={person.data ? { id, name: person.data.name, avatar: person.data.avatar } : undefined}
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
        placeholder={first ? `Message ${first}` : 'Message'}
        onGif={() => setPickingGif(true)}
      />

      <MessageMenu
        message={menuFor}
        friendFirst={first}
        onClose={() => setMenuFor(null)}
        onUnsend={(m) => change(m, 'unsent')}
        onDelete={(m) => change(m, 'deleted')}
        onReport={setReporting}
      />
      <ReportSheet
        target={reporting ? { kind: 'message', userId: id, name: person.data?.name ?? 'this person', itemId: reporting.id, snapshot: reporting.body ?? reporting.gif?.title ?? undefined } : null}
        onClose={() => setReporting(null)}
        onBlocked={() => router.back()}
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

// The top of the chat: who it's with, big, and a way to their profile. In a new chat it's all there is.
function ChatIntro({ id, name, username, avatar }: { id: string; name: string; username: string | null; avatar: ImageSourcePropType }) {
  const colors = useColors();
  const styles = useChatStyles();
  return (
    <View style={styles.intro}>
      <PersonAvatar id={id} source={avatar} name={name} size={96} />
      <AppText weight="bold" size={20} style={{ marginTop: 10, textAlign: 'center' }}>
        {name}
        <DevBadge id={id} size={18} />
      </AppText>
      {username && (
        <AppText size={14} color={colors.mutedStrong}>
          @{username} · Friends on dormant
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

