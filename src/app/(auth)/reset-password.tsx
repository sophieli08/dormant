import { AppText } from '@/components/AppText';
import { AuthHeader } from '@/components/auth/AuthHeader';
import { CodeField } from '@/components/auth/CodeField';
import { ResendCode } from '@/components/auth/ResendCode';
import { SuccessMessage } from '@/components/auth/SuccessMessage';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField, TextFieldRef } from '@/components/TextField';
import { size, useColors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { validateMatch, validatePassword } from '@/lib/validation';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { attempt } from '@/lib/attempt';

// Forgot password, after the code is emailed:
//   1. "Check your email": type the 6-digit code
//   2. "Choose a new password" (twice)
//   3. "Password updated" → back to Log In
export default function ResetPassword() {
  const colors = useColors();
  const { verifyResetCode, updatePassword, sendPasswordReset, cancelReset } = useAuth();
  const { email = '' } = useLocalSearchParams<{ email: string }>();
  const [step, setStep] = useState<'code' | 'password' | 'done'>('code');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string>();
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const confirmRef = useRef<TextFieldRef>(null);

  // Leaving before the new password is saved: forget the verified code
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);
  useEffect(
    () => () => {
      if (stepRef.current === 'password') cancelReset();
    },
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );

  async function verify(entered = code) {
    if (busy.current) return;
    if (entered.length !== 6) return setError('Enter the 6-digit code from the email');
    busy.current = true;
    setLoading(true);
    setError(undefined);
    await attempt(async () => {
      await verifyResetCode(email, entered);
      setStep('password');
    }, (e) => {
      setError((e as Error).message);
    }, () => {
      busy.current = false;
      setLoading(false);
    });
  }

  async function save() {
    const next = { password: validatePassword(password), confirm: validateMatch(password, confirm) };
    setErrors(next);
    if (next.password || next.confirm) return;
    setLoading(true);
    await attempt(async () => {
      await updatePassword(password);
      setStep('done');
    }, (e) => {
      setErrors({ password: (e as Error).message });
    }, () => {
      setLoading(false);
    });
  }

  if (step === 'done') {
    return (
      <Screen desktopWidth="form" style={{ justifyContent: 'center' }}>
        <SuccessMessage
          title="Password updated"
          message="Log in with your new password."
          buttonTitle="Back to Log In"
          onPress={() => router.dismissTo('/login')}
        />
      </Screen>
    );
  }

  if (step === 'password') {
    return (
      <Screen desktopWidth="form" scroll style={{ paddingTop: 60 }}>
        <AuthHeader title="Choose a new password" subtitle="Code verified. Pick a new password for your account." />
        <TextField
          icon="lock-closed-outline"
          placeholder="New password"
          value={password}
          onChangeText={setPassword}
          secure
          autoFocus
          autoComplete="new-password"
          error={errors.password}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => confirmRef.current?.focus()}
        />
        <TextField
          icon="lock-closed-outline"
          placeholder="Confirm new password"
          value={confirm}
          onChangeText={setConfirm}
          secure
          autoComplete="new-password"
          error={errors.confirm}
          returnKeyType="go"
          onSubmitEditing={save}
          ref={confirmRef}
        />
        <Button full title="Save new password" onPress={save} loading={loading} />
      </Screen>
    );
  }

  return (
    <Screen desktopWidth="form" scroll style={{ paddingTop: 60 }}>
      <View style={{ alignItems: 'center', gap: 6, marginBottom: 16 }}>
        <AppText weight="bold" size={15} color={colors.mutedStrong}>
          Password recovery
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

      <ResendCode send={() => sendPasswordReset(email)} disabled={loading} />
      <Pressable onPress={() => router.back()} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'center' }}>
        <AppText size={16} color={colors.mutedStrong}>
          Wrong email? <AppText weight="bold" size={16} color={colors.mutedStrong}>Change email</AppText>
        </AppText>
      </Pressable>
    </Screen>
  );
}
