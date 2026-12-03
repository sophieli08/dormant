import { Breathe } from '@/components/Breathe';
import { GlassButton } from '@/components/GlassButton';
import { useColors } from '@/constants/theme';
import { router } from 'expo-router';
import { Image, ImageSourcePropType, View } from 'react-native';

type Props = {
  id: string;
  source: ImageSourcePropType;
  name: string; // for screen readers: "See Carol's sessions"
  size?: number; // the whole thing, glass ring included (same footprint as a plain Avatar of this size)
  online?: boolean; // green dot = studying right now
  isYou?: boolean; // your own photo opens your Sessions tab
};

// Someone's photo in a ring of liquid glass, like your own photo on Home: the glass says "tap me".
// Opens their profile (their Week / Month / All and recent sessions, person/[id].tsx).
export function PersonAvatar({ id, source, name, size = 44, online = false, isYou = false }: Props) {
  const colors = useColors();
  const ring = Math.max(3, Math.round(size * 0.09)); // glass showing around the photo
  const photo = size - ring * 2;
  const dot = Math.round(size * 0.24);

  function open() {
    if (isYou) router.push('/sessions');
    else router.push({ pathname: '/person/[id]', params: { id } });
  }

  return (
    <View style={{ width: size, height: size }}>
      <GlassButton size={size} label={isYou ? 'See your sessions' : `See ${name.split(' ')[0]}'s sessions`} onPress={open}>
        <Image source={source} style={{ width: photo, height: photo, borderRadius: photo / 2 }} />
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
