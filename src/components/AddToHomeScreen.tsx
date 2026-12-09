import { Icon, type IconName } from '@/components/Icon';
import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { PillButton } from '@/components/PillButton';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import Ionicons from '@/components/Ionicons';
import { needsNewIconNote, newIconNoteSeen } from '@/lib/newIcon';
import { useEffect, useState } from 'react';
import { Image, Pressable, View, Platform } from 'react-native';

// "Put dormant on your home screen": on phones only, so it opens like an app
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

// Opened from an iPhone home screen it was added to before the icon changed: how to get the new one
// (once; × hides it for good). Android updates the icon by itself.
function NewIcon({ onHide }: { onHide?: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [show, setShow] = useState(() => isIOS && openedFromHomeScreen() && needsNewIconNote());
  useEffect(() => { if (!show) onHide?.(); }, [show, onHide]);
  if (!show) return null;
  return (
    <View style={styles.card}>
      <Image source={{ uri: '/icons/apple-touch-icon.png' }} style={styles.icon} accessibilityIgnoresInvertColors />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText weight="bold" size={16}>
          dormant has a new icon
        </AppText>
        <AppText size={13} color={colors.mutedStrong}>
          To get it, delete dormant from your home screen, then add it again from Safari. You’ll log in again after.
        </AppText>
      </View>
      <Pressable
        onPress={() => {
          newIconNoteSeen();
          setShow(false);
        }}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Don’t show this again"
        style={styles.close}
      >
        <Ionicons name="close" size={16} color={colors.mutedStrong} />
      </Pressable>
    </View>
  );
}

/** Whether this card will show (Home shows one card at a time: this one first). */
export function addToHomeScreenShowing() {
  return openedFromHomeScreen() ? isIOS && needsNewIconNote() : isPhone && !wasHidden();
}

// onHide: it was closed or done (Home then shows its next card)
export function AddToHomeScreen({ onHide }: { onHide?: () => void }) {
  // opened from the home screen, the "add it" card never shows; the new icon note might
  if (openedFromHomeScreen()) return <NewIcon onHide={onHide} />;
  return <AddCard onHide={onHide} />;
}

function AddCard({ onHide }: { onHide?: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [show, setShow] = useState(() => isPhone && !openedFromHomeScreen() && !wasHidden());
  useEffect(() => { if (!show) onHide?.(); }, [show, onHide]);
  const [prompt, setPrompt] = useState(() => (typeof window === 'undefined' ? undefined : window.__installPrompt));
  const [steps, setSteps] = useState(false); // the "how to" sheet

  useEffect(() => {
    if (Platform.OS !== 'web') return; // the iOS app is already installed (and never shows this)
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
          Opens as an app
        </AppText>
      </View>
      <PillButton tone="primary" onPress={add} accessibilityRole="button" style={styles.add}>
        <AppText weight="bold" size={15} color={colors.onPrimary}>
          Add
        </AppText>
      </PillButton>
      <Pressable onPress={hide} hitSlop={10} accessibilityRole="button" accessibilityLabel="Don’t show this again" style={styles.close}>
        <Ionicons name="close" size={16} color={colors.mutedStrong} />
      </Pressable>

      <BottomSheet visible={steps} title="Add to your home screen" onClose={() => setSteps(false)}>
        <View style={{ gap: 14, paddingVertical: 8 }}>
          {(isIOS
            ? [
                { icon: 'share-outline', text: isSafari ? 'Tap the Share button (in the toolbar, or in the ••• menu)' : 'Tap the Share button next to the address bar' },
                { icon: 'add-square-outline', text: 'Scroll down and tap “Add to Home Screen”' },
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
                <Icon name={s.icon as IconName} size={20} color={colors.forest} />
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
  add: { height: 36, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', top: 8, right: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepIcon: { width: 28, height: 36, alignItems: 'center', justifyContent: 'center' },
}));
