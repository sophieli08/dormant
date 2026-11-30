import { colors, fonts } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { Pressable, Text, View } from 'react-native';

export default function Home() {
  const { user, signOut } = useAuth();
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 20, backgroundColor: colors.cream }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 30, color: colors.forest }}>Hi, {user?.name}</Text>
      <Pressable onPress={signOut}>
        <Text style={{ fontFamily: fonts.semibold, fontSize: 18, color: colors.sage }}>Log out</Text>
      </Pressable>
    </View>
  );
}