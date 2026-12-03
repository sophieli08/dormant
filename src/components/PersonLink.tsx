import { AppText } from '@/components/AppText';
import { DevBadge } from '@/components/DevBadge';
import { Link, type Href } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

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
    <Link href={profileHref(person)} push asChild onPress={(event) => handlePress(event, onOpen)}>
      <Pressable accessibilityLabel={profileLabel(person)} hitSlop={4} style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}>
        {children}
      </Pressable>
    </Link>
  );
}

// Ends with the Dev badge for the Dormant developers (not on "You": you know who you are).
export function PersonName({ person, onOpen, children, style, onDark, ...text }: ProfileLinkProps & ComponentProps<typeof AppText> & { onDark?: boolean }) {
  return (
    <Link href={profileHref(person)} push asChild onPress={(event) => handlePress(event, onOpen)}>
      {/* No underline: the avatar's glass ring next to a name already says "tap to open". One style
          object, not an array: Link's asChild Slot crashes on style arrays on the web. */}
      <AppText accessibilityLabel={profileLabel(person)} {...text} style={StyleSheet.flatten(style)}>
        {children ?? person.name}
        {!person.isYou && <DevBadge id={person.id} size={Math.max(13, Math.round((text.size ?? 16) * 0.95))} onDark={onDark} />}
      </AppText>
    </Link>
  );
}

function handlePress(event: { stopPropagation: () => void }, onOpen?: () => void) {
  event.stopPropagation();
  onOpen?.();
}
