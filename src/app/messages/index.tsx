import { slide, useSlideTarget } from '@/lib/slide';
import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { DevBadge } from '@/components/DevBadge';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Heading } from '@/components/Heading';
import { BackButton, IconButton } from '@/components/IconButton';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Screen } from '@/components/Screen';
import { SearchBar } from '@/components/SearchBar';
import { makeStyles, screenPadding, size, squircle, useColors } from '@/constants/theme';
import { getConversations, getFriends, getMessages, getPerson } from '@/lib/api';
import { useLiveMessages, useLiveSessions } from '@/lib/live';
import { prefetch, useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { Conversation, Friend } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

const openChat = (friendId: string) => slide('forward', () => router.push({ pathname: '/messages/[id]', params: { id: friendId } }));
const firstName = (name: string) => name.split(' ')[0];
const isStudying = (f: Friend) => f.studyingForMin !== undefined;

// Messages (Home → the chat bubble):
//   - search your friends
//   - a row of your friends across the top, the ones studying now first, with where they are in a
//     little bubble over their photo
//   - your chats, newest first, the time on the right; unread ones are bold with a count. Tap the
//     photo for their profile, anywhere else on the row for the chat.
// The pencil (or "Send message" when there are no chats yet) starts a chat with any friend.
export default function Messages() {
  useSlideTarget();
  const colors = useColors();
  const chats = useApi(getConversations, [], 'conversations');
  const friends = useApi(getFriends, [], 'friends');
  const refresh = usePullToRefresh([chats, friends]);
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState('');
  useLiveMessages(chats.reload);
  useLiveSessions(friends.reload);

  // your most recent chats open straight away: load them now (same names as the chat screen's)
  const recent = (chats.data ?? []).slice(0, 4).map((c) => c.friend.id).join(',');
  useEffect(() => {
    if (!recent) return;
    for (const id of recent.split(',')) {
      prefetch('person', [id], () => getPerson(id));
      prefetch('messages', [id], () => getMessages(id));
    }
  }, [recent]);

  const q = search.trim().toLowerCase();
  const matches = (friends.data ?? []).filter(
    (f) => f.name.toLowerCase().includes(q) || f.username?.toLowerCase().includes(q),
  );
  // studying now first, then A to Z (getFriends is already A to Z)
  const strip = [...(friends.data ?? [])].sort((a, b) => Number(isStudying(b)) - Number(isStudying(a)));

  return (
    <Screen scroll desktopWidth="detail" style={{ paddingTop: 8, gap: 14 }} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <BackButton onPress={() => slide('back', () => router.back())} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Heading mobileSize={size.logo}>Messages</Heading>
        <IconButton icon="create-outline" iconSize={28} label="New message" onPress={() => setPicking(true)} />
      </View>
      <SearchBar value={search} onChangeText={setSearch} placeholder="Search friends" />

      {q ? (
        // searching: friends whose name or @username matches
        friends.error ? (
          <ErrorMessage error={friends.error} onRetry={friends.reload} />
        ) : !friends.data ? (
          <ActivityIndicator color={colors.forest} style={{ marginTop: 24 }} />
        ) : matches.length === 0 ? (
          <AppText size={14} color={colors.mutedStrong}>
            No friends match “{search.trim()}”.
          </AppText>
        ) : (
          <View>
            {matches.map((f) => <FriendRow key={f.id} friend={f} onPress={() => openChat(f.id)} />)}
          </View>
        )
      ) : (
        <>
          {strip.length > 0 && <FriendStrip friends={strip} />}

          {chats.error ? (
            <ErrorMessage error={chats.error} onRetry={chats.reload} />
          ) : !chats.data ? (
            <ActivityIndicator color={colors.forest} style={{ marginTop: 24 }} />
          ) : chats.data.length === 0 ? (
            <EmptyInbox onStart={() => setPicking(true)} />
          ) : (
            <View>
              <AppText weight="bold" size={16} style={{ marginBottom: 4 }}>
                Messages
              </AppText>
              {chats.data.map((c) => <ChatRow key={c.friend.id} chat={c} />)}
            </View>
          )}
        </>
      )}

      <FriendPicker visible={picking} onClose={() => setPicking(false)} />
    </Screen>
  );
}

// Your friends side by side, scrolling sideways. Tap one to message them.
function FriendStrip({ friends }: { friends: Friend[] }) {
  const colors = useColors();
  const styles = useStyles();
  // room for the "where they're studying" bubbles only when someone is studying
  const anyStudying = friends.some(isStudying);
  return (
    // runs right to the screen's edges, so it scrolls under them
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -screenPadding }} contentContainerStyle={{ gap: 2, paddingHorizontal: screenPadding - 4 }}>
      {friends.map((f) => {
        const studying = isStudying(f);
        return (
          // the photo is the button (glass, squishes); the bubble and name are just labels
          <View key={f.id} style={styles.stripItem}>
            {/* the bubble over their photo, like a note: where they're studying */}
            {anyStudying && (
              <View style={[styles.note, !studying && { opacity: 0 }]} aria-hidden>
                <AppText size={11} numberOfLines={2} style={{ textAlign: 'center' }}>
                  {studying ? (f.studyingAt ?? 'Studying') : ' '}
                </AppText>
              </View>
            )}
            <PersonAvatar
              id={f.id}
              source={f.avatar}
              name={f.name}
              size={64}
              online={studying}
              onPress={() => openChat(f.id)}
              label={`Message ${f.name}${studying ? `, studying${f.studyingAt ? ` at ${f.studyingAt}` : ''} now` : ''}`}
            />
            <AppText size={12} color={colors.mutedStrong} numberOfLines={1} style={{ marginTop: 6 }} aria-hidden>
              {firstName(f.name)}
            </AppText>
          </View>
        );
      })}
    </ScrollView>
  );
}

function ChatRow({ chat: c }: { chat: Conversation }) {
  const colors = useColors();
  const styles = useStyles();
  const unread = c.unread > 0;
  return (
    <View style={styles.row}>
      {/* the photo opens their profile; the rest of the row opens the chat */}
      <PersonAvatar id={c.friend.id} source={c.friend.avatar} name={c.friend.name} size={56} />
      <Pressable
        onPress={() => openChat(c.friend.id)}
        accessibilityRole="button"
        accessibilityLabel={`Chat with ${c.friend.name}${unread ? `, ${c.unread} unread` : ''}: ${c.preview}, ${c.ago}`}
        style={({ pressed }) => [styles.rowText, pressed && { opacity: 0.6 }]}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          {/* name, and when, on the right */}
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <AppText weight={unread ? 'bold' : 'semibold'} size={16} numberOfLines={1} style={{ flex: 1 }}>
              {c.friend.name}
              <DevBadge id={c.friend.id} size={15} />
            </AppText>
            <AppText size={12} weight={unread ? 'bold' : 'regular'} color={unread ? colors.primary : colors.mutedStrong}>
              {c.ago}
            </AppText>
          </View>
          {/* the last message, and how many you haven't read */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <AppText size={14} weight={unread ? 'semibold' : 'regular'} color={unread ? colors.forest : colors.mutedStrong} numberOfLines={1} style={{ flex: 1 }}>
              {c.preview}
            </AppText>
            {unread && (
              <View style={styles.count}>
                <AppText weight="bold" size={11} color={colors.onPrimary}>
                  {c.unread > 99 ? '99+' : c.unread}
                </AppText>
              </View>
            )}
          </View>
        </View>
      </Pressable>
    </View>
  );
}

// No chats yet: a big paper plane in a circle, and a button to start one.
function EmptyInbox({ onStart }: { onStart: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name="paper-plane-outline" size={44} color={colors.forest} style={{ marginLeft: -4 }} aria-hidden />
      </View>
      <AppText weight="bold" size={20} style={{ textAlign: 'center' }}>
        Your messages
      </AppText>
      <AppText size={14} color={colors.mutedStrong} style={{ textAlign: 'center', maxWidth: 280 }}>
        Send a message to a friend. Plan invites show up here too.
      </AppText>
      <View style={{ marginTop: 8, alignSelf: 'stretch', alignItems: 'center' }}>
        <View style={{ minWidth: 200 }}>
          <Button title="Send message" onPress={onStart} />
        </View>
      </View>
    </View>
  );
}

function FriendRow({ friend: f, onPress }: { friend: Friend; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.row}>
      {/* photo and name side by side, both open the chat (not one inside the other: no button in a button) */}
      <PersonAvatar id={f.id} source={f.avatar} name={f.name} size={44} onPress={onPress} label={`Message ${f.name}`} />
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Message ${f.name}`}
        style={({ pressed }) => [{ flex: 1, alignSelf: 'stretch', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
      >
        <AppText weight="semibold" size={16} numberOfLines={1}>
          {f.name}
          <DevBadge id={f.id} size={15} />
        </AppText>
        {f.username && (
          <AppText size={13} color={colors.mutedStrong}>
            @{f.username}
          </AppText>
        )}
      </Pressable>
    </View>
  );
}

// "New message": your friends, A to Z
function FriendPicker({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const colors = useColors();
  const { height } = useWindowDimensions();
  const friends = useApi(() => (visible ? getFriends() : Promise.resolve(null)), [visible]);
  return (
    <BottomSheet visible={visible} title="New message" onClose={onClose}>
      <View style={{ height: Math.round(height * 0.5) }}>
        {friends.error ? (
          <ErrorMessage error={friends.error} onRetry={friends.reload} />
        ) : !friends.data ? (
          <ActivityIndicator color={colors.forest} style={{ marginTop: 16 }} />
        ) : friends.data.length === 0 ? (
          <AppText size={14} color={colors.mutedStrong}>
            Add friends first: you can message anyone you’re friends with.
          </AppText>
        ) : (
          <ScrollView showsVerticalScrollIndicator={false}>
            {friends.data.map((f) => (
              <FriendRow
                key={f.id}
                friend={f}
                onPress={() => {
                  onClose();
                  openChat(f.id);
                }}
              />
            ))}
          </ScrollView>
        )}
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  rowText: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch' },
  count: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  stripItem: { width: 72, alignItems: 'center' }, // 64pt photo: about 10pt between photos
  note: {
    height: 36,
    maxWidth: 72,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: -4,
    zIndex: 1,
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    ...squircle(14),
  },
  empty: { alignItems: 'center', gap: 8, paddingTop: 48 },
  emptyIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    borderColor: colors.forest,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
}));
