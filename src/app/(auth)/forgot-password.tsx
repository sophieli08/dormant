import { AuthHeader } from '@/components/auth/AuthHeader';
import { SignUpPrompt } from '@/components/auth/SignUpPrompt';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/lib/auth';
import { validateEmail } from '@/lib/validation';
import { router } from 'expo-router';
import { useState } from 'react';
import { attempt } from '@/lib/attempt';

export default function ForgotPassword() {
  const { sendPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  async function send() {
    const problem = validateEmail(email);
    setError(problem);
    if (problem) return;

    setLoading(true);
    await attempt(async () => {
      await sendPasswordReset(email.trim());
      // next: type the 6-digit code from the email, then choose a new password
      router.push({ pathname: '/reset-password', params: { email: email.trim().toLowerCase() } });
    }, (e) => {
      setError((e as Error).message);
    }, () => {
      setLoading(false);
    });
  }

  return (
    <Screen desktopWidth="form" scroll style={{ paddingTop: 60 }}>
      <AuthHeader title="Forgot password?" subtitle="Enter the email you signed up with" />
      <TextField
        icon="mail-outline"
        placeholder="School email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="email"
        error={error}
        returnKeyType="send"
        onSubmitEditing={send}
      />
      <Button full title="Send reset code" onPress={send} loading={loading} />
      <SignUpPrompt />
    </Screen>
  );
}
