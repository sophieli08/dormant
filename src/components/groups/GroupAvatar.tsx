import { AppText } from '@/components/AppText';
import { useColors } from '@/constants/theme';
import type { Group } from '@/types';
import { Image, View } from 'react-native';

// A group's picture, like iMessage's group chats: two of the people in it, one up-left and one
// down-right, overlapping. Other people's photos come first (you know what you look like). With
// nobody else in it yet, the group's first letter on a sage circle.
// onCard: it sits on a white card (the gap between the two photos matches the card, not the page)
export function GroupAvatar({ group, size = 56, onCard = false }: { group: Pick<Group, 'name' | 'members'>; size?: number; onCard?: boolean }) {
  const colors = useColors();
  const people = [...group.members.filter((m) => !m.isYou && m.status === 'member'), ...group.members.filter((m) => !m.isYou && m.status === 'invited')];
  const me = group.members.find((m) => m.isYou);
  const shown = (people.length >= 2 ? people.slice(0, 2) : me && people.length === 1 ? [people[0], me] : people.slice(0, 1));

  if (shown.length < 2) {
    return (
      <View
        aria-hidden
        style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sageTint }}
      >
        <AppText weight="bold" size={Math.round(size * 0.42)} color={colors.forest}>
          {(group.name.trim()[0] ?? '#').toUpperCase()}
        </AppText>
      </View>
    );
  }

  const small = Math.round(size * 0.66);
  const ring = Math.max(2, Math.round(size / 28));
  return (
    <View aria-hidden style={{ width: size, height: size }}>
      <Image source={shown[0].avatar} style={{ position: 'absolute', top: 0, left: 0, width: small, height: small, borderRadius: small / 2 }} />
      <View
        style={{
          position: 'absolute',
          right: -ring,
          bottom: -ring,
          padding: ring,
          borderRadius: (small + ring * 2) / 2,
          backgroundColor: onCard ? colors.surface : colors.cream,
        }}
      >
        <Image source={shown[1].avatar} style={{ width: small, height: small, borderRadius: small / 2 }} />
      </View>
    </View>
  );
}
