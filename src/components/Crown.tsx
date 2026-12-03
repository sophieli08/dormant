import type { LeaderboardEntry } from '@/types';
import { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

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
          style={{
            position: 'absolute',
            top: -crown * 0.55,
            left: -crown * 0.2,
            transform: [{ rotate: '-25deg' }],
            shadowColor: '#000',
            shadowOpacity: 0.25,
            shadowRadius: 1.5,
            shadowOffset: { width: 0, height: 1 },
          }}
        >
          {/* one solid crown: three points and the band all one shape (no separate bar underneath) */}
          <Svg width={crown} height={crown} viewBox="0 0 24 24">
            <Path
              d="M3 7.5 L8 11.5 L12 4.5 L16 11.5 L21 7.5 L19.5 19 H4.5 Z"
              fill={CROWN_GOLD}
              stroke={CROWN_GOLD}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      )}
    </View>
  );
}
