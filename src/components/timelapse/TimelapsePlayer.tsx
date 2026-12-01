import { AppText } from '@/components/AppText';
import { colors, concentric, squircle } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

const FPS = 24; // photos per second when playing (24 = smooth, like film)

// Plays the photos one after another, like a flipbook. Tap to pause/play.
export function TimelapsePlayer({ frames }: { frames: string[] }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % frames.length), 1000 / FPS); // loops back to the start
    return () => clearInterval(timer);
  }, [playing, frames.length]);

  if (frames.length === 0) return null;

  return (
    <Pressable onPress={() => setPlaying(!playing)} style={styles.frame}>
      <Image source={{ uri: frames[index % frames.length] }} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} />
      {!playing && (
        <View style={styles.center}>
          <Ionicons name="play-circle" size={72} color="rgba(255,255,255,0.9)" />
        </View>
      )}
      <View style={styles.counter}>
        <AppText size={12} color={colors.white}>
          {(index % frames.length) + 1} / {frames.length}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', aspectRatio: 3 / 4, ...squircle(16), overflow: 'hidden', backgroundColor: colors.forest },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  counter: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    height: 20,
    justifyContent: 'center',
    paddingHorizontal: 8,
    ...squircle(concentric(16, 10)), // frame radius 16 − 10pt inset = 6
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
});
