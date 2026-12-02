import { AppText } from '@/components/AppText';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

export type Option<T> = { value: T; label: string; sub?: string };

type Props<T> = {
  visible: boolean;
  title: string;
  options: Option<T>[];
  selected: T;
  onSelect: (value: T) => void; // the sheet closes itself after a pick
  onClose: () => void;
};

// Opening: a quick glide that eases to a stop. Closing: a little faster.
const OPEN = { duration: 320, easing: Easing.out(Easing.cubic) };
const CLOSE = { duration: 220, easing: Easing.in(Easing.cubic) };

// A sheet that slides up from the bottom with a list of choices; the current one has a check.
// The dimmed background fades in while the sheet glides up (they move separately, so the
// background doesn't slide with it). Used by Profile settings and the Friends tab banner.
export function OptionSheet<T>({ visible, title, options, selected, onSelect, onClose }: Props<T>) {
  const colors = useColors();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const progress = useSharedValue(0); // 0 = hidden, 1 = fully open
  const [mounted, setMounted] = useState(visible); // stays true while the closing animation plays
  const [picked, setPicked] = useState<T>(selected); // shows the new check right away, while closing

  // opening: put the sheet on screen first (the animation below then plays)
  if (visible && !mounted) {
    setMounted(true);
    setPicked(selected);
  }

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
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {/* tap the dimmed area to close */}
        <Reanimated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
        </Reanimated.View>
        <Reanimated.View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }, sheetStyle]}>
          <View style={styles.handle} />
          <AppText weight="bold" size={20} style={{ marginBottom: 8 }}>
            {title}
          </AppText>
          <ScrollView style={{ maxHeight: 420 }} bounces={false}>
            {options.map((o, i) => {
              const on = o.value === picked;
              return (
                <Fragment key={String(o.value)}>
                  {i > 0 && <View style={styles.divider} />}
                  <Pressable
                    onPress={() => {
                      setPicked(o.value);
                      onSelect(o.value);
                      onClose();
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
                  >
                    <View style={{ flex: 1 }}>
                      <AppText weight={on ? 'bold' : 'medium'} size={17}>
                        {o.label}
                      </AppText>
                      {o.sub && (
                        <AppText size={13} color={colors.mutedStrong}>
                          {o.sub}
                        </AppText>
                      )}
                    </View>
                    {on && <Ionicons name="checkmark" size={22} color={colors.sage} />}
                  </Pressable>
                </Fragment>
              );
            })}
          </ScrollView>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  divider: { height: 1, backgroundColor: colors.line },
}));
