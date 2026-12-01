import { AppText } from '@/components/AppText';
import { colors } from '@/constants/theme';
import { Link } from 'expo-router';
import { View } from 'react-native';

// "Don't have an account? Sign up"
export function SignUpPrompt() {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
      <AppText size={18} color={colors.sage}>
        Don&apos;t have an account?{' '}
      </AppText>
      <Link href="/signup">
        <AppText weight="bold" size={18} color={colors.sage}>
          Sign up
        </AppText>
      </Link>
    </View>
  );
}
