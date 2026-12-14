import '@/constants/interactions.css';
import '@/lib/newIcon'; // first: checks what was saved before anything else saves (newIcon.ts)
import { PaletteContext, useAccountPalette, useColors, useDesktopLayout } from '@/constants/theme';
import { AppText } from '@/components/AppText';
import { Onboarding, onReplayOnboarding } from '@/components/onboarding/Onboarding';
import { usePushNotifications } from '@/lib/push';
import { AccountTopBar, TopBar } from '@/components/TopBar';
import { ChooseUsername } from '@/components/auth/ChooseUsername';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Screen } from '@/components/Screen';
import { getActiveSession, getMyProfile } from '@/lib/api';
import { noteCurrentSession } from '@/lib/currentSession';
import { watchForLeavingSpots } from '@/lib/leftSpot';
import { settleAllAway } from '@/lib/awayPause';
import { watchKeyboard } from '@/lib/keyboard';
import { useTabTitle } from '@/lib/useTabTitle';
import { AuthProvider, useAuth } from '@/lib/auth';
import { useApi } from '@/lib/useApi';
import { loadSettings } from '@/lib/settings';
import { hydrateStorage } from '@/lib/storageShim';
import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_500Medium } from '@expo-google-fonts/figtree/500Medium';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { useFonts } from 'expo-font';
import * as Linking from 'expo-linking';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname, type ErrorBoundaryProps } from 'expo-router';
import { Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useEffect, useState } from 'react';

export default function RootLayout() {
  const [loaded, error] = useFonts({ Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold });
  const [settingsReady, setSettingsReady] = useState(false); // Light/Dark choice applied before anything shows

  useEffect(() => {
    // the iOS app's saved small things (storageShim.native.ts) load with the settings
    Promise.all([loadSettings(), hydrateStorage(), Linking.getInitialURL().catch(() => null)])
      .then(([, , url]) => rememberProfileOrInvite(url))
      .finally(() => setSettingsReady(true));
  }, []);

  useEffect(() => {
    if ((loaded || error) && settingsReady) {
      hideLoadingScreen();
    }
  }, [loaded, error, settingsReady]);

  if ((!loaded && !error) || !settingsReady) return null;

  return <AuthProvider><ThemedApp /></AuthProvider>;
}

function ThemedApp() {
  const { user } = useAuth();
  const colors = useAccountPalette(user?.id);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.body.style.backgroundColor = colors.cream;
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute('content', colors.cream));
    document.documentElement.style.setProperty('--field-focus', colors.sage);
    document.documentElement.style.setProperty('--field-error', colors.error);
    document.documentElement.style.setProperty('--field-bg', colors.surface);
    document.documentElement.style.setProperty('--field-text', colors.forest);
  }, [colors]);

  return (
    <PaletteContext.Provider value={colors}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.cream }}>
        {/* The router's own background (shown for a moment while a page is drawn): the app's cream,
            not its default light grey, so switching pages doesn't flash */}
        <ThemeProvider
          value={{
            ...(colors.dark ? DarkTheme : DefaultTheme),
            colors: { ...(colors.dark ? DarkTheme : DefaultTheme).colors, background: colors.cream, card: colors.cream },
          }}
        >
          <RootStack />
          <ConfirmDialog />
        </ThemeProvider>
      </GestureHandlerRootView>
    </PaletteContext.Provider>
  );
}

// The loading screen (public/index.html), shown until fonts and settings are ready. Its logo
// animation runs once (about 2 s): let it finish locking in, hold it a moment, then fade it out and
// remove it. A tab opened in the background may never run the animation, so don't wait past 2.6 s.
const BOOT_HOLD_MS = 250;
const BOOT_MAX_MS = 2600;

function hideLoadingScreen() {
  if (Platform.OS !== 'web') return; // the iOS app has the native splash screen instead
  const boot = document.getElementById('boot');
  if (!boot) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    boot.remove();
    return;
  }
  let gone = false;
  const fade = () => {
    if (gone) return;
    gone = true;
    boot.classList.add('done');
    setTimeout(() => boot.remove(), 240); // after the 220 ms fade in public/index.html
  };
  if (boot.hasAttribute('data-locked')) return fade();
  boot.addEventListener('animationend', (e) => {
    if ((e.target as Element).classList.contains('word')) setTimeout(fade, BOOT_HOLD_MS);
  });
  setTimeout(fade, Math.max(0, BOOT_MAX_MS - performance.now()));
}

// A screen's code is a separate file named after its contents. After a new version goes live, an
// app that was already open asks for the old file, which is gone: that's not a crash, the app just
// needs the new version. Reload once (not again within a minute, so a real outage can't loop).
const RELOADED_AT = 'dormant-reloaded-for-update';
function reloadForNewVersion(error: Error) {
  if (Platform.OS !== 'web') return false;
  const missingCode = error.name === 'AsyncRequireError' || /unknown module|Loading chunk|dynamically imported module/i.test(error.message);
  if (!missingCode) return false;
  const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0);
  if (Date.now() - last < 60_000) return false;
  sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  window.location.reload();
  return true;
}

function ScreenLoadError({ error, retry }: ErrorBoundaryProps) {
  const desktop = useDesktopLayout();
  // Shown instead of a screen that crashed: keep the real error in the console so it can be found
  useEffect(() => {
    if (reloadForNewVersion(error)) return;
    console.error('Screen crashed:', error);
  }, [error]);

  return (
    <Screen desktopWidth="form" style={{ justifyContent: 'center' }}>
      <AppText weight="bold" size={24} style={{ textAlign: 'center' }}>
        Couldn’t open this screen
      </AppText>
      {/* desktop buttons size to their text, so side by side and centered; on phones, stacked full width */}
      <View style={desktop ? { flexDirection: 'row', justifyContent: 'center', gap: 12 } : { gap: 16 }}>
        {/* the iOS app can't reload its page: draw the screen again instead */}
        <Button title="Reload app" onPress={() => (Platform.OS === 'web' ? window.location.reload() : retry())} />
        <Button
          outline
          title="Go back"
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
        />
      </View>
    </Screen>
  );
}

// Opened from an invite link (a group's, or a friend's) while logged out: the login screen comes
// first, so remember where the link pointed and go there once you've logged in or signed up.
const AFTER_LOGIN = 'dormant.afterLogin';
const AFTER_LOGIN_FOR_MS = 24 * 60 * 60 * 1000; // a link from yesterday shouldn't pop up next week
watchKeyboard(); // iPhone: the page fits above the on-screen keyboard (keyboard.ts)

function rememberProfileOrInvite(url: string | null) {
  if (!url) return;
  try {
    const path = new URL(url).pathname;
    if (/^\/(join|add-friend|profile|person)\/[^/]+\/?$/.test(path)) {
      localStorage.setItem(AFTER_LOGIN, JSON.stringify({ path, at: Date.now() }));
    }
  } catch {}
}

function takeAfterLogin(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(AFTER_LOGIN) ?? 'null') as { path: string; at: number } | null;
    localStorage.removeItem(AFTER_LOGIN);
    return saved && Date.now() - saved.at < AFTER_LOGIN_FOR_MS ? saved.path : null;
  } catch {
    return null;
  }
}

function RootStack() {
  const desktop = useDesktopLayout();
  const colors = useColors();
  const { user } = useAuth();
  // Everyone needs a username (friends find you by it; you can log in with it).
  // Older accounts don't have one yet: they pick one before anything else.
  const profile = useApi(() => (user ? getMyProfile() : Promise.resolve(null)), [user?.id]);

  // Your running session, for the session bar and (website) the timer in the tab title.
  // Loaded once here; api.ts keeps it up to date after that.
  useEffect(() => {
    if (user) watchForLeavingSpots(); // leaving the building ends your session (leftSpot.ts)
    if (user) settleAllAway(); // closed while a timelapse recorded: count only the time away as paused (awayPause.ts)
    if (user) getActiveSession().catch(() => {});
    else noteCurrentSession(null);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useTabTitle();

  // logged in (with a username): go where the invite link pointed, if you came from one
  const pathname = usePathname();
  useEffect(() => {
    if (user) return;
    const links = Linking.addEventListener('url', ({ url }) => rememberProfileOrInvite(url));
    return () => links.remove();
  }, [user]);
  const ready = !!user && !!profile.data?.username;
  useEffect(() => {
    if (!ready) return;
    const path = takeAfterLogin();
    if (path && path.replace(/\/$/, '') !== pathname) router.replace(path as never);
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // a screen to open once onboarding is done (its last step's "Find friends")
  const [afterOnboarding, setAfterOnboarding] = useState<string>();
  const onboarded = !!profile.data?.onboarded;
  const reloadProfile = profile.reload;
  useEffect(() => onReplayOnboarding(reloadProfile), [reloadProfile]);
  useEffect(() => {
    if (!onboarded || !afterOnboarding) return;
    const path = afterOnboarding;
    const t = setTimeout(() => { // once the app's screens are back
      setAfterOnboarding(undefined);
      router.push(path as never);
    }, 0);
    return () => clearTimeout(t);
  }, [onboarded, afterOnboarding]);

  // the iOS app: pushes for messages, comments, requests (push.native.ts); asked once onboarding is done
  usePushNotifications(user && profile.data?.onboarded ? user.id : undefined);

  if (user && profile.data && !profile.data.username && !profile.loading) {
    return (
      <>
        {desktop && <AccountTopBar setup />}
        <ChooseUsername onDone={profile.reload} />
      </>
    );
  }

  // New accounts: photo, dorm, location, camera, a short tour and friends, once (onboarding/Onboarding.tsx)
  if (user && profile.data && !profile.data.onboarded) {
    return (
      <>
        {desktop && <AccountTopBar setup />}
        <Onboarding
          profile={profile.data}
          onDone={(then) => {
            setAfterOnboarding(then);
            profile.reload();
          }}
        />
      </>
    );
  }

  return (
    <>
      {desktop && (user ? <TopBar /> : <AccountTopBar setup={false} />)}
      <Stack unstable_screenErrorBoundary={ScreenLoadError} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.cream } }}>
        {/* only reachable when logged OUT */}
        <Stack.Protected guard={!user}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>

        {/* only reachable when logged IN */}
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="spot/[id]" />
          <Stack.Screen name="lock-in" />
          <Stack.Screen name="session" options={{ gestureEnabled: false }} />
          <Stack.Screen name="session-detail/[id]" />
          <Stack.Screen name="profile/index" />
          <Stack.Screen name="profile/[username]" />
          <Stack.Screen name="add-friends" />
          <Stack.Screen name="session-history" />
          <Stack.Screen name="leaderboard" />
          <Stack.Screen name="my-qr" />
          <Stack.Screen name="add-friend/[id]" />
          <Stack.Screen name="person/[id]" />
          <Stack.Screen name="timelapse/[id]" />
          <Stack.Screen name="post/[id]" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="spot-pitches" />
          <Stack.Screen name="reports" />
          <Stack.Screen name="blocked" />
          <Stack.Screen name="session-recap/[id]" options={{ gestureEnabled: false }} />
          <Stack.Screen name="messages/index" />
          <Stack.Screen name="messages/[id]" />
          <Stack.Screen name="messages/group/[id]" />
          <Stack.Screen name="group/[id]" />
          <Stack.Screen name="join/[code]" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
