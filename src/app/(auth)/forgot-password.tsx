import { AppText } from '@/components/AppText';
import { AuthHeader } from '@/components/auth/AuthHeader';
import { SignUpPrompt } from '@/components/auth/SignUpPrompt';
import { SuccessMessage } from '@/components/auth/SuccessMessage';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useColors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { validateEmail } from '@/lib/validation';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';

export default function ForgotPassword() {
  const colors = useColors();
  const { sendPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string>(); // set once the email is sent
  const [resent, setResent] = useState(false);

  async function send() {
    const problem = validateEmail(email);
    setError(problem);
    if (problem) return false;

    setLoading(true);
    try {
      await sendPasswordReset(email.trim());
      setSentTo(email.trim());
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    setResent(false);
    if (await send()) setResent(true);
  }

  // After sending: the link in the email opens the "Create a new password" screen
  if (sentTo) {
    return (
      <Screen style={{ justifyContent: 'center' }}>
        <SuccessMessage
          icon="mail-outline"
          title="Check your email"
          message={`We sent a reset link to ${sentTo}. Open it on this phone to choose a new password.`}
          buttonTitle="Back to Log In"
          onPress={() => router.back()}
        >
          <Pressable onPress={resend} disabled={loading} hitSlop={8} style={{ alignSelf: 'center' }}>
            <AppText size={16} color={colors.sage}>
              {loading ? 'Sending…' : resent ? 'Sent again. ' : 'Didn’t get it? '}
              {!loading && (
                <AppText weight="bold" size={16} color={colors.sage}>
                  {resent ? 'Send another' : 'Send again'}
                </AppText>
              )}
            </AppText>
          </Pressable>
          {error && (
            <AppText color={colors.error} style={{ textAlign: 'center' }}>
              {error}
            </AppText>
          )}
        </SuccessMessage>
      </Screen>
    );
  }

  return (
    <Screen scroll style={{ paddingTop: 60 }}>
      <AuthHeader title="Forgot password?" subtitle="Enter email associated with your Dormant account" />
      <TextField
        icon="mail-outline"
        placeholder="Penn email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="email"
        error={error}
      />
      <Button title="Send Reset Link" onPress={send} loading={loading} />
      <SignUpPrompt />
    </Screen>
  );
}
