import { AppText } from '@/components/AppText';
import { useColors } from '@/constants/theme';
import type { Group } from '@/types';
import { Image, View } from 'react-native';
import { Face } from '@/components/Initials';

// A group's picture: its photo, if someone in it picked one. Otherwise like iMessage's group
// chats: two of the people in it, one up-left and one down-right, overlapping. Other people's
// photos come first (you know what you look like). With nobody else in it yet, the group's first
// letter on a sage circle.
// onCard: it sits on a white card (the gap between the two photos matches the card, not the page)
type Shown = Pick<Group, 'name'> & { members?: Group['members']; photo?: string | null };

export function GroupAvatar({ group, size = 56, onCard = false }: { group: Shown; size?: number; onCard?: boolean }) {
  const colors = useColors();
  if (group.photo) {
    return (
      <Image
        aria-hidden
        source={{ uri: group.photo }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.sageTint }}
      />
    );
  }
  const members = group.members ?? [];
  const people = [...members.filter((m) => !m.isYou && m.status === 'member'), ...members.filter((m) => !m.isYou && m.status === 'invited')];
  const me = members.find((m) => m.isYou);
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
      <Face source={shown[0].avatar} name={shown[0].name} id={shown[0].id} size={small} style={{ position: 'absolute', top: 0, left: 0 }} />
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
        <Face source={shown[1].avatar} name={shown[1].name} id={shown[1].id} size={small} />
      </View>
    </View>
  );
}
