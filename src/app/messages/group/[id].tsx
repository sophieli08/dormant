import { slide, useSlideTarget } from '@/lib/slide';
import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { GroupAvatar } from '@/components/groups/GroupAvatar';
import { BackButton } from '@/components/IconButton';
import { Bubble, Composer, GAP_FOR_TIME, gap, sameGroup, ShowEarlier, THEIR_AVATAR, TimePill, ToLatest, useChatStyles } from '@/components/messages/ChatParts';
import { GifSheet } from '@/components/messages/GifSheet';
import { MessageMenu } from '@/components/messages/MessageMenu';
import { TypingDots } from '@/components/messages/TypingDots';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Screen } from '@/components/Screen';
import { Squishy } from '@/components/Squishy';
import { useColors } from '@/constants/theme';
import { getGroup, getGroupMessages, getMyProfile, markGroupRead, MESSAGE_PAGE, sendGroupGif, sendGroupMessage, unsendGroupMessage } from '@/lib/api';
import { useLiveMessages, useLiveNotifications } from '@/lib/live';
import { listNames } from '@/lib/plans';
import { useGroupTyping } from '@/lib/typing';
import { useApi } from '@/lib/useApi';
import type { Gif, Group, GroupMessage } from '@/types';
import { router, useLocalSearchParams } from 'expo-router';
import { ComponentRef, Fragment, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';

const openGroup = (id: string) => router.push({ pathname: '/group/[id]', params: { id } });

// A group chat: the same bubbles as a one-to-one chat (components/messages/ChatParts.tsx), with
// everyone's first name over their messages and their photo by the last one, small lines for what
// happened in the group ("Ryan joined", "Sophie named the group “bome”"), and plan cards for the
// group's plans, answered right here. The header opens the group's page.
// Hold your own message (or hover it and click ⋯) to unsend it for everyone.
export default function GroupChat() {
  useSlideTarget();
  const colors = useColors();
  const styles = useChatStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useApi(() => getGroup(id), [id], 'group');
  const latest = useApi(() => getGroupMessages(id), [id], 'group-messages');
  const me = useApi(() => getMyProfile(), [], 'my-profile');
  const [earlier, setEarlier] = useState<GroupMessage[]>([]);
  const [hasEarlier, setHasEarlier] = useState(true);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [sent, setSent] = useState<GroupMessage[]>([]); // yours, shown before the reload brings them back
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<Error>();
  const [pickingGif, setPickingGif] = useState(false);
  const [menuFor, setMenuFor] = useState<GroupMessage | null>(null);
  const [unsent, setUnsent] = useState<Set<string>>(new Set()); // shown right away; the reload confirms it
  const { typers, typing } = useGroupTyping(id, me.data?.name.split(' ')[0] ?? '');
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const stickToBottom = useRef(true);
  const [knownIds, setKnownIds] = useState<Set<string> | null>(null);
  const [awayFrom, setAwayFrom] = useState<number | null>(null);

  useLiveMessages(latest.reload);
  useLiveNotifications(group.reload); // someone joined or left: names and the header

  useEffect(() => {
    if (latest.data) markGroupRead(id).catch(() => {});
  }, [latest.data, id]);

  const loaded = latest.data ?? [];
  const loadedIds = new Set([...earlier, ...loaded].map((m) => m.id));
  const messages = [...earlier, ...loaded, ...sent.filter((m) => !loadedIds.has(m.id))]
    .map((m) => (unsent.has(m.id) ? { ...m, unsent: true, body: null, gif: null } : m));
  if (latest.data && knownIds === null) setKnownIds(new Set(latest.data.map((m) => m.id)));
  const newSinceAway = awayFrom === null ? 0 : messages.filter((m, i) => i >= awayFrom && !m.fromMe).length;
  const atStart = !hasEarlier || loaded.length + earlier.length < MESSAGE_PAGE;
  const g = group.data;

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
    try {
      const page = await getGroupMessages(id, oldest.at);
      setKnownIds((k) => new Set([...(k ?? []), ...page.map((m) => m.id)]));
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
    if ('text' in what) typing('');
    try {
      const message = 'gif' in what ? await sendGroupGif(id, what.gif) : await sendGroupMessage(id, what.text);
      setSent((s) => [...s, message]);
      if ('text' in what) setText('');
    } catch (e) {
      setError(e as Error);
    } finally {
      setSending(false);
    }
  }

  async function unsend(m: GroupMessage) {
    setUnsent((u) => new Set(u).add(m.id));
    setError(undefined);
    try {
      await unsendGroupMessage(m.id);
    } catch (e) {
      setUnsent((u) => {
        const next = new Set(u);
        next.delete(m.id);
        return next;
      });
      setError(e as Error);
    }
  }

  // hold a message: copy a text, or unsend your own (nothing to do on others' GIFs and cards)
  const hasMenu = (m: GroupMessage) => !m.unsent && (m.kind === 'text' || (m.fromMe && m.kind === 'gif'));

  if (group.error && !g) {
    return (
      <Screen style={{ paddingTop: 8 }}>
        <BackButton onPress={() => slide('back', () => router.back())} />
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
        <BackButton onPress={() => slide('back', () => router.back())} />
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
                if (m.kind === 'event') {
                  return (
                    <Fragment key={m.id}>
                      {showTime && <TimePill at={m.at} />}
                      <EventLine message={m} />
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
                      sender={m.sender}
                      showName
                      group
                      joinsBefore={joinsBefore}
                      joinsAfter={joinsAfter}
                      slideIn={knownIds !== null && !knownIds.has(m.id)}
                      onMenu={() => hasMenu(m) && setMenuFor(m)}
                    />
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
        sending={sending}
        placeholder={g ? `Message ${g.name}` : 'Message'}
        onGif={() => setPickingGif(true)}
      />

      <MessageMenu message={menuFor} friendFirst="" group onClose={() => setMenuFor(null)} onUnsend={(m) => unsend(m as GroupMessage)} />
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

// "Ryan joined", "You named the group “bome”": small, centered, between messages
function EventLine({ message: m }: { message: GroupMessage }) {
  const colors = useColors();
  const who = m.fromMe ? 'You' : m.sender.name.split(' ')[0];
  return (
    <AppText size={12} color={colors.mutedStrong} style={{ alignSelf: 'center', textAlign: 'center', marginTop: 10, maxWidth: '86%' }}>
      {who} {m.body}
    </AppText>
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
