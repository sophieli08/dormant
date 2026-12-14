import { Heading } from '@/components/Heading';
import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { PillButton } from '@/components/PillButton';
import { Squishy } from '@/components/Squishy';
import { Medal } from '@/components/badges/Medal';
import { makeStyles, squircle, useColors, spacing, size } from '@/constants/theme';
import { getBadges } from '@/lib/api';
import { Badge, BadgeDef, badgeDay, badgeDef, progressLabel } from '@/lib/badges';
import { useApi } from '@/lib/useApi';
import { useState } from 'react';
import { Platform, View, type ViewStyle } from 'react-native';

type Shown = { def: BadgeDef; badge: Badge };

// Badges on a profile, like GitHub's achievements: a grid of round medals.
// Your own profile (no userId) shows every badge, the ones you haven't earned greyed out.
// A friend's shows only what they've earned, and nothing at all if that's none.
// Tap a medal: what it is, how far along you are, and when it was earned.
export function Badges({ userId }: { userId?: string }) {
  const colors = useColors();
  const styles = useStyles();
  const mine = !userId;
  const badges = useApi(() => getBadges(userId), [userId ?? null], `badges:${userId ?? 'me'}`);
  const [open, setOpen] = useState<Shown>();
  // The iOS app has no CSS grid: the same columns (as many 84pt ones as fit) from the card's width
  const [cellWidth, setCellWidth] = useState<number>();

  const all = (badges.data ?? []).flatMap((badge) => {
    const def = badgeDef(badge.key);
    return def ? [{ def, badge }] : []; // a badge the app doesn't know yet (newer database): skip it
  });
  const earned = all.filter((b) => b.badge.tier > 0);
  const shown = mine ? [...earned, ...all.filter((b) => b.badge.tier === 0)] : earned;
  if (!badges.data || shown.length === 0) return null;

  return (
    <View style={{ gap: spacing.section }}>
      {/* the same section heading as Sessions below it */}
      <View style={styles.titleRow}>
        <Heading level={2} mobileSize={size.h2}>
          Badges
        </Heading>
        {mine && (
          <AppText size={13} color={colors.mutedStrong}>
            {earned.length} of {all.length}
          </AppText>
        )}
      </View>
      <View
        style={styles.card}
        onLayout={Platform.OS === 'web' ? undefined : (e) => {
          const inner = e.nativeEvent.layout.width - CARD_PAD * 2;
          const columns = Math.max(1, Math.floor((inner + COLUMN_GAP) / (MIN_CELL + COLUMN_GAP)));
          setCellWidth((inner - COLUMN_GAP * (columns - 1)) / columns);
        }}
      >
        {shown.map((b) => (
          <Squishy
            key={b.def.key}
            onPress={(e) => {
              // a tap shouldn't leave it focused: closing the sheet would draw a focus box around it
              (e.currentTarget as unknown as HTMLElement | null)?.blur?.();
              setOpen(b);
            }}
            accessibilityRole="button"
            accessibilityLabel={b.badge.tier > 0 ? `${b.def.name}${b.badge.tier > 1 ? ` x${b.badge.tier}` : ''}` : `${b.def.name}, not earned yet`}
            style={[styles.cell, cellWidth !== undefined && { width: cellWidth }]}
          >
            <Medal def={b.def} tier={b.badge.tier} />
            <AppText
              weight="semibold"
              size={12}
              numberOfLines={2}
              color={b.badge.tier > 0 ? colors.forest : colors.muted}
              style={{ textAlign: 'center' }}
            >
              {b.def.name}
            </AppText>
          </Squishy>
        ))}
      </View>
      <BadgeSheet shown={open} onClose={() => setOpen(undefined)} />
    </View>
  );
}

// One badge, big: its medal, how to earn it (or the next tier), progress, and when it was earned.
function BadgeSheet({ shown, onClose }: { shown?: Shown; onClose: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  // keep showing the last badge while the sheet slides away
  const [last, setLast] = useState(shown);
  if (shown && shown !== last) setLast(shown);
  const current = shown ?? last;
  if (!current) return null;
  const { def, badge } = current;
  const top = def.tiers[def.tiers.length - 1];
  const goal = def.goal(badge.nextAt ?? top);
  const fraction = badge.nextAt ? Math.min(1, badge.progress / badge.nextAt) : 1;

  return (
    <BottomSheet visible={!!shown} title={def.name} onClose={onClose}>
      <View style={{ alignItems: 'center', gap: 14 }}>
        <Medal def={def} tier={badge.tier} size={96} background={colors.cream} />
        <View style={{ alignItems: 'center', gap: 4 }}>
          <AppText weight="semibold" size={16} style={{ textAlign: 'center' }}>
            {goal}
            {badge.tier > 0 && badge.nextAt != null ? ` for x${badge.tier + 1}` : ''}
          </AppText>
          {badge.earnedOn ? (
            <AppText size={14} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
              Earned {badgeDay(badge.earnedOn)}
              {badge.tier > 1 && badge.tierOn ? ` · x${badge.tier} on ${badgeDay(badge.tierOn)}` : ''}
            </AppText>
          ) : (
            <AppText size={14} color={colors.mutedStrong}>
              Not earned yet
            </AppText>
          )}
        </View>
        {badge.nextAt != null ? (
          <View style={{ alignSelf: 'stretch', gap: 6 }}>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.round(fraction * 100)}%` }]} />
            </View>
            <AppText size={14} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
              {progressLabel(def, badge)}
            </AppText>
          </View>
        ) : (
          def.tiers.length > 1 && (
            <AppText size={14} color={colors.mutedStrong}>
              Every tier earned
            </AppText>
          )
        )}
        <PillButton onPress={onClose} accessibilityRole="button" style={styles.done}>
          <AppText weight="bold" size={16}>
            Done
          </AppText>
        </PillButton>
      </View>
    </BottomSheet>
  );
}

const MIN_CELL = 84;
const COLUMN_GAP = 4;
const CARD_PAD = 8;

const useStyles = makeStyles((colors) => ({
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  // as many columns as fit, each at least 84pt wide (4 on a phone, more on a computer), evenly spread
  card: {
    ...(Platform.OS === 'web'
      ? { display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${MIN_CELL}px, 1fr))` }
      : { flexDirection: 'row', flexWrap: 'wrap' }), // iOS app: widths from onLayout above
    rowGap: 18,
    columnGap: COLUMN_GAP,
    paddingHorizontal: CARD_PAD,
    paddingVertical: 16,
    ...squircle(18),
    backgroundColor: colors.surface,
  } as ViewStyle,
  cell: { alignItems: 'center', gap: 8, paddingHorizontal: 2 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.ink(0.08) },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.sage },
  done: { alignSelf: 'stretch', height: 50, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
}));
