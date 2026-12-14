import { readStreakSeen, saveStreakSeen } from '@/lib/streakSeen';
import { useRefreshOnReturn } from '@/lib/useRefreshOnReturn';
import { AddToHomeScreen, addToHomeScreenShowing } from '@/components/AddToHomeScreen';
import { DormPrompt } from '@/components/DormPrompt';
import { BryanPalettePicker } from '@/components/BryanPalettePicker';
import { AppText } from '@/components/AppText';
import { PersonAvatar } from '@/components/PersonAvatar';
import { DormantLogo } from '@/components/DormantMark';
import { AddPhotoBanner, addPhotoHidden } from '@/components/AddPhotoBanner';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { ErrorMessage } from '@/components/ErrorMessage';
import { FeedSection, useFeedRefresh } from '@/components/feed/FeedSection';
import { GlassButton } from '@/components/GlassButton';
import { Heading } from '@/components/Heading';
import { LockInCard, LockInPlaceholder } from '@/components/LockInCard';
import { LockedInCard } from '@/components/LockedInCard';
import { MessagesButton } from '@/components/messages/MessagesButton';
import { NotificationsButton } from '@/components/NotificationsButton';
import { Screen } from '@/components/Screen';
import { ScreenColumns } from '@/components/ScreenColumns';
import { SpotCard } from '@/components/SpotCard';
import { Squishy } from '@/components/Squishy';
import { StatCard } from '@/components/StatCard';
import { BRYAN_ACCOUNT_ID, desktopLayout, makeStyles, screenPadding, size, spacing, useColors } from '@/constants/theme';
import { freeUpPostedTimelapses, getActiveSession, getFriendsStudying, getHomeStats, getMyProfile, getSpots, getUnreadChats } from '@/lib/api';
import { usernameHref } from '@/lib/profileLink';
import { useAuth } from '@/lib/auth';
import { greeting } from '@/lib/daytime';
import { formatHours } from '@/lib/format';
import { useLiveMessages, useLiveSessions, useLiveSpotCounts } from '@/lib/live';
import { useSettings } from '@/lib/settings';
import { useApi } from '@/lib/useApi';
import { withDistances } from '@/lib/spots';
import { useMyLocation } from '@/lib/useMyLocation';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { onShowLockIn } from '@/lib/lockInRequest';
import { scrollToChild } from '@/lib/scrollIntoView';
import { router } from 'expo-router';
import type { StudySession } from '@/types';
import { useCallback, useEffect, useReducer, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

const MAX_AVATARS = 4; // how many friend photos fit in one row

export default function Home() {
  const colors = useColors();
  const styles = useStyles();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const stats = useApi(() => getHomeStats());

  // Your streak went up since this device last showed it (your first session today): it rolls over
  const [streakSeen] = useState(readStreakSeen);
  const streakDays = stats.data?.streakDays;
  const streakRollFrom = streakDays !== undefined && streakSeen !== null && streakDays > streakSeen ? String(streakSeen) : undefined;
  useEffect(() => {
    if (streakDays !== undefined) saveStreakSeen(streakDays);
  }, [streakDays]);
  const spots = useApi(() => getSpots());
  const friends = useApi(() => getFriendsStudying());
  const profile = useApi(() => getMyProfile());
  const active = useApi(() => getActiveSession()); // running session: shows the locked-in card
  const unread = useApi(() => getUnreadChats()); // the count on Messages
  const { reload: reloadProfile } = profile;
  const { reload: reloadStats } = stats;
  const { reload: reloadSpots } = spots;
  const { reload: reloadFriends } = friends;
  const { reload: reloadActive } = active;
  const { reload: reloadUnread } = unread;
  // Tabs stay loaded in the background, so refresh whenever Home is opened: a new picture,
  // a new streak / hours / "N studying" after ending a session, and whether one is running.
  const [paused, setPaused] = useState<StudySession>(); // the session right after pausing/resuming on the card, until the next reload
  const feed = useFeedRefresh();
  const { reload: reloadFeed } = feed;
  // always: whether a session is running (you may have just started one), unread messages, and
  // your photo (changed on Profile)
  useRefreshOnReturn(useCallback(() => {
    setPaused(undefined);
    reloadActive();
    reloadUnread(); // back from a chat: it's been read
    reloadProfile();
  }, [reloadActive, reloadUnread, reloadProfile]));
  // the rest at most every 30 s: each reload redraws Home, and popping in and out of Profile or a
  // chat shouldn't redo it all every time (the feed's links are kept, so its videos don't restart)
  useRefreshOnReturn(useCallback(() => {
    reloadFeed();
    reloadStats();
    reloadSpots();
    reloadFriends();
  }, [reloadFeed, reloadStats, reloadSpots, reloadFriends]), 30_000);
  const running = paused ?? active.data; // the session in progress, or null
  // once a visit: photos of timelapses that are already posted come off the phone (they can add up to
  // gigabytes); the posted video plays instead
  useEffect(() => {
    const later = setTimeout(() => void freeUpPostedTimelapses(), 3000); // after Home has loaded
    return () => clearTimeout(later);
  }, []);

  const refresh = usePullToRefresh([stats, spots, friends, profile, active, feed, unread]);
  const { suggest } = useSettings();
  const here = useMyLocation(suggest === 'nearest' && (active.data === null || !!active.error));
  // live: "N studying" on the spot cards, and friends starting or ending sessions
  useLiveSpotCounts(reloadSpots);
  // your own session too: started, paused or ended on your other device
  useLiveSessions(() => {
    reloadFriends();
    reloadActive();
  });
  useLiveMessages(reloadUnread);
  const error = stats.error ?? spots.error ?? friends.error;
  // One card at a time above the stats (a new account on a phone would otherwise get three):
  // put dormant on your home screen, then add a photo, then pick your dorm. Closing one shows the next.
  const [, nextCard] = useReducer((n: number) => n + 1, 0);
  const homeScreenCard = addToHomeScreenShowing();
  const photoCard = !homeScreenCard && !!profile.data && !profile.data.avatarUrl && !addPhotoHidden();
  const dormCard = !homeScreenCard && !photoCard && !!profile.data;

  // The + by the tabs: bring the Lock in card back into view from anywhere down the feed
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const lockInRef = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => onShowLockIn(() => {
    // a frame later: coming from another tab, Home has to be showing before it can scroll
    requestAnimationFrame(() => {
      if (Platform.OS === 'web') document.getElementById('lock-in')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      else scrollToChild(scrollRef.current, lockInRef.current, 'center');
    });
  }), []);

  function retry() {
    stats.reload();
    spots.reload();
    friends.reload();
  }

  // Card width: screen minus padding, minus a little so the next card peeks in (shows it scrolls)
  const desktop = width >= desktopLayout.breakpoint;
  const columnWidth = (Math.min(width, desktopLayout.wide) - screenPadding * 2 - desktopLayout.gap) * 6 / 11;
  const cardWidth = desktop ? Math.floor((columnWidth - 14) / 2) : Math.min(width - screenPadding * 2 - 24, 360);
  const firstName = user?.name.split(' ')[0] ?? 'there';
  const extraFriends = (friends.data?.length ?? 0) - MAX_AVATARS;
  // 4 photos and "+N" in one row: a little smaller on narrow phones, so "+N" isn't cut off at 375 wide
  const avatarSize = width < 400 ? 58 : 66;

  return (
    <Screen
      scroll tab desktopWidth="wide" style={{ paddingTop: 12 }}
      onRefresh={() => {
        setPaused(undefined);
        refresh.onRefresh();
      }}
      refreshing={refresh.refreshing}
      scrollRef={scrollRef}
    >
      {/* Header: logo, notifications, messages, profile (on a computer they're in the bar across the top) */}
      {!desktop && <View style={styles.header}>
        <DormantLogo size={26} />
        <View style={styles.headerButtons}>
          {/* a little smaller than your photo, so three fit next to the logo on small phones */}
          <NotificationsButton size={52} />
          <MessagesButton unread={unread.data ?? 0} size={52} />
          {/* your photo in a ring of liquid glass: squishes when tapped */}
          <GlassButton onPress={() => router.push(profile.data?.username ? usernameHref(profile.data.username) : '/profile')} label="Your profile" size={58}>
            <ProfilePhoto url={profile.data?.avatarUrl} size={48} />
          </GlassButton>
        </View>
      </View>}

      {/* Greeting */}
      <Heading mobileSize={size.h1} style={{ marginTop: desktop ? 0 : 2 }}>
        {greeting(firstName)}
      </Heading>

      {user?.id === BRYAN_ACCOUNT_ID && <View style={{ alignItems: 'flex-start' }}><BryanPalettePicker /></View>}

      {/* website on a phone: put it on the home screen */}
      {homeScreenCard && <AddToHomeScreen onHide={nextCard} />}

      {/* still on the default profile picture: add one */}
      {photoCard && profile.data && <AddPhotoBanner hasPhoto={!!profile.data.avatarUrl} onSaved={reloadProfile} onHide={nextCard} />}

      {/* no dorm set yet: "Where do you live?" */}
      {dormCard && <DormPrompt onSet={reloadSpots} />}

      <ScreenColumns
        main={(
          <>
            {running && (
              <LockedInCard
                session={running}
                onChange={setPaused}
                shortName={spots.data?.find((s) => s.id === running.spot.id)?.shortName}
              />
            )}

            <ErrorMessage error={error} onRetry={retry} />

            {/* Stats */}
            <View style={{ flexDirection: 'row', gap: spacing.control }}>
              <StatCard flex={1} icon="flame" iconColor={colors.flame} value={stats.data ? String(stats.data.streakDays) : '–'} label="Day streak" onPress={() => openSessions('month')} rollFrom={streakRollFrom} />
              <StatCard flex={1} icon="stats-chart" value={stats.data ? formatHours(stats.data.hoursThisWeek) : '–'} label="This week" onPress={() => openSessions('week')} />
            </View>

            {/* No session: where (suggested, tap to change) + Open/Focus + Lock in.
                Shown once we know nothing is running, so it never flashes before the locked-in card. */}
            {active.loading && running === undefined && <LockInPlaceholder />}
            {!running && (active.data === null || active.error) && (
              <View ref={lockInRef} nativeID="lock-in" collapsable={false}>
                <LockInCard spots={spots.data} profile={profile.data} here={here} onStarted={reloadActive} onSpotsChanged={spots.reload} />
              </View>
            )}
            <ErrorMessage error={active.error} onRetry={reloadActive} />

            {/* Your campus: cards scroll sideways */}
            <Heading level={2} mobileSize={size.h2}>
              Your campus
            </Heading>
            {!spots.data && !spots.error && <ActivityIndicator color={colors.forest} style={{ height: 120 }} />}
            {spots.data?.length === 0 && <AppText color={colors.mutedStrong}>No study spots yet.</AppText>}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={desktop}
              snapToInterval={cardWidth + 14} // stop on each card
              decelerationRate="fast"
              style={[{ flexGrow: 0 }, !desktop && { marginHorizontal: -screenPadding }]} // flexGrow 0: on desktop the column is as tall as the feed beside it; don't stretch the cards to fill it
              contentContainerStyle={{ paddingHorizontal: desktop ? 0 : screenPadding, gap: 14 }}
            >
              {spots.data && withDistances(spots.data, here).map((spot) => (
                <SpotCard key={spot.id} spot={spot} short width={cardWidth} onPress={() => router.push(`/spot/${spot.id}`)} />
              ))}
            </ScrollView>

            {/* Friends studying now */}
            <Heading level={2} mobileSize={size.h2}>
              Friends studying now
            </Heading>
            {!friends.data && !friends.error ? (
              <ActivityIndicator color={colors.forest} style={{ alignSelf: 'flex-start', height: 66 }} />
            ) : friends.data && friends.data.length === 0 ? (
              <View style={{ gap: 4 }}>
                <AppText color={colors.mutedStrong}>No friends are studying right now.</AppText>
                <Squishy squish={0.88} onPress={() => router.push('/add-friends')} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
                  <AppText weight="semibold" color={colors.forest}>
                    Find friends ›
                  </AppText>
                </Squishy>
              </View>
            ) : (
              <View style={styles.friendsRow}>
                {friends.data?.slice(0, MAX_AVATARS).map((f) => (
                  <View key={f.id} style={{ width: avatarSize, alignItems: 'center', gap: 4 }}>
                    <PersonAvatar id={f.id} username={f.username} source={f.avatar} name={f.name} size={avatarSize} online />
                    <AppText size={12} color={colors.mutedStrong} numberOfLines={1} style={{ maxWidth: avatarSize + 6 }}>
                      {f.name.split(' ')[0] || 'A friend'}
                    </AppText>
                  </View>
                ))}
                {extraFriends > 0 && (
                  <Pressable
                    onPress={() => router.push({ pathname: '/friends', params: { section: 'now-studying' } })}
                    accessibilityRole="button"
                    accessibilityLabel="See all friends studying now"
                    style={[styles.more, { width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2 }]}
                  >
                    <AppText weight="bold" size={18}>
                      +{extraFriends}
                    </AppText>
                  </Pressable>
                )}
              </View>
            )}
          </>
        )}
        aside={<FeedSection {...feed} />}
      />
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  friendsRow: { flexDirection: 'row', gap: 9 },
  more: {
    backgroundColor: colors.gray,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));

// The Sessions tab on a range (see sessions.tsx)
function openSessions(range: 'week' | 'month') {
  router.navigate({ pathname: '/sessions', params: { range, at: String(Date.now()) } });
}
