import { radius, squircle, useColors } from '@/constants/theme';
import { Image, ImageSourcePropType, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

type Props = {
  source: ImageSourcePropType;
  style?: StyleProp<ViewStyle>; // size, margins, etc.
  r?: number;                   // corner radius (default: radius.card)
};

// A photo with squircle corners. iPhone applies the smooth curve to boxes, not to images,
// so the photo sits inside a squircle box that clips it.
export function SquircleImage({ source, style, r = radius.card }: Props) {
  const colors = useColors();
  return (
    <View style={[squircle(r), { overflow: 'hidden' }, style]}>
      <Image source={source} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
      {/* dark mode: dim the photo a little so it doesn't glare */}
      {colors.photoDim > 0 && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${colors.photoDim})` }]} />}
    </View>
  );
}
