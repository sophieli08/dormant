import { AppText } from '@/components/AppText';
import { concentric, makeStyles, squircle, useColors } from '@/constants/theme';
import { getLastShot, setLastShot } from '@/lib/timelapse';
import { reportStorageFull, useCamera } from '@/lib/webCamera';
import { saveFrameBlob } from '@/lib/webFrames';
import type { LensInfo } from 'expo-camera';
import { useEffect, useRef } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

// Same props as the phone version (TimelapseCamera.tsx); the website only uses the front camera,
// so facing, lens and onLenses are ignored.
type Props = {
  sessionId: string;
  paused: boolean;
  everyMs: number;
  facing?: 'front' | 'back';
  lens?: string;
  onLenses?: (lenses: LensInfo[]) => void;
  large?: boolean;
  style?: StyleProp<ViewStyle>;
};

// Photos are 3:4 portrait (like the phone's), 480 × 640: about 30 KB each, so an hour (~1,200) is ~35 MB
const PHOTO_W = 480;
const PHOTO_H = 640;

// Website: the front camera's preview (mirrored, like a mirror) that saves a photo every `everyMs`
// into the browser's storage. The camera itself is turned on by TimelapseSection.web.tsx.
export function TimelapseCamera({ sessionId, paused, everyMs, large = false, style }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { stream, live } = useCamera();
  const video = useRef<HTMLVideoElement>(null);

  // show the camera in the <video>
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.srcObject = stream;
    if (stream) v.play().catch(() => {});
  }, [stream]);

  // phones pause the video when you leave the tab: start it again when you're back
  useEffect(() => {
    const again = () => document.visibilityState === 'visible' && video.current?.play().catch(() => {});
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, []);

  useEffect(() => {
    if (!live || paused) return;
    const canvas = document.createElement('canvas');
    canvas.width = PHOTO_W;
    canvas.height = PHOTO_H;

    function capture() {
      const v = video.current;
      // no photo while the tab is hidden or the camera is interrupted (it would be black)
      if (!v || v.readyState < 2 || !v.videoWidth || document.visibilityState !== 'visible') return;
      if ((v.srcObject as MediaStream | null)?.getVideoTracks()[0]?.muted) return;
      setLastShot(sessionId, Date.now());
      // fill the 3:4 photo from the middle of the camera picture, mirrored like the preview
      const scale = Math.max(PHOTO_W / v.videoWidth, PHOTO_H / v.videoHeight);
      const w = v.videoWidth * scale;
      const h = v.videoHeight * scale;
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(-1, 0, 0, 1, PHOTO_W, 0);
      ctx.drawImage(v, (PHOTO_W - w) / 2, (PHOTO_H - h) / 2, w, h);
      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          saveFrameBlob(sessionId, blob).catch((e) => {
            if ((e as Error)?.name === 'QuotaExceededError') reportStorageFull();
            // anything else: a missed photo isn't worth interrupting the session for
          });
        },
        'image/jpeg',
        0.6,
      );
    }

    // keep the rhythm across the small preview and the full-screen view (see TimelapseCamera.tsx)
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
  }, [live, paused, sessionId, everyMs]);

  return (
    <View style={[large ? styles.full : styles.tile, style]}>
      <video
        ref={video}
        autoPlay
        playsInline
        muted
        style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)', display: 'block' }}
      />
      <View style={[styles.badge, large && styles.badgeLarge]}>
        <View style={[styles.dot, (paused || !live) && { backgroundColor: colors.gray }]} />
        <AppText weight="semibold" size={large ? 15 : 12} color={colors.white}>
          {paused ? 'Paused' : live ? 'REC' : 'Off'}
        </AppText>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  tile: { width: 96, height: 128, ...squircle(12), overflow: 'hidden', backgroundColor: colors.pine },
  full: { flex: 1, overflow: 'hidden', backgroundColor: '#000' },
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
