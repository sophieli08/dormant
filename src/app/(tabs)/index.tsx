import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { SpotCard } from '@/components/SpotCard';
import { StatCard } from '@/components/StatCard';
import { colors, screenPadding, size } from '@/constants/theme';
import { getActiveSession, getFriendsStudying, getHomeStats, getSpots } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/useApi';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Alert, Image, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

const MAX_AVATARS = 4; // how many friend photos fit in one row

export default function Home() {
  const { user, signOut } = useAuth();
  const { width } = useWindowDimensions();
  const { data: stats, reload: reloadStats } = useApi(() => getHomeStats());
  const { data: spots, reload: reloadSpots } = useApi(() => getSpots());
  const { data: friends, reload: reloadFriends } = useApi(() => getFriendsStudying());

  // Tabs stay loaded in the background, so refresh whenever Home is opened
  // (e.g. after ending a session: new streak, hours, and "N studying" counts).
  useFocusEffect(useCallback(() => {
    reloadStats();
    reloadSpots();
    reloadFriends();
  }, [reloadStats, reloadSpots, reloadFriends]));

  // Card width: screen minus padding, minus a little so the next card peeks in (shows it scrolls)
  const cardWidth = Math.min(width - screenPadding * 2 - 24, 360);
  const firstName = user?.name.split(' ')[0] ?? 'there';
  const extraFriends = (friends?.length ?? 0) - MAX_AVATARS;

  async function handleLockIn() {
    // Already studying? Go back to the timer. Otherwise pick a spot first.
    const active = await getActiveSession();
    router.push(active ? '/session' : '/explore');
  }

  return (
    <Screen scroll style={{ paddingTop: 12 }}>
      {/* Header: logo, Penn shield, profile */}
      <View style={styles.header}>
        <AppText weight="bold" size={size.logo}>
          dormant
        </AppText>
        <View style={styles.headerRight}>
          <Image source={require('@/assets/images/penn-shield.png')} style={{ width: 42, height: 48 }} />
          <Pressable onPress={() => confirmSignOut(signOut)} hitSlop={8}>
            <Image source={require('@/assets/images/profile.png')} style={styles.profile} />
          </Pressable>
        </View>
      </View>

      {/* Greeting */}
      <View style={{ marginTop: 18 }}>
        <AppText weight="bold" size={size.h1}>
          {greeting()}, {firstName}
        </AppText>
        <AppText size={20} color={colors.sage}>
          Ready to lock in?
        </AppText>
      </View>

      {/* Stats */}
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <StatCard icon="flame" iconColor={colors.flame} value={stats ? String(stats.streakDays) : '–'} label="day streak" />
        <StatCard icon="stats-chart" iconColor={colors.sage} value={stats ? `${stats.hoursThisWeek}h` : '–'} label="this week" />
      </View>

      <Button big title="Lock in" icon="play-circle-outline" onPress={handleLockIn} />

      {/* Your campus: cards scroll sideways */}
      <AppText weight="bold" size={size.h2}>
        Your campus
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + 14} // stop on each card
        decelerationRate="fast"
        style={{ marginHorizontal: -screenPadding }} // let cards slide to the screen edges
        contentContainerStyle={{ paddingHorizontal: screenPadding, gap: 14 }}
      >
        {spots?.map((spot) => (
          <SpotCard key={spot.id} spot={spot} short width={cardWidth} onPress={() => router.push(`/spot/${spot.id}`)} />
        ))}
      </ScrollView>

      {/* Friends studying now */}
      <AppText weight="bold" size={size.h2}>
        Friends studying now
      </AppText>
      {friends && friends.length === 0 ? (
        <AppText color={colors.sage}>None of your friends are studying right now.</AppText>
      ) : (
        <Pressable onPress={() => router.push('/friends')} style={styles.friendsRow}>
          {friends?.slice(0, MAX_AVATARS).map((f) => (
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

// Tapping the profile picture asks before logging out (until there's a real profile screen)
function confirmSignOut(signOut: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm('Log out of Dormant?')) signOut();
    return;
  }
  Alert.alert('Log out of Dormant?', undefined, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Log out', style: 'destructive', onPress: signOut },
  ]);
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  profile: { width: 50, height: 50, borderRadius: 25 },
  friendsRow: { flexDirection: 'row', gap: 9 },
  more: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: colors.gray,
    alignItems: 'center',
    justifyContent: 'center',
  },
});