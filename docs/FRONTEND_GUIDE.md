# Frontend guide

How to build the Dormant app from the Figma file, step by step. Each step ends with something you can see on your phone. Commit and open a PR after each step (see [Git loop](#git-loop-after-every-step)).

Figma: https://www.figma.com/design/8wCWWuTEAoTrIyi7rhw2Eg/Spark-Final-Project

**The one rule:** screens never contain fake data and never talk to the database. They call functions in `src/lib/api.ts`. You write those functions with fake data, and the backend person later replaces them with real data.

> **Dormant is now website-only (Dec 2026).** This guide was written when it was also a phone app (Expo Go), so its setup and the timelapse step talk about phones and native camera code. Run the site with `npm start` instead, and see `src/components/timelapse/` and `src/lib/webRecorder.ts` for how the timelapse works now.
>
> **Status (Dec 2026):** Steps 0–13 are done. The code in `src/` is the source of truth: where a code snippet in this guide differs from the code (for example the tab bar in Step 5, or sign-up, which ended up as one form instead of 4 steps), follow the code. Step 14 (timelapse) is next.

---

## Step 0 — Create the project

```bash
cd ~
npx create-expo-app@latest dormant-tmp --template default
rsync -a --exclude .git --exclude README.md dormant-tmp/ dormant/
rm -rf dormant-tmp
cd dormant
npm run reset-project        # answer "n" so the example code is deleted
npx expo install @expo-google-fonts/outfit expo-font expo-splash-screen
echo ".env" >> .gitignore
code .
npx expo start
```

Run the commands one at a time; pasting several lines at once can run them out of order. If `code` isn't found, open VS Code, press `Cmd+Shift+P`, and run **"Shell Command: Install 'code' command in PATH"**.

Scan the QR code with your phone (Expo Go app). You should see a blank "Edit src/app/index.tsx" screen. Leave `npx expo start` running. The app reloads every time you save. An "Unable to run simctl" warning only means Xcode isn't installed. Ignore it.

**All app code lives in `src/`.** The `@/` shortcut in imports points to `src/` (`@/lib/api` = `src/lib/api.ts`), and `@/assets/...` points to the top-level `assets/` folder.

Commit: `Scaffold Expo app`.

---

## Step 1 — Theme (colors, fonts, sizes)

Create `src/constants/theme.ts`. These values come straight from the Figma file:

```ts
export const colors = {
  cream: '#F2F2F7',   // app background (iOS light gray)
  forest: '#183C30',  // buttons, active tab, big headings
  sage: '#6C874F',    // subtitles, "online" dots, chart bars
  brown: '#856849',   // spot names on cards
  white: '#FFFFFF',
  gray: '#D9D9D9',
  border: '#173B30',
};

export const fonts = {
  regular: 'Outfit_400Regular',
  medium: 'Outfit_500Medium',
  semibold: 'Outfit_600SemiBold',
  bold: 'Outfit_700Bold',
};

export const size = {
  logo: 34,      // "dormant"
  h1: 30,        // "Good afternoon, Spark", "Lock in", "16.5h"
  h2: 25,        // "Your campus", "Friends studying now"
  title: 20,     // spot name on a card
  body: 18,
  small: 14,
  tab: 12,
};

export const radius = { input: 15, card: 20, round: 999 };
export const screenPadding = 27;   // left/right margin used across the Figma screens
```

Never type a hex color or font name anywhere else. Always import from here. If the design changes, you change it once.

---

## Step 2 — Routes (all the screens as empty files)

Expo Router turns files into screens. Create these files. Each one can just be a placeholder for now:

```
src/app/
  _layout.tsx              root: loads fonts, decides logged-in vs logged-out
  (auth)/
    _layout.tsx
    login.tsx              "Log in Screen"
    signup.tsx             "Create - Name / Email / Password / Confirm" (one file, 4 steps)
    forgot-password.tsx    "Forgot Password - Email" → "Create Password" → "Password Reset"
  (tabs)/
    _layout.tsx            bottom tab bar
    index.tsx              Home
    explore.tsx            Explore (+ search)
    sessions.tsx           Sessions
    friends.tsx            Friends
  spot/[id].tsx            "Tangen Hall Description" (any spot)
  session.tsx              "Study Session" timer
```

Placeholder screen:

```tsx
import { Text, View } from 'react-native';
export default function Explore() {
  return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><Text>Explore</Text></View>;
}
```

### Root layout — `src/app/_layout.tsx`

Loads the Outfit font and shows the login screens or the app, depending on whether someone is logged in.

```tsx
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import {
  useFonts, Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold, Outfit_700Bold,
} from '@expo-google-fonts/outfit';
import { AuthProvider, useAuth } from '@/lib/auth';
import { colors } from '@/constants/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded] = useFonts({ Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold, Outfit_700Bold });
  useEffect(() => { if (loaded) SplashScreen.hideAsync(); }, [loaded]);
  if (!loaded) return null;
  return <AuthProvider><RootStack /></AuthProvider>;
}

function RootStack() {
  const { user } = useAuth();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.cream } }}>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="spot/[id]" />
        <Stack.Screen name="session" options={{ gestureEnabled: false }} />
      </Stack.Protected>
    </Stack>
  );
}
```

### Fake login — `src/lib/auth.tsx`

For now, "logging in" just sets a fake user. The backend person will swap the insides for Supabase. The screens won't change.

```tsx
import { createContext, useContext, useState, ReactNode } from 'react';

type User = { id: string; name: string; email: string };
type AuthValue = {
  user: User | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

// MOCK: backend replaces these with Supabase auth calls.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const value: AuthValue = {
    user,
    signIn: async (email) => setUser({ id: 'me', name: 'Spark', email }),
    signUp: async (name, email) => setUser({ id: 'me', name, email }),
    sendPasswordReset: async () => {},
    signOut: async () => setUser(null),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
};
```

You should see the login placeholder. Commit: `Add routes, theme, fonts, mock auth`.

---

## Step 3 — Types, fake data, and `src/lib/api.ts`

This is the most important file for the handoff. Write it before building screens so every screen uses it.

### `src/types/index.ts`

```ts
import type { ImageSourcePropType } from 'react-native';

export type Feature = 'wifi' | 'outlets' | 'open_seating' | 'group_rooms';

export type Spot = {
  id: string;
  name: string;              // "Van Pelt-Dietrich Library Center"
  shortName: string;         // "Van Pelt Library" (used on Home cards)
  image: ImageSourcePropType;// mock: require(...)   real: { uri: 'https://...' }
  distanceMi: number;        // 0.4
  studyingCount: number;     // 80
  about: string;
  features: Feature[];
  hours: { open: string; close: string };  // "7:00 AM", "10:00 PM"
  isOpen: boolean;
  address: string;
};

export type Friend = {
  id: string;
  name: string;
  avatar: ImageSourcePropType;
  studyingAt?: string;        // spot name, if studying now
  studyingForMin?: number;    // 74 → "1h 14m"
};

export type StudySession = {
  id: string;
  spot: Pick<Spot, 'id' | 'name' | 'image'>;
  project?: string;           // "Dormant · Spark Work"
  startedAt: string;          // ISO date string
  endedAt: string | null;     // null = still going
  pausedSeconds: number;
};

export type HomeStats = { streakDays: number; hoursThisWeek: number };

export type HoursRange = 'week' | 'month' | 'all';
export type HoursSummary = {
  totalHours: number;
  changePct: number;                       // -13 → "-13% from last week"
  bars: { label: string; hours: number }[];// Mon..Sun for "week"
};

export type FriendActivity = {
  id: string;
  avatar: ImageSourcePropType;
  text: string;      // "Ryan Saito & Carol Li completed a study session"
  detail: string;    // "3.2h @ Biotech Commons · Designing Dormant"
  ago: string;       // "4h ago"
};

export type WeeklyRecap = { yourHours: number; friendAverage: number };
```

### `src/lib/mock.ts`

Fake data copied from the Figma screens. Get the photos from Figma: select the image → right panel → **Export** → PNG → Export. Save them in `assets/images/`.

```ts
import type { Spot, Friend } from '@/types';

export const spots: Spot[] = [
  {
    id: 'tangen',
    name: 'Tangen Hall',
    shortName: 'Tangen Hall',
    image: require('@/assets/images/tangen.jpg'),
    distanceMi: 0.5,
    studyingCount: 10,
    about: 'A modern entrepreneurship and innovation hub with collaborative workspaces, open seating areas, and reservable group rooms.',
    features: ['wifi', 'outlets', 'open_seating', 'group_rooms'],
    hours: { open: '7:00 AM', close: '10:00 PM' },
    isOpen: true,
    address: '115 S. 40th Street',
  },
  // Van Pelt-Dietrich Library Center (0.4 mi, 80+), Biotech Commons (0.2 mi, 40+), ...
];

export const friends: Friend[] = [
  { id: 'kevin', name: 'Kevin Chen', avatar: require('@/assets/images/profile.png'), studyingAt: 'Huntsman Hall', studyingForMin: 74 },
  // Carol Li, Sophie Li, Ryan Saito ...
];
```

### `src/lib/api.ts`

```ts
/**
 * Every data call in the app goes through this file.
 * STATUS: all functions return MOCK data.
 * Backend: replace each body with a Supabase query. Keep the name and return type.
 */
import type { Spot, StudySession, HomeStats, HoursRange, HoursSummary, Friend, FriendActivity, WeeklyRecap } from '@/types';
import * as mock from './mock';

const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms)); // fake network delay

export async function getSpots(search = ''): Promise<Spot[]> {
  await wait();
  const q = search.toLowerCase();
  return mock.spots.filter((s) => s.name.toLowerCase().includes(q));
}

export async function getSpot(id: string): Promise<Spot> {
  await wait();
  const spot = mock.spots.find((s) => s.id === id);
  if (!spot) throw new Error('Spot not found');
  return spot;
}

export async function getHomeStats(): Promise<HomeStats> {
  await wait();
  return { streakDays: 8, hoursThisWeek: 16.5 };
}

let activeSession: StudySession | null = null;

export async function getActiveSession(): Promise<StudySession | null> {
  return activeSession;
}

export async function startSession(spotId: string, project?: string): Promise<StudySession> {
  const spot = await getSpot(spotId);
  activeSession = {
    id: String(Date.now()),
    spot: { id: spot.id, name: spot.name, image: spot.image },
    project,
    startedAt: new Date().toISOString(),
    endedAt: null,
    pausedSeconds: 0,
  };
  return activeSession;
}

export async function endSession(sessionId: string, pausedSeconds: number): Promise<void> {
  activeSession = null;
}

export async function getHours(range: HoursRange): Promise<HoursSummary> {
  await wait();
  return {
    totalHours: 16.5,
    changePct: -13,
    bars: [
      { label: 'Mon', hours: 2.6 }, { label: 'Tue', hours: 1.5 }, { label: 'Wed', hours: 3.6 },
      { label: 'Thu', hours: 2.4 }, { label: 'Fri', hours: 0.9 }, { label: 'Sat', hours: 1.1 },
      { label: 'Sun', hours: 4.0 },
    ],
  };
}

export async function getRecentSessions(): Promise<StudySession[]> { await wait(); return []; /* fill from Figma */ }
export async function getFriendsStudying(): Promise<Friend[]> { await wait(); return mock.friends; }
export async function getFriendActivity(): Promise<FriendActivity[]> { await wait(); return []; /* fill from Figma */ }
export async function getWeeklyRecap(): Promise<WeeklyRecap> { await wait(); return { yourHours: 16.5, friendAverage: 13.9 }; }
```

### `src/lib/useApi.ts` — load data in a screen

```ts
import { useCallback, useEffect, useState } from 'react';

export function useApi<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error>();

  const load = useCallback(() => {
    setLoading(true);
    fn().then(setData).catch(setError).finally(() => setLoading(false));
  }, deps);

  useEffect(() => { load(); }, [load]);
  return { data, loading, error, reload: load };
}
```

Use it in a screen: `const { data: spots, loading } = useApi(() => getSpots(search), [search]);`

Commit: `Add types, mock data, and api layer`.

---

## Step 4 — Shared components

Build these in `src/components/` and reuse them everywhere. Looking at the Figma screens, these pieces repeat:

| Component | Where it appears | Notes |
|---|---|---|
| `Screen.tsx` | every screen | `SafeAreaView` + cream background + 27px side padding + optional `ScrollView` |
| `AppText.tsx` | everywhere | `<Text>` with Outfit and forest color by default. Props: `weight`, `size`, `color`. |
| `Button.tsx` | Log in, Lock in, Start locking in, End Session | forest background, white bold text, radius 15, optional left icon |
| `TextField.tsx` | Email, Password | white box, radius 15, thin border, left icon, eye toggle when `secure` |
| `SpotCard.tsx` | Home, Explore | photo on top, white strip below with brown name and "0.4 mi · 80+ studying" |
| `StatCard.tsx` | Home | white box with icon, big number, small label ("8 day streak") |
| `Avatar.tsx` | Home, Friends | round photo with a green "online" dot |
| `TabBar.tsx` | bottom of tab screens | active tab is a dark-green rounded-top block |

**Icons:** the Figma icons are pictures. Use the icon set that comes with Expo instead, because it's sharp at every size and you can change the color: `import Ionicons from '@expo/vector-icons/Ionicons'`. Matching names include `home`, `search`, `stats-chart`, `people`, `play-circle`, `pause`, `stop-circle`, `wifi`, `flash`, `location`, `time`, `eye`, `eye-off`, `mail`, `lock-closed`, `flame`, `chevron-back`, `chevron-forward`. You can search them all at https://icons.expo.fyi.

Example — `src/components/Button.tsx`:

```tsx
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AppText } from './AppText';
import { colors, fonts, radius } from '@/constants/theme';

type Props = { title: string; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap; big?: boolean; disabled?: boolean };

export function Button({ title, onPress, icon, big, disabled }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.button, big && styles.big, (pressed || disabled) && { opacity: 0.7 }]}
    >
      {icon && <Ionicons name={icon} size={big ? 44 : 22} color={colors.white} />}
      <AppText size={big ? 30 : 18} weight="bold" color={colors.white}>{title}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: colors.forest, borderRadius: radius.input, height: 56,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12,
  },
  big: { height: 78 },
});
```

**Layout tip:** the Figma code uses exact x/y positions. Don't copy those. Use flexbox (`flexDirection`, `gap`, `padding`) so it fits every phone size. Match the *sizes and spacing*, not the coordinates.

Commit after each component or two.

---

## Step 5 — Tab bar — `src/app/(tabs)/_layout.tsx`

```tsx
import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="explore" options={{ title: 'Explore' }} />
      <Tabs.Screen name="sessions" options={{ title: 'Sessions' }} />
      <Tabs.Screen name="friends" options={{ title: 'Friends' }} />
    </Tabs>
  );
}
```

`src/components/TabBar.tsx`:

```tsx
import { Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AppText } from './AppText';
import { colors } from '@/constants/theme';

const icons = { index: 'home', explore: 'search', sessions: 'stats-chart', friends: 'people' } as const;

export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: bottom }]}>
      {state.routes.map((route, i) => {
        const active = state.index === i;
        const color = active ? colors.white : colors.forest;
        return (
          <Pressable key={route.key} onPress={() => navigation.navigate(route.name)} style={[styles.tab, active && styles.active]}>
            <Ionicons name={icons[route.name as keyof typeof icons]} size={26} color={color} />
            <AppText size={12} weight="semibold" color={color}>{descriptors[route.key].options.title}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', justifyContent: 'space-around', backgroundColor: colors.white, borderTopWidth: 0.3, borderTopColor: colors.forest, paddingTop: 5 },
  tab: { alignItems: 'center', justifyContent: 'center', width: 86, height: 66, gap: 2 },
  active: { backgroundColor: colors.forest, borderTopLeftRadius: 30, borderTopRightRadius: 30 },
});
```

You should see four tabs that switch. Commit: `Add tab bar`.

---

## Step 6 — Auth screens

Match these Figma frames: **Log in Screen**, **Create Account**, **Create - Name/Email/Password/Confirm Password**, **Account Made**, **Forgot Password - Email**, **Create Password Screen**, **Password Reset**.

### Login (`src/app/(auth)/login.tsx`)
- Logo, "Welcome back", "Log in to lock in"
- `TextField` email and password (with eye toggle), "Forgot password?" link → `router.push('/forgot-password')`
- Button calls `signIn(email, password)` from `useAuth()`. When `user` is set, the root layout switches to the tabs on its own. You don't navigate manually.
- Show an error message under the fields if `signIn` throws.
- "Don't have an account? **Sign up**" → `<Link href="/signup">`
- The wavy green shapes in the corners: export them from Figma as PNG ("Waves" layer) and place them with `position: 'absolute'`. This is one of the few places absolute positioning is fine.

### Sign up (`src/app/(auth)/signup.tsx`)
One screen with a `step` number (0 = name, 1 = email, 2 = password, 3 = confirm). The Figma has a separate frame per step, but they're the same screen with a different field.

The Penn-email check goes on the email step:

```ts
export const isPennEmail = (email: string) => /@([a-z0-9-]+\.)*upenn\.edu$/i.test(email.trim());
// ok: abc@upenn.edu, abc@seas.upenn.edu, abc@wharton.upenn.edu
// not ok: abc@gmail.com, abc@upenn.edu.fake.com
```

Put it in `src/lib/validation.ts`. If it fails, show "Please use your Penn email (@upenn.edu)" and don't go to the next step. Also check that the password is at least 8 characters and that both passwords match.

On the last step, call `signUp(name, email, password)`, then show the **Account Made** screen, which says "Check your Penn email to confirm your account". The real version needs the user to click an email link before they can log in.

> The app check is only for a friendly message. The real Penn-only rule is enforced on the server by the backend person. Don't skip either one.

### Forgot password (`src/app/(auth)/forgot-password.tsx`)
Email field → `sendPasswordReset(email)` → "Check your email" message. The "Create Password" screens (new + confirm) are opened from the email link. Build them as `src/app/(auth)/reset-password.tsx`. The backend person will wire up the link.

Commit: `Build auth screens`.

---

## Step 7 — Home (`src/app/(tabs)/index.tsx`)

From top to bottom:
1. Header row: "dormant" (bold 34) on the left, Penn shield and profile photo on the right
2. "Good afternoon, {first name}". Pick morning/afternoon/evening from `new Date().getHours()`. Below it, "Ready to lock in?" in sage.
3. Two `StatCard`s side by side (`flexDirection: 'row', gap: 14`) from `getHomeStats()`
4. Big **Lock in** `Button` → `router.push('/explore')`. The user picks where they're studying first.
5. "Your campus": a sideways list of `SpotCard`s (`FlatList horizontal`) from `getSpots()`. Tapping a card → `router.push(`/spot/${spot.id}`)`
6. "Friends studying now": a row of `Avatar`s from `getFriendsStudying()`. Show the first 4 and then a "7+" gray circle.

Wrap everything in a `ScrollView` so it works on small phones.

## Step 8 — Explore (`src/app/(tabs)/explore.tsx`)

- "Explore" title and a search box (`TextInput`, magnifying glass icon, placeholder "Search study spots on campus")
- Keep `search` in state. `useApi(() => getSpots(search), [search])`
- `FlatList` of `SpotCard`s (full width) → tap opens `/spot/[id]`
- The **Search in Explore** Figma frame shows the typing state. Show "No spots match" when the list is empty.

## Step 9 — Spot detail (`src/app/spot/[id].tsx`)

- `const { id } = useLocalSearchParams<{ id: string }>()` → `useApi(() => getSpot(id), [id])`
- Back arrow (`router.back()`), photo with rounded corners, name, "0.5 mi · 10+ studying"
- **About** text
- **Features** row: map each feature to an icon and label (`wifi` → Wi-Fi, `outlets` → Outlets, …)
- **Hours** row with "Open now" in sage, then **Location** row. Thin divider lines between rows.
- **Start locking in** button:

```ts
const s = await startSession(spot.id);
router.replace('/session');
```

## Step 10 — Study session timer (`src/app/session.tsx`)

This is the trickiest screen. Don't count seconds with `+1` every tick, because phones pause apps in the background and you'll lose time. Store **when it started** and compute the time from the clock.

```tsx
const [session, setSession] = useState<StudySession | null>(null);
const [now, setNow] = useState(Date.now());
const [pausedAt, setPausedAt] = useState<number | null>(null);
const [pausedMs, setPausedMs] = useState(0);

useEffect(() => { getActiveSession().then(setSession); }, []);
useEffect(() => {
  const t = setInterval(() => setNow(Date.now()), 1000);
  return () => clearInterval(t);
}, []);

const startedAt = session ? new Date(session.startedAt).getTime() : Date.now();
const elapsedMs = (pausedAt ?? now) - startedAt - pausedMs;

function togglePause() {
  if (pausedAt) { setPausedMs((p) => p + (Date.now() - pausedAt)); setPausedAt(null); }
  else setPausedAt(Date.now());
}

async function end() {
  const extra = pausedAt ? Date.now() - pausedAt : 0;
  await endSession(session!.id, Math.round((pausedMs + extra) / 1000));
  router.replace('/sessions');
}

function format(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
```

Layout: spot name in a pill at the top, "You're locked in.", huge time (bold, about 90px, `fontVariant: ['tabular-nums']` so the digits don't jiggle), "Time elapsed", a round pause/play button, the project card ("Dormant · Spark Work" with a pencil to edit), "10+ others studying here", and **End Session**.

Home's **Lock in** should also check `getActiveSession()`. If a session is already running, go straight to `/session`.

## Step 11 — Sessions (`src/app/(tabs)/sessions.tsx`)

- Week / Month / All toggle. Three `Pressable`s in a rounded gray container; the selected one is forest green. Keep `range` in state → `useApi(() => getHours(range), [range])`
- "16.5 hours" and a red "▼ -13% from last week" (green ▲ if positive)
- **Bar chart without a library:** each bar is a `View` whose height is `hours / maxHours * 150`. Lay them out in a row with day labels underneath and 0h–4h labels on the left.
- **Recent Sessions** list from `getRecentSessions()`: photo, name, "4.1h · Today", chevron

## Step 12 — Friends (`src/app/(tabs)/friends.tsx`)

- **Now Studying (4)** card: avatar, name, spot under it, time on the right ("1h 14m"), and "See All >"
- **Friend Activity** card: list from `getFriendActivity()`
- **Weekly Recap**: forest-green card, white text, "16.5 hr Your study time" | "13.9 hr Friend average"

---

## Step 13 — Polish before handoff

- [ ] Every screen shows a loading state (`<ActivityIndicator color={colors.forest} />`) while `loading` is true
- [ ] Every screen shows an error message if `error` is set
- [ ] Lists show something friendly when empty ("No sessions yet — lock in!")
- [ ] Buttons are disabled while their action runs, so you can't double-tap
- [ ] Keyboard doesn't cover inputs on the login/sign-up screens (`KeyboardAvoidingView`)
- [ ] Tested on a real phone and in the browser (press `w`)
- [ ] No fake data inside screens; `grep -r "Tangen" src/app/` should find nothing
- [ ] The comment at the top of `src/lib/api.ts` lists what's still mock

---

## Step 14 — Study timelapse (camera)

**Do this after Step 13**, once the core app works. It's an extra, not part of the Figma file.

**What it does:** on the Study Session screen, the user can turn on **Record timelapse**. The front camera takes a photo every 30 seconds while the timer runs. When they end the session, they see the photos played back fast, like a flipbook. A 2-hour session = 240 photos = about a 24-second timelapse.

**Why photos every 30 seconds instead of a video:**

- A 2-hour video would be several GB on the phone.
- Turning a video into a timelapse needs native code (ffmpeg) that **doesn't run in Expo Go**. Photos played back quickly look the same and work everywhere.

### Install

```bash
npx expo install expo-camera expo-keep-awake expo-file-system
```

In `app.json`, add the camera plugin to `plugins`, so iPhones show a clear permission message:

```json
["expo-camera", { "cameraPermission": "Dormant uses your camera to make a timelapse of your study session." }]
```

### Pieces to build

| File | What it does |
|---|---|
| `src/components/TimelapseCamera.tsx` | Small rounded front-camera preview (`CameraView` with `facing="front"`). Every 30 s calls `takePictureAsync({ quality: 0.3 })` and passes the photo's file path to `onFrame`. Pauses when the session is paused. |
| `src/lib/timelapse.ts` | Saves frames in a folder per session: `documentDirectory/timelapses/<sessionId>/0001.jpg`, `0002.jpg`, …; also lists and deletes them. |
| `src/components/TimelapsePlayer.tsx` | Shows the frames one after another (`setInterval`, about 10 per second), with play/pause and a "Delete timelapse" button. |
| `src/app/session.tsx` | Adds a **Record timelapse** switch (off by default). When it's on, show `TimelapseCamera`, and call `useKeepAwake()` so the screen doesn't turn off. |
| `src/app/session-recap.tsx` | New screen shown after **End Session**: total time + `TimelapsePlayer`. Without a timelapse, go to Sessions as before. |

### Rules

- **Ask for permission first** with `useCameraPermissions()`. If the user says no, hide the switch and show "Allow camera access in Settings to record a timelapse."
- **Off by default.** The camera only runs when the user turns it on.
- **Photos stay on the phone.** Nothing is uploaded unless we build sharing later (see the backend task "Timelapse uploads").
- **The camera stops when the app is in the background or the screen is locked.** That's expected: the timelapse just skips that time. Say so under the switch: "Keep Dormant open to record."
- Test on a **real phone**. The browser and simulators have limited or no camera support.

### Test

- [ ] Turn on Record timelapse → the permission prompt appears once → the camera preview shows
- [ ] Wait 2 minutes → about 4 frames are saved
- [ ] Pause the session → no new frames until you resume
- [ ] End the session → the recap plays the timelapse
- [ ] "Delete timelapse" removes the photos
- [ ] With the switch off, the camera never turns on

---

## Git loop (after every step)

```bash
git checkout main && git pull           # start from the latest
git checkout -b feature/home-screen     # one branch per step/screen
# ...work, save, check on phone...
git add .
git commit -m "Build Home screen"
git push -u origin feature/home-screen
```

On GitHub, click **Compare & pull request**, add a screenshot from your phone, and assign your teammate to review. Merge when approved, then delete the branch.

Small PRs (one screen each) are much easier to review than one giant PR at the end.

## When you're stuck

- Something looks wrong: compare side by side with the Figma frame, and check sizes in Figma's right panel (Inspect / Dev Mode).
- Red error screen: read the first line, as it usually names the file and line.
- App won't reload: stop `npx expo start` with Ctrl+C and run `npx expo start -c` (clears cache).
- Expo docs: https://docs.expo.dev — Router docs: https://docs.expo.dev/router/introduction
