import { AppText } from '@/components/AppText';
import { DormantMark } from '@/components/DormantMark';
import { SignUpPrompt } from '@/components/auth/SignUpPrompt';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField, TextFieldRef } from '@/components/TextField';
import { useColors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { Link } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { attempt } from '@/lib/attempt';

export default function Login() {
  const colors = useColors();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string>(); // signed up but never entered the code
  const [loading, setLoading] = useState(false);
  const passwordRef = useRef<TextFieldRef>(null);

  async function handleLogin() {
    if (loading) return;
    // catch empty fields here instead of sending them to the server
    if (!email.trim()) return setError('Enter your school email or username');
    if (!password) return setError('Enter your password');
    setError(undefined);
    setUnconfirmedEmail(undefined);
    setLoading(true);
    await attempt(async () => {
      await signIn(email.trim(), password);
      // No navigation needed: when `user` is set, the root layout switches to the tabs.
    }, (e) => {
      setError((e as Error).message);
      const err = e as { code?: string; email?: string };
      if (err.code === 'email_not_confirmed') setUnconfirmedEmail(err.email);
    }, () => {
      setLoading(false);
    });
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.cream }}>
      <Screen desktopWidth="form" scroll transparent style={{ paddingTop: 60 }}>
        {/* Logo */}
        <View style={{ alignItems: 'center' }}>
          <DormantMark size={80} />
          <AppText weight="bold" size={60} style={{ marginTop: 8 }}>
            dormant
          </AppText>
        </View>

        <View style={{ alignItems: 'center', marginVertical: 8, gap: 4 }}>
          <AppText weight="bold" size={30}>
            Welcome back
          </AppText>
          <AppText size={20} color={colors.mutedStrong}>
            Log in to lock in
          </AppText>
        </View>

        <TextField
          icon="person-outline"
          placeholder="School email or username"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoComplete="username"
          textContentType="username"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <TextField
          icon="lock-closed-outline"
          placeholder="Password"
          value={password}
          onChangeText={setPassword}
          secure
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={handleLogin}
          ref={passwordRef}
        />

        <Link href="/forgot-password" style={{ alignSelf: 'flex-end', marginTop: -6 }}>
          <AppText weight="semibold" size={14} color={colors.forest}>
            Forgot password?
          </AppText>
        </Link>

        {error && (
          <AppText color={colors.error} style={{ textAlign: 'center' }}>
            {error}
          </AppText>
        )}
        {unconfirmedEmail && (
          <Link href={{ pathname: '/verify', params: { email: unconfirmedEmail } }} style={{ alignSelf: 'center' }}>
            <AppText weight="bold" size={16} color={colors.mutedStrong}>
              Enter your code ›
            </AppText>
          </Link>
        )}

        <Button full title="Log in" onPress={handleLogin} loading={loading} />
        <SignUpPrompt />
      </Screen>
    </View>
  );
}