import { AppText } from '@/components/AppText';
import { DevBadge } from '@/components/DevBadge';
import { usernameHref } from '@/lib/profileLink';
import { useRecording } from '@/lib/recording';
import { Link, type Href } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

type Person = { id: string; name: string; username?: string | null; isYou?: boolean };
type ProfileLinkProps = { person: Person; onOpen?: () => void };

export function profileHref({ id, username, isYou }: Pick<Person, 'id' | 'username' | 'isYou'>): Href {
  if (username) return usernameHref(username);
  return isYou ? '/profile' : { pathname: '/person/[id]', params: { id } };
}

export function profileLabel({ name, isYou }: Pick<Person, 'name' | 'isYou'>) {
  return isYou ? 'Open your profile' : `Open ${name}’s profile`;
}

export function PersonLink({ person, onOpen, children, style }: ProfileLinkProps & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const recording = useRecording(); // a timelapse is recording: stay on the timer
  if (recording) return <View style={style}>{children}</View>;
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
  const recording = useRecording(); // a timelapse is recording: stay on the timer
  const name = (
    <AppText accessibilityLabel={recording ? undefined : profileLabel(person)} {...text} style={StyleSheet.flatten(style)}>
      {children ?? person.name}
      {!person.isYou && <DevBadge id={person.id} size={Math.max(13, Math.round((text.size ?? 16) * 0.95))} onDark={onDark} />}
    </AppText>
  );
  if (recording) return name;
  return (
    // No underline: the avatar's glass ring next to a name already says "tap to open". One style
    // object, not an array: Link's asChild Slot crashes on style arrays on the web.
    <Link href={profileHref(person)} push asChild onPress={(event) => handlePress(event, onOpen)}>
      {name}
    </Link>
  );
}

function handlePress(event: { stopPropagation: () => void }, onOpen?: () => void) {
  event.stopPropagation();
  onOpen?.();
}
