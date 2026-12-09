import { AppText } from '@/components/AppText';
import { useColors } from '@/constants/theme';
import { formatDuration } from '@/lib/format';
import { planStartOnDay, planStartTimes, sameDay } from '@/lib/plans';
import { View } from 'react-native';
import { Wheel } from './Wheel';

export { Wheel };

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
      <AppText size={13} color={colors.mutedStrong}>
        {formatDuration(length)}{sameDay(day, end) ? '' : ' · ends the next day'}
      </AppText>
    </>
  );
}
