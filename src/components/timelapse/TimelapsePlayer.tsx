import { AppText } from '@/components/AppText';
import { makeStyles, squircle } from '@/constants/theme';
import { decodedFrames, FRAME_HEIGHT, FRAME_WIDTH, type FrameSequence, type TimelapseMedia } from '@/lib/timelapseMedia';
import Ionicons from '@/components/Ionicons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

type Props = {
  media: TimelapseMedia;
  cover?: string | null;
  playback?: { playing: boolean; onChange: (playing: boolean) => void };
  onDoubleTap?: () => void; // the feed: double tap reacts ❤️ (a single tap then waits a moment to be sure)
  held?: boolean; // the feed: loaded ahead but off screen, so paused without the play button
};
const DOUBLE_TAP_MS = 280;
const surface = { width: '100%', height: '100%', objectFit: 'cover', display: 'block' } as const;

export function TimelapsePlayer({ media, cover, playback, onDoubleTap, held = false }: Props) {
  const styles = useStyles();
  const fill = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [localPlaying, setPlaying] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const playing = playback?.playing ?? localPlaying;
  const onChange = playback?.onChange ?? setPlaying;
  const onError = useCallback(() => setFailed(true), []);
  const progress = useCallback((value: number) => {
    if (fill.current) fill.current.style.transform = `scaleX(${value})`;
  }, []);

  // Plays on its own, muted, on a loop. A phone can refuse to start a video by itself (iPhones in
  // Low Power Mode, or before you've touched the page): that isn't you pausing it, so it tries again
  // when it can play, on your next tap or key anywhere, and when you come back to the tab.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (!playing || held) {
      v.pause();
      return;
    }
    v.muted = true;
    v.defaultMuted = true;
    const start = () => {
      if (v.paused) v.play().catch(() => {});
    };
    start();
    const events = ['pointerdown', 'touchend', 'keydown'] as const;
    v.addEventListener('canplay', start);
    events.forEach((e) => window.addEventListener(e, start, true));
    document.addEventListener('visibilitychange', start);
    return () => {
      v.removeEventListener('canplay', start);
      events.forEach((e) => window.removeEventListener(e, start, true));
      document.removeEventListener('visibilitychange', start);
    };
  }, [playing, held, media, attempt]);

  // With a double tap: the first tap waits; a second one in time is the double tap, otherwise it's a tap
  const pendingTap = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(pendingTap.current), []);
  function press() {
    if (!onDoubleTap) return tap();
    if (pendingTap.current) {
      clearTimeout(pendingTap.current);
      pendingTap.current = undefined;
      onDoubleTap();
      return;
    }
    pendingTap.current = setTimeout(() => {
      pendingTap.current = undefined;
      tap();
    }, DOUBLE_TAP_MS);
  }

  function tap() {
    const v = video.current;
    if (!failed && playing && v?.paused) {
      v.play().catch(() => {}); // it was meant to be playing but the phone held it: this tap starts it
      return;
    }
    if (failed) {
      setFailed(false);
      setAttempt((n) => n + 1);
      onChange(true);
    } else onChange(!playing);
  }

  return (
    <Pressable onPress={press} style={styles.frame} accessibilityRole="button" accessibilityLabel={failed ? 'Retry timelapse' : playing ? 'Pause timelapse' : 'Play timelapse'}>
      {'video' in media ? (
        <video key={attempt} ref={video} src={media.video} poster={cover ?? undefined} style={surface} loop muted playsInline preload={playing ? 'auto' : 'metadata'}
          onError={onError} onTimeUpdate={({ currentTarget: v }) => progress(Number.isFinite(v.duration) && v.duration > 0 ? v.currentTime / v.duration : 0)} />
      ) : (
        <>
          {cover && <img alt="" src={cover} style={{ ...surface, position: 'absolute' }} />}
          <SequenceCanvas key={attempt} sequence={media} playing={playing && !held} progress={progress} onError={onError} />
        </>
      )}
      {(!playing || failed) && (
        <View style={styles.center}>
          {failed ? <AppText weight="bold" color="#FFFFFF">Tap to retry timelapse</AppText> : <Ionicons name="play" size={56} color="#FFFFFF" style={styles.play} />}
        </View>
      )}
      <View style={styles.track} pointerEvents="none">
        <div ref={fill} style={{ height: '100%', background: 'white', transformOrigin: 'left', transform: 'scaleX(0)' }} />
      </View>
    </Pressable>
  );
}

function SequenceCanvas({ sequence, playing, progress, onError }: {
  sequence: FrameSequence; playing: boolean; progress: (value: number) => void; onError: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef(0);
  useEffect(() => { shown.current = 0; }, [sequence]);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    const n = sequence.frames.length;
    if (!ctx || !n) return;
    const period = 1000 / sequence.fps;
    let active = true;
    let raf = 0;
    let wake: (() => void) | undefined;
    async function run() {
      let index = shown.current;
      let deadline = 0;
      let missed = 0;
      for await (const image of decodedFrames(sequence, index, true, playing ? 8 : 1)) {
        if (!active) break;
        if (!image) {
          if (++missed >= n) { onError(); break; }
        } else {
          missed = 0;
          // Align paints to the display clock. A slow download holds the last clear picture.
          while (performance.now() + 1 < deadline && active) {
            await new Promise<void>((resolve) => { wake = resolve; raf = requestAnimationFrame(() => resolve()); });
          }
          if (!active) break;
          ctx!.drawImage(image, 0, 0, FRAME_WIDTH, FRAME_HEIGHT);
          shown.current = index;
          progress(n === 1 ? 1 : index / (n - 1));
          if (!playing || n === 1) break;
          const now = performance.now();
          deadline = deadline && now - deadline < period ? deadline + period : now + period;
        }
        index = (index + 1) % n;
      }
    }
    void run().catch(() => { if (active) onError(); });
    return () => { active = false; cancelAnimationFrame(raf); wake?.(); };
  }, [sequence, playing, progress, onError]);
  return <canvas ref={canvas} width={FRAME_WIDTH} height={FRAME_HEIGHT} style={{ ...surface, position: 'relative' }} />;
}

const useStyles = makeStyles((colors) => ({
  frame: { width: '100%', aspectRatio: 3 / 4, ...squircle(16), overflow: 'hidden', backgroundColor: colors.pine },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  play: { textShadowColor: 'rgba(0,0,0,0.85)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } },
  track: { position: 'absolute', left: 12, right: 12, bottom: 12, height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.3)' },
}));
