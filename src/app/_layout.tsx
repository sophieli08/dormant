import { useColors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';
import { loadSettings } from '@/lib/settings';
import {
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
  useFonts,
} from '@expo-google-fonts/outfit';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';

SplashScreen.preventAutoHideAsync(); // keep the splash screen up until fonts load

export default function RootLayout() {
  const colors = useColors();
  const [loaded, error] = useFonts({ Outfit_400Regular, Outfit_500Medium, Outfit_600SemiBold, Outfit_700Bold });
  const [settingsReady, setSettingsReady] = useState(false); // Light/Dark choice applied before anything shows

  useEffect(() => {
    loadSettings().finally(() => setSettingsReady(true));
  }, []);

  useEffect(() => {
    if ((loaded || error) && settingsReady) SplashScreen.hideAsync();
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

function RootStack() {
  const colors = useColors();
  const { user } = useAuth();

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
        <Stack.Screen name="my-qr" />
        <Stack.Screen name="add-friend/[id]" />
        <Stack.Screen name="timelapse/[id]" />
        <Stack.Screen name="session-recap/[id]" options={{ gestureEnabled: false }} />
      </Stack.Protected>
    </Stack>
  );
}