import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { OptionSheet } from '@/components/OptionSheet';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TopicChips, TopicSheet } from '@/components/Topics';
import { Squishy } from '@/components/Squishy';
import { Plant, streakPlant } from '@/components/sprout/Sprout';
import { makeStyles, START_BUTTON_H, squircle, useColors } from '@/constants/theme';
import { startSession } from '@/lib/api';
import { getMyLocation } from '@/lib/location';
import { BREAK_MIN, FOCUS_MIN } from '@/lib/pomodoro';
import { getSettings, updateSettings, useSettings } from '@/lib/settings';
import { LatLng, milesBetween, nearestSpot } from '@/lib/spots';
import type { Profile, Spot, StudyMode, Topic } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

type Props = {
  spots: Spot[] | undefined;
  profile: Profile | undefined; // default spot and focus lengths
  onStarted?: () => void; // a session started (Home reloads)
  dormant?: boolean; // your sprout is asleep (the streak ran out): "Wake it up"
};

// Home, when no session is running: where you'll study (suggested, tap to change),
// Open or Focus, and Lock in. Starts the session right here.
export function LockInCard({ spots, profile, onStarted, dormant = false }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { suggest } = useSettings(); // Profile → "Lock in suggests"
  const [here, setHere] = useState<LatLng | null>(); // undefined = still looking, null = no location
  const [pickedId, setPickedId] = useState<string>(); // set when you choose a spot yourself
  const [choosing, setChoosing] = useState(false);
  const [mode, setMode] = useState<StudyMode>('open');
  const [topics, setTopics] = useState<Topic[]>([]); // what you'll work on (optional)
  const [pickingTopic, setPickingTopic] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<Error>();

  // Each time Home is opened: find where you are (if "Nearest spot" is on, which it is to start with).
  // The very first time, this shows the "Allow Dormant to use your location?" pop-up; never again after.
  useFocusEffect(
    useCallback(() => {
      if (suggest !== 'nearest') return;
      let cancelled = false;
      const ask = !getSettings().locationAsked;
      if (ask) updateSettings({ locationAsked: true });
      getMyLocation(ask).then((where) => {
        if (!cancelled) setHere(where);
      });
      return () => {
        cancelled = true;
      };
    }, [suggest]),
  );

  // The suggestion: nearest spot, or your default spot (also the backup when location is off)
  const nearest = suggest === 'nearest' && here && spots ? nearestSpot(spots, here) : null;
  const defaultSpot = spots?.find((s) => s.id === profile?.defaultSpotId);
  const suggested = nearest?.spot ?? defaultSpot;
  const spot = spots?.find((s) => s.id === pickedId) ?? suggested;

  const why = pickedId
    ? 'Your pick'
    : nearest
      ? `Nearest to you · ${round(nearest.miles)} mi`
      : suggest === 'nearest' && here === undefined
        ? 'Finding the nearest spot…'
        : suggest === 'nearest' && defaultSpot
          ? 'Location is off · your default spot'
          : defaultSpot
            ? 'Your default spot'
            : 'Tap to choose where you’re studying';

  // The list in the sheet: closest first when we know where you are
  const distanceTo = (s: Spot) =>
    here && s.latitude != null && s.longitude != null ? milesBetween(here, { latitude: s.latitude, longitude: s.longitude }) : null;
  const options = [...(spots ?? [])]
    .sort((a, b) => (distanceTo(a) ?? Infinity) - (distanceTo(b) ?? Infinity))
    .map((s) => {
      const d = distanceTo(s);
      const tags = [d !== null ? `${round(d)} mi away` : null, s.id === profile?.defaultSpotId ? 'Default spot' : null];
      return { value: s.id, label: s.name, sub: tags.filter(Boolean).join(' · ') || undefined };
    });

  async function lockIn() {
    if (!spot) return setChoosing(true);
    setStarting(true);
    setStartError(undefined);
    try {
      await startSession(spot.id, undefined, mode, topics.map((t) => t.id));
      setPickedId(undefined);
      setTopics([]);
      onStarted?.();
      router.push('/session');
    } catch (e) {
      setStartError(e as Error);
      onStarted?.(); // e.g. a session was already running: Home shows it
    } finally {
      setStarting(false);
    }
  }

  return (
    <View style={styles.card}>
      {/* asleep: your sprout curled up after a few days off. It never dies: one session wakes it. */}
      {dormant && (
        <View style={styles.dormant}>
          <Plant spec={streakPlant(0, true)} height={54} label="Your sprout, asleep" />
          <View style={{ flex: 1 }}>
            <AppText weight="bold" size={16}>
              Your sprout is dormant
            </AppText>
            <AppText size={13} color={colors.mutedStrong}>
              One session wakes it up. No guilt.
            </AppText>
          </View>
        </View>
      )}

      {/* Where: tap to change */}
      <Squishy
        onPress={() => setChoosing(true)}
        accessibilityRole="button"
        accessibilityLabel={spot ? `Studying at ${spot.name}. Change spot.` : 'Choose a spot'}
        squish={0.96}
        style={styles.where}
      >
        <View style={styles.pin}>
          <Ionicons name={nearest && !pickedId ? 'navigate' : 'location'} size={24} color={colors.forest} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText weight="bold" size={18} numberOfLines={1}>
            {spot?.name ?? 'Choose a spot'}
          </AppText>
          <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
            {why}
          </AppText>
        </View>
        <Ionicons name="chevron-down" size={20} color={colors.forest} />
      </Squishy>

      {/* What: optional, can also be picked on the timer */}
      <Squishy
        onPress={() => setPickingTopic(true)}
        squish={0.97}
        accessibilityRole="button"
        accessibilityLabel={topics.length ? `Working on ${topics.map((t) => t.name).join(', ')}. Change topics.` : 'Pick what you’re working on'}
        style={styles.where}
      >
        <View style={styles.pin}>
          <Ionicons name="pencil-outline" size={24} color={topics[0]?.color ?? colors.forest} />
        </View>
        <View style={{ flex: 1 }}>
          {topics.length > 0 ? (
            <TopicChips topics={topics} size={14} />
          ) : (
            <AppText weight="semibold" size={16} color={colors.mutedStrong}>
              What are you working on?
            </AppText>
          )}
        </View>
        <Ionicons name="chevron-down" size={20} color={colors.forest} />
      </Squishy>

      <SegmentedControl<StudyMode>
        options={[
          { value: 'open', label: 'Open', sub: 'no breaks' },
          { value: 'focus', label: 'Focus', sub: `${profile?.focusMinutes ?? FOCUS_MIN} + ${profile?.breakMinutes ?? BREAK_MIN}` },
        ]}
        value={mode}
        onChange={setMode}
      />

      <Button big height={START_BUTTON_H} title={dormant ? 'Wake it up' : 'Lock in'} icon={dormant ? 'sunny' : 'play'} iconSize={28} onPress={lockIn} loading={starting} />
      <ErrorMessage error={startError} />

      <TopicSheet visible={pickingTopic} selected={topics} onDone={setTopics} onClose={() => setPickingTopic(false)} />
      <OptionSheet
        visible={choosing}
        title="Where are you studying?"
        options={options}
        selected={spot?.id}
        onSelect={setPickedId}
        onClose={() => setChoosing(false)}
      />
    </View>
  );
}

// 0.04 → 0.1 (never "0 mi"), 1.26 → 1.3
function round(miles: number) {
  return Math.max(0.1, Math.round(miles * 10) / 10);
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 12, padding: 12, ...squircle(22), backgroundColor: colors.surface },
  dormant: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 6, paddingTop: 2, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  where: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4, paddingTop: 2 },
  // just the icon, in a fixed-width slot so the two rows' text lines up
  pin: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
}));
