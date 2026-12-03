import { useColors } from '@/constants/theme';
import { ChooseUsername } from '@/components/auth/ChooseUsername';
import { getActiveSession, getMyProfile } from '@/lib/api';
import { noteCurrentSession } from '@/lib/currentSession';
import { startFocusTracking } from '@/lib/focus';
import { useTabTitle } from '@/lib/useTabTitle';
import { AuthProvider, useAuth } from '@/lib/auth';
import { useApi } from '@/lib/useApi';
import { loadSettings } from '@/lib/settings';
import {
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
  Figtree_700Bold,
  Figtree_900Black,
  useFonts,
} from '@expo-google-fonts/figtree';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

SplashScreen.preventAutoHideAsync(); // keep the splash screen up until fonts load

export default function RootLayout() {
  const colors = useColors();
  const [loaded, error] = useFonts({ Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_900Black });
  const [settingsReady, setSettingsReady] = useState(false); // Light/Dark choice applied before anything shows

  useEffect(() => {
    loadSettings().finally(() => setSettingsReady(true));
  }, []);

  useEffect(() => {
    if ((loaded || error) && settingsReady) {
      SplashScreen.hideAsync();
      hideWebLoadingScreen();
    }
  }, [loaded, error, settingsReady]);

  if ((!loaded && !error) || !settingsReady) return null;

  return (
    // GestureHandlerRootView: needed for the slide gesture on the tab bar
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.cream }}>
      <StatusBar style={colors.dark ? 'light' : 'dark'} />
      <AuthProvider>
        <RootStack />
      </AuthProvider>
    </GestureHandlerRootView>
  );
}

// The website's loading screen (public/index.html): fade it out, then remove it
function hideWebLoadingScreen() {
  if (Platform.OS !== 'web') return;
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.classList.add('done');
  setTimeout(() => boot.remove(), 300);
}

function RootStack() {
  const colors = useColors();
  const { user } = useAuth();
  // Everyone needs a username (friends find you by it; you can log in with it).
  // Older accounts don't have one yet: they pick one before anything else.
  const profile = useApi(() => (user ? getMyProfile() : Promise.resolve(null)), [user?.id]);

  // Your running session, for the focus score and (website) the timer in the tab title.
  // Loaded once here; api.ts keeps it up to date after that.
  useEffect(() => {
    startFocusTracking();
    if (user) getActiveSession().catch(() => {});
    else noteCurrentSession(null);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useTabTitle();
  if (user && profile.data && !profile.data.username && !profile.loading) {
    return <ChooseUsername onDone={profile.reload} />;
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.cream } }}>
      {/* only reachable when logged OUT */}
      <Stack.Protected guard={!user}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      {/* only reachable when logged IN */}
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="spot/[id]" />
        <Stack.Screen name="session" options={{ gestureEnabled: false }} />
        <Stack.Screen name="session-detail/[id]" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="add-friends" />
        <Stack.Screen name="session-history" />
        <Stack.Screen name="leaderboard" />
        <Stack.Screen name="my-qr" />
        <Stack.Screen name="add-friend/[id]" />
        <Stack.Screen name="timelapse/[id]" />
        <Stack.Screen name="session-recap/[id]" options={{ gestureEnabled: false }} />
        <Stack.Screen name="plan/[id]" />
        <Stack.Screen name="plan-recap/[id]" />
      </Stack.Protected>
    </Stack>
  );
}