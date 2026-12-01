import { AppText } from '@/components/AppText';
import { colors, concentric } from '@/constants/theme';
import { listFrames, saveFrame } from '@/lib/timelapse';
import { CameraView } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

type Props = {
  sessionId: string;
  paused: boolean;     // no photos while the session is paused
  everyMs: number;     // time between photos, e.g. 10_000 = every 10 seconds
};

// Small front-camera preview that saves a photo every `everyMs`.
export function TimelapseCamera({ sessionId, paused, everyMs }: Props) {
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  // start counting from photos already saved (if you left the screen and came back)
  const [count, setCount] = useState(() => listFrames(sessionId).length);
  const countRef = useRef(count);

  useEffect(() => {
    if (!ready || paused) return;

    async function capture() {
      try {
        const photo = await camera.current?.takePictureAsync({ quality: 0.3, shutterSound: false });
        if (!photo) return;
        countRef.current += 1;
        saveFrame(sessionId, photo.uri, countRef.current);
        setCount(countRef.current);
      } catch {
        // a missed frame isn't worth interrupting the session for; the next one will try again
      }
    }

    capture(); // one photo right away, then every `everyMs`
    const timer = setInterval(capture, everyMs);
    return () => clearInterval(timer);
  }, [ready, paused, sessionId, everyMs]);

  return (
    <View style={styles.wrap}>
      <CameraView ref={camera} style={styles.preview} facing="front" mirror animateShutter={false} onCameraReady={() => setReady(true)} />
      <View style={styles.badge}>
        <View style={[styles.dot, paused && { backgroundColor: colors.gray }]} />
        <AppText weight="semibold" size={12} color={colors.white}>
          {paused ? 'Paused' : 'REC'} · {count}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 96, height: 128, borderRadius: 15, overflow: 'hidden', backgroundColor: colors.forest },
  // badge sits 6pt from the corner: radius 15 − 6 = 9, so it's 18 tall (a pill)
  preview: { flex: 1 },
  badge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 18,
    paddingHorizontal: 6,
    borderRadius: concentric(15, 6),
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.error },
});
