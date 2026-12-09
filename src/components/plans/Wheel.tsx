// One scrolling wheel of choices (a plan's start or end time, how long you'll keep studying).
// Wheel.native.tsx is the iOS app's.
import { AppText } from '@/components/AppText';
import { Palette, radius } from '@/constants/theme';
import { KeyboardEvent, useLayoutEffect, useRef } from 'react';
import { View } from 'react-native';

const ROW_HEIGHT = 38;

export type WheelProps = {
  label: string;
  values: number[];
  labels: string[];
  value: number;
  onChange: (value: number) => void;
  colors: Palette;
};

export function Wheel({ label, values, labels, value, onChange, colors }: WheelProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const scrollSelection = useRef<{ index: number; value: number } | null>(null);
  const selected = values.indexOf(value);

  useLayoutEffect(() => {
    // A swipe moves the content itself. Recenter only for changes made outside the scroll event.
    if (scrollSelection.current?.index !== selected || scrollSelection.current.value !== value) {
      if (scroller.current) scroller.current.scrollTop = selected * ROW_HEIGHT;
    }
  }, [selected, value]);

  function select(index: number) {
    const bounded = Math.max(0, Math.min(index, values.length - 1));
    scrollSelection.current = null;
    if (scroller.current) scroller.current.scrollTop = bounded * ROW_HEIGHT;
    onChange(values[bounded]);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const offset = { ArrowUp: -1, ArrowDown: 1, PageUp: -4, PageDown: 4 }[event.key];
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? values.length - 1 : selected + (offset ?? 0);
    if (offset === undefined && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    select(index);
  }

  return (
    <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
      <AppText size={14} weight="semibold">{label}</AppText>
      <div style={{ position: 'relative', borderRadius: radius.input, backgroundColor: colors.surface }}>
        <div aria-hidden style={{
          position: 'absolute', top: ROW_HEIGHT, left: 5, right: 5, height: ROW_HEIGHT,
          borderRadius: 8, backgroundColor: colors.ink(0.08), pointerEvents: 'none',
        }} />
        <div
          ref={scroller}
          role="spinbutton"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={1}
          aria-valuemax={values.length}
          aria-valuenow={selected + 1}
          aria-valuetext={labels[selected]}
          onKeyDown={onKeyDown}
          onScroll={(event) => {
            const index = Math.max(0, Math.min(values.length - 1, Math.round(event.currentTarget.scrollTop / ROW_HEIGHT)));
            if (index === selected) return;
            scrollSelection.current = { index, value: values[index] };
            onChange(values[index]);
          }}
          style={{
            position: 'relative', boxSizing: 'border-box', height: ROW_HEIGHT * 3, paddingBlock: ROW_HEIGHT,
            overflowY: 'auto', overscrollBehaviorY: 'contain', scrollSnapType: 'y mandatory',
            scrollbarWidth: 'none', borderRadius: radius.input, outlineOffset: 2,
          }}
        >
          {values.map((option, i) => (
            <div
              key={option}
              aria-hidden
              onClick={() => select(i)}
              style={{
                height: ROW_HEIGHT, scrollSnapAlign: 'center', display: 'grid',
                placeItems: 'center', cursor: 'pointer', userSelect: 'none',
              }}
            >
              <AppText size={18} weight={i === selected ? 'bold' : 'regular'} color={i === selected ? colors.forest : colors.mutedStrong}>
                {labels[i]}
              </AppText>
            </div>
          ))}
        </div>
      </div>
    </View>
  );
}
