import { colors, radius } from '@/constants/theme';
import type { Spot } from '@/types';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';

type Props = {
  spot: Spot;
  onPress?: () => void;
  short?: boolean;   // use the short name ("Van Pelt Library") — for Home
  width?: number;    // fixed width, for side-scrolling lists
};

export function SpotCard({ spot, onPress, short = false, width }: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, width ? { width } : null, pressed && { opacity: 0.85 }]}
    >
      <Image source={spot.image} style={styles.image} resizeMode="cover" />
      <View style={styles.info}>
        <AppText weight="bold" size={20} color={colors.brown} numberOfLines={1}>
          {short ? spot.shortName : spot.name}
        </AppText>
        <AppText weight="medium" size={16}>
          {spot.distanceMi} mi · {spot.studyingCount}+ studying
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radius.card,
    borderWidth: 0.5,
    borderColor: colors.border,
    overflow: 'hidden', // clips the photo to the rounded corners
  },
  image: { width: '100%', height: 160 },
  info: { paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
});