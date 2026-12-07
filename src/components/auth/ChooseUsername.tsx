import { AppText } from '@/components/AppText';
import { AuthHeader } from '@/components/auth/AuthHeader';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useColors } from '@/constants/theme';
import { updateMyUsername } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useUsernameCheck } from '@/lib/useUsernameCheck';
import { validateUsername } from '@/lib/validation';
import { useState } from 'react';
import { Pressable } from 'react-native';
import { attempt } from '@/lib/attempt';

// Shown after logging in to an account that has no username yet (made before usernames existed,
// or the one picked at sign-up was taken at the last second). You can't use the app until you pick one,
// because friends find you by it and you can log in with it.
export function ChooseUsername({ onDone }: { onDone: () => void }) {
  const colors = useColors();
  const { signOut } = useAuth();
  const [username, setUsername] = useState('');
  const check = useUsernameCheck(username); // "@sophie is free" / "is taken" as you type
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  async function save() {
    const problem = validateUsername(username) ?? (check.status === 'taken' ? check.message : undefined);
    if (problem) return setError(problem);
    setSaving(true);
    setError(undefined);
    await attempt(async () => {
      await updateMyUsername(username); // also catches one taken at the last second
      onDone();
    }, (e) => {
      setError((e as Error).message);
    }, () => {
      setSaving(false);
    });
  }

  return (
    <Screen scroll style={{ paddingTop: 60 }}>
      <AuthHeader title="Choose your username" subtitle="Friends can find you by it. You can also log in with it." />
      <TextField
        icon="at"
        placeholder="Username"
        value={username}
        onChangeText={(t) => setUsername(t.replace(/\s/g, ''))}
        autoFocus
        autoComplete="username-new"
        textContentType="username"
        maxLength={21}
        error={error}
        returnKeyType="done"
        onSubmitEditing={save}
      />
      {!error && check.message && (
        <AppText size={14} color={check.status === 'available' ? colors.sage : colors.error}>
          {check.message}
        </AppText>
      )}
      <AppText size={14} color={colors.mutedStrong}>
        3-20 letters, numbers, _ or . You can change it later on Profile.
      </AppText>
      <Button title="Continue" onPress={save} loading={saving} />
      <Pressable onPress={signOut} hitSlop={8} style={{ alignSelf: 'center' }} accessibilityRole="button">
        <AppText size={16} color={colors.mutedStrong}>
          Log out
        </AppText>
      </Pressable>
    </Screen>
  );
}
