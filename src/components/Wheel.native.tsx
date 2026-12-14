// The iOS app's version of Wheel.tsx, with the same props: one scrolling wheel of choices that
// snaps to a row, with the chosen one in the highlighted middle row. Tap a row to pick it;
// VoiceOver swipes up and down through the choices.
import { AppText } from '@/components/AppText';
import { Palette, radius } from '@/constants/theme';
import { tap } from '@/lib/haptics';
import { useEffect, useRef, type ComponentRef } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, View } from 'react-native';

const ROW_HEIGHT = 38;

type WheelProps = {
  label: string;
  values: number[];
  labels: string[];
  value: number;
  onChange: (value: number) => void;
  colors: Palette;
};

export function Wheel({ label, values, labels, value, onChange, colors }: WheelProps) {
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollSelection = useRef<{ index: number; value: number } | null>(null);
  const selected = values.indexOf(value);

  // A swipe moves the wheel itself. Recenter only for changes made some other way.
  useEffect(() => {
    if (scrollSelection.current?.index !== selected || scrollSelection.current.value !== value) {
      scroller.current?.scrollTo({ y: Math.max(0, selected) * ROW_HEIGHT, animated: false });
    }
  }, [selected, value]);

  function select(index: number, animated = true) {
    const bounded = Math.max(0, Math.min(index, values.length - 1));
    scrollSelection.current = null;
    scroller.current?.scrollTo({ y: bounded * ROW_HEIGHT, animated });
    if (bounded !== selected) onChange(values[bounded]);
  }

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const index = Math.max(0, Math.min(values.length - 1, Math.round(event.nativeEvent.contentOffset.y / ROW_HEIGHT)));
    if (index === selected) return;
    scrollSelection.current = { index, value: values[index] };
    tap(); // a tick for each row, like iOS's own wheels
    onChange(values[index]);
  }

  return (
    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
      <AppText size={14} weight="semibold">{label}</AppText>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: labels[selected] }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => select(selected + (e.nativeEvent.actionName === 'increment' ? 1 : -1), false)}
        style={{ height: ROW_HEIGHT * 3, borderRadius: radius.input, backgroundColor: colors.surface, overflow: 'hidden' }}
      >
        <View pointerEvents="none" style={{
          position: 'absolute', top: ROW_HEIGHT, left: 5, right: 5, height: ROW_HEIGHT,
          borderRadius: radius.small, backgroundColor: colors.ink(0.08),
        }} />
        <ScrollView
          ref={scroller}
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
          snapToInterval={ROW_HEIGHT}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={onScroll}
          contentContainerStyle={{ paddingVertical: ROW_HEIGHT }}
          contentOffset={{ x: 0, y: Math.max(0, selected) * ROW_HEIGHT }}
        >
          {values.map((option, i) => (
            <Pressable key={option} onPress={() => select(i)} importantForAccessibility="no" style={{ height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center' }}>
              <AppText size={18} weight={i === selected ? 'bold' : 'regular'} color={i === selected ? colors.forest : colors.mutedStrong}>
                {labels[i]}
              </AppText>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}
