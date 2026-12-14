import { Loading } from '@/components/Loading';
import { EmptyState } from '@/components/EmptyState';
import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Heading } from '@/components/Heading';
import { BackButton } from '@/components/IconButton';
import { NotificationRow } from '@/components/NotificationRow';
import { Screen } from '@/components/Screen';
import { makeStyles, size } from '@/constants/theme';
import { markAllNotificationsRead, refreshNotifications, useNotifications, useWatchNotifications } from '@/lib/notifications';
import { useSlideTarget } from '@/lib/slide';
import { Fragment, useEffect, useState } from 'react';
import { View } from 'react-native';

// The bell on Home: everything for you, newest first, like Instagram's notifications. Comments,
// replies, likes on your comments, reactions to your timelapses, friend requests (with Accept) and
// accepted requests. Opening it marks everything read: the ones that were new are under "New"
// while you're here. Slides in from the right, like Messages (src/lib/slide.ts).
export default function Notifications() {
  useSlideTarget();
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
        <BackButton />
        <Heading mobileSize={size.logo}>Notifications</Heading>
      </View>

      {error && !notes ? (
        <ErrorMessage error={error} onRetry={refreshNotifications} />
      ) : !notes ? (
        <Loading />
      ) : notes.length === 0 ? (
        <EmptyState icon="notifications-outline" title="No notifications yet" body="Friend requests, comments and invites show up here." />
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
  header: { gap: 16, paddingBottom: 8 }, // the rows below sit with no gap, so the header brings its own
  section: { paddingTop: 12 },
  sectionTitle: { paddingVertical: 6 },
  divider: { height: 1, marginLeft: 56, backgroundColor: colors.line },
}));
