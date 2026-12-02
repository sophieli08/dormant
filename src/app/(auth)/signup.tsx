import { AppText } from '@/components/AppText';
import { AuthHeader } from '@/components/auth/AuthHeader';
import { SuccessMessage } from '@/components/auth/SuccessMessage';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField, TextFieldRef } from '@/components/TextField';
import { useColors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { usernameAvailable } from '@/lib/api';
import { useUsernameCheck } from '@/lib/useUsernameCheck';
import { cleanUsername, validateEmail, validateMatch, validatePassword, validateUsername } from '@/lib/validation';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

type Errors = { name?: string; username?: string; email?: string; password?: string; confirm?: string };

export default function Signup() {
  const colors = useColors();
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const usernameCheck = useUsernameCheck(username); // "@sophie is free" / "is taken" as you type
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  // Return in one field moves to the next; Return in the last one signs up
  const usernameRef = useRef<TextFieldRef>(null);
  const emailRef = useRef<TextFieldRef>(null);
  const passwordRef = useRef<TextFieldRef>(null);
  const confirmRef = useRef<TextFieldRef>(null);

  async function handleSignUp() {
    if (loading) return;
    // 1. Check every field and show all problems at once
    const next: Errors = {
      name: name.trim() ? undefined : 'Enter your name',
      username: validateUsername(username) ?? (usernameCheck.status === 'taken' ? usernameCheck.message : undefined),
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
      // check once more right before signing up (someone may have just taken it)
      if (!(await usernameAvailable(username))) {
        setErrors({ username: `@${cleanUsername(username)} is taken. Try another.` });
        return;
      }
      await signUp(name.trim(), cleanUsername(username), email.trim(), password);
      setDone(true);
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  // The account exists but can't log in until the email is confirmed, so that step comes first
  if (done) {
    return (
      <Screen style={{ justifyContent: 'center' }}>
        <SuccessMessage
          icon="mail-outline"
          title="Check your Penn email"
          message={`We sent a confirmation link to ${email.trim()}. Tap it, then come back here and log in.`}
          buttonTitle="Back to log in"
          onPress={() => router.back()}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll style={{ paddingTop: 60 }}>
      <AuthHeader title="Create Account" subtitle="Get started with Dormant" />

      <TextField
        icon="person-outline"
        placeholder="Name"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        autoComplete="name"
        error={errors.name}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => usernameRef.current?.focus()}
      />
      <View style={{ gap: 4 }}>
        <TextField
          icon="at"
          placeholder="Username (friends find you by this)"
          value={username}
          onChangeText={(t) => setUsername(t.replace(/\s/g, ''))}
          autoComplete="username-new"
          textContentType="username"
          maxLength={21}
          error={errors.username}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => emailRef.current?.focus()}
          ref={usernameRef}
        />
        {!errors.username && usernameCheck.message && (
          <AppText size={14} color={usernameCheck.status === 'available' ? colors.sage : colors.error}>
            {usernameCheck.message}
          </AppText>
        )}
      </View>
      <TextField
        icon="mail-outline"
        placeholder="Penn email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="email"
        error={errors.email}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
        ref={emailRef}
      />
      <TextField
        icon="lock-closed-outline"
        placeholder="Password"
        value={password}
        onChangeText={setPassword}
        secure
        autoComplete="new-password"
        error={errors.password}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => confirmRef.current?.focus()}
        ref={passwordRef}
      />
      <TextField
        icon="lock-closed-outline"
        placeholder="Confirm Password"
        value={confirm}
        onChangeText={setConfirm}
        secure
        autoComplete="new-password"
        error={errors.confirm}
        returnKeyType="go"
        onSubmitEditing={handleSignUp}
        ref={confirmRef}
      />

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