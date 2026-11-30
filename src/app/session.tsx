import { colors, fonts } from '@/constants/theme';
import { Text, View } from 'react-native';

export default function StudySession() {
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.cream }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 30, color: colors.forest }}>
        Study Session
      </Text>
    </View>
  );
}