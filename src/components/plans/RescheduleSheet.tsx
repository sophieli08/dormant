import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Squishy } from '@/components/Squishy';
import { makeStyles, radius, squircle, useColors } from '@/constants/theme';
import { reschedulePlan } from '@/lib/api';
import { clock, planDay, planStartOnDay, sameDay, startOfDay, timeRange } from '@/lib/plans';
import type { Plan } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Chip, Row, Section } from './NewPlanSheet';
import { PlanTimeWheels } from './PlanTimeWheels';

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
  const currentStart = current.getTime();
  const currentLength = Math.round((new Date(plan.endsAt).getTime() - current.getTime()) / 60000);

  const [start, setStart] = useState(currentStart);
  const [length, setLength] = useState(currentLength);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();

  // each time it opens: start from the plan's current time
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setStart(currentStart);
      setLength(currentLength);
      setError(undefined);
    }
  }

  const days = Math.max(7, currentDay + 1); // a week ahead (further if the plan already is)
  const startsAt = new Date(start);
  const endsAt = new Date(start + length * 60_000);
  const unchanged = start === currentStart && length === currentLength;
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

  return (
    <BottomSheet visible={visible} title="Change time" onClose={onClose}>
      <View style={{ gap: 18, paddingBottom: 8 }}>
        <AppText size="caption" color={colors.mutedStrong}>
          Right now: {planDay(plan.startsAt)}, {timeRange(plan.startsAt, plan.endsAt)}
        </AppText>
        <Section label="When">
          <Row>
            {Array.from({ length: days }, (_, i) => {
              const d = new Date(today.getTime());
              d.setDate(d.getDate() + i);
              const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
              return <Chip key={i} label={label} picked={sameDay(d, startsAt)} onPress={() => setStart(planStartOnDay(d, start, now, length, currentStart))} />;
            })}
          </Row>
          <PlanTimeWheels
            start={start}
            length={length}
            now={now}
            originalStart={currentStart}
            originalLength={currentLength}
            onStartChange={setStart}
            onLengthChange={setLength}
          />
        </Section>

        {others > 0 && (
          <View style={styles.note}>
            <Ionicons name="refresh" size={16} color={colors.mutedStrong} />
            <AppText size="caption" color={colors.mutedStrong} style={{ flex: 1 }}>
              Everyone you invited will be asked again if they can make it.
            </AppText>
          </View>
        )}

        <ErrorMessage error={error} />
        <Squishy onPress={save} disabled={saving || unchanged} squish={0.95} accessibilityRole="button" style={[styles.save, unchanged && { opacity: 0.5 }]}>
          {saving ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <AppText weight="bold" size="body" color={colors.onPrimary} numberOfLines={1}>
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
