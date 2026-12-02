import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { ErrorMessage } from '@/components/ErrorMessage';
import { LockInCard } from '@/components/LockInCard';
import { LockedInCard } from '@/components/LockedInCard';
import { Screen } from '@/components/Screen';
import { SpotCard } from '@/components/SpotCard';
import { StatCard } from '@/components/StatCard';
import { makeStyles, screenPadding, size, useColors } from '@/constants/theme';
import { getActiveSession, getFriendsStudying, getHomeStats, getMyProfile, getSpots } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { elapsedMs, formatMinutes } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { router, useFocusEffect } from 'expo-router';
import type { StudySession } from '@/types';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

const MAX_AVATARS = 4; // how many friend photos fit in one row

export default function Home() {
  const colors = useColors();
  const styles = useStyles();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const stats = useApi(() => getHomeStats());
  const spots = useApi(() => getSpots());
  const friends = useApi(() => getFriendsStudying());
  const profile = useApi(() => getMyProfile());
  const active = useApi(() => getActiveSession()); // running session: shows the locked-in card
  const { reload: reloadProfile } = profile;
  const { reload: reloadStats } = stats;
  const { reload: reloadSpots } = spots;
  const { reload: reloadFriends } = friends;
  const { reload: reloadActive } = active;
  // Tabs stay loaded in the background, so refresh whenever Home is opened: a new picture,
  // a new streak / hours / "N studying" after ending a session, and whether one is running.
  const [paused, setPaused] = useState<StudySession>(); // the session right after pausing/resuming on the card, until the next reload
  useFocusEffect(useCallback(() => {
    reloadProfile();
    reloadStats();
    reloadSpots();
    reloadFriends();
    setPaused(undefined);
    reloadActive();
  }, [reloadProfile, reloadStats, reloadSpots, reloadFriends, reloadActive]));
  const running = paused ?? active.data; // the session in progress, or null

  // tick once a second while a session runs, for the card and "You're 1h 14m in"
  const [now, setNow] = useState(() => Date.now());
  const ticking = !!running && !running.pausedAt;
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);
  const refresh = usePullToRefresh([stats, spots, friends, profile, active]);
  const error = stats.error ?? spots.error ?? friends.error;

  function retry() {
    stats.reload();
    spots.reload();
    friends.reload();
  }

  // Card width: screen minus padding, minus a little so the next card peeks in (shows it scrolls)
  const cardWidth = Math.min(width - screenPadding * 2 - 24, 360);
  const firstName = user?.name.split(' ')[0] ?? 'there';
  const extraFriends = (friends.data?.length ?? 0) - MAX_AVATARS;

  return (
    <Screen scroll tab style={{ paddingTop: 12 }} onRefresh={() => {
        setPaused(undefined);
        refresh.onRefresh();
      }}
      refreshing={refresh.refreshing}
    >
      {/* Header: logo, Penn shield, profile */}
      <View style={styles.header}>
        <AppText weight="bold" size={size.logo}>
          dormant
        </AppText>
        <View style={styles.headerRight}>
          {/* dark mode: the navy shield sits on a small light tile so it stays visible */}
          <View style={colors.dark ? styles.shieldTile : null}>
            <Image source={require('@/assets/images/penn-shield.png')} style={colors.dark ? { width: 30, height: 34 } : { width: 42, height: 48 }} />
          </View>
          <Pressable onPress={() => router.push('/profile')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Your profile">
            <ProfilePhoto url={profile.data?.avatarUrl} size={50} />
          </Pressable>
        </View>
      </View>

      {/* Greeting */}
      <View style={{ marginTop: 18 }}>
        <AppText weight="bold" size={size.h1}>
          {greeting()}, {firstName}
        </AppText>
        <AppText size={20} color={colors.sage}>
          {!running
            ? 'Ready to lock in?'
            : running.pausedAt
              ? `Paused at ${formatMinutes(Math.floor(elapsedMs(running, now) / 60000))}.`
              : `You’re ${formatMinutes(Math.floor(elapsedMs(running, now) / 60000))} in. Nice.`}
        </AppText>
      </View>

      {running && (
        <LockedInCard
          session={running}
          now={now}
          onChange={setPaused}
          shortName={spots.data?.find((s) => s.id === running.spot.id)?.shortName}
        />
      )}

      <ErrorMessage error={error} onRetry={retry} />

      {/* Stats */}
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <StatCard icon="flame" iconColor={colors.flame} value={stats.data ? String(stats.data.streakDays) : '–'} label="day streak" />
        <StatCard icon="stats-chart" iconColor={colors.sage} value={stats.data ? `${stats.data.hoursThisWeek}h` : '–'} label="this week" />
      </View>

      {/* No session: where (suggested, tap to change) + Open/Focus + Lock in.
          Shown once we know nothing is running, so it never flashes before the locked-in card. */}
      {!running && (active.data === null || active.error) && (
        <LockInCard spots={spots.data} profile={profile.data} onStarted={reloadActive} />
      )}
      <ErrorMessage error={active.error} onRetry={reloadActive} />

      {/* Your campus: cards scroll sideways */}
      <AppText weight="bold" size={size.h2}>
        Your campus
      </AppText>
      {!spots.data && !spots.error && <ActivityIndicator color={colors.forest} style={{ height: 120 }} />}
      {spots.data?.length === 0 && <AppText color={colors.sage}>No study spots yet.</AppText>}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + 14} // stop on each card
        decelerationRate="fast"
        style={{ marginHorizontal: -screenPadding }} // let cards slide to the screen edges
        contentContainerStyle={{ paddingHorizontal: screenPadding, gap: 14 }}
      >
        {spots.data?.map((spot) => (
          <SpotCard key={spot.id} spot={spot} short width={cardWidth} onPress={() => router.push(`/spot/${spot.id}`)} />
        ))}
      </ScrollView>

      {/* Friends studying now */}
      <AppText weight="bold" size={size.h2}>
        Friends studying now
      </AppText>
      {!friends.data && !friends.error ? (
        <ActivityIndicator color={colors.forest} style={{ alignSelf: 'flex-start', height: 66 }} />
      ) : friends.data && friends.data.length === 0 ? (
        <View style={{ gap: 4 }}>
          <AppText color={colors.mutedStrong}>No friends are studying right now.</AppText>
          <Pressable onPress={() => router.push('/add-friends')} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
            <AppText weight="semibold" color={colors.forest}>
              Find friends ›
            </AppText>
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={() => router.push('/friends')} style={styles.friendsRow}>
          {friends.data?.slice(0, MAX_AVATARS).map((f) => (
            <Avatar key={f.id} source={f.avatar} online />
          ))}
          {extraFriends > 0 && (
            <View style={styles.more}>
              <AppText weight="bold" size={18}>
                {extraFriends}+
              </AppText>
            </View>
          )}
        </Pressable>
      )}
    </Screen>
  );
}

// "Good morning" before 12, "Good afternoon" before 5 PM, then "Good evening"
function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const useStyles = makeStyles((colors) => ({
  shieldTile: { padding: 6, borderRadius: 12, borderCurve: 'continuous', backgroundColor: 'rgba(236,239,230,0.92)' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  friendsRow: { flexDirection: 'row', gap: 9 },
  more: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: colors.gray,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));