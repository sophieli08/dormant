import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Squishy } from '@/components/Squishy';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';

// "Put dormant on your home screen": on the website, on phones only, so it opens like an app
// instead of typing the link. Android Chrome can add it in one tap (public/index.html keeps its
// offer); iPhones don't let a website do that, so it shows the two taps to make instead.
// Hidden once it's on the home screen (opened from there) or after tapping ×.

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
declare global {
  interface Window {
    __installPrompt?: InstallPrompt;
  }
}

const HIDDEN_KEY = 'dormant.hideAddToHome';

const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
// iPads say they're Macs, but Macs don't have touch screens
const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);
const isPhone = isIOS || /Android/i.test(ua);
const isSafari = isIOS && !/CriOS|FxiOS|EdgiOS/.test(ua);

function openedFromHomeScreen() {
  return (
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true)
  );
}

function wasHidden() {
  try {
    return localStorage.getItem(HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function AddToHomeScreen() {
  const colors = useColors();
  const styles = useStyles();
  const [show, setShow] = useState(() => isPhone && !openedFromHomeScreen() && !wasHidden());
  const [prompt, setPrompt] = useState(() => (typeof window === 'undefined' ? undefined : window.__installPrompt));
  const [steps, setSteps] = useState(false); // the "how to" sheet

  useEffect(() => {
    const ready = () => setPrompt(window.__installPrompt);
    const installed = () => setShow(false);
    window.addEventListener('installpromptready', ready);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('installpromptready', ready);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);

  if (!show) return null;

  async function add() {
    if (!prompt) return setSteps(true);
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    window.__installPrompt = undefined; // each offer can only be used once
    setPrompt(undefined);
    if (outcome === 'accepted') setShow(false);
  }

  function hide() {
    try {
      localStorage.setItem(HIDDEN_KEY, '1');
    } catch {}
    setShow(false);
  }

  return (
    <View style={styles.card}>
      <Image source={{ uri: '/icons/apple-touch-icon.png' }} style={styles.icon} accessibilityIgnoresInvertColors />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText weight="bold" size={16}>
          Put dormant on your home screen
        </AppText>
        <AppText size={13} color={colors.mutedStrong}>
          Opens like an app, no typing the link
        </AppText>
      </View>
      <Squishy onPress={add} squish={0.9} accessibilityRole="button" style={styles.add}>
        <AppText weight="bold" size={15} color={colors.onPrimary}>
          Add
        </AppText>
      </Squishy>
      <Pressable onPress={hide} hitSlop={10} accessibilityRole="button" accessibilityLabel="Don’t show this again" style={styles.close}>
        <Ionicons name="close" size={16} color={colors.mutedStrong} />
      </Pressable>

      <BottomSheet visible={steps} title="Add to your home screen" onClose={() => setSteps(false)}>
        <View style={{ gap: 14, paddingVertical: 8 }}>
          {(isIOS
            ? [
                { icon: 'share-outline', text: isSafari ? 'Tap the Share button (in the toolbar, or in the ••• menu)' : 'Tap the Share button next to the address bar' },
                { icon: 'add-circle-outline', text: 'Scroll down and tap “Add to Home Screen”' },
                { icon: 'checkmark-circle-outline', text: 'Tap “Add”. dormant shows up with your apps' },
              ]
            : [
                { icon: 'ellipsis-vertical', text: 'Open your browser’s menu (⋮)' },
                { icon: 'add-circle-outline', text: 'Tap “Add to Home screen” or “Install app”' },
                { icon: 'checkmark-circle-outline', text: 'Tap “Add”. dormant shows up with your apps' },
              ]
          ).map((s, i) => (
            <View key={i} style={styles.step}>
              <View style={styles.stepIcon}>
                <Ionicons name={s.icon as keyof typeof Ionicons.glyphMap} size={20} color={colors.forest} />
              </View>
              <AppText size={16} style={{ flex: 1 }}>
                {s.text}
              </AppText>
            </View>
          ))}
          <Button title="Got it" onPress={() => setSteps(false)} />
        </View>
      </BottomSheet>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    paddingRight: 30,
    backgroundColor: colors.surface,
    ...squircle(20),
  },
  icon: { width: 48, height: 48, borderRadius: 11 },
  add: { height: 36, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, ...squircle(10) },
  close: { position: 'absolute', top: 8, right: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sageTint, ...squircle(10) },
}));
