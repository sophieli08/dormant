import { AppText } from '@/components/AppText';
import { makeStyles, useColors } from '@/constants/theme';
import type { BadgeDef } from '@/lib/badges';
import { View, ViewStyle } from 'react-native';

// The ring around a medal by tier, like GitHub's: x2 bronze, x3 silver, x4 gold.
const RINGS = ['#C8915A', '#A7B1B8', '#D8A93A'];

// One round badge: its emoji on a flat disc of its color, a ring when it's x2 or more, and an
// "x2" chip. Locked: a grey disc and a faded grey emoji.
// background: what the medal sits on (the chip is cut out of it)
export function Medal({ def, tier, size = 60, background }: { def: BadgeDef; tier: number; size?: number; background?: string }) {
  const colors = useColors();
  const styles = useStyles();
  const locked = tier === 0;
  const ring = tier >= 2 ? RINGS[Math.min(tier, 4) - 2] : locked ? 'transparent' : colors.ink(0.1);
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={[
          styles.disc,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: Math.max(2, Math.round(size / 22)),
            borderColor: ring,
            backgroundColor: locked ? colors.ink(0.06) : def.tint[colors.dark ? 1 : 0],
          },
        ]}
      >
        <AppText size={Math.round(size * 0.46)} style={[{ lineHeight: Math.round(size * 0.62) }, locked && styles.faded]} aria-hidden>
          {def.emoji}
        </AppText>
      </View>
      {tier >= 2 && (
        <View style={[styles.chip, size >= 80 && styles.bigChip, background ? { borderColor: background } : null]}>
          <AppText weight="bold" size={size >= 80 ? 13 : 11} color={colors.onPrimary}>
            x{tier}
          </AppText>
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  disc: { alignItems: 'center', justifyContent: 'center' },
  faded: { opacity: 0.3, filter: 'grayscale(1)' } as ViewStyle,
  chip: {
    position: 'absolute',
    right: -4,
    bottom: -2,
    minWidth: 24,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  bigChip: { minWidth: 32, height: 24, borderRadius: 12, right: -6, bottom: 0 },
}));
