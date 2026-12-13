import { AppText } from '@/components/AppText';
import { useColors } from '@/constants/theme';
import { useTeamRole } from '@/lib/developers';
import type { TeamRole } from '@/lib/api';
import type { ComponentProps } from 'react';
import Ionicons from '@/components/Ionicons';
import { View } from 'react-native';

type Props = {
  id: string | undefined; // whose name it's next to: shows nothing unless they're on the team
  size?: number;          // the small mark's size; about the name's text size
  onDark?: boolean;       // on a dark green background (the leaderboard): light mark, dark icon
  label?: boolean;        // profile pages: a pill that spells out their role
};

type IconName = ComponentProps<typeof Ionicons>['name'];
const ROLES: Record<TeamRole, { text: string; icon: IconName | { glyph: string } }> = {
  developer: { text: 'dormant developer', icon: 'code-slash' },
  designer: { text: 'dormant designer', icon: 'color-palette' },
  'developer & designer': { text: 'dormant developer & designer', icon: { glyph: '\u1770' } }, // ᝰ
};

// An Ionicon, or a text character drawn at the same size
function Mark({ icon, size, color }: { icon: IconName | { glyph: string }; size: number; color: string }) {
  if (typeof icon === 'string') return <Ionicons name={icon} size={size} color={color} aria-hidden />;
  return (
    <AppText weight="bold" size={size} color={color} aria-hidden style={{ lineHeight: size * 1.15 }}>
      {icon.glyph}
    </AppText>
  );
}

// Marks the people who make Dormant (Sophie, Kevin, Ryan), like a verified check: a small round
// mark after their name (</> developer, palette designer, ᝰ both), or on their profile a
// pill that spells it out.
// It sits inline, so it works inside a line of text (a name) as well as in a row.
export function DevBadge({ id, size = 16, onDark = false, label = false }: Props) {
  const colors = useColors();
  const role = useTeamRole(id);
  if (!role) return null;
  const { text, icon } = ROLES[role];
  const background = onDark ? colors.white : colors.primary;
  const foreground = onDark ? colors.forest : colors.onPrimary;

  if (label) {
    return (
      <View
        accessibilityRole="text"
        accessibilityLabel={text}
        style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, maxWidth: '100%', paddingVertical: 3, paddingHorizontal: 8, borderRadius: 8, backgroundColor: colors.ink(0.06) }}
      >
        <Mark icon={icon} size={12} color={colors.mutedStrong} />
        <AppText weight="semibold" size={12} color={colors.mutedStrong} style={{ flexShrink: 1 }}>
          {text}
        </AppText>
      </View>
    );
  }

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={text}
      style={{
        display: 'inline-flex' as 'flex', // inside a line of text, keep it on the line
        width: size,
        height: size,
        marginLeft: 6,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        ...({ verticalAlign: 'middle' } as object), // web only: line it up with the name's letters
        backgroundColor: background,
      }}
    >
      <Mark icon={icon} size={Math.round(size * 0.6)} color={foreground} />
    </View>
  );
}
