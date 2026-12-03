import { AppText } from '@/components/AppText';
import { Palette, radius, useColors } from '@/constants/theme';
import { formatDuration } from '@/lib/format';
import { planStartOnDay, planStartTimes, sameDay } from '@/lib/plans';
import { KeyboardEvent, useLayoutEffect, useRef } from 'react';
import { View } from 'react-native';

const ROW_HEIGHT = 38;
const LENGTHS = Array.from({ length: 16 }, (_, i) => (i + 1) * 15);
const START_LABEL = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const START_WITH_ZONE = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });

type Props = {
  start: number;
  length: number;
  now: Date;
  originalStart?: number;
  originalLength?: number;
  onStartChange: (start: number) => void;
  onLengthChange: (length: number) => void;
};

// Start time and end time. The plan keeps its length when you move the start (like a calendar),
// so the end wheel follows; the line under them says how long that is.
export function PlanTimeWheels({ start, length, now, originalStart, originalLength = length, onStartChange, onLengthChange }: Props) {
  const colors = useColors();
  const day = new Date(start);
  const end = new Date(start + length * 60_000);
  const times = planStartTimes(day, now, length, start, originalStart);
  const labels = times.map((time) => START_LABEL.format(time));
  const lengths = [...new Set([...LENGTHS, originalLength, length])].sort((a, b) => a - b);
  const ends = lengths.map((minutes) => start + minutes * 60_000); // 15 min to 4 h after the start

  return (
    <>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Wheel
          label="Start time"
          values={times}
          labels={labels.map((label, i) => labels.indexOf(label) === labels.lastIndexOf(label) ? label : START_WITH_ZONE.format(times[i]))}
          value={start}
          onChange={onStartChange}
          colors={colors}
        />
        <Wheel
          label="End time"
          values={ends}
          labels={ends.map((time) => START_LABEL.format(time))}
          value={end.getTime()}
          onChange={(nextEnd) => {
            const nextLength = Math.round((nextEnd - start) / 60_000);
            onLengthChange(nextLength);
            onStartChange(planStartOnDay(day, start, now, nextLength, originalStart));
          }}
          colors={colors}
        />
      </View>
      <AppText size="caption" color={colors.mutedStrong}>
        {formatDuration(length)}{sameDay(day, end) ? '' : ' · ends the next day'}
      </AppText>
    </>
  );
}

type WheelProps = {
  label: string;
  values: number[];
  labels: string[];
  value: number;
  onChange: (value: number) => void;
  colors: Palette;
};

function Wheel({ label, values, labels, value, onChange, colors }: WheelProps) {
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
      <AppText size="caption" weight="semibold">{label}</AppText>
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
              <AppText size="body" weight={i === selected ? 'bold' : 'regular'} color={i === selected ? colors.forest : colors.mutedStrong}>
                {labels[i]}
              </AppText>
            </div>
          ))}
        </div>
      </div>
    </View>
  );
}
