import { AuthHeader } from '@/components/auth/AuthHeader';
import { SignUpPrompt } from '@/components/auth/SignUpPrompt';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/lib/auth';
import { validateEmail } from '@/lib/validation';
import { router } from 'expo-router';
import { useState } from 'react';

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
    try {
      await sendPasswordReset(email.trim());
      // next: type the 6-digit code from the email, then choose a new password
      router.push({ pathname: '/reset-password', params: { email: email.trim().toLowerCase() } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen desktopWidth="form" scroll style={{ paddingTop: 60 }}>
      <AuthHeader title="Forgot password?" subtitle="Enter email associated with your Dormant account" />
      <TextField
        icon="mail-outline"
        placeholder="Penn email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="email"
        error={error}
        returnKeyType="send"
        onSubmitEditing={send}
      />
      <Button title="Send Reset Code" onPress={send} loading={loading} />
      <SignUpPrompt />
    </Screen>
  );
}
