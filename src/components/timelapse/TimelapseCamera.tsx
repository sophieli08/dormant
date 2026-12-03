import { AppText } from '@/components/AppText';
import { concentric, makeStyles, squircle, useColors } from '@/constants/theme';
import { getLastShot, saveFrame, setLastShot } from '@/lib/timelapse';
import { CameraView, LensInfo } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleProp, View, ViewStyle } from 'react-native';

type Props = {
  sessionId: string;
  paused: boolean;     // no photos while the session is paused
  everyMs: number;     // time between photos, e.g. 10_000 = every 10 seconds
  facing?: 'front' | 'back';
  lens?: string;       // iPhone: which lens (see lenses.ts); unset = the usual one
  onLenses?: (lenses: LensInfo[]) => void; // iPhone: the lenses this camera has
  large?: boolean;     // full-screen version: bigger badge, no rounded box
  style?: StyleProp<ViewStyle>;
};

// Camera preview (front by default) that saves a photo every `everyMs`.
export function TimelapseCamera({ sessionId, paused, everyMs, facing = 'front', lens, onLenses, large = false, style }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!ready || paused) return;

    async function capture() {
      setLastShot(sessionId, Date.now());
      try {
        const photo = await camera.current?.takePictureAsync({ quality: 0.3, shutterSound: false });
        if (!photo) return;
        saveFrame(sessionId, photo.uri);
      } catch {
        // a missed frame isn't worth interrupting the session for; the next one will try again
      }
    }

    // Keep the rhythm: the next photo is due `everyMs` after the last one (right away if never)
    let repeat: ReturnType<typeof setInterval> | undefined;
    const wait = Math.max(0, getLastShot(sessionId) + everyMs - Date.now());
    const first = setTimeout(() => {
      capture();
      repeat = setInterval(capture, everyMs);
    }, wait);
    return () => {
      clearTimeout(first);
      clearInterval(repeat);
    };
  }, [ready, paused, sessionId, everyMs]);

  return (
    <View style={[large ? styles.full : styles.tile, style]}>
      <CameraView
        ref={camera}
        style={{ flex: 1 }}
        facing={facing}
        selectedLens={lens}
        mirror={facing === 'front'}
        animateShutter={false}
        onCameraReady={() => {
          setReady(true);
          if (Platform.OS === 'ios') camera.current?.getAvailableLensesAsync().then(onLenses, () => {});
        }}
        onAvailableLensesChanged={(e) => onLenses?.(e.lenses)}
      />
      <View style={[styles.badge, large && styles.badgeLarge]}>
        <View style={[styles.dot, paused && { backgroundColor: colors.gray }]} />
        <AppText weight="semibold" size={large ? 15 : 12} color={colors.white}>
          {paused ? 'Paused' : 'REC'}
        </AppText>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  tile: { width: 96, height: 128, ...squircle(12), overflow: 'hidden', backgroundColor: colors.pine },
  full: { flex: 1, overflow: 'hidden', backgroundColor: '#000' },
  // badge sits 6pt from the corner: radius 12 − 6 = 6
  badge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 18,
    paddingHorizontal: 6,
    ...squircle(concentric(12, 6)),
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  badgeLarge: { left: 20, bottom: 40, height: 30, paddingHorizontal: 12, gap: 6, borderRadius: 15 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.error },
}));
