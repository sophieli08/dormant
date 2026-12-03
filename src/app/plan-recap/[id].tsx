import { Heading } from '@/components/Heading';
import { AppText } from '@/components/AppText';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { BackButton } from '@/components/IconButton';
import { Screen } from '@/components/Screen';
import { Squishy } from '@/components/Squishy';
import { heroNumber, makeStyles, squircle, useColors } from '@/constants/theme';
import { getPlan, getPlanRecap, repeatPlan } from '@/lib/api';
import { formatMinutes } from '@/lib/format';
import { plural } from '@/lib/spots';
import { useApi } from '@/lib/useApi';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, ScrollView, View } from 'react-native';

// After a plan: time studied together, each person's share, shared timelapses, and one tap to do it again.
// Counts sessions at the plan's spot that overlap the plan (give or take an hour).
export default function PlanRecapScreen() {
  const colors = useColors();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const planApi = useApi(() => getPlan(id), [id]);
  const recapApi = useApi(() => getPlanRecap(id), [id]);
  const plan = planApi.data;
  const recap = recapApi.data;
  const [repeating, setRepeating] = useState(false);
  const [error, setError] = useState<Error>();

  async function again() {
    if (!plan) return;
    setRepeating(true);
    setError(undefined);
    try {
      const next = await repeatPlan(plan.id);
      router.replace({ pathname: '/plan/[id]', params: { id: next } });
    } catch (e) {
      setError(e as Error);
    } finally {
      setRepeating(false);
    }
  }

  const loadError = planApi.error ?? recapApi.error;
  if (!plan || !recap) {
    return (
      <Screen style={{ paddingTop: 8 }}>
        <BackButton />
        {loadError ? (
          <ErrorMessage
            error={loadError}
            onRetry={() => {
              planApi.reload();
              recapApi.reload();
            }}
          />
        ) : (
          <ActivityIndicator color={colors.forest} style={{ marginTop: 80 }} />
        )}
      </Screen>
    );
  }

  const top = recap.people[0];
  const max = Math.max(1, ...recap.people.map((p) => p.minutes));
  const weekday = new Date(plan.startsAt).toLocaleDateString('en-US', { weekday: 'short' }); // "Thu"

  return (
    <Screen scroll style={{ paddingTop: 8, gap: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <BackButton />
        <AppText weight="semibold" size="body" color={colors.mutedStrong}>
          {new Date(plan.startsAt).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
        </AppText>
      </View>

      <View style={{ gap: 2 }}>
        <AppText weight="bold" size="caption" color={colors.sage} style={{ letterSpacing: 1 }}>
          PLAN COMPLETE
        </AppText>
        <Heading>
          {plan.title}
        </Heading>
        <AppText size="body" color={colors.mutedStrong}>
          {plan.spot.name}
        </AppText>
      </View>

      {recap.people.length === 0 ? (
        <View style={styles.card}>
          <AppText size="body" color={colors.mutedStrong}>
            Nobody started a timer at {plan.spot.shortName} during this plan. Next time, lock in there and your time adds up here.
          </AppText>
        </View>
      ) : (
        <>
          {/* 7h 55m studied together */}
          <View style={styles.hero}>
            <AppText weight="black" size="display" color={colors.white} style={heroNumber(44)}>
              {formatMinutes(recap.totalMinutes)}
            </AppText>
            <AppText weight="medium" size="body" color="rgba(255,255,255,0.8)">
              {recap.people.length > 1 ? 'studied together' : 'studied'}
            </AppText>
            <View style={{ flexDirection: 'row', gap: 18, marginTop: 10 }}>
              <Stat icon="people-outline" text={`${recap.people.length} ${recap.people.length === 1 ? 'person' : 'people'}`} />
              {recap.focusBlocks > 0 && <Stat icon="timer-outline" text={plural(recap.focusBlocks, 'focus block')} />}
            </View>
          </View>

          {/* each person's time */}
          <View style={[styles.card, { gap: 12 }]}>
            {recap.people.map((p) => (
              <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <PersonAvatar id={p.id} source={p.avatar} name={p.name} size={34} isYou={p.isYou} />
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <PersonName person={p} weight="semibold" size="body" />
                    <AppText weight="bold" size="body" style={{ fontVariant: ['tabular-nums'] }}>
                      {formatMinutes(p.minutes)}
                    </AppText>
                  </View>
                  <View style={styles.track}>
                    <View style={[styles.bar, { width: `${(p.minutes / max) * 100}%`, backgroundColor: p.isYou ? colors.primary : colors.sage }]} />
                  </View>
                </View>
              </View>
            ))}
          </View>

          {/* most focused: a friendly award, when there's someone to compare with */}
          {recap.people.length > 1 && top && (
            <View style={styles.award}>
              <Ionicons name="trophy" size={22} color={colors.flame} />
              <AppText size="body" style={{ flex: 1 }}>
                Most focused:{' '}
                <PersonName person={top} weight="bold" size="body" />
              </AppText>
              <AppText size="caption" color={colors.mutedStrong}>
                {formatMinutes(top.minutes)}
              </AppText>
            </View>
          )}

          {/* timelapses people shared from these sessions */}
          {recap.timelapses.length > 0 && (
            <View style={{ gap: 10 }}>
              <AppText weight="bold" size="body">
                Timelapses
              </AppText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {recap.timelapses.map((t) => (
                  <Squishy
                    key={t.sessionId}
                    onPress={() => router.push({ pathname: '/timelapse/[id]', params: { id: t.sessionId, name: t.name } })}
                    squish={0.94}
                    accessibilityRole="button"
                    accessibilityLabel={`Watch ${t.name}'s timelapse`}
                    style={styles.thumb}
                  >
                    <Image source={{ uri: t.cover }} style={{ width: '100%', height: '100%' }} />
                    <View style={styles.thumbLabel}>
                      <Ionicons name="play" size={12} color="#FFFFFF" style={styles.thumbText} aria-hidden />
                      <PersonName person={{ id: t.userId, name: t.name, isYou: t.isYou }} weight="semibold" size="caption" color="#FFFFFF" style={styles.thumbText} />
                    </View>
                  </Squishy>
                ))}
              </ScrollView>
            </View>
          )}
        </>
      )}

      {plan.isHost && (
        <Button title={plan.repeatsWeekly ? `See next ${weekday}` : `Same time next ${weekday}`} icon="repeat" loading={repeating} onPress={again} />
      )}
      <ErrorMessage error={error} />
    </Screen>
  );
}

function Stat({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ionicons name={icon} size={16} color="rgba(255,255,255,0.85)" />
      <AppText weight="semibold" size="caption" color="rgba(255,255,255,0.85)">
        {text}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  hero: { alignItems: 'center', paddingVertical: 24, paddingHorizontal: 16, backgroundColor: colors.pine, ...squircle(20) },
  card: { padding: 16, backgroundColor: colors.surface, ...squircle(20) },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.ink(0.06), overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4 },
  award: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: colors.downBg, ...squircle(16) },
  thumb: { width: 120, height: 160, overflow: 'hidden', backgroundColor: colors.ink(0.06), ...squircle(14) },
  thumbLabel: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 24,
  },
  thumbText: { textShadowColor: '#000000', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
}));
