import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Squishy } from '@/components/Squishy';
import { makeStyles, radius, squircle, useColors } from '@/constants/theme';
import { reschedulePlan } from '@/lib/api';
import { clock, planDay, startOfDay, timeRange } from '@/lib/plans';
import type { Plan } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { ALL_TIMES, Chip, LENGTHS, QUICK_TIMES, Row, Section } from './NewPlanSheet';

const DAY_MS = 24 * 60 * 60 * 1000;

type Props = { plan: Plan; visible: boolean; onClose: () => void; onMoved: () => void };

// "Change time" (hosts): the same day / time / length picks as New plan, starting from the plan's
// current time. Moving it asks everyone invited Going / Maybe / Can't again.
export function RescheduleSheet({ plan, visible, onClose, onMoved }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const now = new Date();
  const today = startOfDay(now);

  // the plan as it is now, as picks
  const current = new Date(plan.startsAt);
  const currentDay = Math.max(0, Math.round((startOfDay(current).getTime() - today.getTime()) / DAY_MS));
  const currentTime = current.getHours() * 60 + current.getMinutes();
  const currentLength = Math.round((new Date(plan.endsAt).getTime() - current.getTime()) / 60000);

  const [dayOffset, setDayOffset] = useState(currentDay);
  const [time, setTime] = useState(currentTime);
  const [customTime, setCustomTime] = useState(!QUICK_TIMES.includes(currentTime));
  const [length, setLength] = useState(currentLength);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();

  // each time it opens: start from the plan's current time
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setDayOffset(currentDay);
      setTime(currentTime);
      setCustomTime(!QUICK_TIMES.includes(currentTime));
      setLength(currentLength);
      setError(undefined);
    }
  }

  const days = Math.max(7, currentDay + 1); // a week ahead (further if the plan already is)
  const day = new Date(today.getTime());
  day.setDate(day.getDate() + dayOffset);
  const startAt = (minutes: number) => new Date(day.getTime() + minutes * 60000);
  const passed = (minutes: number) => startAt(minutes).getTime() + length * 60000 <= now.getTime();
  const times = customTime ? [...new Set([...ALL_TIMES, currentTime])].sort((a, b) => a - b) : QUICK_TIMES;
  const lengths = LENGTHS.includes(currentLength) ? LENGTHS : [...LENGTHS, currentLength].sort((a, b) => a - b);
  const startsAt = startAt(time);
  const endsAt = new Date(startsAt.getTime() + length * 60000);
  const unchanged = startsAt.getTime() === current.getTime() && length === currentLength;
  const others = plan.people.filter((p) => !p.isHost).length;

  async function save() {
    if (saving || unchanged) return;
    setSaving(true);
    setError(undefined);
    try {
      await reschedulePlan(plan.id, startsAt, endsAt);
      onClose();
      onMoved();
    } catch (e) {
      setError(e as Error);
    } finally {
      setSaving(false);
    }
  }

  const lengthLabel = (m: number) => (m % 60 === 0 ? `${m / 60}h` : `${Math.floor(m / 60)}h ${m % 60}m`);

  return (
    <BottomSheet visible={visible} title="Change time" onClose={onClose}>
      <View style={{ gap: 18, paddingBottom: 8 }}>
        <AppText size={14} color={colors.mutedStrong}>
          Right now: {planDay(plan.startsAt)}, {timeRange(plan.startsAt, plan.endsAt)}
        </AppText>
        <Section label="When">
          <Row>
            {Array.from({ length: days }, (_, i) => {
              const d = new Date(today.getTime());
              d.setDate(d.getDate() + i);
              const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
              return <Chip key={i} label={label} picked={dayOffset === i} onPress={() => setDayOffset(i)} />;
            })}
          </Row>
          <Row>
            {times.map((m) => (
              <Chip key={m} label={clock(startAt(m))} picked={time === m} disabled={passed(m)} onPress={() => setTime(m)} />
            ))}
            {!customTime && <Chip label="Custom" icon="time-outline" picked={false} onPress={() => setCustomTime(true)} />}
          </Row>
          <Row>
            {lengths.map((m) => (
              <Chip key={m} label={lengthLabel(m)} picked={length === m} onPress={() => setLength(m)} />
            ))}
            <AppText size={13} color={colors.mutedStrong} style={{ alignSelf: 'center', marginLeft: 4 }}>
              until {clock(endsAt)}
            </AppText>
          </Row>
        </Section>

        {others > 0 && (
          <View style={styles.note}>
            <Ionicons name="refresh" size={16} color={colors.mutedStrong} />
            <AppText size={13} color={colors.mutedStrong} style={{ flex: 1 }}>
              Everyone you invited will be asked again if they can make it.
            </AppText>
          </View>
        )}

        <ErrorMessage error={error} />
        <Squishy onPress={save} disabled={saving || unchanged} squish={0.95} accessibilityRole="button" style={[styles.save, unchanged && { opacity: 0.5 }]}>
          {saving ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <AppText weight="bold" size={18} color={colors.onPrimary} numberOfLines={1}>
              {unchanged ? 'Pick a new time' : `Move to ${planDay(startsAt.toISOString())}, ${clock(startsAt)}`}
            </AppText>
          )}
        </Squishy>
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, backgroundColor: colors.ink(0.04), ...squircle(10) },
  save: { height: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, backgroundColor: colors.primary, ...squircle(radius.input) },
}));
