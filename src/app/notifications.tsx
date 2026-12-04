import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { BackButton } from '@/components/IconButton';
import Ionicons from '@/components/Ionicons';
import { NotificationRow } from '@/components/NotificationRow';
import { Screen } from '@/components/Screen';
import { makeStyles, useColors } from '@/constants/theme';
import { markAllNotificationsRead, refreshNotifications, useNotifications, useWatchNotifications } from '@/lib/notifications';
import { slide, useSlideTarget } from '@/lib/slide';
import { router } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

// The bell on Home: everything for you, newest first, like Instagram's notifications. Comments,
// replies, likes on your comments, reactions to your timelapses, friend requests (with Accept) and
// accepted requests. Opening it marks everything read: the ones that were new are under "New"
// while you're here. Slides in from the right, like Messages (src/lib/slide.ts).
export default function Notifications() {
  useSlideTarget();
  const colors = useColors();
  const styles = useStyles();
  const { notes, error } = useNotifications();
  // Load (and listen) here too: opened straight from a link or a reload, there's no tab bar doing it,
  // and the page used to spin forever. With the tab bar there, the requests are shared.
  useWatchNotifications();
  const [refreshing, setRefreshing] = useState(false);

  // Unread when you got here (or arriving while you're here): "New". Remembered for this visit,
  // since they're marked read straight away.
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const arriving = notes?.filter((n) => n.unread && !fresh.has(n.id)) ?? [];
  if (arriving.length) setFresh(new Set([...fresh, ...arriving.map((n) => n.id)]));
  const anyUnread = notes?.some((n) => n.unread);
  useEffect(() => {
    if (anyUnread) markAllNotificationsRead();
  }, [anyUnread]);

  const back = () => slide('back', () => (router.canGoBack() ? router.back() : router.replace('/')));
  const newOnes = notes?.filter((n) => fresh.has(n.id)) ?? [];
  const earlier = notes?.filter((n) => !fresh.has(n.id)) ?? [];

  async function refresh() {
    setRefreshing(true);
    await refreshNotifications();
    setRefreshing(false);
  }

  return (
    <Screen scroll desktopWidth="detail" style={{ paddingTop: 8, gap: 0 }} onRefresh={refresh} refreshing={refreshing}>
      <View style={styles.header}>
        <BackButton onPress={back} />
        <AppText weight="bold" size={20}>
          Notifications
        </AppText>
      </View>

      {error && !notes ? (
        <ErrorMessage error={error} onRetry={refreshNotifications} />
      ) : !notes ? (
        <ActivityIndicator color={colors.forest} style={{ marginTop: 32 }} />
      ) : notes.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="notifications-outline" size={40} color={colors.sage} />
          <AppText weight="bold" size={17}>
            Nothing yet
          </AppText>
          <AppText size={14} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
            Comments, likes, reactions and friend requests show up here.
          </AppText>
        </View>
      ) : (
        <>
          {[['New', newOnes], ['Earlier', earlier]].map(([title, list]) =>
            (list as typeof notes).length ? (
              <View key={title as string} style={styles.section}>
                <AppText weight="bold" size={16} style={styles.sectionTitle}>
                  {title as string}
                </AppText>
                {(list as typeof notes).map((n, i) => (
                  <Fragment key={n.id}>
                    {i > 0 && <View style={styles.divider} />}
                    <NotificationRow note={{ ...n, unread: fresh.has(n.id) }} />
                  </Fragment>
                ))}
              </View>
            ) : null,
          )}
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 8 },
  section: { paddingTop: 12 },
  sectionTitle: { paddingVertical: 6 },
  divider: { height: 1, marginLeft: 56, backgroundColor: colors.line },
  empty: { alignItems: 'center', gap: 8, paddingTop: 64, paddingHorizontal: 32 },
}));
