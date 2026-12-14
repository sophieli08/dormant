import { AppText } from '@/components/AppText';
import { desktopLayout, makeStyles, squircle, radius } from '@/constants/theme';
import { useIsFocused } from 'expo-router';
import { ReactNode, useLayoutEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useKeyboardInset } from '@/lib/keyboard';

// The curve iOS uses for its own sheets: quick to start, then a long, soft settle (no hard stop).
// Closing uses the same feel, a bit faster.
const IOS_SHEET = Easing.bezier(0.32, 0.72, 0, 1);
const OPEN = { duration: 230, easing: IOS_SHEET };
const CLOSE = { duration: 155, easing: IOS_SHEET };

/** Opening a sheet right as another closes: on iPhone a modal can't be shown while another is still
 *  on screen (the new one silently never appears), so wait for the first to finish closing. */
export function afterSheetCloses(fn: () => void) {
  if (Platform.OS === 'web') fn();
  else setTimeout(fn, CLOSE.duration + 150);
}

type Props = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
};

// A sheet that slides up from the bottom. The dimmed background fades in while the sheet glides up
// (they move separately, so the background doesn't slide with it). Tap the background to close.
// Used by OptionSheet (settings choices) and the topic picker.
export function BottomSheet({ visible, title, onClose, children }: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const desktop = width >= desktopLayout.breakpoint;
  const focused = useIsFocused();
  const keyboard = useKeyboardInset();
  const progress = useSharedValue(0); // 0 = hidden, 1 = fully open
  const [mounted, setMounted] = useState(visible); // stays true while the closing animation plays

  // opening: put the sheet on screen first (the animation below then plays)
  if (visible && !mounted) setMounted(true);

  // a layout effect starts the animation before the first frame is drawn (an effect would leave
  // one frame of nothing, which feels like lag after the tap)
  useLayoutEffect(() => {
    if (!mounted || !focused) return;
    if (visible) {
      progress.set(withTiming(1, OPEN));
    } else {
      // closing: animate out, then take the sheet off screen
      progress.set(
        withTiming(0, CLOSE, (finished) => {
          if (finished) scheduleOnRN(setMounted, false);
        }),
      );
    }
  }, [visible, focused, mounted, progress]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const sheetStyle = useAnimatedStyle(() => ({
    opacity: desktop ? progress.get() : 1,
    transform: [{ translateY: desktop ? (1 - progress.get()) * 8 : `${(1 - progress.get()) * 100}%` as const }],
  }));

  // The modal portal must leave with its route. Back can restore the sheet and its draft.
  if (!focused || !mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {/* above the keyboard while it's open (iPhone: src/lib/keyboard.ts) */}
      <View style={{ flex: 1, justifyContent: desktop ? 'center' : 'flex-end', paddingBottom: keyboard }}>
        <Reanimated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
        </Reanimated.View>
        <Reanimated.View style={[styles.sheet, { paddingBottom: keyboard ? 16 : Math.max(insets.bottom, 16) /* the keyboard covers the home bar */ }, desktop && styles.dialog, sheetStyle]}>
          {!desktop && <View style={styles.handle} />}
          <AppText weight="bold" size={22} style={{ marginBottom: 14 }}>
            {title}
          </AppText>
          {children}
        </Reanimated.View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => ({
  backdrop: { backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    maxHeight: '94%',
    paddingHorizontal: 24,
    paddingTop: 10,
    backgroundColor: colors.cream,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderCurve: 'continuous',
  },
  dialog: { width: '100%', maxWidth: 520, alignSelf: 'center', borderRadius: radius.sheet, paddingTop: 20 },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    marginBottom: 14,
    ...squircle(3),
    backgroundColor: colors.ink(0.15),
  },
}));
