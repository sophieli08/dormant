import { colors, fonts } from '@/constants/theme';
import { getSpots } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/useApi';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

// TEMPORARY test screen for Step 3: checks that api.ts + mock data load.
// The real Home screen gets built in Step 7.
export default function Home() {
  const { user, signOut } = useAuth();
  const { data: spots, loading, error } = useApi(() => getSpots());

  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, backgroundColor: colors.cream }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 30, color: colors.forest }}>Hi, {user?.name}</Text>

      {loading && <ActivityIndicator color={colors.forest} />}
      {error && <Text style={{ color: 'red' }}>{error.message}</Text>}
      {spots?.map((spot) => (
        <Text key={spot.id} style={{ fontFamily: fonts.medium, color: colors.brown }}>
          {spot.name} · {spot.distanceMi} mi · {spot.studyingCount}+ studying
        </Text>
      ))}

      <Pressable onPress={signOut}>
        <Text style={{ fontFamily: fonts.semibold, fontSize: 18, color: colors.sage }}>Log out</Text>
      </Pressable>
    </View>
  );
}
