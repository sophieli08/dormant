import { Glass } from '@/components/Glass';
import { makeStyles, useColors } from '@/constants/theme';
import { useEffect, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Reanimated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { AppText } from './AppText';

type Props<T extends string> = {
  options: { value: T; label: string; sub?: string }[]; // sub = small second line, e.g. "25 + 5"
  value: T;
  onChange: (value: T) => void;
};

// Same glass and highlight as the tab bar (see TabBar.tsx)
const OPTION_H = 40;
const PAD = 5;
const GAP = 4;
const SPRING = { damping: 18, stiffness: 200, mass: 0.8 };

// The "Week | Month | All" switch: a liquid-glass pill with a highlight you can tap or drag.
export function SegmentedControl<T extends string>({ options, value, onChange }: Props<T>) {
  const colors = useColors();
  const styles = useStyles();
  const count = options.length;
  const optionH = options.some((o) => o.sub) ? 50 : OPTION_H; // taller when there's a second line
  const index = Math.max(options.findIndex((o) => o.value === value), 0);
  const [optionW, setOptionW] = useState(0); // measured once the pill is laid out
  const step = optionW + GAP;

  const x = useSharedValue(0);
  const stretch = useSharedValue(1);
  const ignoreClick = useSharedValue(false); // a drag ends with a stray click on the option it started on
  const dragging = useSharedValue(0);

  function onLayout(e: LayoutChangeEvent) {
    // this row is already inside the pill's padding, so its width is the space for the options
    const w = (e.nativeEvent.layout.width - GAP * (count - 1)) / count;
    setOptionW(w);
    x.set(index * (w + GAP)); // jump into place (no animation) the first time
  }

  // selected option changed → slide the highlight there with a small wobble
  // (on first load or a resize, just put it in place: no animation)
  const lastIndex = useRef(index);
  useEffect(() => {
    if (!optionW || dragging.get() === 1) return;
    if (lastIndex.current === index) {
      x.set(index * step);
      return;
    }
    lastIndex.current = index;
    x.set(withSpring(index * step, SPRING));
    stretch.set(withSequence(withTiming(1.12, { duration: 90 }), withSpring(1, SPRING)));
  }, [index, step, optionW, x, stretch, dragging]);

  function select(i: number) {
    if (options[i] && i !== index) onChange(options[i].value);
  }

  // Drag along the pill: the highlight follows your finger and snaps to the nearest option
  const pan = usePanGesture({
    activeOffsetX: [-6, 6],
    onBegin: () => ignoreClick.set(false),
    onActivate: () => {
      ignoreClick.set(true);
      dragging.set(1);
    },
    onUpdate: (e) => {
      const target = Math.min(Math.max(e.x - PAD - 1 - optionW / 2, 0), (count - 1) * step); // e.x is from the pill's outer edge
      x.set(withSpring(target, { damping: 20, stiffness: 400 }));
      stretch.set(withSpring(1 + Math.min(Math.abs(e.velocityX) / 4000, 0.15)));
    },
    onDeactivate: () => {
      const i = Math.min(Math.max(Math.round(x.get() / step), 0), count - 1);
      x.set(withSpring(i * step, SPRING));
      stretch.set(withSpring(1, SPRING));
      dragging.set(0);
      scheduleOnRN(select, i);
    },
  });

  const blobStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() },
      { scaleX: stretch.get() * (dragging.get() ? 1.04 : 1) },
      { scaleY: (2 - stretch.get()) * (dragging.get() ? 1.04 : 1) },
    ],
  }));

  return (
    <View style={styles.shadow}>
      <GestureDetector gesture={pan}>
        <View collapsable={false}>
          <Glass style={[styles.pill, { borderRadius: optionH / 2 + PAD }]}>
            <View style={styles.row} onLayout={onLayout}>
              {optionW > 0 && <Reanimated.View pointerEvents="none" style={[styles.blob, { width: optionW, height: optionH, borderRadius: optionH / 2 }, blobStyle]} />}
              {options.map((o, i) => (
                <Pressable
                  key={o.value}
                  onPress={() => {
                    if (!ignoreClick.get()) select(i);
                    ignoreClick.set(false);
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: i === index }}
                  style={[styles.option, { height: optionH }]}
                >
                  <AppText weight={i === index ? 'bold' : 'semibold'} size={17}>
                    {o.label}
                  </AppText>
                  {o.sub && (
                    <AppText size={12} color={colors.muted}>
                      {o.sub}
                    </AppText>
                  )}
                </Pressable>
              ))}
            </View>
          </Glass>
        </View>
      </GestureDetector>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  shadow: { borderRadius: 999, boxShadow: '0 8px 24px rgba(0,0,0,0.12), 0 2px 6px rgba(0,0,0,0.06)' }, // glassShadow, a little softer: it sits on the page, not floating
  pill: { padding: PAD },
  row: { flexDirection: 'row', gap: GAP },
  blob: { position: 'absolute', left: 0, top: 0, backgroundColor: colors.glassHighlight },
  option: { flex: 1, height: OPTION_H, alignItems: 'center', justifyContent: 'center' },
}));
