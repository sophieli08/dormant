import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { DevBadge } from '@/components/DevBadge';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Heading } from '@/components/Heading';
import { BackButton, IconButton } from '@/components/IconButton';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Screen } from '@/components/Screen';
import { SearchBar } from '@/components/SearchBar';
import { makeStyles, size, squircle, useColors } from '@/constants/theme';
import { getConversations, getFriends } from '@/lib/api';
import { useLiveMessages, useLiveSessions } from '@/lib/live';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { Conversation, Friend } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

const openChat = (friendId: string) => router.push({ pathname: '/messages/[id]', params: { id: friendId } });
const firstName = (name: string) => name.split(' ')[0];
const isStudying = (f: Friend) => f.studyingForMin !== undefined;

// Messages (Home → the chat bubble), laid out like Instagram's inbox:
//   - search your friends
//   - a row of your friends across the top, the ones studying now first, with where they are in a
//     little bubble over their photo
//   - your chats, newest first: bold with a dot = unread. Tap the photo for their profile, anywhere
//     else on the row for the chat.
// The pencil (or "Send message" when there are no chats yet) starts a chat with any friend.
export default function Messages() {
  const colors = useColors();
  const chats = useApi(getConversations);
  const friends = useApi(getFriends);
  const refresh = usePullToRefresh([chats, friends]);
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState('');
  useLiveMessages(chats.reload);
  useLiveSessions(friends.reload);

  const q = search.trim().toLowerCase();
  const matches = (friends.data ?? []).filter(
    (f) => f.name.toLowerCase().includes(q) || f.username?.toLowerCase().includes(q),
  );
  // studying now first, then A to Z (getFriends is already A to Z)
  const strip = [...(friends.data ?? [])].sort((a, b) => Number(isStudying(b)) - Number(isStudying(a)));

  return (
    <Screen scroll desktopWidth="detail" style={{ paddingTop: 8, gap: 14 }} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <BackButton />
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
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -4 }} contentContainerStyle={{ gap: 4, paddingHorizontal: 4 }}>
      {friends.map((f) => {
        const studying = isStudying(f);
        return (
          <Pressable
            key={f.id}
            onPress={() => openChat(f.id)}
            accessibilityRole="button"
            accessibilityLabel={`Message ${f.name}${studying ? `, studying${f.studyingAt ? ` at ${f.studyingAt}` : ''} now` : ''}`}
            style={({ pressed }) => [styles.stripItem, pressed && { opacity: 0.6 }]}
          >
            {/* the bubble over their photo, like a note: where they're studying */}
            <View style={[styles.note, !studying && { opacity: 0 }]} aria-hidden>
              <AppText size={11} numberOfLines={2} style={{ textAlign: 'center' }}>
                {studying ? (f.studyingAt ?? 'Studying') : ' '}
              </AppText>
            </View>
            <Avatar source={f.avatar} size={64} online={studying} />
            <AppText size={12} color={colors.mutedStrong} numberOfLines={1} style={{ marginTop: 6 }}>
              {firstName(f.name)}
            </AppText>
          </Pressable>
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
      <PersonAvatar id={c.friend.id} source={c.friend.avatar} name={c.friend.name} size={56} plain />
      <Pressable
        onPress={() => openChat(c.friend.id)}
        accessibilityRole="button"
        accessibilityLabel={`Chat with ${c.friend.name}${unread ? `, ${c.unread} unread` : ''}: ${c.preview}, ${c.ago}`}
        style={({ pressed }) => [styles.rowText, pressed && { opacity: 0.6 }]}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText weight={unread ? 'bold' : 'regular'} size={16} numberOfLines={1}>
            {c.friend.name}
            <DevBadge id={c.friend.id} size={15} />
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <AppText size={14} weight={unread ? 'bold' : 'regular'} color={unread ? colors.forest : colors.mutedStrong} numberOfLines={1} style={{ flexShrink: 1 }}>
              {c.preview}
            </AppText>
            <AppText size={14} color={colors.mutedStrong}>
              {' · '}
              {c.ago}
            </AppText>
          </View>
        </View>
        {unread && <View style={styles.dot} />}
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
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Message ${f.name}`}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <Avatar source={f.avatar} size={44} />
      <View style={{ flex: 1 }}>
        <AppText weight="semibold" size={16} numberOfLines={1}>
          {f.name}
          <DevBadge id={f.id} size={15} />
        </AppText>
        {f.username && (
          <AppText size={13} color={colors.mutedStrong}>
            @{f.username}
          </AppText>
        )}
      </View>
    </Pressable>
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
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.primary },
  stripItem: { width: 80, alignItems: 'center' },
  note: {
    height: 36,
    maxWidth: 80,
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
