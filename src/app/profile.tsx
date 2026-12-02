import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { Screen } from '@/components/Screen';
import { makeStyles, useColors } from '@/constants/theme';
import { getMyProfile, removeAvatar, updateAvatar } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { useApi } from '@/lib/useApi';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, View } from 'react-native';

const PHOTO = 132;

export default function ProfileScreen() {
  const colors = useColors();
  const styles = useStyles();
  const { signOut } = useAuth();
  const { data: profile, error, reload } = useApi(() => getMyProfile());
  const [changed, setChanged] = useState<string | null>(); // the new picture after a change (null = removed)
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<Error>();

  const avatarUrl = changed !== undefined ? changed : (profile?.avatarUrl ?? null);

  async function save(action: () => Promise<string | void>) {
    setSaving(true);
    setSaveError(undefined);
    try {
      setChanged((await action()) ?? null);
    } catch (e) {
      setSaveError(e as Error);
    } finally {
      setSaving(false);
    }
  }

  async function pick(source: 'camera' | 'library') {
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setSaveError(new Error('Allow camera access in Settings to take a photo'));
        return;
      }
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      allowsEditing: true, // lets you crop
      aspect: [1, 1], // to a square
      quality: 0.9,
    };
    const result =
      source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled) return;
    save(() => updateAvatar(result.assets[0].uri));
  }

  function changePhoto() {
    if (Platform.OS === 'web') return pick('library'); // the browser has no camera/remove menu
    Alert.alert('Profile picture', undefined, [
      { text: 'Take photo', onPress: () => pick('camera') },
      { text: 'Choose from library', onPress: () => pick('library') },
      ...(avatarUrl ? [{ text: 'Remove photo', style: 'destructive' as const, onPress: () => save(removeAvatar) }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  async function handleLogOut() {
    if (await confirm('Log out of Dormant?', undefined, 'Log out')) signOut();
  }

  return (
    <Screen style={{ paddingTop: 8, paddingBottom: 24 }}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ alignSelf: 'flex-start' }}>
        <Ionicons name="arrow-back" size={28} color={colors.forest} />
      </Pressable>

      {error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : !profile ? (
        <ActivityIndicator color={colors.forest} style={{ marginTop: 80 }} />
      ) : (
        <View style={{ alignItems: 'center', gap: 6, marginTop: 12 }}>
          {/* Tap the picture (or the camera badge) to change it */}
          <Pressable onPress={changePhoto} disabled={saving} accessibilityRole="button" accessibilityLabel="Change profile picture">
            <ProfilePhoto url={avatarUrl} size={PHOTO} />
            {saving && (
              <View style={styles.overlay}>
                <ActivityIndicator color={colors.white} />
              </View>
            )}
            <View style={styles.badge}>
              <Ionicons name="camera" size={18} color={colors.onPrimary} />
            </View>
          </Pressable>

          <AppText weight="bold" size={28} style={{ marginTop: 10 }}>
            {profile.name || 'Your profile'}
          </AppText>
          <AppText color={colors.sage}>{profile.email}</AppText>

          <Pressable onPress={changePhoto} disabled={saving} hitSlop={8} style={{ marginTop: 8 }}>
            <AppText weight="semibold" color={colors.sage}>
              {saving ? 'Saving…' : 'Change photo'}
            </AppText>
          </Pressable>
          <ErrorMessage error={saveError} />
        </View>
      )}

      <View style={{ flex: 1 }} />
      <Button outline title="Log out" icon="log-out-outline" onPress={handleLogOut} />
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  overlay: {
    position: 'absolute',
    inset: 0,
    borderRadius: PHOTO / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  badge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderWidth: 3,
    borderColor: colors.cream,
  },
}));
