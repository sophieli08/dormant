import { AuthHeader } from '@/components/auth/AuthHeader';
import { SignUpPrompt } from '@/components/auth/SignUpPrompt';
import { SuccessMessage } from '@/components/auth/SuccessMessage';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/lib/auth';
import { validateMatch, validatePassword } from '@/lib/validation';
import { router } from 'expo-router';
import { useState } from 'react';

// "Create a new password" → "Password Reset!"
// Backend note: in the real app this screen opens from the reset email link.
export default function ResetPassword() {
  const { updatePassword } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function handleReset() {
    const next = { password: validatePassword(password), confirm: validateMatch(password, confirm) };
    setErrors(next);
    if (next.password || next.confirm) return;

    setLoading(true);
    try {
      await updatePassword(password);
      setDone(true);
    } catch (e) {
      setErrors({ password: (e as Error).message });
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <Screen style={{ justifyContent: 'center' }}>
        <SuccessMessage
          title="Password Reset!"
          message="Your password has been reset. You can now log into Dormant"
          buttonTitle="Log In"
          onPress={() => router.dismissTo('/login')}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll style={{ paddingTop: 60 }}>
      <AuthHeader title="Create a new password" subtitle="Choose a new password for your account" />
      <TextField icon="lock-closed-outline" placeholder="New password" value={password} onChangeText={setPassword} secure autoComplete="new-password" error={errors.password} />
      <TextField icon="lock-closed-outline" placeholder="Confirm new password" value={confirm} onChangeText={setConfirm} secure autoComplete="new-password" error={errors.confirm} />
      <Button title="Reset Password" onPress={handleReset} loading={loading} />
      <SignUpPrompt />
    </Screen>
  );
}