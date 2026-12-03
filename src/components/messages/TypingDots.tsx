import { makeStyles, squircle } from '@/constants/theme';
import { View } from 'react-native';

export function TypingDots({ label }: { label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.bubble} accessibilityRole="text" accessibilityLabel={label} aria-live="polite" {...{ dataSet: { motion: 'typing' } }}>
      {[0, 1, 2].map((i) => <View key={i} style={styles.dot} />)}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  bubble: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5,
    height: 38, paddingHorizontal: 14, marginTop: 2, backgroundColor: colors.surface, ...squircle(18),
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.mutedStrong },
}));
