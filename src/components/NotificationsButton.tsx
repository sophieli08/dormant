import { AppText } from '@/components/AppText';
import { GlassButton } from '@/components/GlassButton';
import Ionicons from '@/components/Ionicons';
import { makeStyles, useColors } from '@/constants/theme';
import { useNotifications } from '@/lib/notifications';
import { slide, warmScreen } from '@/lib/slide';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

// Home, top right, left of Messages: a bell that opens Notifications (sliding in, like Messages).
// The same plain glass as the Messages button, with a red count of what's new.
// the page and a post's page (where a notification goes), loaded ahead of the first tap
const notificationsScreen = () => import('@/app/notifications');
const postScreen = () => import('@/app/post/[id]');

export function NotificationsButton({ size = 58 }: { size?: number }) {
  const colors = useColors();
  const styles = useStyles();
  const { unread } = useNotifications();
  const disc = size - 10;
  // the page and a post's page (where a notification goes) are ready before the first tap
  useEffect(() => {
    const stops = [warmScreen(notificationsScreen), warmScreen(postScreen)];
    return () => stops.forEach((stop) => stop());
  }, []);
  return (
    <View>
      <GlassButton onPress={() => slide('forward', () => router.navigate('/notifications'))} label={unread ? `Notifications, ${unread} new` : 'Notifications'} size={size}
        badge={unread > 0 && (
          <View style={styles.badge} pointerEvents="none">
            <AppText weight="bold" size={12} color="#FFFFFF" style={{ fontVariant: ['tabular-nums'] }}>
              {unread > 9 ? '9+' : unread}
            </AppText>
          </View>
        )}
      >
        <View style={[styles.disc, { width: disc, height: disc, borderRadius: disc / 2 }]}>
          <Ionicons name="notifications-outline" size={Math.round(disc * 0.5)} color={colors.forest} />
        </View>
      </GlassButton>
    </View>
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
