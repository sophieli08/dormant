import { AppText } from '@/components/AppText';
import { AuthHeader } from '@/components/auth/AuthHeader';
import { SuccessMessage } from '@/components/auth/SuccessMessage';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useColors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { validateEmail, validateMatch, validatePassword } from '@/lib/validation';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';

type Errors = { name?: string; email?: string; password?: string; confirm?: string };

export default function Signup() {
  const colors = useColors();
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSignUp() {
    // 1. Check every field and show all problems at once
    const next: Errors = {
      name: name.trim() ? undefined : 'Enter your name',
      email: validateEmail(email),
      password: validatePassword(password),
      confirm: validateMatch(password, confirm),
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    // 2. Create the account
    setFormError(undefined);
    setLoading(true);
    try {
      await signUp(name.trim(), email.trim(), password);
      setDone(true);
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  // "Account Made" screen from Figma
  if (done) {
    return (
      <Screen style={{ justifyContent: 'center' }}>
        <SuccessMessage
          title="You're All Set!"
          message="Your Dormant account is ready. Confirm it from the email we sent to your Penn inbox, then start tracking your study sessions, explore study spots, and stay locked in."
          buttonTitle="Log In"
          onPress={() => router.back()}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll style={{ paddingTop: 60 }}>
      <AuthHeader title="Create Account" subtitle="Get started with Dormant" />

      <TextField icon="person-outline" placeholder="Name" value={name} onChangeText={setName} autoCapitalize="words" error={errors.name} />
      <TextField
        icon="mail-outline"
        placeholder="Penn email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="email"
        error={errors.email}
      />
      <TextField icon="lock-closed-outline" placeholder="Password" value={password} onChangeText={setPassword} secure autoComplete="new-password" error={errors.password} />
      <TextField icon="lock-closed-outline" placeholder="Confirm Password" value={confirm} onChangeText={setConfirm} secure autoComplete="new-password" error={errors.confirm} />

      {formError && (
        <AppText color={colors.error} style={{ textAlign: 'center' }}>
          {formError}
        </AppText>
      )}

      <Button title="Sign up" onPress={handleSignUp} loading={loading} />

      <Pressable onPress={() => router.back()} style={{ alignSelf: 'center' }}>
        <AppText size={18} color={colors.sage}>
          Already have an account? <AppText weight="bold" size={18} color={colors.sage}>Log in</AppText>
        </AppText>
      </Pressable>
    </Screen>
  );
}