import { thud } from '@/lib/haptics';
import { AddSpotForm } from '@/components/AddSpotForm';
import { AppText } from '@/components/AppText';
import { BuildingSheet } from '@/components/BuildingSheet';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { OptionSheet } from '@/components/OptionSheet';
import { SegmentedControl } from '@/components/SegmentedControl';
import { TopicChips, TopicSheet } from '@/components/Topics';
import { Squishy } from '@/components/Squishy';
import { Faces, MatesSheet } from '@/components/WorkingWith';
import { makeStyles, START_BUTTON_H, squircle, useColors, useDesktopLayout, radius } from '@/constants/theme';
import { placeMySpot, removeMySpot, setSessionMates, startSession } from '@/lib/api';
import { listNames } from '@/lib/format';
import { confirm } from '@/lib/confirm';
import { BREAK_MIN, FOCUS_MIN } from '@/lib/pomodoro';
import { useSettings } from '@/lib/settings';
import { LatLng, milesBetween, nearestSpot } from '@/lib/spots';
import type { Profile, SessionMate, Spot, StudyMode, Topic } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { attempt } from '@/lib/attempt';

type Props = {
  spots: Spot[] | undefined;
  profile: Profile | undefined; // default spot and focus lengths
  here: LatLng | null | undefined;
  onStarted?: () => void; // a session started (Home reloads)
  onSpotsChanged?: () => void; // a spot was added, removed or placed (Home reloads the list)
  replace?: boolean; // the Lock in page: the timer takes its place, so Back doesn't return to the form
};

// Reserve the form's footprint while Home checks for an existing session.
export function LockInPlaceholder() {
  const styles = useStyles();
  const colors = useColors();
  const desktop = useDesktopLayout();
  const line = { backgroundColor: colors.field, borderRadius: radius.small };
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading session" style={styles.card}>
      <View style={{ minHeight: 44, justifyContent: 'center', gap: 6 }}>
        <View style={[line, { height: 14, width: '45%' }]} />
        <View style={[line, { height: 10, width: '28%' }]} />
      </View>
      <View style={{ minHeight: 44, justifyContent: 'center' }}>
        <View style={[line, { height: 14, width: '60%' }]} />
      </View>
      <View style={desktop ? styles.startRow : { gap: 12 }}>
        <View style={[line, { height: START_BUTTON_H }, desktop && { flex: 1 }]} />
        <View style={[line, { height: START_BUTTON_H }, desktop && { width: 120 }]} />
      </View>
    </View>
  );
}

// Home, when no session is running: where you'll study (suggested, tap to change),
// who you're with, Open or Focus, and Lock in. Starts the session right here.
export function LockInCard({ spots, profile, here, onStarted, onSpotsChanged, replace = false }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const desktop = useDesktopLayout();
  const { suggest } = useSettings(); // Profile → "Lock in suggests"
  const [pickedId, setPickedId] = useState<string>(); // set when you choose a spot yourself
  const [choosing, setChoosing] = useState(false);
  const [mode, setMode] = useState<StudyMode>('open');
  const [topics, setTopics] = useState<Topic[]>([]); // what you'll work on (optional)
  const [pickingTopic, setPickingTopic] = useState(false);
  const [mates, setMates] = useState<SessionMate[]>([]); // friends you're working with (optional)
  const [pickingMates, setPickingMates] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<Error>();

  // The suggestion: nearest spot, or your default spot (also the backup when location is off)
  const nearest = suggest === 'nearest' && here && spots ? nearestSpot(spots, here) : null;
  const defaultSpot = spots?.find((s) => s.id === profile?.defaultSpotId);
  const suggested = nearest?.spot ?? defaultSpot;
  const spot = spots?.find((s) => s.id === pickedId) ?? suggested;

  // Suggested a spot in a building with several (Hill's lounges, Van Pelt): ask which one first
  const sameBuilding = spot?.building ? (spots ?? []).filter((s) => s.building === spot.building) : [];
  const askWhere = !pickedId && sameBuilding.length > 1;
  const [pickingIn, setPickingIn] = useState<string | null>(null); // the building sheet is open for this
  const startAfterPick = useRef(false); // opened by Lock in: start as soon as you pick

  const why = askWhere
    ? `${nearest ? `Nearest to you · ${round(nearest.miles)} mi · ` : ''}tap to pick where`
    : pickedId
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
      const tags = [s.isDorm ? 'Your dorm' : s.mine ? 'Just you' : null, d !== null ? `${round(d)} mi away` : null, s.id === profile?.defaultSpotId ? 'Default spot' : null];
      return { value: s.id, label: s.name, sub: tags.filter(Boolean).join(' · ') || undefined, removable: s.mine && !s.isDorm };
    });

  const pending = useRef(false);
  async function lockIn() {
    if (pending.current) return;
    if (!spot) return setChoosing(true);
    if (askWhere) {
      startAfterPick.current = true;
      return setPickingIn(spot.building);
    }
    thud(); // a firmer tap than a button's: you're settling in
    await start(spot.id);
  }

  // Remove a spot you added (the trash in the lists). It's also on the spot's own page.
  const [removeError, setRemoveError] = useState<Error>();
  async function remove(spotId?: string) {
    if (!spotId) return;
    const s = spots?.find((x) => x.id === spotId);
    if (!s || !(await confirm(`Remove ${s.name}?`, 'Your sessions there stay in your history.', 'Remove'))) return;
    setRemoveError(undefined);
    await attempt(async () => {
      await removeMySpot(spotId);
      if (pickedId === spotId) setPickedId(undefined);
      onSpotsChanged?.();
    }, (e) => {
      setRemoveError(e as Error);
    });
  }

  async function start(spotId: string) {
    // a spot of yours with no location yet takes this one, so next time Lock in suggests it here
    const chosen = spots?.find((s) => s.id === spotId);
    if (chosen?.mine && !chosen.isDorm && chosen.latitude == null && here) {
      placeMySpot(spotId, here).then(() => onSpotsChanged?.(), () => {});
    }
    pending.current = true;
    setStarting(true);
    setStartError(undefined);
    await attempt(async () => {
      const session = await startSession(spotId, undefined, mode, topics.map((t) => t.id));
      // The session has started either way: if tagging fails, they can tag again on the timer
      if (mates.length) await setSessionMates(session.id, mates.map((m) => m.id)).catch(() => {});
      setPickedId(undefined);
      setTopics([]);
      setMates([]);
      onStarted?.();
      if (replace) router.replace('/session');
      else router.push('/session', { inTransition: true });
    }, (e) => {
      setStartError(e as Error);
      onStarted?.(); // e.g. a session was already running: Home shows it
    }, () => {
      pending.current = false;
      setStarting(false);
    });
  }

  return (
    <View style={styles.card}>
      {/* Where: tap to change */}
      <Squishy
        onPress={() => (askWhere && spot ? setPickingIn(spot.building) : setChoosing(true))}
        accessibilityRole="button"
        accessibilityLabel={askWhere ? `At ${spot?.building}. Pick where.` : spot ? `Studying at ${spot.name}. Change spot.` : 'Choose a spot'}
        squish={0.96}
        style={styles.where}
      >
        <View style={styles.pin}>
          <Ionicons name={nearest && !pickedId ? 'navigate' : 'location'} size={24} color={colors.forest} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <AppText weight="semibold" size={18} numberOfLines={1}>
            {askWhere ? spot?.building : (spot?.name ?? 'Choose a spot')}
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
          <Ionicons name="book-outline" size={24} color={colors.forest} />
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

      {/* Who: optional, can also be changed on the timer or afterwards */}
      <Squishy
        onPress={() => setPickingMates(true)}
        squish={0.97}
        accessibilityRole="button"
        accessibilityLabel={mates.length ? `Working with ${listNames(mates.map((m) => m.name))}. Change who you're with.` : 'Tag friends you’re working with'}
        style={styles.where}
      >
        {mates.length > 0 ? <Faces mates={mates} /> : (
          <View style={styles.pin}>
            <Ionicons name="people-outline" size={24} color={colors.forest} />
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText weight="semibold" size={16} color={mates.length ? colors.forest : colors.mutedStrong} numberOfLines={1}>
            {mates.length ? `With ${listNames(mates.map((m) => m.name.split(' ')[0]))}` : 'Who are you working with?'}
          </AppText>
        </View>
        <Ionicons name="chevron-down" size={20} color={colors.forest} />
      </Squishy>

      {/* Phones: the switch, then a full-width Lock in under it. Desktop: side by side, the same height. */}
      <View style={desktop ? styles.startRow : { gap: 12 }}>
        <View style={desktop && { flex: 1 }}>
          <SegmentedControl<StudyMode>
            options={[
              { value: 'open', label: 'Open', sub: 'no breaks' },
              { value: 'focus', label: 'Focus', sub: `${profile?.focusMinutes ?? FOCUS_MIN} + ${profile?.breakMinutes ?? BREAK_MIN}` },
            ]}
            value={mode}
            onChange={setMode}
          />
        </View>
        <Button big height={START_BUTTON_H} title="Lock in" icon="play" iconSize={28} onPress={lockIn} loading={starting} />
      </View>
      <ErrorMessage error={startError} />
      <ErrorMessage error={removeError} />

      <MatesSheet
        visible={pickingMates}
        mates={mates}
        spot={spot}
        onClose={() => setPickingMates(false)}
        onSave={async (_ids, friends) => setMates(friends.map((f) => ({ id: f.id, name: f.name, avatar: f.avatar })))}
      />
      <TopicSheet visible={pickingTopic} selected={topics} onDone={setTopics} onClose={() => setPickingTopic(false)} />
      <BuildingSheet
        building={pickingIn}
        spots={sameBuilding}
        selected={pickedId}
        onPick={(id) => {
          setPickedId(id);
          if (startAfterPick.current) start(id);
        }}
        onAdded={onSpotsChanged}
        onRemove={(s) => remove(s.id)}
        here={here}
        onClose={() => {
          setPickingIn(null);
          startAfterPick.current = false;
        }}
      />
      <OptionSheet
        visible={choosing}
        title="Where are you studying?"
        options={options}
        selected={spot?.id}
        onSelect={setPickedId}
        onClose={() => setChoosing(false)}
        onRemove={remove}
        footer={
          <AddSpotForm
            here={here}
            onAdded={(id) => {
              onSpotsChanged?.();
              setPickedId(id);
              setChoosing(false);
            }}
          />
        }
      />
    </View>
  );
}

// 0.04 → 0.1 (never "0 mi"), 1.26 → 1.3
function round(miles: number) {
  return Math.max(0.1, Math.round(miles * 10) / 10);
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 14, padding: 16, ...squircle(22), backgroundColor: colors.surface },
  where: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  // just the icon, in a fixed-width slot so the two rows' text lines up
  pin: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
  startRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
}));
