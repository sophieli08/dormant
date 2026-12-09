// The iOS app's version of TimelapseCamera.tsx, with the same props: the front camera's preview
// (mirrored, like a mirror) that records the timelapse. About once a second it takes a photo (no
// shutter sound), trims it to the timelapse's 3:4 shape at its size (720 × 960, like the website's
// photos) and saves it on the phone (nativeFrames.ts). The camera is turned on by TimelapseSection.
// iOS stops the camera while dormant isn't on screen, so photos are only taken while it is.
import { Breathe } from '@/components/Breathe';
import { AppText } from '@/components/AppText';
import Ionicons from '@/components/Ionicons';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { saveFrame } from '@/lib/nativeFrames';
import { FRAME_HEIGHT as HEIGHT, FRAME_WIDTH as WIDTH } from '@/lib/timelapseMedia';
import { isVisible, onVisibilityChange } from '@/lib/visibility';
import { reportStorageFull, useCamera } from '@/lib/webCamera';
import { CameraView } from 'expo-camera';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useEffect, useRef, useState } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

type Props = {
  sessionId: string;
  paused: boolean;
  large?: boolean;
  badgeTop?: number;
  style?: StyleProp<ViewStyle>;
};

const EVERY_MS = 1000;   // a photo about once a second (the camera can't keep up with the website's 10)
const JPEG_QUALITY = 0.8; // like the website's photos

// A photo trimmed to 3:4 from its middle, at the timelapse's size
async function framePhoto(uri: string, width: number, height: number) {
  const tall = width / height < WIDTH / HEIGHT;
  const cropWidth = tall ? width : Math.round(height * (WIDTH / HEIGHT));
  const cropHeight = tall ? Math.round(width * (HEIGHT / WIDTH)) : height;
  const image = await ImageManipulator.manipulate(uri)
    .crop({ originX: Math.round((width - cropWidth) / 2), originY: Math.round((height - cropHeight) / 2), width: cropWidth, height: cropHeight })
    .resize({ width: WIDTH, height: HEIGHT })
    .renderAsync();
  try {
    return await image.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG });
  } finally {
    image.release();
  }
}

function outOfSpace(error: unknown) {
  return /space|ENOSPC|full/i.test(String((error as Error)?.message ?? error));
}

export function TimelapseCamera({ sessionId, paused, large = false, badgeTop, style }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { live } = useCamera();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(isVisible);
  useEffect(() => onVisibilityChange(() => setVisible(isVisible())), []);
  const running = live && visible;
  const recording = running && ready && !paused;

  useEffect(() => {
    if (!recording) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function tick() {
      const started = Date.now();
      let next = started + EVERY_MS;
      try {
        const shot = await camera.current?.takePictureAsync({ quality: 1, shutterSound: false });
        if (shot && active) {
          const framed = await framePhoto(shot.uri, shot.width, shot.height);
          try { new File(shot.uri).delete(); } catch { /* the camera's own copy, in the cache */ }
          next = await saveFrame(sessionId, started, framed.uri, EVERY_MS);
        }
      } catch (error) {
        if (outOfSpace(error)) {
          if (active) reportStorageFull();
          return;
        }
        // one photo failed (the camera was busy): try again next time
      }
      if (active) timer = setTimeout(tick, Math.max(50, next - Date.now()));
    }
    timer = setTimeout(tick, 600); // let the picture settle (exposure) before the first photo
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [recording, sessionId]);

  const badge = (
    <>
      <Breathe off={paused || !live}>
        <View style={[styles.dot, (paused || !live) && { backgroundColor: colors.gray }]} />
      </Breathe>
      <AppText weight="semibold" size={large ? 15 : 12} color={colors.white}>
        {paused ? 'Paused' : live ? 'REC' : 'Off'}
      </AppText>
    </>
  );

  return (
    <View style={[large ? styles.full : styles.tile, style]}>
      {running && (
        <CameraView
          ref={camera}
          style={{ flex: 1 }}
          facing="front"
          mirror
          animateShutter={false}
          active={!paused}
          onCameraReady={() => setReady(true)}
          onMountError={() => setReady(false)}
        />
      )}
      {(!running || paused) && (
        // the camera is off (the session is paused, or it's turning on)
        <View pointerEvents="none" style={styles.off}>
          <Ionicons name={paused ? 'pause' : 'videocam-outline'} size={large ? 40 : 26} color="rgba(255,255,255,0.7)" />
        </View>
      )}
      {badgeTop !== undefined ? (
        <View pointerEvents="none" style={[styles.badgeTop, { top: badgeTop }]}>
          <View style={[styles.badgeRow, styles.badgeBig]}>{badge}</View>
        </View>
      ) : (
        <View style={[styles.badgeRow, styles.badge, large && [styles.badgeBig, styles.badgeBigSpot]]}>{badge}</View>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  tile: { width: 132, height: 176, ...squircle(12), overflow: 'hidden', backgroundColor: colors.pine },
  full: { flex: 1, overflow: 'hidden', backgroundColor: '#000' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.5)' },
  badge: { position: 'absolute', left: 6, bottom: 6, height: 18, paddingHorizontal: 6, borderRadius: 9 },
  badgeBig: { height: 30, paddingHorizontal: 12, gap: 6, borderRadius: 15 },
  badgeBigSpot: { left: 20, bottom: 40 },
  badgeTop: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  off: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.pine },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.error },
}));
