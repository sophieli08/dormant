import { AppText } from '@/components/AppText';
import { AvatarCropSheet } from '@/components/AvatarCropSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import Ionicons from '@/components/Ionicons';
import { PillButton } from '@/components/PillButton';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { updateAvatar } from '@/lib/api';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { attempt, attemptSync } from '@/lib/attempt';

const HIDDEN_KEY = 'dormant.hideAddPhoto';
/** Whether the card will show for someone without a photo (Home shows one card at a time). */
export function addPhotoHidden() {
  return wasHidden();
}

function wasHidden() {
  return attemptSync(() => {
    return localStorage.getItem(HIDDEN_KEY) === '1';
  }, () => {
    return false;
  });
}

// On Home, for anyone still on the default profile picture: "Add a profile photo", so friends can
// tell who's who. Add picks a photo, crops it and saves it right here (the same steps as Profile).
// × hides it for good on this device; adding a photo hides it everywhere.
export function AddPhotoBanner({ hasPhoto, onSaved, onHide }: { hasPhoto: boolean; onSaved: () => void; onHide?: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [hidden, setHidden] = useState(wasHidden);
  useEffect(() => { if (hidden) onHide?.(); }, [hidden, onHide]);
  const [draft, setDraft] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();
  if (hasPhoto || hidden) return null;

  async function pick() {
    setError(undefined);
    await attempt(async () => {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (!result.canceled) setDraft(result.assets[0].uri);
    }, (e) => {
      setError(e as Error);
    });
  }

  async function save(photo: Blob) {
    setDraft(undefined);
    setSaving(true);
    setError(undefined);
    await attempt(async () => {
      await updateAvatar(photo);
      onSaved();
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSaving(false);
    });
  }

  function hide() {
    attemptSync(() => {
      localStorage.setItem(HIDDEN_KEY, '1');
    }, () => {});
    setHidden(true);
  }

  return (
    <View style={{ gap: 6 }}>
      <View style={styles.card}>
        <ProfilePhoto url={null} size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText weight="bold" size={16}>
            Add a profile photo
          </AppText>
          <AppText size={13} color={colors.mutedStrong}>
            So friends know it’s you
          </AppText>
        </View>
        <PillButton tone="primary" onPress={pick} disabled={saving} accessibilityRole="button" accessibilityLabel="Add a profile photo" style={styles.add}>
          {saving ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <AppText weight="bold" size={15} color={colors.onPrimary}>
              Add
            </AppText>
          )}
        </PillButton>
        <Pressable onPress={hide} hitSlop={10} accessibilityRole="button" accessibilityLabel="Don’t show this again" style={styles.close}>
          <Ionicons name="close" size={16} color={colors.mutedStrong} />
        </Pressable>
      </View>
      <ErrorMessage error={error} />
      {draft && <AvatarCropSheet uri={draft} onClose={() => setDraft(undefined)} onSave={save} />}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    paddingRight: 30,
    backgroundColor: colors.surface,
    ...squircle(20),
  },
  add: { height: 36, minWidth: 64, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', top: 8, right: 8 },
}));
