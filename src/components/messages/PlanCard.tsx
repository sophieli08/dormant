import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { dayAndTime } from '@/components/plans/PlansSection';
import { SquircleImage } from '@/components/SquircleImage';
import { Squishy } from '@/components/Squishy';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { getPlan, respondToPlan } from '@/lib/api';
import { isOver } from '@/lib/plans';
import { useApi } from '@/lib/useApi';
import type { PlanStatus } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

type Answer = Exclude<PlanStatus, 'invited'>;
const ANSWERS: { value: Answer; label: string }[] = [
  { value: 'going', label: 'Going' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'declined', label: 'Can’t' },
];

// A plan invite inside a chat: the spot, the name, when, and Going / Maybe / Can't, the same
// as the invite card on Friends → Plans. Your answer stays highlighted and you can change it.
// The card for someone you invited shows how many are going instead.
export function PlanCard({ planId, fromMe }: { planId: string | null; fromMe: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  const plan = useApi(() => (planId ? getPlan(planId) : Promise.resolve(null)), [planId]);
  const [sending, setSending] = useState<Answer>();
  const [error, setError] = useState<Error>();

  if (!planId || plan.error) {
    return (
      <View style={[styles.card, styles.gone]}>
        <Ionicons name="calendar-outline" size={20} color={colors.mutedStrong} aria-hidden />
        <AppText size="caption" color={colors.mutedStrong}>
          This plan was cancelled
        </AppText>
      </View>
    );
  }
  if (!plan.data) {
    return (
      <View style={[styles.card, { alignItems: 'center' }]}>
        <ActivityIndicator color={colors.forest} />
      </View>
    );
  }

  const p = plan.data;
  const over = isOver(p);
  const going = p.people.filter((x) => x.status === 'going').length;

  async function answer(status: Answer) {
    setSending(status);
    setError(undefined);
    try {
      await respondToPlan(p.id, status);
      plan.reload();
    } catch (e) {
      setError(e as Error);
    } finally {
      setSending(undefined);
    }
  }

  return (
    <View style={styles.card}>
      <Pressable
        onPress={() => router.push({ pathname: '/plan/[id]', params: { id: p.id } })}
        accessibilityRole="button"
        accessibilityLabel={`Open plan: ${p.title}`}
        style={({ pressed }) => [styles.top, pressed && { opacity: 0.7 }]}
      >
        <SquircleImage source={p.spot.image} style={{ width: 52, height: 52 }} r={10} />
        <View style={{ flex: 1 }}>
          <AppText weight="bold" size="body" numberOfLines={2}>
            {p.title}
          </AppText>
          <AppText size="caption" color={colors.mutedStrong} numberOfLines={1}>
            {dayAndTime(p)} · {p.spot.shortName}
          </AppText>
        </View>
      </Pressable>

      {p.isHost || fromMe || over ? (
        <AppText size="caption" color={colors.mutedStrong}>
          {over ? 'This plan is over' : `${going} going`}
        </AppText>
      ) : (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {ANSWERS.map(({ value, label }) => {
            const picked = p.myStatus === value;
            return (
              <Squishy
                key={value}
                onPress={() => !picked && answer(value)}
                disabled={!!sending}
                squish={0.92}
                accessibilityRole="radio"
                aria-checked={picked}
                accessibilityLabel={label}
                style={[styles.answer, picked && { backgroundColor: colors.primary }]}
              >
                {sending === value ? (
                  <ActivityIndicator color={colors.forest} />
                ) : (
                  <AppText weight="bold" size="caption" color={picked ? colors.onPrimary : colors.forest}>
                    {label}
                  </AppText>
                )}
              </Squishy>
            );
          })}
        </View>
      )}
      <ErrorMessage error={error} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { width: 280, maxWidth: '100%', gap: 10, padding: 10, backgroundColor: colors.surface, ...squircle(16) },
  gone: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  answer: { flex: 1, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink(0.06), ...squircle(10) },
}));
