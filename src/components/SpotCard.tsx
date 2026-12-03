import { Squishy } from '@/components/Squishy';
import { makeStyles, radius, squircle, useColors } from '@/constants/theme';
import { spotMeta } from '@/lib/spots';
import type { Spot } from '@/types';
import { Image, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';

type Props = {
  spot: Spot;
  onPress?: () => void;
  short?: boolean;   // use the short name ("Van Pelt Library") — for Home
  width?: number;    // fixed width, for side-scrolling lists
};

export function SpotCard({ spot, onPress, short = false, width }: Props) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Squishy
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      squish={0.97}
      style={[styles.card, width ? { width } : null]}
    >
      <View>
        <Image source={spot.image} style={styles.image} resizeMode="cover" />
        {/* dark mode: dim the photo a little so it doesn't glare */}
        {colors.photoDim > 0 && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${colors.photoDim})` }]} />}
      </View>
      <View style={styles.info}>
        <AppText weight="bold" size={20} numberOfLines={1}>
          {short ? spot.shortName : spot.name}
        </AppText>
        <AppText weight="medium" size={16} color={colors.mutedStrong}>
          {spotMeta(spot)}
        </AppText>
      </View>
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    backgroundColor: colors.surface,
    ...squircle(radius.card),
    overflow: 'hidden', // clips the photo to the rounded corners
  },
  image: { width: '100%', height: 160 },
  info: { paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
}));
