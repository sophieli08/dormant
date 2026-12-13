import { Heading } from '@/components/Heading';
import { AppText } from '@/components/AppText';
import { BackButton } from '@/components/IconButton';
import { Button } from '@/components/Button';
import { AddressAndLocation } from '@/components/AddressAndLocation';
import { AddSpotForm } from '@/components/AddSpotForm';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { SquircleImage } from '@/components/SquircleImage';
import { spacing, START_BUTTON_H, useColors } from '@/constants/theme';
import { SegmentedControl } from '@/components/SegmentedControl';
import { amDeveloper, getActiveSession, getMyProfile, getMySchool, getSchools, getSpot, placeMySpot, removeMySpot, setSpotAddress, startSession } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { BREAK_MIN, FOCUS_MIN } from '@/lib/pomodoro';
import { spotMeta, withDistances, type LatLng } from '@/lib/spots';
import { useLiveSpotCounts } from '@/lib/live';
import { useApi } from '@/lib/useApi';
import { useMyLocation } from '@/lib/useMyLocation';
import type { Feature, StudyMode } from '@/types';
import Ionicons from '@/components/Ionicons';
import { Icon, type IconName } from '@/components/Icon';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ReactNode, useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { attempt } from '@/lib/attempt';

// Icon + label for each feature a spot can have (Ionicons like the rest of the app, plus a
// drawn chair, see Icon.tsx)
const FEATURES: Record<Feature, { label: string; icon: IconName }> = {
  wifi: { label: 'Wi-Fi', icon: 'wifi-outline' },
  outlets: { label: 'Outlets', icon: 'flash-outline' },
  open_seating: { label: 'Open seating', icon: 'chair-outline' },
  group_rooms: { label: 'Group rooms', icon: 'people-outline' },
  quiet: { label: 'Quiet', icon: 'volume-mute-outline' },
};

export default function SpotDetail() {
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>(); // "tangen" from /spot/tangen
  const { data: spot, error, reload } = useApi(() => getSpot(id), [id], 'spot');
  useLiveSpotCounts(reload); // "12 studying" stays up to date
  const [starting, setStarting] = useState(false);
  const [mode, setMode] = useState<StudyMode>('open');
  const [showWeek, setShowWeek] = useState(false); // tap Hours to see every day
  const here = useMyLocation(); // "0.3 mi" from where you are
  const [startError, setStartError] = useState<string>();
  // Already studying somewhere? Then offer to go back to that session instead of starting a new one.
  const active = useApi(() => getActiveSession());
  const me = useApi(() => getMyProfile(), [], 'my-profile'); // your focus & break length (set on Profile)
  const reloadActive = active.reload;
  useFocusEffect(useCallback(() => reloadActive(), [reloadActive]));
  const running = active.data;

  async function handleStart() {
    if (!spot) return;
    setStartError(undefined);
    setStarting(true);
    await attempt(async () => {
      await startSession(spot.id, undefined, mode);
      router.replace('/session', { inTransition: true }); // replace: going "back" from the timer shouldn't land here
    }, (e) => {
      setStartError((e as Error).message);
      reloadActive(); // maybe one was started on another device: then offer to go to it
    }, () => {
      setStarting(false);
    });
  }

  // A spot you added yourself (not your dorm: that's Profile → Dorm) can be taken off your list
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<Error>();
  async function handleRemove() {
    if (!spot) return;
    const ok = await confirm(`Remove ${spot.name}?`, 'Your sessions there stay in your history.', 'Remove');
    if (!ok) return;
    setRemoving(true);
    setRemoveError(undefined);
    await attempt(async () => {
      await removeMySpot(spot.id);
      if (router.canGoBack()) router.back();
      else router.replace('/explore');
    }, (e) => {
      setRemoveError(e as Error);
      setRemoving(false);
    });
  }

  // ...or moved to where you are, so Lock in suggests it when you're here
  const [placing, setPlacing] = useState(false);
  const [placed, setPlaced] = useState(false);
  async function handlePlace() {
    if (!spot || !here) return;
    setPlacing(true);
    setRemoveError(undefined);
    await attempt(async () => {
      await placeMySpot(spot.id, here);
      setPlaced(true);
      reload();
    }, (e) => {
      setRemoveError(e as Error);
    }, () => {
      setPlacing(false);
    });
  }

  // The team can fix a spot's address and where it is on the map (not one only you see: that's above)
  const developer = useApi(() => amDeveloper(), []);
  const schools = useApi(() => getSchools(), []); // the spot's city, for Maps
  const homeSchool = useApi(getMySchool);
  const visiting = !!spot && !!homeSchool.data && spot.schoolId !== homeSchool.data.id;
  const campus = visiting && spot ? schools.data?.get(spot.schoolId)?.shortName : undefined;
  const [editing, setEditing] = useState(false);
  const [addingInside, setAddingInside] = useState(false); // the "add a spot in this building" sheet

  const pin = spot?.latitude != null && spot.longitude != null ? `${spot.latitude},${spot.longitude}` : null;
  const mapLocation = pin || spot?.address;
  function openMaps() {
    if (!spot || !mapLocation) return;
    // the spot's city (a friend's spot can be at another school)
    const city = schools.data?.get(spot.schoolId)?.city;
    const q = encodeURIComponent(pin || (city && !spot.address.includes(city) ? `${spot.address}, ${city}` : spot.address));
    // iPhones, iPads and Macs open Apple Maps; everything else, Google Maps
    const apple = Platform.OS === 'ios' || /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent ?? '');
    Linking.openURL(apple ? `https://maps.apple.com/?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`);
  }

  return (
    <Screen scroll style={{ paddingTop: 8 }}>
      <BackButton />

      {!spot ? (
        error ? (
          <ErrorMessage error={error} onRetry={reload} />
        ) : (
          <ActivityIndicator color={colors.forest} style={{ marginTop: 80 }} />
        )
      ) : (
        <>
          <View style={{ gap: 4 }}>
            <SquircleImage source={spot.image} style={styles.photo} />
            {/* who took it, for photos under a Creative Commons license (they ask to be credited) */}
            {spot.imageCredit && (
              <AppText size={11} color={colors.mutedStrong} style={{ textAlign: 'right' }}>
                {spot.imageCreditsUrl ? (
                  <a href={spot.imageCreditsUrl} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>
                    Photo: {spot.imageCredit}
                  </a>
                ) : `Photo: ${spot.imageCredit}`}
              </AppText>
            )}
          </View>

          <View>
            <Heading mobileSize={34}>
              {campus ? `${spot.name}, ${campus}` : spot.name}
            </Heading>
            <AppText weight="medium" size={18}>
              {spotMeta(withDistances([spot], here)[0])}
            </AppText>
          </View>

          <View style={{ gap: spacing.related }}>
            <AppText weight="medium" size={20}>
              About
            </AppText>
            <AppText>{spot.about}</AppText>
          </View>

          {spot.features.length > 0 && (
            <View style={{ gap: spacing.related }}>
              <AppText weight="medium" size={20}>
                Features
              </AppText>
              <View style={styles.features}>
                {spot.features.map((f) => (
                  <View key={f} style={styles.feature}>
                    <Icon name={FEATURES[f].icon} size={26} color={colors.forest} />
                    <AppText weight="medium" size={14}>
                      {FEATURES[f].label}
                    </AppText>
                  </View>
                ))}
              </View>
            </View>
          )}

          <View>
            <Divider />
            <InfoRow icon="time-outline" title="Hours" onPress={spot.week.length ? () => setShowWeek(!showWeek) : undefined} expanded={showWeek}>
              {spot.isOpen !== null && (
                <AppText weight="medium" size={15} color={spot.isOpen ? colors.forest : colors.error}>
                  {spot.isOpen ? 'Open now' : 'Closed'}
                </AppText>
              )}
              <AppText weight="medium" size={15}>
                {spot.isOpen !== null ? ' · ' : ''}{spot.todayHours}
              </AppText>
            </InfoRow>
            {showWeek && (
              // Mon–Sun, today in bold
              <View style={styles.week}>
                {spot.week.map((d) => {
                  const today = d.day === todayLabel(spot.timeZone);
                  return (
                    <View key={d.day} style={styles.weekRow}>
                      <AppText weight={today ? 'bold' : 'regular'} size={15} style={{ width: 48 }}>
                        {d.day}
                      </AppText>
                      <AppText weight={today ? 'bold' : 'regular'} size={15} color={d.hours === 'Closed' ? colors.error : colors.forest}>
                        {d.hours}
                      </AppText>
                    </View>
                  );
                })}
              </View>
            )}
            {spot.hoursUrl && (showWeek || spot.todayHours === 'Hours unavailable') && (
              <a href={spot.hoursUrl} target="_blank" rel="noopener noreferrer" style={{ alignSelf: 'flex-start', marginLeft: 36, marginBottom: 12, color: colors.mutedStrong }}>
                <AppText size={14} color={colors.mutedStrong}>Official venue page ↗</AppText>
              </a>
            )}
            <Divider />
            <InfoRow icon="location-sharp" title="Location" onPress={mapLocation ? openMaps : undefined}>
              <AppText weight="medium" size={15}>
                {spot.address || (mapLocation ? 'View on map' : 'Location unavailable')}
              </AppText>
            </InfoRow>
            <Divider />
          </View>

          {running ? (
            // a session is already running: one at a time
            <View style={{ gap: spacing.related, marginTop: 4 }}>
              <AppText weight="bold" size={16}>
                {running.spot.id === spot.id ? 'You’re studying here right now' : `You’re studying at ${running.spot.name}`}
              </AppText>
              <Button
                big
                title="Go to your session"
                icon="arrow-forward"
                iconSize={28}
                height={START_BUTTON_H}
                onPress={() => router.push('/session', { inTransition: true })}
              />
            </View>
          ) : (
            <>
              {/* How do you want to study? */}
              <View style={{ gap: spacing.related, marginTop: 4 }}>
                <AppText weight="bold" size={16}>
                  How do you want to study?
                </AppText>
                <SegmentedControl<StudyMode>
                  options={[
                    { value: 'open', label: 'Open', sub: 'no breaks' },
                    { value: 'focus', label: 'Focus', sub: `${me.data?.focusMinutes ?? FOCUS_MIN} + ${me.data?.breakMinutes ?? BREAK_MIN}` },
                  ]}
                  value={mode}
                  onChange={setMode}
                />
              </View>

              <Button
                big
                title={mode === 'focus' ? 'Start focus block' : 'Start locking in'}
                icon="play"
                iconSize={28}
                height={START_BUTTON_H}
                onPress={handleStart}
                loading={starting || active.loading}
              />
              {startError && (
                <AppText color={colors.error} style={{ textAlign: 'center' }}>
                  {startError}
                </AppText>
              )}
            </>
          )}

          {/* a study spot somewhere else in this building or residence hall: "3rd floor lounge" */}
          {spot.building && homeSchool.data?.id === spot.schoolId && !(spot.mine && !spot.isDorm) && (
            <View style={{ marginTop: 8 }}>
              <Button outline title={`Add a spot in ${spot.building}`} icon="add" onPress={() => setAddingInside(true)} />
              <BottomSheet visible={addingInside} title={`A spot in ${spot.building}`} onClose={() => setAddingInside(false)}>
                {addingInside && (
                  <AddSpotForm
                    building={spot.building}
                    onAdded={(id) => {
                      setAddingInside(false);
                      router.push({ pathname: '/spot/[id]', params: { id } });
                    }}
                  />
                )}
              </BottomSheet>
            </View>
          )}

          {spot.mine && !spot.isDorm && (
            <View style={{ gap: 8, marginTop: 8 }}>
              {here && (
                <Button
                  outline
                  title={placed ? 'Moved to where you are' : spot.latitude == null ? 'Set its location to where I am' : 'Move it to where I am'}
                  icon={placed ? 'checkmark' : 'navigate-outline'}
                  onPress={handlePlace}
                  loading={placing}
                  disabled={placed}
                />
              )}
              <Button outline title="Remove this spot" icon="trash-outline" onPress={handleRemove} loading={removing} />
              <ErrorMessage error={removeError} />
            </View>
          )}

          {developer.data && !spot.mine && (
            <View style={{ marginTop: 8 }}>
              <Button outline title="Edit address" icon="create-outline" onPress={() => setEditing(true)} />
              <BottomSheet visible={editing} title={`Where is ${spot.name}?`} onClose={() => setEditing(false)}>
                {/* mounted only while open, so it starts from what's saved each time */}
                {editing && (
                  <EditAddress
                    spotId={spot.id}
                    address={spot.address}
                    where={spot.latitude != null && spot.longitude != null ? { latitude: spot.latitude, longitude: spot.longitude } : null}
                    onSaved={() => {
                      setEditing(false);
                      reload();
                    }}
                  />
                )}
              </BottomSheet>
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

// The Edit address sheet's form (the team): type the address to put it there on the map, or use where you are
function EditAddress({ spotId, address: saved, where: savedWhere, onSaved }: { spotId: string; address: string; where: LatLng | null; onSaved: () => void }) {
  const [address, setAddress] = useState(saved);
  const [where, setWhere] = useState(savedWhere);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();
  async function save() {
    setSaving(true);
    setError(undefined);
    await attempt(async () => {
      await setSpotAddress(spotId, address, where);
      onSaved();
    }, (e) => {
      setError(e as Error);
      setSaving(false);
    });
  }
  return (
    <View style={{ gap: 16 }}>
      <AddressAndLocation spotId={spotId} address={address} onAddress={setAddress} where={where} onWhere={setWhere} savedAs="Where it is now" lookUpFirst={!savedWhere} />
      <ErrorMessage error={error} />
      <Button title="Save" onPress={save} loading={saving} />
    </View>
  );
}

// One row like "🕒 Hours / Open now · 7:00 AM - 10:00 PM". Tappable if onPress is given.
function InfoRow({
  icon,
  title,
  children,
  onPress,
  expanded,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  children: ReactNode;
  onPress?: () => void;
  expanded?: boolean; // shows a down arrow when open (for rows that open in place, like Hours)
}) {
  const colors = useColors();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={styles.row}>
      <Ionicons name={icon} size={26} color={colors.forest} />
      <View style={{ flex: 1 }}>
        <AppText weight="medium" size={20}>
          {title}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{children}</View>
      </View>
      {onPress && (
        <Ionicons
          name={expanded === undefined ? 'chevron-forward' : expanded ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors.sage}
        />
      )}
    </Pressable>
  );
}

// "Sat": today's weekday at the spot's school, to bold it in the week's hours
function todayLabel(timeZone: string) {
  return new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(new Date());
}

function Divider() {
  const colors = useColors();
  return <View style={{ height: 1, backgroundColor: colors.line }} />;
}

const styles = StyleSheet.create({
  photo: {
    width: '100%',
    height: 185,
  },
  features: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  feature: { width: '25%', alignItems: 'center', gap: 4 }, // 4 equal columns, even if a spot has fewer features
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 14 },
  week: { gap: 6, paddingLeft: 42, paddingBottom: 14 },
  weekRow: { flexDirection: 'row', alignItems: 'center' },
});
