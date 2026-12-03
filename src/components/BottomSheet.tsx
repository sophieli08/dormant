import { AppText } from '@/components/AppText';
import { makeStyles, squircle } from '@/constants/theme';
import { useIsFocused } from 'expo-router';
import { ReactNode, useLayoutEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

// The curve iOS uses for its own sheets: quick to start, then a long, soft settle (no hard stop).
// Closing uses the same feel, a bit faster.
const IOS_SHEET = Easing.bezier(0.32, 0.72, 0, 1);
const OPEN = { duration: 420, easing: IOS_SHEET };
const CLOSE = { duration: 280, easing: IOS_SHEET };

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
  const { height } = useWindowDimensions();
  const focused = useIsFocused();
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
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - progress.get()) * height }] }));

  // The modal portal must leave with its route. Back can restore the sheet and its draft.
  if (!focused || !mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Reanimated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
        </Reanimated.View>
        <Reanimated.View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }, sheetStyle]}>
          <View style={styles.handle} />
          <AppText weight="bold" size={20} style={{ marginBottom: 8 }}>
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
    paddingHorizontal: 24,
    paddingTop: 10,
    backgroundColor: colors.cream,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderCurve: 'continuous',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    marginBottom: 14,
    ...squircle(3),
    backgroundColor: colors.ink(0.15),
  },
}));
