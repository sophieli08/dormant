import { AppText } from '@/components/AppText';
import { CodeField } from '@/components/auth/CodeField';
import { ResendCode } from '@/components/auth/ResendCode';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { size, useColors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { attempt } from '@/lib/attempt';

// After signing up (or logging in before confirming): "Check your email" + the 6-digit code.
// The right code logs you in, and the app switches to Home by itself.
export default function VerifyEmail() {
  const colors = useColors();
  const { verifySignupCode, resendSignupCode } = useAuth();
  const { email = '' } = useLocalSearchParams<{ email: string }>();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const busy = useRef(false); // the 6th digit and the button can both submit

  async function verify(entered = code) {
    if (busy.current) return;
    if (entered.length !== 6) return setError('Enter the 6-digit code from the email');
    busy.current = true;
    setLoading(true);
    setError(undefined);
    await attempt(async () => {
      await verifySignupCode(email, entered);
    }, (e) => {
      setError((e as Error).message);
    }, () => {
      busy.current = false;
      setLoading(false);
    });
  }

  function changeEmail() {
    if (router.canGoBack()) router.back();
    else router.replace('/signup');
  }

  return (
    <Screen desktopWidth="form" scroll style={{ paddingTop: 60 }}>
      <View style={{ alignItems: 'center', gap: 6, marginBottom: 16 }}>
        <AppText weight="bold" size={15} color={colors.mutedStrong}>
          Almost there
        </AppText>
        <AppText weight="bold" size={size.logo} style={{ textAlign: 'center' }}>
          Check your email
        </AppText>
        <AppText size={17} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
          We sent a 6-digit code to{'\n'}
          <AppText weight="bold" size={17}>
            {email}
          </AppText>
        </AppText>
      </View>

      <CodeField value={code} onChangeText={setCode} onDone={verify} error={!!error} />
      {error && (
        <AppText color={colors.error} style={{ textAlign: 'center' }}>
          {error}
        </AppText>
      )}
      <Button full title="Verify" onPress={() => verify()} loading={loading} />

      <ResendCode send={() => resendSignupCode(email)} disabled={loading} />
      <Pressable onPress={changeEmail} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'center' }}>
        <AppText size={16} color={colors.mutedStrong}>
          Wrong email? <AppText weight="bold" size={16} color={colors.mutedStrong}>Change email</AppText>
        </AppText>
      </Pressable>
    </Screen>
  );
}
