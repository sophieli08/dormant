import { GlassSwitch } from '@/components/GlassSwitch';
import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Squishy } from '@/components/Squishy';
import { tint } from '@/components/Topics';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { createPlan, createTopic, getFriends, getMyProfile, getMyTopics, getSpots } from '@/lib/api';
import { clock, listNames, startOfDay } from '@/lib/plans';
import { withDistances } from '@/lib/spots';
import { useApi } from '@/lib/useApi';
import { useMyLocation } from '@/lib/useMyLocation';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ReactNode, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';

// Times offered first; "Custom" shows every half hour
export const QUICK_TIMES = [10 * 60, 14 * 60, 16 * 60, 19 * 60, 20 * 60]; // minutes after midnight
export const ALL_TIMES = Array.from({ length: 34 }, (_, i) => 7 * 60 + i * 30); // 7:00 AM → 11:30 PM
export const LENGTHS = [60, 120, 180, 240]; // minutes

type Props = {
  visible: boolean;
  onClose: () => void;
  onCreated: (planId: string) => void;
  friendId?: string; // start with this friend picked
};

// "New plan": four quick picks (where, when, what for, who), then Send.
// Your usual spot comes first; nothing has to be typed.
export function NewPlanSheet({ visible, onClose, onCreated, friendId }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const here = useMyLocation();
  // loaded each time the sheet opens
  const spots = useApi(() => (visible ? getSpots() : Promise.resolve(null)), [visible]);
  const friends = useApi(() => (visible ? getFriends() : Promise.resolve(null)), [visible]);
  const topics = useApi(() => (visible ? getMyTopics() : Promise.resolve(null)), [visible]);
  const me = useApi(() => (visible ? getMyProfile() : Promise.resolve(null)), [visible]);

  const [spotId, setSpotId] = useState<string>();
  const [dayOffset, setDayOffset] = useState(0); // 0 = today
  const [time, setTime] = useState<number>(); // minutes after midnight
  const [customTime, setCustomTime] = useState(false);
  const [length, setLength] = useState(120);
  const [topicId, setTopicId] = useState<string | null>(null);
  const [newTopic, setNewTopic] = useState<string>(); // undefined = not typing one
  const [guestIds, setGuestIds] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [weekly, setWeekly] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<Error>();

  // each time it opens: start over
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setSpotId(undefined);
      setDayOffset(0);
      setTime(undefined);
      setCustomTime(false);
      setLength(120);
      setTopicId(null);
      setNewTopic(undefined);
      setGuestIds(friendId ? [friendId] : []);
      setTitle('');
      setWeekly(false);
      setError(undefined);
    }
  }

  // your usual spot first, then the closest
  const defaultSpotId = me.data?.defaultSpotId ?? null;
  const spotList = spots.data
    ? (() => {
        const sorted = withDistances(spots.data, here);
        const usual = sorted.find((s) => s.id === defaultSpotId);
        return usual ? [usual, ...sorted.filter((s) => s !== usual)] : sorted;
      })()
    : null;
  const chosenSpot = spotList?.find((s) => s.id === (spotId ?? spotList[0]?.id));

  const now = new Date();
  const day = startOfDay(now);
  day.setDate(day.getDate() + dayOffset);
  const startAt = (minutes: number) => new Date(day.getTime() + minutes * 60000);
  const passed = (minutes: number) => startAt(minutes).getTime() + length * 60000 <= now.getTime(); // over before it starts
  const times = customTime ? ALL_TIMES : QUICK_TIMES;

  const topicList = topics.data ?? [];
  const chosenTopic = topicList.find((t) => t.id === topicId) ?? null;
  const friendList = friends.data ?? [];
  const guestNames = friendList.filter((f) => guestIds.includes(f.id)).map((f) => f.name.split(' ')[0]);
  const suggestedTitle = chosenTopic ? chosenTopic.name : chosenSpot ? `Study at ${chosenSpot.shortName}` : 'Study plan';

  function toggleGuest(id: string) {
    setGuestIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  async function addTopic() {
    if (!newTopic?.trim()) return setNewTopic(undefined);
    setError(undefined);
    try {
      const topic = await createTopic(newTopic);
      setTopicId(topic.id);
      setNewTopic(undefined);
      topics.reload();
    } catch (e) {
      setError(e as Error);
    }
  }

  async function send() {
    if (sending) return;
    setError(undefined);
    if (!chosenSpot) return setError(new Error('Pick a spot'));
    if (time === undefined) return setError(new Error('Pick a time'));
    const startsAt = startAt(time);
    setSending(true);
    try {
      const id = await createPlan({
        spotId: chosenSpot.id,
        title: title.trim() || suggestedTitle,
        startsAt,
        endsAt: new Date(startsAt.getTime() + length * 60000),
        topicId,
        guestIds,
        repeatsWeekly: weekly,
      });
      onClose();
      onCreated(id);
    } catch (e) {
      setError(e as Error);
    } finally {
      setSending(false);
    }
  }

  const loading = !spotList || !friends.data || !topics.data;
  const loadError = spots.error ?? friends.error ?? topics.error;

  return (
    <BottomSheet visible={visible} title="New plan" onClose={onClose}>
      {loading ? (
        loadError ? (
          <ErrorMessage
            error={loadError}
            onRetry={() => {
              spots.reload();
              friends.reload();
              topics.reload();
            }}
          />
        ) : (
          // as tall as the loaded sheet (the picks + the Send button), so it doesn't jump when they arrive
          <ActivityIndicator color={colors.forest} style={{ height: height * 0.62 + 64 }} />
        )
      ) : (
        <>
          <ScrollView style={{ maxHeight: height * 0.62 }} contentContainerStyle={{ gap: 18, paddingBottom: 8 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {/* WHERE */}
            <Section label="Where">
              <Row>
                {spotList.map((s, i) => {
                  const picked = s.id === chosenSpot?.id;
                  return (
                    <Squishy key={s.id} onPress={() => setSpotId(s.id)} squish={0.92} accessibilityRole="radio" accessibilityState={{ selected: picked }} style={[styles.spot, picked && styles.picked]}>
                      <Image source={s.image} style={styles.spotPhoto} />
                      <View style={{ flexShrink: 1 }}>
                        {i === 0 && s.id === defaultSpotId && (
                          <AppText size={11} weight="semibold" color={picked ? colors.onPrimary : colors.sage}>
                            Your usual
                          </AppText>
                        )}
                        <AppText weight="semibold" size={14} color={picked ? colors.onPrimary : colors.forest} numberOfLines={1}>
                          {s.shortName}
                        </AppText>
                      </View>
                    </Squishy>
                  );
                })}
              </Row>
            </Section>

            {/* WHEN */}
            <Section label="When">
              <Row>
                {Array.from({ length: 7 }, (_, i) => {
                  const d = startOfDay(now);
                  d.setDate(d.getDate() + i);
                  const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'short' });
                  return <Chip key={i} label={label} picked={dayOffset === i} onPress={() => setDayOffset(i)} />;
                })}
              </Row>
              <Row>
                {times.map((m) => (
                  <Chip key={m} label={clock(startAt(m))} picked={time === m} disabled={passed(m)} onPress={() => setTime(m)} />
                ))}
                {!customTime && <Chip label="Custom" icon="time-outline" picked={false} onPress={() => setCustomTime(true)} />}
              </Row>
              <Row>
                {LENGTHS.map((m) => (
                  <Chip key={m} label={`${m / 60}h`} picked={length === m} onPress={() => setLength(m)} />
                ))}
                {time !== undefined && (
                  <AppText size={13} color={colors.mutedStrong} style={{ alignSelf: 'center', marginLeft: 4 }}>
                    until {clock(new Date(startAt(time).getTime() + length * 60000))}
                  </AppText>
                )}
              </Row>
            </Section>

            {/* FOR */}
            <Section label="For">
              <Row>
                {topicList.slice(0, 10).map((t) => {
                  const picked = t.id === topicId;
                  return (
                    <Squishy
                      key={t.id}
                      onPress={() => setTopicId(picked ? null : t.id)}
                      squish={0.9}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: picked }}
                      style={[styles.chip, { backgroundColor: tint(t.color, picked ? 0.32 : 0.14), borderColor: picked ? t.color : 'transparent' }]}
                    >
                      {picked ? <Ionicons name="checkmark" size={15} color={t.color} /> : <View style={[styles.dot, { backgroundColor: t.color }]} />}
                      <AppText weight="semibold" size={14}>
                        {t.name}
                      </AppText>
                    </Squishy>
                  );
                })}
                {newTopic === undefined && <Chip label="Class" icon="add" picked={false} onPress={() => setNewTopic('')} />}
              </Row>
              {newTopic !== undefined && (
                <View style={styles.inputRow}>
                  <TextInput
                    value={newTopic}
                    onChangeText={setNewTopic}
                    placeholder="A class or project: CIS 1200 midterm"
                    placeholderTextColor={colors.sage}
                    maxLength={30}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={addTopic}
                    style={[styles.input, { flex: 1 }]}
                  />
                  <Squishy onPress={addTopic} squish={0.9} accessibilityRole="button" style={styles.smallButton}>
                    <AppText weight="bold" size={14} color={colors.onPrimary}>
                      Add
                    </AppText>
                  </Squishy>
                </View>
              )}
            </Section>

            {/* WHO */}
            <Section label="Who">
              {friendList.length === 0 ? (
                <AppText size={14} color={colors.mutedStrong}>
                  Add friends to invite them. You can still make a plan for yourself.
                </AppText>
              ) : (
                <View style={styles.wrap}>
                  {friendList.map((f) => {
                    const picked = guestIds.includes(f.id);
                    return (
                      <Squishy
                        key={f.id}
                        onPress={() => toggleGuest(f.id)}
                        squish={0.9}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: picked }}
                        accessibilityLabel={f.name}
                        style={[styles.person, picked && styles.picked]}
                      >
                        <Avatar source={f.avatar} size={26} />
                        <AppText weight="semibold" size={14} color={picked ? colors.onPrimary : colors.forest}>
                          {f.name.split(' ')[0]}
                        </AppText>
                        {picked && <Ionicons name="checkmark" size={15} color={colors.onPrimary} />}
                      </Squishy>
                    );
                  })}
                </View>
              )}
            </Section>

            {/* name + every week */}
            <Section label="Name (optional)">
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder={suggestedTitle}
                placeholderTextColor={colors.sage}
                maxLength={60}
                returnKeyType="done"
                style={styles.input}
              />
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <AppText weight="semibold" size={15}>
                    Every week
                  </AppText>
                  <AppText size={13} color={colors.mutedStrong}>
                    Same time next week, same people invited
                  </AppText>
                </View>
                <GlassSwitch value={weekly} onValueChange={setWeekly} accessibilityLabel="Repeat every week" />
              </View>
            </Section>
          </ScrollView>

          <ErrorMessage error={error} />
          <Squishy onPress={send} disabled={sending} squish={0.95} accessibilityRole="button" style={styles.send}>
            {sending ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <>
                <Ionicons name={guestNames.length ? 'paper-plane' : 'calendar'} size={20} color={colors.onPrimary} />
                <AppText weight="bold" size={18} color={colors.onPrimary} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {guestNames.length ? `Send to ${listNames(guestNames)}` : 'Make plan'}
                </AppText>
              </>
            )}
          </Squishy>
        </>
      )}
    </BottomSheet>
  );
}

export function Section({ label, children }: { label: string; children: ReactNode }) {
  const colors = useColors();
  return (
    <View style={{ gap: 8 }}>
      <AppText weight="bold" size={12} color={colors.mutedStrong} style={{ letterSpacing: 1 }}>
        {label.toUpperCase()}
      </AppText>
      {children}
    </View>
  );
}

// One row of chips that scrolls sideways
export function Row({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -24 }} keyboardShouldPersistTaps="handled">
      <View style={{ width: 16 }} />
      {children}
      <View style={{ width: 16 }} />
    </ScrollView>
  );
}

export function Chip({
  label,
  picked,
  onPress,
  disabled = false,
  icon,
}: {
  label: string;
  picked: boolean;
  onPress: () => void;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Squishy
      onPress={onPress}
      disabled={disabled}
      squish={0.9}
      accessibilityRole="radio"
      accessibilityState={{ selected: picked, disabled }}
      style={[styles.chip, picked && styles.picked, disabled && { opacity: 0.35 }]}
    >
      {icon && <Ionicons name={icon} size={16} color={picked ? colors.onPrimary : colors.forest} />}
      <AppText weight="semibold" size={14} color={picked ? colors.onPrimary : colors.forest}>
        {label}
      </AppText>
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  chip: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
    ...squircle(10),
  },
  picked: { backgroundColor: colors.primary, borderColor: colors.primary },
  dot: { width: 8, height: 8, borderRadius: 4 },
  spot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 54,
    maxWidth: 220,
    paddingLeft: 6,
    paddingRight: 14,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
    ...squircle(12),
  },
  spotPhoto: { width: 42, height: 42, borderRadius: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    paddingLeft: 6,
    paddingRight: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
    ...squircle(20),
  },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    height: 44,
    paddingHorizontal: 12,
    fontFamily: fonts.regular,
    fontSize: textSize(16),
    color: colors.forest,
    backgroundColor: colors.surface,
    ...squircle(radius.input),
  },
  smallButton: { height: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, ...squircle(radius.input) },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  send: {
    height: 56,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
    backgroundColor: colors.primary,
    ...squircle(radius.input),
  },
}));
