import { AddressAndLocation } from '@/components/AddressAndLocation';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { BackButton } from '@/components/IconButton';
import Ionicons from '@/components/Ionicons';
import { OptionSheet } from '@/components/OptionSheet';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Screen } from '@/components/Screen';
import { Squishy } from '@/components/Squishy';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import {
  approveSpotPitch, declineSpotPitch, getSpotPitches, getCampusBuildings, getSpotSchool, uploadSpotPhoto,
  type SpotHours, type SpotPitch,
} from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { shrinkSpotPhoto } from '@/lib/spotPhoto';
import { useApi } from '@/lib/useApi';
import type { Feature } from '@/types';
import * as ImagePicker from 'expo-image-picker';
import { createElement, useState } from 'react';
import { ActivityIndicator, Image, Platform, TextInput, View } from 'react-native';
import { attempt } from '@/lib/attempt';

// Profile → Spot pitches (the Dormant team only): the spots people pitched, oldest first. Approve one
// with its photo, hours, address and features, and it goes on everyone's list (the same spot, so the
// pitcher's sessions stay with it); or decline it, and it stays theirs.

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const FEATURES: { value: Feature; label: string }[] = [
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'outlets', label: 'Outlets' },
  { value: 'open_seating', label: 'Open seating' },
  { value: 'group_rooms', label: 'Group rooms' },
  { value: 'quiet', label: 'Quiet' },
];

export default function SpotPitches() {
  const colors = useColors();
  const pitches = useApi(() => getSpotPitches(), []);

  return (
    <Screen scroll desktopWidth="detail" style={{ paddingTop: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <BackButton />
        <AppText weight="bold" size={20}>
          Spot pitches
        </AppText>
      </View>

      {pitches.error ? (
        <ErrorMessage error={pitches.error} onRetry={pitches.reload} />
      ) : !pitches.data ? (
        <ActivityIndicator color={colors.forest} style={{ marginTop: 32 }} />
      ) : pitches.data.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 8, marginTop: 48 }}>
          <Ionicons name="checkmark-circle-outline" size={40} color={colors.sage} />
          <AppText weight="semibold" size={17}>
            All caught up
          </AppText>
          <AppText size={14} color={colors.mutedStrong}>
            New pitches show up here.
          </AppText>
        </View>
      ) : (
        pitches.data.map((p) => <PitchCard key={p.id} pitch={p} onDone={pitches.reload} />)
      )}
    </Screen>
  );
}

function PitchCard({ pitch, onDone }: { pitch: SpotPitch; onDone: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const buildings = useApi(async () => getCampusBuildings(await getSpotSchool(pitch.spotId)), [pitch.spotId]);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState(pitch.name);
  const [shortName, setShortName] = useState(pitch.shortName);
  const [about, setAbout] = useState(pitch.about);
  const [address, setAddress] = useState(pitch.address);
  const [building, setBuilding] = useState(pitch.building);
  const [choosingBuilding, setChoosingBuilding] = useState(false);
  const [where, setWhere] = useState(pitch.latitude != null && pitch.longitude != null ? { latitude: pitch.latitude, longitude: pitch.longitude } : null);
  const [week, setWeek] = useState<SpotHours[]>(pitch.week);
  const [features, setFeatures] = useState<Feature[]>(pitch.features);
  const [photo, setPhoto] = useState<{ file: string | null; preview?: string; blob?: Blob }>({ file: pitch.photo, preview: pitch.photoUrl });
  const [busy, setBusy] = useState<'approve' | 'decline' | null>(null);
  const [error, setError] = useState<Error>();

  async function pickPhoto() {
    setError(undefined);
    return await attempt(async () => {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (result.canceled) return;
      const blob = await shrinkSpotPhoto(result.assets[0].uri);
      // the iOS app's photo is a file: shown by its link
      const preview = Platform.OS === 'web' ? URL.createObjectURL(blob) : (blob as unknown as { uri: string }).uri;
      setPhoto({ file: null, preview, blob });
    }, (e) => {
      setError(e as Error);
    });
  }

  async function approve() {
    if (busy) return;
    if (!photo.file && !photo.blob) return setError(new Error('Add a photo'));
    setBusy('approve');
    setError(undefined);
    await attempt(async () => {
      const file = photo.blob ? await uploadSpotPhoto(pitch.spotId, photo.blob) : photo.file;
      if (photo.blob) setPhoto({ file, preview: photo.preview });
      await approveSpotPitch({
        id: pitch.id, name, shortName, about, address, building,
        latitude: where?.latitude ?? null, longitude: where?.longitude ?? null,
        week, features, photo: file,
      });
      onDone();
    }, (e) => {
      setError(e as Error);
      setBusy(null);
    });
  }

  async function decline() {
    if (busy) return;
    if (!(await confirm(`Decline ${pitch.name}?`, `It stays on ${pitch.by.name.split(' ')[0]}’s own list.`, 'Decline'))) return;
    setBusy('decline');
    setError(undefined);
    await attempt(async () => {
      await declineSpotPitch(pitch.id);
      onDone();
    }, (e) => {
      setError(e as Error);
      setBusy(null);
    });
  }

  const setDay = (i: number, h: SpotHours) => setWeek((w) => w.map((d, j) => (j === i ? h : d)));
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <PersonAvatar id={pitch.by.id} name={pitch.by.name} source={pitch.by.avatar} size={36} plain />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText weight="semibold" size={17} numberOfLines={1}>
            {pitch.name}
          </AppText>
          <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
            Pitched by {pitch.by.name}
            {pitch.by.username ? ` (@${pitch.by.username})` : ''} · {new Date(pitch.pitchedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </AppText>
        </View>
      </View>
      {pitch.note && <AppText size={15}>“{pitch.note}”</AppText>}

      {!open ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Button title="Review" icon="create-outline" onPress={() => setOpen(true)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button outline title="Decline" onPress={decline} loading={busy === 'decline'} />
          </View>
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          <Field label="Photo">
            <Squishy onPress={pickPhoto} squish={0.97} accessibilityRole="button" accessibilityLabel={photo.preview ? 'Change photo' : 'Add a photo'} style={styles.photo}>
              {photo.preview ? (
                <Image source={{ uri: photo.preview }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
              ) : (
                <View style={{ alignItems: 'center', gap: 6 }}>
                  <Ionicons name="camera-outline" size={28} color={colors.mutedStrong} />
                  <AppText weight="semibold" size={15} color={colors.mutedStrong}>
                    Add a photo
                  </AppText>
                </View>
              )}
              {photo.preview && (
                <View style={styles.photoBadge}>
                  <AppText weight="semibold" size={13} color="#FFFFFF">
                    Change
                  </AppText>
                </View>
              )}
            </Squishy>
          </Field>

          <Field label="Name">
            <Input value={name} onChangeText={setName} maxLength={40} placeholder="Kiwi Yogurt" />
          </Field>
          <Field label="Short name (on Home cards)">
            <Input value={shortName} onChangeText={setShortName} maxLength={24} placeholder={name} />
          </Field>
          <Field label="About">
            <Input value={about} onChangeText={setAbout} maxLength={300} multiline placeholder="What it’s like: quiet upstairs, busy at lunch…" style={{ minHeight: 72, paddingTop: 10 }} />
          </Field>
          <AddressAndLocation
            spotId={pitch.spotId}
            address={address}
            onAddress={setAddress}
            where={where}
            onWhere={setWhere}
            savedAs={`Where ${pitch.by.name.split(' ')[0]} added it`}
            lookUpFirst={pitch.latitude == null}
          />

          <ErrorMessage error={buildings.error} onRetry={buildings.reload} />
          <Field label="In a building (groups it under “Where in …?”)">
            <Squishy onPress={() => setChoosingBuilding(true)} squish={0.97} accessibilityRole="button" style={[styles.input, styles.select]}>
              <AppText size={16} style={{ flex: 1 }}>
                {building ?? 'On its own'}
              </AppText>
              <Ionicons name="chevron-down" size={18} color={colors.mutedStrong} />
            </Squishy>
          </Field>

          <Field label="Hours">
            {week.map((h, i) => (
              <DayHours key={DAYS[i]} day={DAYS[i]} hours={h} onChange={(next) => setDay(i, next)} />
            ))}
            <Squishy onPress={() => setWeek(week.map(() => week[0]))} squish={0.95} accessibilityRole="button" style={styles.smallButton}>
              <Ionicons name="copy-outline" size={16} color={colors.forest} />
              <AppText weight="semibold" size={14}>
                Same as Monday every day
              </AppText>
            </Squishy>
          </Field>

          <Field label="Features">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {FEATURES.map((f) => {
                const on = features.includes(f.value);
                return (
                  <Squishy
                    key={f.value}
                    onPress={() => setFeatures(on ? features.filter((x) => x !== f.value) : [...features, f.value])}
                    squish={0.9}
                    accessibilityRole="checkbox"
                    aria-checked={on}
                    style={[styles.chip, on && { backgroundColor: colors.primary }]}
                  >
                    <AppText weight="semibold" size={14} color={on ? colors.onPrimary : colors.forest}>
                      {f.label}
                    </AppText>
                  </Squishy>
                );
              })}
            </View>
          </Field>

          <ErrorMessage error={error} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button outline title="Decline" onPress={decline} loading={busy === 'decline'} disabled={busy === 'approve'} />
            </View>
            <View style={{ flex: 2 }}>
              <Button title="Add for everyone" icon="checkmark" onPress={approve} loading={busy === 'approve'} disabled={busy === 'decline'} />
            </View>
          </View>
        </View>
      )}
      {!open && <ErrorMessage error={error} />}

      <OptionSheet<string>
        visible={choosingBuilding}
        title="In a building?"
        options={[{ value: '', label: 'On its own' }, ...(buildings.data ?? []).map((b) => ({ value: b, label: b }))]}
        selected={building ?? ''}
        onSelect={(b) => setBuilding(b || null)}
        onClose={() => setChoosingBuilding(false)}
      />
    </View>
  );
}

// One day: its hours (one or more openings, for places that close between meals), open 24 hours, or closed
function DayHours({ day, hours, onChange }: { day: string; hours: SpotHours; onChange: (h: SpotHours) => void }) {
  const colors = useColors();
  const styles = useStyles();
  const kind = typeof hours === 'string' ? hours : 'hours';
  const last = typeof hours === 'string' ? [{ opens: '08:00', closes: '22:00' }] : hours;
  const kinds: { value: 'hours' | 'open24' | 'closed'; label: string }[] = [
    { value: 'hours', label: 'Hours' },
    { value: 'open24', label: '24 h' },
    { value: 'closed', label: 'Closed' },
  ];
  // the browser's own time picker; the iOS app has no <input>, so there it's typed ("08:00", 24-hour)
  const time = (value: string, set: (v: string) => void, label: string) => Platform.OS !== 'web'
    ? (
      <TextInput
        defaultValue={value}
        accessibilityLabel={`${day} ${label}, 24-hour time`}
        placeholder="08:00"
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        onEndEditing={(e) => {
          const m = e.nativeEvent.text.trim().match(/^(\d{1,2}):?(\d{2})$/);
          if (m && Number(m[1]) < 24 && Number(m[2]) < 60) set(`${m[1].padStart(2, '0')}:${m[2]}`);
        }}
        style={{ fontFamily: fonts.regular, fontSize: textSize(15), color: colors.forest, backgroundColor: colors.field, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 8, minWidth: 0, flex: 1 }}
      />
    )
    : createElement('input', {
      type: 'time',
      value,
      'aria-label': `${day} ${label}`,
      onChange: (e: { target: { value: string } }) => e.target.value && set(e.target.value),
      style: {
        fontFamily: fonts.regular, fontSize: textSize(15), color: colors.forest, background: colors.field,
        border: 'none', borderRadius: 10, padding: '6px 8px', minWidth: 0, flex: 1,
      },
    });

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <AppText weight="semibold" size={15} style={{ width: 40 }}>
          {day}
        </AppText>
        {kinds.map((k) => (
          <Squishy
            key={k.value}
            onPress={() => onChange(k.value === 'hours' ? last : k.value)}
            squish={0.9}
            accessibilityRole="radio"
            aria-checked={kind === k.value}
            accessibilityLabel={`${day}: ${k.label}`}
            style={[styles.dayChip, kind === k.value && { backgroundColor: colors.primary }]}
          >
            <AppText weight="semibold" size={13} color={kind === k.value ? colors.onPrimary : colors.forest}>
              {k.label}
            </AppText>
          </Squishy>
        ))}
      </View>
      {typeof hours !== 'string' && hours.map((o, i) => {
        const set = (next: typeof o) => onChange(hours.map((x, j) => (j === i ? next : x)));
        const which = hours.length > 1 ? ` (${i + 1})` : '';
        return (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 46 }}>
            {time(o.opens, (opens) => set({ ...o, opens }), `opens${which}`)}
            <AppText color={colors.mutedStrong}>to</AppText>
            {time(o.closes, (closes) => set({ ...o, closes }), `closes${which}`)}
            {hours.length > 1 && (
              <Squishy onPress={() => onChange(hours.filter((_, j) => j !== i))} squish={0.85} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${day} opening ${i + 1}`}>
                <Ionicons name="remove-circle-outline" size={22} color={colors.mutedStrong} />
              </Squishy>
            )}
          </View>
        );
      })}
      {typeof hours !== 'string' && hours.length < 6 && (
        <Squishy
          // a break: the next opening starts an hour after the last one closes
          onPress={() => onChange([...hours, { opens: laterBy(hours[hours.length - 1].closes, 60), closes: laterBy(hours[hours.length - 1].closes, 180) }])}
          squish={0.95}
          accessibilityRole="button"
          accessibilityLabel={`Add another ${day} opening`}
          style={[styles.smallButton, { marginLeft: 46 }]}
        >
          <Ionicons name="add" size={16} color={colors.forest} />
          <AppText weight="semibold" size={13}>
            Closes for a break? Add hours
          </AppText>
        </Squishy>
      )}
    </View>
  );
}

// "14:00" + 60 → "15:00" (wraps past midnight)
function laterBy(hhmm: string, minutes: number) {
  const [h, m] = hhmm.split(':').map(Number);
  const t = (h * 60 + m + minutes) % (24 * 60);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const colors = useColors();
  return (
    <View style={{ gap: 8 }}>
      <AppText weight="bold" size={13} color={colors.mutedStrong}>
        {label}
      </AppText>
      {children}
    </View>
  );
}

function Input(props: React.ComponentProps<typeof TextInput>) {
  const colors = useColors();
  const styles = useStyles();
  return <TextInput placeholderTextColor={colors.placeholder} {...props} style={[styles.input, props.style]} />;
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 12, padding: 16, backgroundColor: colors.surface, ...squircle(22) },
  photo: { width: '100%', aspectRatio: 4 / 3, overflow: 'hidden', backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center', ...squircle(16) },
  photoBadge: { position: 'absolute', right: 10, bottom: 10, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.5)' },
  input: {
    minHeight: 44, paddingHorizontal: 12, fontFamily: fonts.regular, fontSize: textSize(16), color: colors.forest,
    backgroundColor: colors.field, ...squircle(radius.input),
  },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  smallButton: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.field, borderRadius: 999 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: colors.field, borderRadius: 999 },
  dayChip: { paddingHorizontal: 10, paddingVertical: 6, backgroundColor: colors.field, borderRadius: 999 },
}));
