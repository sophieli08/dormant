import { colors, fonts } from '@/constants/theme';
import { Text, View } from 'react-native';

export default function StudySession() {            // ← change name: Login, Signup, Home, Explore...
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.cream }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 30, color: colors.forest }}>
        Study Session                                 {/* ← change text */}
      </Text>
    </View>
  );
}