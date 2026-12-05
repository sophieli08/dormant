import { AppText } from '@/components/AppText';
import { useColors } from '@/constants/theme';
import { Link } from 'expo-router';
import { View } from 'react-native';

// "Don’t have an account? Sign up"
export function SignUpPrompt() {
  const colors = useColors();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
      <AppText size={18} color={colors.mutedStrong}>
        Don&apos;t have an account?{' '}
      </AppText>
      <Link href="/signup">
        <AppText weight="bold" size={18} color={colors.mutedStrong}>
          Sign up
        </AppText>
      </Link>
    </View>
  );
}
