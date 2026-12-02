import { AppText } from '@/components/AppText';
import { makeStyles, squircle } from '@/constants/theme';
import { ReactNode, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

// Opening: a quick glide that eases to a stop. Closing: a little faster.
const OPEN = { duration: 320, easing: Easing.out(Easing.cubic) };
const CLOSE = { duration: 220, easing: Easing.in(Easing.cubic) };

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
  const progress = useSharedValue(0); // 0 = hidden, 1 = fully open
  const [mounted, setMounted] = useState(visible); // stays true while the closing animation plays

  // opening: put the sheet on screen first (the animation below then plays)
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (!mounted) return;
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
  }, [visible, mounted, progress]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - progress.get()) * height }] }));

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {/* the keyboard pushes the sheet up, so a text field in it stays visible */}
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: 'flex-end' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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
      </KeyboardAvoidingView>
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
