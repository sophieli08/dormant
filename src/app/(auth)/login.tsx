import { colors, fonts } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { Link } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

export default function Login() {
  const { signIn } = useAuth();
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 20, backgroundColor: colors.cream }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 30, color: colors.forest }}>Login</Text>
      <Pressable onPress={() => signIn('test@upenn.edu', 'password')}>
        <Text style={{ fontFamily: fonts.semibold, fontSize: 18, color: colors.sage }}>Fake log in →</Text>
      </Pressable>
      <Link href="/signup" style={{ fontFamily: fonts.regular, color: colors.forest }}>Go to sign up</Link>
    </View>
  );
}