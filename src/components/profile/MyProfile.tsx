import { replayOnboarding } from '@/components/onboarding/Onboarding';
import { DevBadge } from '@/components/DevBadge';
import { Heading } from '@/components/Heading';
import { ProfilePlaceholder } from '@/components/ProfilePlaceholder';
import { AppText } from '@/components/AppText';
import { AvatarCropSheet } from '@/components/LazySheets';
import { Badges } from '@/components/badges/Badges';
import { BottomSheet } from '@/components/BottomSheet';
import { GlassSwitch } from '@/components/GlassSwitch';
import { BackButton, IconButton } from '@/components/IconButton';
import { ErrorMessage } from '@/components/ErrorMessage';
import { OptionSheet } from '@/components/OptionSheet';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { Screen } from '@/components/Screen';
import { Squishy } from '@/components/Squishy';
import { fonts, makeStyles, radius, spacing, squircle, textSize, useColors } from '@/constants/theme';
import {
  amDeveloper, deleteMyAccount, getMySchool, getOpenReports, getActiveSession, getCollegeHouses, getLeaderboard, getMyDorm, getMyProfile, getProfileStats, getSpotPitches, getSpots, removeAvatar, updateAvatar, updateMyName, updateMySettings, updateMyUsername, setMyDorm,
} from '@/lib/api';
import { syncPhaseAlerts } from '@/lib/alerts';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { Crowned, isLeader } from '@/components/Crown';
import { getMyLocation, locationBlocked } from '@/lib/location';
import {
  APPEARANCE_OPTIONS,
  FOCUS_OPTIONS,
  labelOf,
  TIMELAPSE_OPTIONS,
  VISIBILITY_OPTIONS,
} from '@/lib/settingOptions';
import { updateSettings, useSettings } from '@/lib/settings';
import { useApi } from '@/lib/useApi';
import { useUsernameCheck } from '@/lib/useUsernameCheck';
import { usernameHref } from '@/lib/profileLink';
import { cleanUsername } from '@/lib/validation';
import type { Profile, ProfileSettings } from '@/types';
import { formatHours } from '@/lib/format';
import Ionicons from '@/components/Ionicons';
import * as ImagePicker from 'expo-image-picker';

import { router, useFocusEffect } from 'expo-router';
import { Children, Fragment, ReactNode, useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, TextInput, View } from 'react-native';
import { attempt } from '@/lib/attempt';

const PHOTO = 76;
const NEAREST = 'nearest'; // Lock in suggests: the nearest spot (otherwise a spot's id)
const CARD_RADIUS = 18;
const CARD_PADDING = 4;

type Sheet = 'photo' | 'focus' | 'suggest' | 'dorm' | 'timelapse' | 'visibility' | 'appearance' | null;

// Your profile: stats on top, then the settings that matter.
export default function ProfileScreen() {
  const colors = useColors();
  const styles = useStyles();
  const { signOut, user } = useAuth();
  const { data: loaded, error, reload } = useApi(() => getMyProfile(), [], 'my-profile');
  const stats = useApi(() => getProfileStats(), [], 'profile-stats');
  const spots = useApi(() => getSpots(), [], 'spots');
  // where you live: becomes your "My dorm" spot, suggested by Lock in when you're home
  const houses = useApi(() => getCollegeHouses(), [], 'college-houses');
  const dormApi = useApi(() => getMyDorm(), [], 'my-dorm');
  const [dormChange, setDormChange] = useState<string | null>(); // shown right away while it saves
  const dorm = dormChange !== undefined ? dormChange : dormApi.data;
  const board = useApi(() => getLeaderboard(), [], 'leaderboard'); // #1 this week wears a crown
  const school = useApi(() => getMySchool(), [user?.id], 'my-school');
  const settings = useSettings(); // the ones kept on this phone
  // the Dormant team: how many spot pitches wait for a decision (null for everyone else)
  const pitchCount = useApi(() => amDeveloper().then((dev) => (dev ? getSpotPitches().then((p) => p.length) : null)), []);
  const reportCount = useApi(() => amDeveloper().then((dev) => (dev ? getOpenReports().then((r) => r.length) : null)), []);
  const reloadPitches = pitchCount.reload;
  const reloadReports = reportCount.reload;
  useFocusEffect(useCallback(() => {
    reloadPitches();
    reloadReports();
  }, [reloadPitches, reloadReports]));
  const [changes, setChanges] = useState<Partial<Profile>>({}); // saved since the screen opened
  const profile = loaded ? { ...loaded, ...changes } : undefined;
  const [sheet, setSheet] = useState<Sheet>(null);
  const [settingError, setSettingError] = useState<Error>();

  // ---------- photo ----------
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<Error>();
  const [photoDraft, setPhotoDraft] = useState<string>();

  // `preview`: show this right away (the photo you just picked) while it uploads
  async function savePhoto(action: () => Promise<string | void>, preview?: string | null) {
    const before = profile?.avatarUrl ?? null;
    setSavingPhoto(true);
    setPhotoError(undefined);
    if (preview !== undefined) setChanges((c) => ({ ...c, avatarUrl: preview }));
    await attempt(async () => {
      const url = await action();
      setChanges((c) => ({ ...c, avatarUrl: url ?? null }));
    }, (e) => {
      setChanges((c) => ({ ...c, avatarUrl: before })); // put the old photo back
      setPhotoError(e as Error);
    }, () => {
      setSavingPhoto(false);
    });
  }

  async function changePhoto() {
    setPhotoError(undefined);
    await attempt(async () => {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (!result.canceled) setPhotoDraft(result.assets[0].uri);
    }, (error) => {
      setPhotoError(error as Error);
    });
  }

  function saveCrop(photo: Blob) {
    // the iOS app's crop is a file (AvatarCropSheet.native.tsx): show it by its link; a browser's is a Blob
    const file = Platform.OS === 'web' ? null : (photo as unknown as { uri: string }).uri;
    const preview = file ?? URL.createObjectURL(photo);
    setPhotoDraft(undefined);
    savePhoto(() => updateAvatar(photo), preview).finally(() => {
      if (!file) URL.revokeObjectURL(preview);
    });
  }

  async function removePhoto() {
    if (await confirm('Remove your profile picture?', undefined, 'Remove')) savePhoto(removeAvatar);
  }

  // ---------- name and username ("Edit") ----------
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [usernameDraft, setUsernameDraft] = useState('');
  const usernameCheck = useUsernameCheck(editingName ? usernameDraft : '', profile?.username);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<Error>();

  function editName() {
    setNameDraft(profile?.name ?? '');
    setUsernameDraft(profile?.username ?? '');
    setNameError(undefined);
    setEditingName(true);
  }

  async function saveName() {
    if (savingName || !profile) return;
    const nameChanged = nameDraft.trim() !== profile.name;
    const usernameChanged = cleanUsername(usernameDraft) !== (profile.username ?? '');
    if (usernameChanged && usernameCheck.status === 'taken') return setNameError(new Error(usernameCheck.message));
    setSavingName(true);
    setNameError(undefined);
    await attempt(async () => {
      if (nameChanged) {
        const name = await updateMyName(nameDraft);
        setChanges((c) => ({ ...c, name }));
      }
      if (usernameChanged) {
        const username = await updateMyUsername(usernameDraft);
        setChanges((c) => ({ ...c, username }));
        router.replace(usernameHref(username));
      }
      setEditingName(false);
    }, (e) => {
      setNameError(e as Error); // stays open so nothing typed is lost
    }, () => {
      setSavingName(false);
    });
  }

  // ---------- settings saved on your profile ----------
  // Shows the new value right away; puts the old one back if saving fails.
  async function saveDorm(house: string | null) {
    setDormChange(house);
    setSettingError(undefined);
    await attempt(async () => {
      await setMyDorm(house);
      spots.reload();
    }, (e) => {
      setDormChange(undefined);
      setSettingError(e as Error);
    });
  }

  async function saveSetting(next: Partial<ProfileSettings>) {
    const before = changes;
    setChanges((c) => ({ ...c, ...next }));
    setSettingError(undefined);
    await attempt(async () => {
      await updateMySettings(next);
    }, (e) => {
      setChanges(before);
      setSettingError(e as Error);
    });
  }

  // Lock in suggests: "Nearest spot" (needs location: ask now, and keep the old choice if it's not
  // allowed), or one spot you pick, which becomes your default spot
  async function setSuggest(next: string) {
    setSettingError(undefined);
    if (next !== NEAREST) {
      updateSettings({ suggest: 'default' });
      if (next !== profile?.defaultSpotId) await saveSetting({ defaultSpotId: next });
      return;
    }
    if (await getMyLocation('manual')) return updateSettings({ suggest: 'nearest' });
    setSettingError(
      new Error(
        (await locationBlocked())
          ? 'Location is turned off for dormant. Turn it on in your settings to use Nearest spot.'
          : 'Couldn’t find your location. Try again outside or near a window.',
      ),
    );
  }

  function setAlerts(on: boolean) {
    updateSettings({ alerts: on });
    // turn the scheduled notifications for a running focus session on or off
    getActiveSession()
      .then(syncPhaseAlerts)
      .catch(() => {});
  }

  // ---------- log out / delete ----------
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<Error>();

  async function handleLogOut() {
    if (await confirm('Log out?', undefined, 'Log out')) {
      syncPhaseAlerts(null);
      signOut();
    }
  }

  async function handleDelete() {
    const ok = await confirm(
      'Delete your account?',
      'Everything you’ve done here is deleted for good. This can’t be undone.',
      'Delete account',
    );
    if (!ok) return;
    setDeleting(true);
    setDeleteError(undefined);
    await attempt(async () => {
      await syncPhaseAlerts(null);
      await deleteMyAccount(); // logs you out, which closes this screen
    }, (e) => {
      setDeleteError(e as Error);
      setDeleting(false);
    });
  }

  const focusValue = profile ? `${profile.focusMinutes}/${profile.breakMinutes}` : '25/5';
  const defaultSpot = spots.data?.find((s) => s.id === profile?.defaultSpotId);
  const memberSince = profile
    ? new Date(profile.memberSince).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : '';

  return (
    <Screen scroll style={{ paddingTop: 8 }}>
      {/* Back · Edit */}
      <View style={styles.topRow}>
        <BackButton />
        {profile && !editingName && (
          <Pressable onPress={editName} hitSlop={12} accessibilityRole="button" accessibilityLabel="Edit your name and username">
            <AppText weight="bold" size={17} color={colors.mutedStrong}>
              Edit
            </AppText>
          </Pressable>
        )}
      </View>

      {error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : !profile ? (
        <ProfilePlaceholder avatarSize={PHOTO} />
      ) : (
        <>
          {/* Photo, name, email, member since */}
          <View style={styles.header}>
            <Pressable
              onPress={profile.avatarUrl ? () => setSheet('photo') : changePhoto}
              disabled={savingPhoto}
              accessibilityRole="button"
              accessibilityLabel={profile.avatarUrl ? 'Edit profile picture' : 'Add profile picture'}
              style={styles.photoButton}
            >
              <View>
                <Crowned on={isLeader(board.data, profile.id)} size={PHOTO}>
                  <ProfilePhoto url={profile.avatarUrl} size={PHOTO} />
                </Crowned>
                {savingPhoto && (
                  <View style={styles.overlay}>
                    <ActivityIndicator color={colors.white} />
                  </View>
                )}
              </View>
              <Ionicons name="camera-outline" size={18} color={colors.forest} aria-hidden />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Heading mobileSize={26} numberOfLines={1}>
                {profile.name || 'Add your name'}
              </Heading>
              {profile.username ? (
                <AppText weight="semibold" size={15} color={colors.mutedStrong} numberOfLines={1}>
                  @{profile.username}
                </AppText>
              ) : (
                // no username yet (accounts from before usernames): friends can't find you
                <Pressable onPress={editName} hitSlop={6} accessibilityRole="button">
                  <AppText weight="bold" size={15} color={colors.error}>
                    Pick a username so friends can find you ›
                  </AppText>
                </Pressable>
              )}
              {school.data && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Ionicons name="school-outline" size={15} color={colors.mutedStrong} />
                  <AppText weight="semibold" size={14} color={colors.mutedStrong} numberOfLines={1} style={{ flexShrink: 1 }}>
                    {school.data.name}
                  </AppText>
                </View>
              )}
              <AppText size={14} color={colors.mutedStrong} numberOfLines={1}>
                {profile.email}
              </AppText>
              <AppText size={14} color={colors.mutedStrong}>
                Member since {memberSince}
              </AppText>
              <DevBadge id={user?.id} label />
            </View>
          </View>
          {/* Edit: name and username */}
          {editingName && (
            <View style={styles.editCard}>
              <AppText weight="semibold" size={13} color={colors.mutedStrong}>
                NAME (what friends see)
              </AppText>
              <TextInput
                value={nameDraft}
                onChangeText={setNameDraft}
                placeholder="Your name"
                placeholderTextColor={colors.placeholder}
                autoCapitalize="words"
                autoComplete="name"
                returnKeyType="next"
                editable={!savingName}
                maxLength={60}
                style={styles.nameInput}
              />
              <AppText weight="semibold" size={13} color={colors.mutedStrong} style={{ marginTop: 6 }}>
                USERNAME (how friends find you)
              </AppText>
              <View style={styles.usernameBox}>
                <AppText weight="semibold" size={18} color={colors.mutedStrong}>
                  @
                </AppText>
                <TextInput
                  value={usernameDraft}
                  onChangeText={(t) => setUsernameDraft(t.replace(/\s/g, ''))}
                  placeholder="username"
                  placeholderTextColor={colors.placeholder}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username-new"
                  returnKeyType="done"
                  onSubmitEditing={saveName}
                  editable={!savingName}
                  maxLength={21}
                  style={[styles.nameInput, { flex: 1, paddingHorizontal: 4, backgroundColor: 'transparent' }]}
                />
              </View>
              {usernameCheck.message && (
                <AppText size={13} color={usernameCheck.status === 'available' ? colors.sage : colors.error}>
                  {usernameCheck.message}
                </AppText>
              )}
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <IconButton icon="close" label="Cancel" onPress={() => setEditingName(false)} disabled={savingName} size={36} />
                <IconButton icon="checkmark" label="Save" onPress={saveName} busy={savingName} size={36} />
              </View>
            </View>
          )}
          <ErrorMessage error={nameError} />
          <ErrorMessage error={photoError} />
          {photoDraft && <AvatarCropSheet uri={photoDraft} onClose={() => setPhotoDraft(undefined)} onSave={saveCrop} />}

          {/* 140h studied · 8 day streak · 12 friends */}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stat value={stats.data ? formatHours(stats.data.totalHours) : '–'} label="studied" />
            <Stat value={stats.data ? String(stats.data.streakDays) : '–'} label="day streak" />
            <Stat value={stats.data ? String(stats.data.friends) : '–'} label="friends" />
          </View>
          <ErrorMessage error={stats.error} onRetry={stats.reload} />

          {/* Badges: earned first, the rest greyed out */}
          <Badges />

          <ErrorMessage error={settingError} />

          {/* Studying */}
          <Section title="Studying">
            <Row icon="time-outline" label="Focus & break length" value={`${profile.focusMinutes} / ${profile.breakMinutes}`} onPress={() => setSheet('focus')} />
            <Row
              icon={settings.suggest === 'nearest' ? 'navigate-outline' : 'location-outline'}
              label="Lock in suggests"
              value={settings.suggest === 'nearest' ? 'Nearest spot' : (defaultSpot?.shortName ?? 'Pick on Home')}
              onPress={() => setSheet('suggest')}
            />
            <Row icon="bed-outline" label="Dorm" value={houses.data?.find((h) => h.name === dorm)?.shortName ?? 'None'} onPress={() => setSheet('dorm')} />
            <Row icon="camera-outline" label="Timelapse" value={settings.timelapse ? 'On' : 'Off'} onPress={() => setSheet('timelapse')} />
          </Section>

          {/* The Dormant team only: spots people pitched, to add for everyone */}
          {pitchCount.data != null && (
            <Section title="dormant team">
              <Row
                icon="add-circle-outline"
                label="Spot pitches"
                value={pitchCount.data ? `${pitchCount.data} to review` : 'None'}
                badge={pitchCount.data ?? 0}
                onPress={() => router.push('/spot-pitches')}
              />
              <Row
                icon="flag-outline"
                label="Reports"
                value={reportCount.data ? `${reportCount.data} to look at` : 'None'}
                badge={reportCount.data ?? 0}
                onPress={() => router.push('/reports')}
              />
              <Row icon="play-circle-outline" label="Replay onboarding" onPress={() => replayOnboarding().catch(() => {})} />
            </Section>
          )}

          {/* Privacy & alerts */}
          <Section title="Privacy & alerts">
            <Row
              icon="eye-outline"
              label="Who sees where I study"
              value={labelOf(VISIBILITY_OPTIONS, profile.shareStudying)}
              onPress={() => setSheet('visibility')}
            />
            <Row icon="notifications-outline" label="Block & break alerts">
              <GlassSwitch value={settings.alerts} onValueChange={setAlerts} accessibilityLabel="Block and break alerts" />
            </Row>
            <Row icon="ban-outline" label="Blocked" onPress={() => router.push('/blocked')} />
            <Row icon="moon-outline" label="Appearance" value={labelOf(APPEARANCE_OPTIONS, settings.appearance)} onPress={() => setSheet('appearance')} />
          </Section>

          {/* Log out · Delete account */}
          <View style={styles.bottomRow}>
            <Pressable onPress={handleLogOut} hitSlop={10} accessibilityRole="button">
              <AppText weight="bold" size={16}>
                Log out
              </AppText>
            </Pressable>
            <Pressable onPress={handleDelete} disabled={deleting} hitSlop={10} accessibilityRole="button">
              {deleting ? (
                <ActivityIndicator color={colors.error} />
              ) : (
                <AppText weight="bold" size={16} color={colors.error}>
                  Delete account
                </AppText>
              )}
            </Pressable>
          </View>
          <ErrorMessage error={deleteError} />

          {/* The choosers */}
          {profile.avatarUrl && !photoDraft && (
            <BottomSheet visible={sheet === 'photo'} title="Profile picture" onClose={() => setSheet(null)}>
              <Pressable
                onPress={() => {
                  setSheet(null);
                  void changePhoto();
                }}
                disabled={sheet !== 'photo'}
                accessibilityRole="button"
                style={({ pressed }) => [styles.photoAction, pressed && { opacity: 0.6 }]}
              >
                <AppText weight="semibold" size={17}>Change photo</AppText>
              </Pressable>
              <View style={styles.divider} />
              <Pressable
                onPress={() => {
                  setSheet(null);
                  void removePhoto();
                }}
                disabled={sheet !== 'photo'}
                accessibilityRole="button"
                style={({ pressed }) => [styles.photoAction, pressed && { opacity: 0.6 }]}
              >
                <AppText weight="semibold" size={17} color={colors.error}>Remove photo</AppText>
              </Pressable>
            </BottomSheet>
          )}
          <OptionSheet
            visible={sheet === 'focus'}
            title="Focus & break length"
            options={FOCUS_OPTIONS}
            selected={focusValue}
            onSelect={(v) => {
              const [focusMinutes, breakMinutes] = v.split('/').map(Number);
              saveSetting({ focusMinutes, breakMinutes });
            }}
            onClose={() => setSheet(null)}
          />
          <OptionSheet
            visible={sheet === 'suggest'}
            title="Lock in suggests"
            options={[
              { value: NEAREST, label: 'Nearest spot', sub: 'Uses your location to pick the spot you’re at' },
              ...(spots.data ?? []).map((s, i) => ({ value: s.id, label: s.name, heading: i === 0 ? 'Or always start at' : undefined })),
            ]}
            selected={settings.suggest === 'nearest' ? NEAREST : (profile.defaultSpotId ?? '')}
            onSelect={setSuggest}
            onClose={() => setSheet(null)}
          />
          <OptionSheet
            visible={sheet === 'dorm'}
            title="Where do you live?"
            options={[
              { value: null as string | null, label: 'None', sub: 'Off campus, or rather not say' },
              ...(houses.data ?? []).map((h) => ({ value: h.name as string | null, label: h.name })),
            ]}
            selected={dorm ?? null}
            onSelect={saveDorm}
            onClose={() => setSheet(null)}
          />
          <OptionSheet
            visible={sheet === 'timelapse'}
            title="Timelapse"
            options={TIMELAPSE_OPTIONS}
            selected={settings.timelapse}
            onSelect={(timelapse) => updateSettings({ timelapse })}
            onClose={() => setSheet(null)}
          />
          <OptionSheet
            visible={sheet === 'visibility'}
            title="Who sees where I study"
            options={VISIBILITY_OPTIONS}
            selected={profile.shareStudying}
            onSelect={(shareStudying) => saveSetting({ shareStudying })}
            onClose={() => setSheet(null)}
          />
          <OptionSheet
            visible={sheet === 'appearance'}
            title="Appearance"
            options={APPEARANCE_OPTIONS}
            selected={settings.appearance}
            onSelect={(appearance) => updateSettings({ appearance })}
            onClose={() => setSheet(null)}
          />
        </>
      )}
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.stat}>
      <AppText weight="bold" size={24}>
        {value}
      </AppText>
      <AppText size={13} color={colors.mutedStrong}>
        {label}
      </AppText>
    </View>
  );
}

// "STUDYING" + a white card of rows with dividers between them
function Section({ title, children }: { title: string; children: ReactNode | ReactNode[] }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={{ gap: 8 }}>
      <AppText weight="bold" size={13} color={colors.mutedStrong} style={{ marginLeft: 4 }}>
        {title}
      </AppText>
      <View style={styles.card}>
        {Children.toArray(children).map((child, i) => (
          <Fragment key={i}>
            {i > 0 && <View style={styles.divider} />}
            {child}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

// One settings row: icon, label, and either a value + chevron (tap to change) or a control (children)
function Row({
  icon,
  label,
  value,
  badge = 0,
  onPress,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  badge?: number; // something new to see: a red count, like Messages and the bell, instead of the value
  onPress?: () => void;
  children?: ReactNode;
}) {
  const colors = useColors();
  const styles = useStyles();
  const content = (
    <>
      <Ionicons name={icon} size={22} color={colors.forest} />
      <AppText weight="semibold" size={16} style={{ flex: 1, minWidth: 0 }}>
        {label}
      </AppText>
      {children ?? (
        <>
          {badge > 0 ? (
            <View style={styles.badge}>
              <AppText weight="bold" size={12} color="#FFFFFF" style={{ fontVariant: ['tabular-nums'] }}>
                {badge > 9 ? '9+' : badge}
              </AppText>
            </View>
          ) : (
            <AppText size={15} color={colors.mutedStrong} numberOfLines={2} style={{ maxWidth: '36%', textAlign: 'right' }}>
              {value}
            </AppText>
          )}
          <Ionicons name="chevron-forward" size={18} color={colors.mutedStrong} />
        </>
      )}
    </>
  );
  return onPress ? (
    <Squishy onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${label}: ${value}` : label} style={styles.row}>
      {content}
    </Squishy>
  ) : <View style={styles.row}>{content}</View>;
}

const useStyles = makeStyles((colors) => ({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 4 },
  editCard: { gap: 12, padding: 16, ...squircle(18), backgroundColor: colors.surface },
  usernameBox: { flexDirection: 'row', alignItems: 'center', paddingLeft: 10, ...squircle(radius.input), backgroundColor: colors.ink(0.05) },
  nameInput: {
    height: 44,
    paddingHorizontal: 10,
    fontFamily: fonts.semibold,
    fontSize: textSize(18),
    color: colors.forest,
    backgroundColor: colors.ink(0.05),
    ...squircle(radius.input),
  },
  photoButton: { alignItems: 'center', gap: 5 },
  badge: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.error },
  photoAction: { minHeight: 48, justifyContent: 'center' },
  overlay: {
    position: 'absolute',
    inset: 0,
    borderRadius: PHOTO / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)', // light, so the new photo shows through while it uploads
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    ...squircle(16),
    backgroundColor: colors.surface,
  },
  card: { paddingHorizontal: spacing.card, paddingVertical: CARD_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, minHeight: 54 },
  divider: { height: 1, backgroundColor: colors.line, marginLeft: 32 },
  bottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4, marginTop: 6 },
}));
