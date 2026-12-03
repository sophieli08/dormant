import { Breathe } from '@/components/Breathe';
import { AppText } from '@/components/AppText';
import { concentric, makeStyles, squircle, useColors } from '@/constants/theme';
import { reportStorageFull, useCamera } from '@/lib/webCamera';
import { look, LOOK_MS } from '@/lib/webRecorder';
import { useEffect, useRef } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

type Props = {
  sessionId: string;
  paused: boolean; // no photos while the session is paused
  large?: boolean; // full-screen version: bigger badge, no rounded box
  badgeTop?: number; // full screen: the badge sits at the top in the middle (the bottom has the buttons)
  style?: StyleProp<ViewStyle>;
};

// The front camera's preview (mirrored, like a mirror) that records the timelapse into the
// browser's storage (how often: webRecorder.ts). The camera itself is turned on by TimelapseSection.
export function TimelapseCamera({ sessionId, paused, large = false, badgeTop, style }: Props) {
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
      <video
        ref={video}
        autoPlay
        playsInline
        muted
        style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)', display: 'block' }}
      />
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
  tile: { width: 96, height: 128, ...squircle(12), overflow: 'hidden', backgroundColor: colors.pine },
  full: { flex: 1, overflow: 'hidden', backgroundColor: '#000' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.5)' },
  badge: { position: 'absolute', left: 6, bottom: 6, height: 18, paddingHorizontal: 6, ...squircle(concentric(12, 6)) },
  badgeBig: { height: 30, paddingHorizontal: 12, gap: 6, borderRadius: 15 },
  badgeBigSpot: { left: 20, bottom: 40 },
  badgeTop: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.error },
}));
