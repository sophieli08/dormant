import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { DormantMark } from '@/components/DormantMark';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Heading } from '@/components/Heading';
import { Enter, RevealText } from '@/components/Reveal';
import Ionicons from '@/components/Ionicons';
import { AvatarCropSheet } from '@/components/LazySheets';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { Screen } from '@/components/Screen';
import { makeStyles, size, squircle, useColors } from '@/constants/theme';
import { dormsWord, getCollegeHouses, getMyDorm, getMySchool, setMyDorm, setOnboarded, updateAvatar } from '@/lib/api';
import { attempt } from '@/lib/attempt';
import { tap } from '@/lib/haptics';
import { getMyLocation } from '@/lib/location';
import { CAN_OPEN_SETTINGS, openSettings, permissionStatus, SETTINGS_HINT, type PermissionStatus } from '@/lib/permissionStatus';
import { useApi } from '@/lib/useApi';
import { startCamera, stopCamera } from '@/lib/webCamera';
import type { Profile } from '@/types';
import * as ImagePicker from 'expo-image-picker';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

// The first thing a new account sees (after picking a username): a few steps, one screen each.
//   welcome → photo → dorm → location → camera → tour → friends
// Everything but the welcome can be skipped ("Not now"); the same things can be set later on
// Profile, and Home still offers a photo and a dorm to anyone who skipped them. Finishing sets
// profiles.onboarded_at (20261209000106_onboarding.sql), so it shows once, on any device.
//
// Location and camera get their own screen before the system's prompt: iOS shows that prompt
// only once, so we say why first, and someone who isn't ready can tap "Not now" instead of "Don't Allow".

// Profile → "Replay onboarding" (the team, to see it again): clears onboarded_at, and the app's
// root (which shows onboarding) reloads your profile.
const replayListeners = new Set<() => void>();
export function onReplayOnboarding(listener: () => void) {
  replayListeners.add(listener);
  return () => void replayListeners.delete(listener);
}
export async function replayOnboarding() {
  await setOnboarded(false);
  replayListeners.forEach((l) => l());
}

const STEPS = ['welcome', 'photo', 'dorm', 'location', 'camera', 'tour', 'friends'] as const;
type Step = (typeof STEPS)[number];

/** then: where to go once it's done ('/add-friends' from the last step), or nowhere (Home). */
export function Onboarding({ profile, onDone }: { profile: Profile; onDone: (then?: string) => void }) {
  const styles = useStyles();
  const colors = useColors();
  const [index, setIndex] = useState(0);
  const [forward, setForward] = useState(true); // which way the next step slides in from
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<Error>();
  const step: Step = STEPS[index];

  const next = () => {
    tap();
    setForward(true);
    setIndex((i) => Math.min(i + 1, STEPS.length - 1));
  };
  const back = () => {
    setForward(false);
    setIndex((i) => Math.max(i - 1, 0));
  };

  async function finish(then?: string) {
    if (finishing) return;
    setFinishing(true);
    setError(undefined);
    await attempt(async () => {
      await setOnboarded(true);
      onDone(then);
    }, (e) => {
      setError(e as Error);
      setFinishing(false);
    });
  }

  return (
    <Screen desktopWidth="form" style={styles.screen}>
      <View style={styles.top}>
        {index > 0 ? (
          <Pressable onPress={back} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back" style={styles.back}>
            <Ionicons name="chevron-back" size={26} color={colors.forest} />
          </Pressable>
        ) : (
          <View style={styles.back} />
        )}
        <View style={styles.dots} accessibilityLabel={`Step ${index + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <Dot key={s} state={i === index ? 'on' : i < index ? 'done' : 'ahead'} />
          ))}
        </View>
        <View style={styles.back} />
      </View>

      {/* a new key each step: it slides in from the way you're going (Reveal.tsx), and its parts follow */}
      <Enter key={step} x={forward ? 36 : -36} y={0} duration={420} style={{ flex: 1 }}>
        {step === 'welcome' && <Welcome name={profile.name} onNext={next} />}
        {step === 'photo' && <PhotoStep initial={profile.avatarUrl} onNext={next} />}
        {step === 'dorm' && <DormStep onNext={next} />}
        {step === 'location' && <PermissionStep kind="location" onNext={next} />}
        {step === 'camera' && <PermissionStep kind="camera" onNext={next} />}
        {step === 'tour' && <TourStep onNext={next} />}
        {step === 'friends' && <FriendsStep finishing={finishing} onFinish={finish} error={error} />}
      </Enter>
    </Screen>
  );
}

// ---------- the pieces every step shares ----------

// One of the progress dots: the current one stretches into a pill; they grow and change color smoothly
function Dot({ state }: { state: 'on' | 'done' | 'ahead' }) {
  const colors = useColors();
  const calm = useReducedMotion();
  const on = useSharedValue(state === 'on' ? 1 : 0);
  useEffect(() => {
    const to = state === 'on' ? 1 : 0;
    on.set(calm ? to : withSpring(to, { damping: 18, stiffness: 180 }));
  }, [calm, on, state]);
  const grow = useAnimatedStyle(() => ({ width: 8 + 14 * on.get() }));
  const color = state === 'on' ? colors.forest : state === 'done' ? colors.ink(0.48) : colors.ink(0.15);
  return <Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: color }, grow]} />;
}

function StepLayout({
  art,
  title,
  body,
  children,
  groupActions = false,
  actions,
}: {
  art: ReactNode;
  title: string;
  body: string;
  children?: ReactNode; // between the text and the buttons (the dorm list)
  groupActions?: boolean;
  actions: ReactNode;
}) {
  const styles = useStyles();
  const colors = useColors();
  const controls = <Enter delay={380} y={16} style={groupActions ? styles.groupedActions : styles.actions}>{actions}</Enter>;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={groupActions ? styles.permissionBody : styles.body} bounces={false} keyboardShouldPersistTaps="handled">
        {/* the art first (a soft settle), then the title a word at a time, then the words under it */}
        <Enter spring scale={0.86} y={14} delay={60} style={styles.art}>{art}</Enter>
        <View style={{ gap: 8, alignItems: 'center' }}>
          <Heading mobileSize={size.logo} style={{ textAlign: 'center' }}>
            {title}
          </Heading>
          <RevealText delay={260} size={17} color={colors.mutedStrong} style={{ textAlign: 'center', maxWidth: 320 }}>
            {body}
          </RevealText>
        </View>
        {children}
        {groupActions && controls}
      </ScrollView>
      {!groupActions && controls}
    </View>
  );
}

function Badge({ icon, compact = false }: { icon: keyof typeof Ionicons.glyphMap; compact?: boolean }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={compact ? styles.permissionIcon : styles.badge}>
      <Ionicons name={icon} size={compact ? 38 : 88} color={colors.forest} />
    </View>
  );
}

function NotNow({ onPress, label = 'Not now' }: { onPress: () => void; label?: string }) {
  const colors = useColors();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'center', paddingVertical: 6 }}>
      <AppText size={16} weight="medium" color={colors.mutedStrong}>
        {label}
      </AppText>
    </Pressable>
  );
}

function Done({ text }: { text: string }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      <Ionicons name="checkmark-circle" size={18} color={colors.mutedStrong} />
      <AppText weight="medium" size={15} color={colors.mutedStrong}>
        {text}
      </AppText>
    </View>
  );
}

// ---------- the steps ----------

function Welcome({ name, onNext }: { name: string; onNext: () => void }) {
  const first = name.trim().split(/\s+/)[0];
  return (
    <StepLayout
      art={<DormantMark size={96} />}
      title={first ? `Welcome, ${first}` : 'Welcome to dormant'}
      body="Lock in at your favorite study spots, see where friends are studying, and keep each other going. Let’s get you set up: it takes a minute."
      actions={<Button title="Get started" onPress={onNext} full />}
    />
  );
}

function PhotoStep({ initial, onNext }: { initial: string | null; onNext: () => void }) {
  const [url, setUrl] = useState(initial);
  const [draft, setDraft] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();
  const styles = useStyles();

  async function pick() {
    setError(undefined);
    await attempt(async () => {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (!result.canceled) setDraft(result.assets[0].uri);
    }, (e) => setError(e as Error));
  }

  async function save(photo: Blob) {
    setDraft(undefined);
    setSaving(true);
    setError(undefined);
    await attempt(async () => {
      setUrl(await updateAvatar(photo));
    }, (e) => setError(e as Error), () => setSaving(false));
  }

  return (
    <StepLayout
      art={
        <Pressable onPress={pick} disabled={saving} accessibilityRole="button" accessibilityLabel={url ? 'Change your photo' : 'Choose a photo'}>
          <ProfilePhoto url={url} size={150} />
          <View style={styles.cameraChip}>
            {saving ? <ActivityIndicator color="#fff" /> : <Ionicons name="camera" size={20} color="#fff" />}
          </View>
        </Pressable>
      }
      title="Add a profile photo"
      body="Friends see it when you’re locked in, so they know it’s you."
      actions={
        <>
          <ErrorMessage error={error} />
          {url ? (
            <>
              <Button title="Continue" onPress={onNext} full />
              <NotNow label="Change photo" onPress={pick} />
            </>
          ) : (
            <>
              <Button title="Choose a photo" onPress={pick} loading={saving} full />
              <NotNow onPress={onNext} />
            </>
          )}
          {draft && <AvatarCropSheet uri={draft} onClose={() => setDraft(undefined)} onSave={save} />}
        </>
      }
    />
  );
}

const OFF_CAMPUS = '';

function DormStep({ onNext }: { onNext: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const houses = useApi(() => getCollegeHouses(), [], 'college-houses');
  const current = useApi(() => getMyDorm(), [], 'my-dorm');
  const school = useApi(() => getMySchool(), []);
  const word = school.data?.dormWord ?? 'dorm'; // "college house" (Penn), "residence hall"
  const words = dormsWord(school.data);   // "houses"
  const [picked, setPicked] = useState<string | null>(null); // null = not chosen yet on this screen
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();
  const choice = picked ?? current.data ?? null;

  async function save() {
    if (choice === null) return;
    setSaving(true);
    setError(undefined);
    await attempt(async () => {
      if (choice !== (current.data ?? OFF_CAMPUS)) await setMyDorm(choice === OFF_CAMPUS ? null : choice);
      current.reload();
      onNext();
    }, (e) => setError(e as Error), () => setSaving(false));
  }

  const groups = [
    { title: `First-year ${words}`, items: (houses.data ?? []).filter((h) => h.years === 'first-year') },
    { title: `Four-year ${words}`, items: (houses.data ?? []).filter((h) => h.years === 'four-year') },
    { title: `Upperclass ${words}`, items: (houses.data ?? []).filter((h) => h.years === 'upperclass') },
    { title: 'Residences', items: (houses.data ?? []).filter((h) => h.years === null) },
  ];
  const row = (value: string, label: string, first: boolean) => {
    const on = choice === value;
    return (
      <Fragment key={value || 'off'}>
        {!first && <View style={styles.divider} />}
        <Pressable onPress={() => setPicked(value)} accessibilityRole="radio" aria-checked={on} style={({ pressed }) => [styles.choice, pressed && { opacity: 0.6 }]}>
          <AppText weight={on ? 'semibold' : 'medium'} size={16} style={{ flex: 1 }}>
            {label}
          </AppText>
          <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={on ? colors.sage : colors.ink(0.25)} />
        </Pressable>
      </Fragment>
    );
  };

  return (
    <StepLayout
      art={<Badge icon="bed-outline" />}
      title="Where do you live?"
      body={`Your ${word} becomes one of your study spots. When you share a session there, friends see that you’re in your dorm.`}
      actions={
        <>
          <ErrorMessage error={error} />
          <Button title="Continue" onPress={save} loading={saving} disabled={choice === null} full />
          <NotNow onPress={onNext} />
        </>
      }
    >
      {houses.loading && !houses.data ? (
        <ActivityIndicator color={colors.forest} />
      ) : (
        <View style={{ gap: 14, alignSelf: 'stretch' }}>
          {groups.filter((g) => g.items.length).map((g) => (
            <View key={g.title} style={{ gap: 6 }}>
              <AppText weight="semibold" size={13} color={colors.mutedStrong} style={styles.groupTitle}>
                {g.title}
              </AppText>
              <View style={styles.card}>{g.items.map((h, i) => row(h.name, h.name, i === 0))}</View>
            </View>
          ))}
          <View style={styles.card}>{row(OFF_CAMPUS, `I don’t live in a ${word}`, true)}</View>
        </View>
      )}
    </StepLayout>
  );
}

const PERMISSIONS = {
  location: {
    icon: 'location-outline',
    title: 'Find spots near you',
    body: 'Dormant suggests the spot you’re at when you lock in, and ends your session when you leave. Your location is never shown to anyone.',
    allow: 'Allow location',
    done: 'Location is on',
  },
  camera: {
    icon: 'videocam-outline',
    title: 'Record a timelapse',
    body: 'While you study, dormant can record a sped-up timelapse to share with friends afterwards. It only records while you’re locked in, and you can turn it off anytime.',
    allow: 'Allow camera',
    done: 'Camera is on',
  },
} as const;

function PermissionStep({ kind, onNext }: { kind: 'location' | 'camera'; onNext: () => void }) {
  const colors = useColors();
  const copy = PERMISSIONS[kind];
  const [status, setStatus] = useState<PermissionStatus>();
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    permissionStatus(kind).then(setStatus);
  }, [kind]);

  async function ask() {
    setAsking(true);
    if (kind === 'location') {
      await getMyLocation('manual');
    } else {
      try {
        await startCamera('manual');
      } catch {
        // said no: permissionStatus tells us below
      }
      stopCamera(); // only asking now; it turns on when you lock in
    }
    const now = await permissionStatus(kind);
    setStatus(now);
    setAsking(false);
    if (now === 'allowed') setTimeout(onNext, 600); // a moment to see the check
  }

  return (
    <StepLayout
      groupActions
      art={<Badge icon={copy.icon} compact />}
      title={copy.title}
      body={copy.body}
      actions={
        status === 'allowed' ? (
          <>
            <Done text={copy.done} />
            <Button title="Continue" onPress={onNext} full />
          </>
        ) : status === 'blocked' ? (
          <>
            <AppText size={15} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
              {kind === 'location' ? 'Location' : 'The camera'} is turned off for dormant. {SETTINGS_HINT}
            </AppText>
            {CAN_OPEN_SETTINGS ? <Button title="Open Settings" onPress={openSettings} full /> : <Button title="Try again" onPress={ask} loading={asking} full />}
            <NotNow onPress={onNext} />
          </>
        ) : (
          <>
            <Button title={copy.allow} onPress={ask} loading={asking || status === undefined} full />
            <NotNow onPress={onNext} />
          </>
        )
      }
    />
  );
}

const TOUR = [
  { icon: 'lock-closed-outline', title: 'Lock in', body: 'Tap Lock in when you sit down to study. Your timer runs, friends see you’re working, and your hours add up.' },
  { icon: 'map-outline', title: 'Pick a spot', body: 'Explore libraries, cafés and lounges around campus, with their hours and who’s studying there right now.' },
  { icon: 'people-outline', title: 'Study with friends', body: 'See where friends are locked in, join them, and climb the weekly leaderboard together.' },
] as const;

function TourStep({ onNext }: { onNext: () => void }) {
  const styles = useStyles();
  const [card, setCard] = useState(0);
  const c = TOUR[card];
  const last = card === TOUR.length - 1;
  return (
    <StepLayout
      art={<Badge icon={c.icon} />}
      title={c.title}
      body={c.body}
      actions={
        <>
          <View style={[styles.dots, { alignSelf: 'center', marginBottom: 4 }]}>
            {TOUR.map((t, i) => (
              <Pressable key={t.title} onPress={() => setCard(i)} hitSlop={6} accessibilityLabel={t.title}>
                <View style={[styles.dot, styles.smallDot, i === card && styles.dotOn]} />
              </Pressable>
            ))}
          </View>
          <Button title={last ? 'Continue' : 'Next'} onPress={last ? onNext : () => setCard(card + 1)} full />
        </>
      }
    />
  );
}

function FriendsStep({ finishing, onFinish, error }: { finishing: boolean; onFinish: (then?: string) => void; error?: Error }) {
  return (
    <StepLayout
      art={<Badge icon="person-add-outline" />}
      title="Find your friends"
      body="Dormant is better together. Add friends by username or share your invite link, and see each other locked in."
      actions={
        <>
          <ErrorMessage error={error} />
          <Button title="Find friends" onPress={() => onFinish('/add-friends')} loading={finishing} full />
          <NotNow label="Start studying" onPress={() => onFinish()} />
        </>
      }
    />
  );
}

const useStyles = makeStyles((colors) => ({
  screen: { paddingTop: 8 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  back: { width: 32, height: 32, justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ink(0.15) },
  smallDot: { width: 7, height: 7 },
  dotOn: { width: 22, backgroundColor: colors.forest },
  dotDone: { backgroundColor: colors.sage },
  body: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 24, paddingVertical: 24 },
  permissionBody: { flexGrow: 1, alignItems: 'center', gap: 16, paddingTop: '12%', paddingBottom: 24 },
  permissionIcon: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.ink(0.06), alignItems: 'center', justifyContent: 'center' },
  groupedActions: { width: '100%', maxWidth: 320, gap: 10, marginTop: 8 },
  art: { alignItems: 'center', justifyContent: 'center' },
  badge: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center' },
  cameraChip: {
    position: 'absolute', right: 4, bottom: 4, width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, borderWidth: 3, borderColor: colors.cream,
  },
  actions: { gap: 12, paddingTop: 12, paddingBottom: 8 },
  card: { backgroundColor: colors.surface, paddingHorizontal: 16, ...squircle(20) },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  divider: { height: 1, backgroundColor: colors.line },
  groupTitle: { textTransform: 'uppercase', letterSpacing: 0.6, paddingHorizontal: 4 },
}));
