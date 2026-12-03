import { AppText } from '@/components/AppText';
import { Link, type Href } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';

type Person = { id: string; name: string; isYou?: boolean };
type ProfileLinkProps = { person: Person; onOpen?: () => void };

export function profileHref({ id, isYou }: Pick<Person, 'id' | 'isYou'>): Href {
  return isYou ? '/profile' : { pathname: '/person/[id]', params: { id } };
}

export function profileLabel({ name, isYou }: Pick<Person, 'name' | 'isYou'>) {
  return isYou ? 'Open your profile' : `Open ${name}’s profile`;
}

export function PersonLink({ person, onOpen, children, style }: ProfileLinkProps & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Link href={profileHref(person)} asChild onPress={(event) => handlePress(event, onOpen)}>
      <Pressable accessibilityLabel={profileLabel(person)} hitSlop={4} style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}>
        {children}
      </Pressable>
    </Link>
  );
}

export function PersonName({ person, onOpen, children, ...text }: ProfileLinkProps & ComponentProps<typeof AppText>) {
  return (
    <Link href={profileHref(person)} asChild onPress={(event) => handlePress(event, onOpen)}>
      <AppText accessibilityLabel={profileLabel(person)} {...text}>{children ?? person.name}</AppText>
    </Link>
  );
}

function handlePress(event: GestureResponderEvent, onOpen?: () => void) {
  event.stopPropagation();
  onOpen?.();
}
