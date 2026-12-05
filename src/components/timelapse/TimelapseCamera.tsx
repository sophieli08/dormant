import { Breathe } from '@/components/Breathe';
import { AppText } from '@/components/AppText';
import { concentric, makeStyles, squircle, useColors } from '@/constants/theme';
import { reportStorageFull, useCamera } from '@/lib/webCamera';
import { recordCamera } from '@/lib/webRecorder';
import { useEffect, useRef, useState } from 'react';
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
  const [wide, setWide] = useState(false); // the camera's picture is wider than tall
  const sideways = ({ currentTarget: v }: { currentTarget: HTMLVideoElement }) => setWide(v.videoWidth > v.videoHeight);

  // show the camera in the <video>
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.srcObject = stream;
    if (stream) v.play().catch(() => {});
  }, [stream]);

  // The camera's picture never pauses on purpose (the app never pauses it), so whenever something
  // else pauses it, start it again: leaving the tab, a call, Siri, a system dialog. A paused picture
  // stops the timelapse (webRecorder.ts takes a photo only when the picture has moved on).
  useEffect(() => {
    const v = video.current;
    const again = () => {
      if (document.visibilityState === 'visible' && v?.srcObject && v.paused) v.play().catch(() => {});
    };
    const track = stream?.getVideoTracks()[0];
    document.addEventListener('visibilitychange', again);
    window.addEventListener('focus', again);
    v?.addEventListener('pause', again);
    track?.addEventListener('unmute', again);
    return () => {
      document.removeEventListener('visibilitychange', again);
      window.removeEventListener('focus', again);
      v?.removeEventListener('pause', again);
      track?.removeEventListener('unmute', again);
    };
  }, [stream]);

  useEffect(() => {
    if (live && !paused && video.current) return recordCamera(sessionId, video.current, reportStorageFull);
  }, [live, paused, sessionId, stream]);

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
        onLoadedMetadata={sideways}
        onResize={sideways}
        // a sideways camera shows whole, with black bars, the way it's recorded (webRecorder.ts)
        style={{ width: '100%', height: '100%', objectFit: wide ? 'contain' : 'cover', transform: 'scaleX(-1)', display: 'block', background: '#000' }}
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
