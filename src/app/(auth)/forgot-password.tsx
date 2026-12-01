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

  async function handleSend() {
    const problem = validateEmail(email);
    setError(problem);
    if (problem) return;

    setLoading(true);
    try {
      await sendPasswordReset(email.trim());
      // MOCK: jump straight to the new-password screen.
      // Real app: show "Check your email", and the link in the email opens /reset-password.
      router.push('/reset-password');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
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
      <Button title="Send Reset Link" onPress={handleSend} loading={loading} />
      <SignUpPrompt />
    </Screen>
  );
}