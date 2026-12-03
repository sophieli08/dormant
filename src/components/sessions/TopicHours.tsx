import { Plant, topicShape } from '@/components/sprout/Sprout';
import { tint } from '@/components/Topics';
import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { getTopicHours } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import type { HoursRange } from '@/types';
import { formatHours } from '@/lib/format';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { CARD_PADDING, CARD_RADIUS } from './shared';

const LABELS: Record<HoursRange, string> = { week: 'This week', month: 'This month', all: 'All time' };

// Sessions tab: "By topic": hours per topic for the chosen range, most first, then time with no topic.
// userId: a friend's (on their profile); unset: yours
export function TopicHours({ range, userId }: { range: HoursRange; userId?: string }) {
  const colors = useColors();
  const styles = useStyles();
  const { data, error, reload } = useApi(() => getTopicHours(range, userId), [range, userId]);
  useFocusEffect(useCallback(() => reload(), [reload])); // fresh after ending a session or changing topics

  const max = Math.max(...(data ?? []).map((r) => r.hours), 0.1);
  const tagged = (data ?? []).filter((r) => r.topic);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <AppText weight="bold" size={18}>
          By topic
        </AppText>
        <AppText size={13} color={colors.muted}>
          {LABELS[range]}
        </AppText>
      </View>

      {error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : !data ? (
        <ActivityIndicator color={colors.forest} style={{ marginVertical: 12 }} />
      ) : tagged.length === 0 ? (
        <AppText size={14} color={colors.mutedStrong}>
          {data.length === 0 ? 'No study time yet.' : 'No topics yet.'}
          {userId ? '' : ' Pick topics when you lock in to see where your time goes.'}
        </AppText>
      ) : (
        <>
          {data.map((r) => {
            const color = r.topic?.color ?? colors.ink(0.3);
            return (
              <View key={r.topic?.id ?? 'none'} style={styles.row}>
                {/* each topic grows its own kind of plant, in its color: taller for more time */}
                {r.topic ? (
                  <View style={styles.plant}>
                    <Plant
                      spec={{ stem: 0.3 + 0.7 * (r.hours / max), leaves: 2 + Math.round((r.hours / max) * 2), top: 'none', shape: topicShape(r.topic.id) }}
                      height={30}
                      leafFill={tint(color, 0.45)}
                    />
                  </View>
                ) : (
                  <View style={styles.plant}>
                    <View style={[styles.dot, { backgroundColor: color }]} />
                  </View>
                )}
                <AppText weight={r.topic ? 'semibold' : 'regular'} size={14} color={r.topic ? colors.forest : colors.mutedStrong} numberOfLines={1} style={styles.name}>
                  {r.topic?.name ?? 'No topic'}
                </AppText>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${Math.max(4, Math.round((r.hours / max) * 100))}%`, backgroundColor: color }]} />
                </View>
                <AppText weight="bold" size={14} style={styles.hours}>
                  {formatHours(r.hours)}
                </AppText>
              </View>
            );
          })}
          <AppText size={12} color={colors.muted} style={{ marginTop: 2 }}>
            A session with several topics counts toward each one.
          </AppText>
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 10, padding: CARD_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  plant: { width: 18, height: 30, alignItems: 'center', justifyContent: 'flex-end' },
  name: { width: 110 },
  track: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.ink(0.06) },
  fill: { height: '100%', borderRadius: 4 },
  hours: { minWidth: 44, textAlign: 'right', fontVariant: ['tabular-nums'] },
}));
