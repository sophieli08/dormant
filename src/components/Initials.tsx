import { AppText } from '@/components/AppText';
import { Image, type ImageSourcePropType, type ImageStyle, StyleSheet, type StyleProp, View, type ViewStyle } from 'react-native';

// Someone who hasn't added a photo gets their initials on a color of their own (picked from their
// id, so it's always the same), instead of the same lightbulb as everyone else.
const DEFAULT_PHOTO = require('@/assets/images/profile.png');
export const hasNoPhoto = (source: ImageSourcePropType) => source === DEFAULT_PHOTO;

// soft colors that sit on sage and on dark green, each with dark text
const BACKGROUNDS = ['#C9DEC4', '#E9D7B6', '#D8CDE6', '#F2CDC3', '#C3DCE4', '#E6E0AE', '#D9E3C0', '#EBC9D6'];
const INK = '#183C30';

function colorFor(key: string) {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
  return BACKGROUNDS[Math.abs(hash) % BACKGROUNDS.length];
}

export function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = [...words[0]][0] ?? '';
  const last = words.length > 1 ? [...words[words.length - 1]][0] ?? '' : '';
  return (first + last).toUpperCase();
}

export function Initials({ name, colorKey, size }: { name: string; colorKey: string; size: number }) {
  return (
    <View
      aria-hidden
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colorFor(colorKey), alignItems: 'center', justifyContent: 'center', zIndex: 1 }}
    >
      <AppText weight="bold" size={Math.max(10, Math.round(size * 0.38))} color={INK}>
        {initialsOf(name)}
      </AppText>
    </View>
  );
}

/** A face drawn straight from its source: their photo, or their initials when they have none.
 *  For rows of overlapping faces and group pictures (Avatar and PersonAvatar already do this). */
export function Face({ source, name, id, size, style }: { source: ImageSourcePropType; name: string; id: string; size: number; style?: StyleProp<ImageStyle> }) {
  if (!hasNoPhoto(source)) return <Image source={source} style={[{ width: size, height: size, borderRadius: size / 2 }, style]} />;
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }, style as StyleProp<ViewStyle>]}>
      <Initials name={name} colorKey={id} size={size - 2 * (StyleSheet.flatten(style)?.borderWidth ?? 0)} />
    </View>
  );
}
