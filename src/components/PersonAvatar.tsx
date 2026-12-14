import { Breathe } from '@/components/Breathe';
import { Avatar } from '@/components/Avatar';
import { GlassButton } from '@/components/GlassButton';
import { PersonLink, profileHref, profileLabel } from '@/components/PersonLink';
import { useColors } from '@/constants/theme';
import { useRecording } from '@/lib/recording';
import { router } from 'expo-router';
import { Image, ImageSourcePropType, Platform, View } from 'react-native';
import { hasNoPhoto, Initials } from '@/components/Initials';

type Props = {
  id: string;
  source: ImageSourcePropType;
  name: string;
  username?: string | null;
  size?: number; // the whole thing, glass ring included (same footprint as a plain Avatar of this size)
  online?: boolean; // green dot = studying right now
  isYou?: boolean;
  plain?: boolean; // compact avatars in comments, picker rows, and groups
  onOpen?: () => void;
  onPress?: () => void; // do this instead of opening their profile (e.g. open your chat with them)
  label?: string;       // what a screen reader says, with onPress
};

// Someone's photo in a ring of liquid glass, like your own photo on Home: the glass says "tap me".
// Opens their profile (their Week / Month / All and recent sessions).
export function PersonAvatar({ id, source, name, username, size = 44, online = false, isYou = false, plain = false, onOpen, onPress, label }: Props) {
  const colors = useColors();
  const ring = Math.max(3, Math.round(size * 0.09)); // glass showing around the photo
  const photo = size - ring * 2;
  const dot = Math.round(size * 0.24);
  const person = { id, name, username, isYou };
  const recording = useRecording(); // a timelapse is recording: stay on the timer

  if (plain) {
    return (
      <PersonLink person={person} onOpen={onOpen}>
        <Avatar source={source} size={size} online={online} name={name} id={id} />
      </PersonLink>
    );
  }

  return (
    <View style={{ width: size, height: size }}>
      <GlassButton size={size} label={onPress ? label ?? profileLabel(person) : profileLabel(person)} onPress={() => {
        if (recording) return;
        if (onPress) return onPress();
        onOpen?.();
        router.push(profileHref(person), { inTransition: true });
      }}>
        {/* its own layer, above the glass: inside a sideways scroller (mutual friends, the Messages
            strip) Safari otherwise paints the glass's blur over the photo itself. A browser-only fix: the
            iOS app's transforms have no translateZ, and its glass never covers what's inside it */}
        {hasNoPhoto(source)
          ? <Initials name={name} colorKey={id} size={photo} />
          : <Image source={source} style={{ width: photo, height: photo, borderRadius: photo / 2, zIndex: 1, ...(Platform.OS === 'web' && { transform: 'translateZ(0)' }) }} />}
      </GlassButton>
      {/* outside the glass, so the ring doesn't clip it */}
      {online && (
        <Breathe style={{ position: 'absolute', top: 0, right: 0 }}>
        <View
          pointerEvents="none"
          style={{
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: colors.sage,
            borderWidth: Math.max(1.5, dot / 5),
            borderColor: colors.cream,
          }}
        />
        </Breathe>
      )}
    </View>
  );
}
