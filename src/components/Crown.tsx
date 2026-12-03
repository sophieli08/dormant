import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { LeaderboardEntry } from '@/types';
import { ReactNode } from 'react';
import { View } from 'react-native';

export const CROWN_GOLD = '#F2C230';

/** Top of this week's leaderboard (with any study time); everyone tied for first counts. */
export function isLeader(board: LeaderboardEntry[] | null | undefined, id: string | undefined) {
  const top = board?.[0]?.hours ?? 0;
  return !!id && top > 0 && !!board?.some((e) => e.id === id && e.hours === top);
}

// A little gold crown tipped on top of a photo: #1 on this week's leaderboard. `size` is the photo's.
export function Crowned({ on, size, children }: { on: boolean; size: number; children: ReactNode }) {
  const crown = Math.round(size * 0.5);
  return (
    <View style={{ width: size, height: size }}>
      {children}
      {on && (
        <View
          pointerEvents="none"
          accessibilityLabel="Number 1 this week"
          style={{ position: 'absolute', top: -crown * 0.55, left: -crown * 0.2, transform: [{ rotate: '-25deg' }] }}
        >
          <MaterialCommunityIcons
            name="crown"
            size={crown}
            color={CROWN_GOLD}
            style={{ textShadowColor: 'rgba(0,0,0,0.25)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } }}
          />
        </View>
      )}
    </View>
  );
}
