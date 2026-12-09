import { AppText } from '@/components/AppText';
import Ionicons from '@/components/Ionicons';
import { makeStyles, squircle } from '@/constants/theme';
import type { FrameSequence, TimelapseMedia } from '@/lib/timelapseMedia';
import { useEventListener } from 'expo';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';

// The iOS app's version of TimelapsePlayer.tsx: same props, same behavior. The website draws with
// <video> and <canvas>; here a posted video plays in iOS's own player (expo-video), and the older
// timelapses that are only photos are shown one after another. Plays muted on a loop, a tap pauses,
// a double tap (in the feed) reacts ❤️, and dragging along the bar at the bottom scrubs.
type Props = {
  media: TimelapseMedia;
  cover?: string | null;
  playback?: { playing: boolean; onChange: (playing: boolean) => void };
  onDoubleTap?: (at: TapPoint) => void;
  held?: boolean;
};
const DOUBLE_TAP_MS = 260;
export type TapPoint = { pageX: number; pageY: number };

// Videos made by a browser that couldn't make an MP4 (older Firefox) are WebM, which iPhones can't play
const playableHere = (url: string) => !/\.webm(\?|$)/i.test(url);

export function TimelapsePlayer({ media, cover, playback, onDoubleTap, held = false }: Props) {
  const styles = useStyles();
  const [localPlaying, setPlaying] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);
  const playing = playback?.playing ?? localPlaying;
  const onChange = playback?.onChange ?? setPlaying;
  const running = playing && !held && !scrubbing;

  // the white bar along the bottom: 0 to 1, set straight on the view (no redraw ten times a second)
  const [progress] = useState(() => new Animated.Value(0));
  const seekRef = useRef<((fraction: number) => void) | null>(null);

  // the double tap: same timing as the website (TimelapsePlayer.tsx)
  const pendingTap = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastDown = useRef<{ at: number; x: number; y: number }>(undefined);
  const skipPress = useRef(false);
  useEffect(() => () => clearTimeout(pendingTap.current), []);
  function down(e: { nativeEvent: { pageX: number; pageY: number } }) {
    if (!onDoubleTap) return;
    const { pageX, pageY } = e.nativeEvent;
    const last = lastDown.current;
    if (last && Date.now() - last.at < DOUBLE_TAP_MS && Math.hypot(pageX - last.x, pageY - last.y) < 40) {
      clearTimeout(pendingTap.current);
      pendingTap.current = undefined;
      lastDown.current = undefined;
      skipPress.current = true;
      onDoubleTap({ pageX, pageY });
      return;
    }
    lastDown.current = { at: Date.now(), x: pageX, y: pageY };
    skipPress.current = false;
  }
  function press() {
    if (!onDoubleTap) return tap();
    if (skipPress.current) {
      skipPress.current = false;
      return;
    }
    clearTimeout(pendingTap.current);
    pendingTap.current = setTimeout(() => {
      pendingTap.current = undefined;
      tap();
    }, DOUBLE_TAP_MS);
  }
  function tap() {
    if (failed) {
      setScrubbing(false);
      setFailed(false);
      setAttempt((n) => n + 1);
      onChange(true);
    } else onChange(!playing);
  }

  // scrubbing: drag along the bottom strip
  const [stripWidth, setStripWidth] = useState(1);
  const scrub = (x: number) => {
    const fraction = Math.min(1, Math.max(0, x / stripWidth));
    seekRef.current?.(fraction);
    progress.setValue(fraction);
  };

  const unplayable = 'video' in media && !playableHere(media.video);

  return (
    <View style={styles.frame}>
      {cover && <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />}
      {unplayable ? null : 'video' in media ? (
        <VideoSurface key={attempt} url={media.video} running={running} progress={progress} seekRef={seekRef} onError={() => setFailed(true)} />
      ) : (
        <SequenceImages key={attempt} sequence={media} running={running} progress={progress} seekRef={seekRef} onError={() => setFailed(true)} />
      )}
      {unplayable ? (
        <View style={styles.center}>
          <AppText weight="bold" color="#FFFFFF" style={styles.note}>This timelapse only plays on dormant’s website</AppText>
        </View>
      ) : failed ? (
        <View style={styles.center}>
          <AppText weight="bold" color="#FFFFFF">Tap to retry timelapse</AppText>
        </View>
      ) : (
        <PauseGlass paused={!playing && !held} />
      )}
      <Pressable onPress={press} onPressIn={down} style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={failed ? 'Retry timelapse' : playing ? 'Pause timelapse' : 'Play timelapse'} />
      <View style={styles.track} pointerEvents="none">
        <Animated.View style={[styles.fill, { transform: [{ scaleX: progress }] }]} />
      </View>
      {!failed && !unplayable && (
        <View
          style={styles.strip}
          onLayout={(e) => setStripWidth(Math.max(1, e.nativeEvent.layout.width))}
          onStartShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(e) => {
            clearTimeout(pendingTap.current);
            lastDown.current = undefined;
            setScrubbing(true);
            scrub(e.nativeEvent.locationX);
          }}
          onResponderMove={(e) => scrub(e.nativeEvent.locationX)}
          onResponderRelease={() => setScrubbing(false)}
          onResponderTerminate={() => setScrubbing(false)}
          accessibilityLabel="Timelapse playback position"
        />
      )}
    </View>
  );
}

// A posted video, in iOS's own player. Muted and mixing with other sound, so it never stops your music.
function VideoSurface({ url, running, progress, seekRef, onError }: {
  url: string; running: boolean; progress: Animated.Value;
  seekRef: React.RefObject<((fraction: number) => void) | null>; onError: () => void;
}) {
  const styles = useStyles();
  const [drawn, setDrawn] = useState(false);
  const player = useVideoPlayer({ uri: url, useCaching: true }, (p: VideoPlayer) => {
    p.loop = true;
    p.muted = true;
    p.audioMixingMode = 'mixWithOthers';
    p.timeUpdateEventInterval = 0.1;
  });

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (player.duration > 0) progress.setValue(currentTime / player.duration);
  });
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') onError();
  });
  useEffect(() => {
    seekRef.current = (fraction) => {
      if (player.duration > 0) player.currentTime = fraction * player.duration;
    };
    return () => {
      seekRef.current = null;
    };
  }, [player, seekRef]);

  useEffect(() => {
    if (running) player.play();
    else player.pause();
  }, [running, player]);

  return (
    <>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} allowsPictureInPicture={false} onFirstFrameRender={() => setDrawn(true)} />
      {!drawn && (
        <View style={styles.center} pointerEvents="none">
          <ActivityIndicator color="#FFFFFF" accessibilityLabel="Loading timelapse" />
        </View>
      )}
    </>
  );
}

// An older timelapse that's only photos: shown one after another at its pace, the next few
// downloaded ahead so each is ready when its turn comes.
const AHEAD = 8;
function SequenceImages({ sequence, running, progress, seekRef, onError }: {
  sequence: FrameSequence; running: boolean; progress: Animated.Value;
  seekRef: React.RefObject<((fraction: number) => void) | null>; onError: () => void;
}) {
  const urls = sequence.frames.filter((f): f is string => typeof f === 'string');
  const n = urls.length;
  const [index, setIndex] = useState(0);
  const ready = useRef(new Set<number>());

  useEffect(() => {
    if (!n) onError();
  }, [n, onError]);

  useEffect(() => {
    seekRef.current = (fraction) => setIndex(Math.round(fraction * (n - 1)));
    return () => {
      seekRef.current = null;
    };
  }, [n, seekRef]);

  // download the next few
  useEffect(() => {
    for (let i = 0; i < AHEAD && i < n; i++) {
      const at = (index + i) % n;
      if (ready.current.has(at)) continue;
      Image.prefetch(urls[at]).then(() => ready.current.add(at), () => {});
    }
  }, [index, n]); // eslint-disable-line react-hooks/exhaustive-deps -- urls changes with sequence, which remounts this

  // the next photo once it's downloaded (a slow download holds the last one)
  useEffect(() => {
    progress.setValue(n <= 1 ? 1 : index / (n - 1));
    if (!running || n <= 1) return;
    const timer = setInterval(() => {
      setIndex((i) => (ready.current.has((i + 1) % n) ? (i + 1) % n : i));
    }, 1000 / sequence.fps);
    return () => clearInterval(timer);
  }, [running, n, index, sequence.fps, progress]);

  if (!n) return null;
  return <Image source={{ uri: urls[index] }} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} accessibilityIgnoresInvertColors />;
}

// Paused: the picture dims a touch and a round glass ▶ springs in. Playing again: it turns into ⏸
// and grows and fades away. Same as the website's (TimelapsePlayer.tsx); touches go through it.
const liquid = isLiquidGlassAvailable();
function PauseGlass({ paused }: { paused: boolean }) {
  const styles = useStyles();
  const [shown, setShown] = useState(paused); // still drawn while it fades away
  const [was, setWas] = useState(paused);
  if (was !== paused) {
    setWas(paused);
    if (paused) setShown(true);
  }
  const [scale] = useState(() => new Animated.Value(paused ? 1 : 0.55));
  const [opacity] = useState(() => new Animated.Value(paused ? 1 : 0));
  const [dim] = useState(() => new Animated.Value(paused ? 1 : 0));

  useEffect(() => {
    Animated.timing(dim, { toValue: paused ? 1 : 0, duration: 280, useNativeDriver: true }).start();
    if (paused) {
      scale.setValue(0.55);
      opacity.setValue(0);
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, speed: 14, bounciness: 9, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 190, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(scale, { toValue: 1.25, duration: 300, easing: Easing.bezier(0.3, 0, 0.4, 1), useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0, duration: 260, easing: Easing.out(Easing.ease), useNativeDriver: true }),
      ]).start(({ finished }) => finished && setShown(false));
    }
  }, [paused, scale, opacity, dim]);

  const Round = liquid ? GlassView : View;
  return (
    <View style={styles.center} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.14)', opacity: dim }]} />
      {shown && (
        <Animated.View style={{ opacity, transform: [{ scale }] }}>
          <Round style={styles.glass} {...(liquid ? { glassEffectStyle: 'clear' as const, colorScheme: 'dark' as const } : {})}>
            {/* ▶ sits a little right of center so it looks centered */}
            <Ionicons name={paused ? 'play' : 'pause'} size={34} color="#FFFFFF" style={{ marginLeft: paused ? 4 : 0 }} />
          </Round>
        </Animated.View>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  frame: { width: '100%', aspectRatio: 3 / 4, ...squircle(16), overflow: 'hidden', backgroundColor: colors.pine },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  note: { textAlign: 'center', paddingHorizontal: 24 },
  track: { position: 'absolute', left: 12, right: 12, bottom: 12, height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.3)' },
  fill: { height: '100%', backgroundColor: 'white', transformOrigin: 'left' },
  strip: { position: 'absolute', left: 12, right: 12, bottom: 0, height: 28 },
  glass: {
    width: 76, height: 76, borderRadius: 38, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
    backgroundColor: liquid ? undefined : 'rgba(24,28,26,0.32)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.3), inset 0 0 0 0.5px rgba(255,255,255,0.22)',
  },
}));
