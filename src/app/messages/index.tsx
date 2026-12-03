import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Heading } from '@/components/Heading';
import { BackButton, IconButton } from '@/components/IconButton';
import { Screen } from '@/components/Screen';
import { makeStyles, size, useColors } from '@/constants/theme';
import { getConversations, getFriends } from '@/lib/api';
import { useLiveMessages } from '@/lib/live';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import type { Conversation } from '@/types';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

const openChat = (friendId: string) => router.push({ pathname: '/messages/[id]', params: { id: friendId } });

// Messages (Friends tab → the chat bubble): your chats, newest first. Bold with a dot = unread.
// "New message" picks any friend.
export default function Messages() {
  const colors = useColors();
  const chats = useApi(getConversations);
  const refresh = usePullToRefresh([chats]);
  const [picking, setPicking] = useState(false);
  useLiveMessages(chats.reload);

  return (
    <Screen scroll desktopWidth="detail" style={{ paddingTop: 8 }} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <BackButton />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Heading mobileSize={size.logo}>Messages</Heading>
        <IconButton icon="create-outline" iconSize={28} label="New message" onPress={() => setPicking(true)} />
      </View>

      {chats.error ? (
        <ErrorMessage error={chats.error} onRetry={chats.reload} />
      ) : !chats.data ? (
        <ActivityIndicator color={colors.forest} style={{ marginTop: 24 }} />
      ) : chats.data.length === 0 ? (
        <AppText color={colors.mutedStrong}>
          No messages yet. Tap the pencil to message a friend. When someone invites you to a plan, it shows up here too.
        </AppText>
      ) : (
        <View>
          {chats.data.map((c) => <ChatRow key={c.friend.id} chat={c} />)}
        </View>
      )}

      <FriendPicker visible={picking} onClose={() => setPicking(false)} />
    </Screen>
  );
}

function ChatRow({ chat: c }: { chat: Conversation }) {
  const colors = useColors();
  const styles = useStyles();
  const unread = c.unread > 0;
  return (
    <Pressable
      onPress={() => openChat(c.friend.id)}
      accessibilityRole="button"
      accessibilityLabel={`${c.friend.name}${unread ? `, ${c.unread} unread` : ''}: ${c.preview}, ${c.ago}`}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <Avatar source={c.friend.avatar} size={52} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <AppText weight="bold" size={16} numberOfLines={1} style={{ flex: 1 }}>
            {c.friend.name}
          </AppText>
          <AppText size={13} color={colors.mutedStrong}>
            {c.ago}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <AppText size={14} weight={unread ? 'bold' : 'regular'} color={unread ? colors.forest : colors.mutedStrong} numberOfLines={1} style={{ flex: 1 }}>
            {c.preview}
          </AppText>
          {unread && <View style={styles.dot} />}
        </View>
      </View>
    </Pressable>
  );
}

// "New message": your friends, A to Z
function FriendPicker({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const colors = useColors();
  const styles = useStyles();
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
              <Pressable
                key={f.id}
                onPress={() => {
                  onClose();
                  openChat(f.id);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Message ${f.name}`}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
              >
                <Avatar source={f.avatar} size={40} />
                <View style={{ flex: 1 }}>
                  <AppText weight="semibold" size={16} numberOfLines={1}>
                    {f.name}
                  </AppText>
                  {f.username && (
                    <AppText size={13} color={colors.mutedStrong}>
                      @{f.username}
                    </AppText>
                  )}
                </View>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
}));
