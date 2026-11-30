import { colors, fonts } from '@/constants/theme';
import { Text, View } from 'react-native';

export default function ForgotPassword() {            // ← change name: Login, Signup, Home, Explore...
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.cream }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 30, color: colors.forest }}>
        Forgot password
      </Text>
    </View>
  );
}