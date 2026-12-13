import { slide, warmScreen } from '@/lib/slide';
import { AppText } from '@/components/AppText';
import { GlassButton } from '@/components/GlassButton';
import { makeStyles, useColors } from '@/constants/theme';
import { getConversations, getFriends } from '@/lib/api';
import { prefetch } from '@/lib/useApi';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// Home, top right, just left of your photo: opens Messages. The same glass as the profile button,
// with the icon right on the glass (no disc behind it). A red count
// shows how many chats have something you haven't read.
// Messages and a chat, loaded ahead of the first tap
const messagesScreen = () => import('@/app/messages');
const chatScreen = () => import('@/app/messages/[id]');

export function MessagesButton({ unread, size = 58 }: { unread: number; size?: number }) {
  const colors = useColors();
  const styles = useStyles();
  const disc = size - 10; // the profile photo's size inside its ring

  // Messages opens with your chats and friends already there: load them while you're on Home,
  // shortly after it opens, and again when a new message comes in (the unread count changes)
  useEffect(() => {
    const timer = setTimeout(() => {
      prefetch('conversations', [], getConversations);
      prefetch('friends', [], getFriends);
    }, 800);
    return () => clearTimeout(timer);
  }, [unread]);
  // the screens' code too, so the first tap slides straight away (Messages, then a chat)
  useEffect(() => {
    const stops = [warmScreen(messagesScreen), warmScreen(chatScreen)];
    return () => stops.forEach((stop) => stop());
  }, []);
  return (
    <View>
      <GlassButton onPress={() => slide('forward', () => router.navigate('/messages'))} label={unread ? `Messages, ${unread} unread` : 'Messages'} size={size}
        badge={unread > 0 && (
          <View style={styles.badge} pointerEvents="none">
            <AppText weight="bold" size={12} color="#FFFFFF" style={{ fontVariant: ['tabular-nums'] }}>
              {unread > 9 ? '9+' : unread}
            </AppText>
          </View>
        )}
      >
        <View style={[styles.disc, { width: disc, height: disc, borderRadius: disc / 2 }]}>
          <ChatBubble size={Math.round(disc * 0.54)} color={colors.forest} />
        </View>
      </GlassButton>
    </View>
  );
}

// One soft, rounded-rectangle speech bubble with a small tail at the bottom left.
// Also the icon on a friend's "Message …" button.
export function ChatBubble({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <Path
        d="M8.5 4h7a5.5 5.5 0 0 1 5.5 5.5v2a5.5 5.5 0 0 1-5.5 5.5H10.2l-3.1 2.6c-.45.38-1.1-.02-1-.6l.7-2.27a5.5 5.5 0 0 1-3.8-5.23v-2A5.5 5.5 0 0 1 8.5 4z"
        stroke={color}
        strokeWidth={1.9}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const useStyles = makeStyles((colors) => ({
  disc: { alignItems: 'center', justifyContent: 'center' }, // the icon sits right on the glass
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.error,
    borderWidth: 2,
    borderColor: colors.cream,
  },
}));
