import { AppText } from '@/components/AppText';
import { concentric, makeStyles, squircle, useColors } from '@/constants/theme';
import { reportStorageFull, useCamera } from '@/lib/webCamera';
import { look, LOOK_MS } from '@/lib/webRecorder';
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


// Website: the front camera's preview (mirrored, like a mirror) that records the timelapse into the
// browser's storage (how often: webRecorder.ts; everyMs is the phone app's and isn't used here).
// The camera itself is turned on by TimelapseSection.web.tsx.
export function TimelapseCamera({ sessionId, paused, large = false, style }: Props) {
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

  // twice a second: hand the camera picture to the recorder (webRecorder.ts), which blends the
  // looks into photos and decides when to save one
  useEffect(() => {
    if (!live || paused) return;
    const timer = setInterval(() => {
      const v = video.current;
      // nothing while the tab is hidden or the camera is interrupted (it would be black)
      if (!v || v.readyState < 2 || !v.videoWidth || document.visibilityState !== 'visible') return;
      if ((v.srcObject as MediaStream | null)?.getVideoTracks()[0]?.muted) return;
      look(sessionId, v, reportStorageFull);
    }, LOOK_MS);
    return () => clearInterval(timer);
  }, [live, paused, sessionId]);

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
