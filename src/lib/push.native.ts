// Push notifications in the iOS app (20261209000113_push_notifications.sql sends them): asks once
// you're logged in, saves this phone's token for your account, and opens the right screen when you
// tap one (each push carries a url: a chat, a post, Notifications).
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { supabase } from './supabase';

async function register() {
  let { status, canAskAgain } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && canAskAgain) ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await supabase.rpc('save_push_token', { push_token: token, device_platform: 'ios' });
}

function open(response: Notifications.NotificationResponse | null) {
  const url = response?.notification.request.content.data?.url;
  if (typeof url === 'string' && url.startsWith('/')) router.push(url as never);
}

export function usePushNotifications(userId: string | undefined) {
  useEffect(() => {
    if (!userId) return;
    register().catch(() => {}); // no permission, a simulator, offline: no pushes, nothing else changes
    Notifications.getLastNotificationResponseAsync().then(open, () => {}); // opened from a push
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [userId]);
}
