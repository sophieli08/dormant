import { AppText } from '@/components/AppText';
import { GlassSwitch } from '@/components/GlassSwitch';
import { BackButton } from '@/components/GlassButton';
import { ErrorMessage } from '@/components/ErrorMessage';
import { OptionSheet } from '@/components/OptionSheet';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { Screen } from '@/components/Screen';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import {
  deleteMyAccount, getActiveSession, getLeaderboard, getMyProfile, getProfileStats, getSpots, removeAvatar, updateAvatar, updateMyName, updateMySettings, updateMyUsername,
} from '@/lib/api';
import { syncPhaseAlerts } from '@/lib/alerts';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { Crowned, isLeader } from '@/components/Crown';
import { Plant, streakPlant } from '@/components/sprout/Sprout';
import { getMyLocation, locationBlocked } from '@/lib/location';
import {
  APPEARANCE_OPTIONS,
  FOCUS_OPTIONS,
  labelOf,
  SUGGEST_OPTIONS,
  TIMELAPSE_OPTIONS,
  VISIBILITY_OPTIONS,
} from '@/lib/settingOptions';
import { updateSettings, useSettings } from '@/lib/settings';
import { useApi } from '@/lib/useApi';
import { useUsernameCheck } from '@/lib/useUsernameCheck';
import { cleanUsername } from '@/lib/validation';
import type { Profile, ProfileSettings } from '@/types';
import { formatHours } from '@/lib/format';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';

import { Fragment, ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';

const PHOTO = 76;
const CARD_RADIUS = 18;
const CARD_PADDING = 4;

type Sheet = 'focus' | 'suggest' | 'spot' | 'timelapse' | 'visibility' | 'appearance' | null;

// Your profile: stats on top, then the settings that matter.
export default function ProfileScreen() {
  const colors = useColors();
  const styles = useStyles();
  const { signOut } = useAuth();
  const { data: loaded, error, reload } = useApi(() => getMyProfile());
  const stats = useApi(() => getProfileStats());
  const spots = useApi(() => getSpots());
  const board = useApi(() => getLeaderboard()); // #1 this week wears a crown
  const settings = useSettings(); // the ones kept on this phone
  const [changes, setChanges] = useState<Partial<Profile>>({}); // saved since the screen opened
  const profile = loaded ? { ...loaded, ...changes } : undefined;
  const [sheet, setSheet] = useState<Sheet>(null);
  const [settingError, setSettingError] = useState<Error>();

  // ---------- photo ----------
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<Error>();

  // `preview`: show this right away (the photo you just picked) while it uploads
  async function savePhoto(action: () => Promise<string | void>, preview?: string | null) {
    const before = profile?.avatarUrl ?? null;
    setSavingPhoto(true);
    setPhotoError(undefined);
    if (preview !== undefined) setChanges((c) => ({ ...c, avatarUrl: preview }));
    try {
      const url = await action();
      setChanges((c) => ({ ...c, avatarUrl: url ?? null }));
    } catch (e) {
      setChanges((c) => ({ ...c, avatarUrl: before })); // put the old photo back
      setPhotoError(e as Error);
    } finally {
      setSavingPhoto(false);
    }
  }

  // Choose a photo from the phone or computer (cropped to a square)
  async function changePhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true, // lets you crop
      aspect: [1, 1], // to a square
      quality: 1, // no extra compression of the full-size photo here (slow); updateAvatar shrinks it
    });
    if (result.canceled) return;
    const picked = result.assets[0].uri;
    savePhoto(() => updateAvatar(picked), picked); // shows the new photo immediately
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
    try {
      if (usernameChanged) {
        const username = await updateMyUsername(usernameDraft);
        setChanges((c) => ({ ...c, username }));
      }
      if (nameChanged) {
        const name = await updateMyName(nameDraft);
        setChanges((c) => ({ ...c, name }));
      }
      setEditingName(false);
    } catch (e) {
      setNameError(e as Error); // stays open so nothing typed is lost
    } finally {
      setSavingName(false);
    }
  }

  // ---------- settings saved on your profile ----------
  // Shows the new value right away; puts the old one back if saving fails.
  async function saveSetting(next: Partial<ProfileSettings>) {
    const before = changes;
    setChanges((c) => ({ ...c, ...next }));
    setSettingError(undefined);
    try {
      await updateMySettings(next);
    } catch (e) {
      setChanges(before);
      setSettingError(e as Error);
    }
  }

  // "Nearest spot" needs location: ask now, and stay on "Default spot" if it's not allowed
  async function setSuggest(next: 'default' | 'nearest') {
    setSettingError(undefined);
    if (next === 'default') return updateSettings({ suggest: 'default' });
    if (await getMyLocation(true)) return updateSettings({ suggest: 'nearest' });
    setSettingError(
      new Error(
        (await locationBlocked())
          ? 'Location is off for Dormant. Turn it on in your phone’s Settings to use Nearest spot.'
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
    if (await confirm('Log out of Dormant?', undefined, 'Log out')) {
      syncPhaseAlerts(null);
      signOut();
    }
  }

  async function handleDelete() {
    const ok = await confirm(
      'Delete your account?',
      'Your study history, friends, profile and photo are deleted for good. This can’t be undone.',
      'Delete account',
    );
    if (!ok) return;
    setDeleting(true);
    setDeleteError(undefined);
    try {
      await syncPhaseAlerts(null);
      await deleteMyAccount(); // logs you out, which closes this screen
    } catch (e) {
      setDeleteError(e as Error);
      setDeleting(false);
    }
  }

  const focusValue = profile ? `${profile.focusMinutes}/${profile.breakMinutes}` : '25/5';
  const defaultSpot = spots.data?.find((s) => s.id === profile?.defaultSpotId);
  const memberSince = profile
    ? new Date(profile.memberSince).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : '';

  return (
    <Screen scroll style={{ paddingTop: 8, gap: 14 }}>
      {/* Back · Edit */}
      <View style={styles.topRow}>
        <BackButton />
        {profile && !editingName && (
          <Pressable onPress={editName} hitSlop={12} accessibilityRole="button" accessibilityLabel="Edit your name and username">
            <AppText weight="bold" size={17} color={colors.sage}>
              Edit
            </AppText>
          </Pressable>
        )}
      </View>

      {error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : !profile ? (
        <ActivityIndicator color={colors.forest} style={{ marginTop: 80 }} />
      ) : (
        <>
          {/* Photo, name, email, member since */}
          <View style={styles.header}>
            <Pressable onPress={changePhoto} disabled={savingPhoto} accessibilityRole="button" accessibilityLabel="Change profile picture">
              <Crowned on={isLeader(board.data, profile.id)} size={PHOTO}>
                <ProfilePhoto url={profile.avatarUrl} size={PHOTO} />
              </Crowned>
              {savingPhoto && (
                <View style={styles.overlay}>
                  <ActivityIndicator color={colors.white} />
                </View>
              )}
              <View style={styles.badge}>
                <Ionicons name="camera" size={13} color={colors.onPrimary} />
              </View>
            </Pressable>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText weight="bold" size={26} numberOfLines={1}>
                {profile.name || 'Add your name'}
              </AppText>
              {profile.username ? (
                <AppText weight="semibold" size={15} numberOfLines={1}>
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
              <AppText size={14} color={colors.mutedStrong} numberOfLines={1}>
                {profile.email}
              </AppText>
              <AppText weight="medium" size={14} color={colors.sage}>
                Member since {memberSince}
              </AppText>
              {profile.avatarUrl && (
                <Pressable onPress={removePhoto} disabled={savingPhoto} hitSlop={6} accessibilityRole="button" style={{ alignSelf: 'flex-start' }}>
                  <AppText weight="semibold" size={13} color={colors.mutedStrong}>
                    Remove photo
                  </AppText>
                </Pressable>
              )}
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
                placeholderTextColor={colors.sage}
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
                  placeholderTextColor={colors.sage}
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
                <IconButton icon="close" label="Cancel" onPress={() => setEditingName(false)} disabled={savingName} />
                <IconButton icon="checkmark" label="Save" onPress={saveName} busy={savingName} primary />
              </View>
            </View>
          )}
          <ErrorMessage error={nameError} />
          <ErrorMessage error={photoError} />

          {/* 140h studied · 8 day streak · 12 friends */}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stat value={stats.data ? formatHours(stats.data.totalHours) : '–'} label="studied" />
            <Stat
              value={stats.data ? String(stats.data.streakDays) : '–'}
              label="day streak"
              art={<Plant spec={streakPlant(stats.data?.streakDays ?? 1, (stats.data?.totalHours ?? 1) > 0)} height={30} sway />}
            />
            <Stat value={stats.data ? String(stats.data.friends) : '–'} label="friends" />
          </View>
          <ErrorMessage error={stats.error} onRetry={stats.reload} />

          <ErrorMessage error={settingError} />

          {/* Studying */}
          <Section title="Studying">
            <Row icon="time-outline" label="Focus & break length" value={`${profile.focusMinutes} / ${profile.breakMinutes}`} onPress={() => setSheet('focus')} />
            <Row icon="navigate-outline" label="Lock in suggests" value={labelOf(SUGGEST_OPTIONS, settings.suggest)} onPress={() => setSheet('suggest')} />
            <Row icon="location-outline" label="Default spot" value={defaultSpot?.shortName ?? 'None'} onPress={() => setSheet('spot')} />
            <Row icon="camera-outline" label="Timelapse" value={settings.timelapse ? 'On' : 'Off'} onPress={() => setSheet('timelapse')} />
          </Section>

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
            options={SUGGEST_OPTIONS}
            selected={settings.suggest}
            onSelect={setSuggest}
            onClose={() => setSheet(null)}
          />
          <OptionSheet
            visible={sheet === 'spot'}
            title="Default spot"
            options={[
              { value: null as string | null, label: 'None', sub: 'Choose on Home each time' },
              ...(spots.data ?? []).map((s) => ({ value: s.id as string | null, label: s.name })),
            ]}
            selected={profile.defaultSpotId}
            onSelect={(defaultSpotId) => saveSetting({ defaultSpotId })}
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

function Stat({ value, label, art }: { value: string; label: string; art?: ReactNode }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.stat}>
      {/* the streak's sprout sits beside its number, so all three cards stay the same height */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 30 }}>
        {art}
        <AppText weight="bold" size={24}>
          {value}
        </AppText>
      </View>
      <AppText size={13} color={colors.mutedStrong}>
        {label}
      </AppText>
    </View>
  );
}

// "STUDYING" + a white card of rows with dividers between them
function Section({ title, children }: { title: string; children: ReactNode[] }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={{ gap: 8 }}>
      <AppText weight="bold" size={13} color={colors.mutedStrong} style={{ letterSpacing: 0.8, marginLeft: 4 }}>
        {title.toUpperCase()}
      </AppText>
      <View style={styles.card}>
        {children.map((child, i) => (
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
  onPress,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  onPress?: () => void;
  children?: ReactNode;
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={value ? `${label}: ${value}` : label}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <Ionicons name={icon} size={22} color={colors.forest} />
      <AppText weight="semibold" size={16} style={{ flex: 1 }} numberOfLines={1}>
        {label}
      </AppText>
      {children ?? (
        <>
          <AppText size={15} color={colors.mutedStrong} numberOfLines={1} style={{ maxWidth: '40%' }}>
            {value}
          </AppText>
          <Ionicons name="chevron-forward" size={18} color={colors.mutedStrong} />
        </>
      )}
    </Pressable>
  );
}

function IconButton({
  icon,
  label,
  onPress,
  disabled,
  busy,
  primary,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  primary?: boolean;
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.iconButton, primary && { backgroundColor: colors.primary }]}
    >
      {busy ? (
        <ActivityIndicator color={primary ? colors.onPrimary : colors.forest} />
      ) : (
        <Ionicons name={icon} size={18} color={primary ? colors.onPrimary : colors.forest} />
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 4 },
  editCard: { gap: 6, padding: 14, ...squircle(18), backgroundColor: colors.surface },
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
  iconButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    ...squircle(10),
    backgroundColor: colors.ink(0.06),
  },
  overlay: {
    position: 'absolute',
    inset: 0,
    borderRadius: PHOTO / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)', // light, so the new photo shows through while it uploads
  },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.cream,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    ...squircle(16),
    backgroundColor: colors.surface,
  },
  card: { paddingHorizontal: 14, paddingVertical: CARD_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54 },
  divider: { height: 1, backgroundColor: colors.line, marginLeft: 34 },
  bottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4, marginTop: 6 },
}));
