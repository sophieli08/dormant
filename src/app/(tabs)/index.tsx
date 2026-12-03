import { AddToHomeScreen } from '@/components/AddToHomeScreen';
import { AppText } from '@/components/AppText';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PennShield } from '@/components/PennShield';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { ErrorMessage } from '@/components/ErrorMessage';
import { FeedSection } from '@/components/feed/FeedSection';
import { GlassButton } from '@/components/GlassButton';
import { LockInCard } from '@/components/LockInCard';
import { LockedInCard } from '@/components/LockedInCard';
import { Screen } from '@/components/Screen';
import { SpotCard } from '@/components/SpotCard';
import { Squishy } from '@/components/Squishy';
import { StatCard } from '@/components/StatCard';
import { Plant, streakPlant } from '@/components/sprout/Sprout';
import { makeStyles, screenPadding, size, useColors } from '@/constants/theme';
import { getActiveSession, getFriendsStudying, getHomeStats, getMyProfile, getSpots, hasStudied } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { greeting } from '@/lib/daytime';
import { motivation } from '@/lib/motivation';
import { useLiveSessions, useLiveSpotCounts } from '@/lib/live';
import { useApi } from '@/lib/useApi';
import { withDistances } from '@/lib/spots';
import { useMyLocation } from '@/lib/useMyLocation';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { router, useFocusEffect } from 'expo-router';
import type { StudySession } from '@/types';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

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
  const studied = useApi(() => hasStudied()); // a streak of 0: asleep (studied before) or a new seed
  const { reload: reloadProfile } = profile;
  const { reload: reloadStats } = stats;
  const { reload: reloadSpots } = spots;
  const { reload: reloadFriends } = friends;
  const { reload: reloadActive } = active;
  // Tabs stay loaded in the background, so refresh whenever Home is opened: a new picture,
  // a new streak / hours / "N studying" after ending a session, and whether one is running.
  const [paused, setPaused] = useState<StudySession>(); // the session right after pausing/resuming on the card, until the next reload
  const [nudge, setNudge] = useState(() => motivation()); // the line under the greeting: a new one each time Home opens
  const [feedVersion, setFeedVersion] = useState(0); // bumped to reload the Feed
  useFocusEffect(useCallback(() => {
    setNudge(motivation());
    setFeedVersion((v) => v + 1);
    reloadProfile();
    reloadStats();
    reloadSpots();
    reloadFriends();
    setPaused(undefined);
    reloadActive();
  }, [reloadProfile, reloadStats, reloadSpots, reloadFriends, reloadActive]));
  const running = paused ?? active.data; // the session in progress, or null
  // your sprout is asleep: you've studied before, but the streak ran out (one session wakes it)
  const dormant = !running && stats.data?.streakDays === 0 && studied.data === true;

  // tick once a second while a session runs, for the card and "You're 1h 14m in"
  const [now, setNow] = useState(() => Date.now());
  const ticking = !!running && !running.pausedAt;
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);
  const refresh = usePullToRefresh([stats, spots, friends, profile, active]);
  const here = useMyLocation(); // spot cards: real distance from you, closest first
  // live: "N studying" on the spot cards, and friends starting or ending sessions
  useLiveSpotCounts(reloadSpots);
  useLiveSessions(reloadFriends);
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
        setFeedVersion((v) => v + 1);
        refresh.onRefresh();
      }}
      refreshing={refresh.refreshing}
    >
      {/* Header: logo, Penn shield, profile */}
      <View style={styles.header}>
        {/* "dormant" with the Penn shield right next to it */}
        <View style={styles.logo}>
          <AppText weight="bold" size={26}>
            dormant
          </AppText>
          <PennShield size={26} />
        </View>
        {/* your photo in a ring of liquid glass: squishes when tapped */}
        <GlassButton onPress={() => router.push('/profile')} label="Your profile" size={58}>
          <ProfilePhoto url={profile.data?.avatarUrl} size={48} />
        </GlassButton>
      </View>

      {/* Greeting */}
      <View style={{ marginTop: 18 }}>
        <AppText weight="bold" size={size.h1}>
          {greeting(firstName)}
        </AppText>
        {/* while a session runs, the card below already shows the time */}
        {!running && (
          <AppText size={20} color={colors.sage}>
            {nudge}
          </AppText>
        )}
      </View>

      {/* website on a phone: put it on the home screen */}
      <AddToHomeScreen />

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
        {/* the streak's sprout: seed → sprout → leaves → bud → bloom; asleep if the streak ran out */}
        <StatCard
          art={<Plant spec={streakPlant(stats.data?.streakDays ?? 1, studied.data ?? true)} height={46} sway label={`${stats.data?.streakDays ?? 0} day streak`} />}
          value={stats.data ? String(stats.data.streakDays) : '–'}
          label={dormant ? 'asleep · lock in' : 'day streak'}
          onPress={() => openSessions('month')}
        />
        <StatCard icon="stats-chart" iconColor={colors.sage} value={stats.data ? `${stats.data.hoursThisWeek}h` : '–'} label="this week" onPress={() => openSessions('week')} />
      </View>

      {/* No session: where (suggested, tap to change) + Open/Focus + Lock in.
          Shown once we know nothing is running, so it never flashes before the locked-in card. */}
      {!running && (active.data === null || active.error) && (
        <LockInCard spots={spots.data} profile={profile.data} onStarted={reloadActive} dormant={dormant} />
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
        {spots.data && withDistances(spots.data, here).map((spot) => (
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
          <Squishy squish={0.88} onPress={() => router.push('/add-friends')} hitSlop={8} style={{ alignSelf: 'flex-start' }}>
            <AppText weight="semibold" color={colors.forest}>
              Find friends ›
            </AppText>
          </Squishy>
        </View>
      ) : (
        <Pressable onPress={() => router.push('/friends')} style={styles.friendsRow}>
          {friends.data?.slice(0, MAX_AVATARS).map((f) => (
            <PersonAvatar key={f.id} id={f.id} source={f.avatar} name={f.name} size={66} online />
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

      {/* Feed: friends' timelapses with comments */}
      <FeedSection version={feedVersion} />
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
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

// The Sessions tab on a range (see sessions.tsx)
function openSessions(range: 'week' | 'month') {
  router.navigate({ pathname: '/sessions', params: { range, at: String(Date.now()) } });
}
