import { AppText } from '@/components/AppText';
import { makeStyles, squircle } from '@/constants/theme';
import { decodedFrames, FRAME_HEIGHT, FRAME_WIDTH, type FrameSequence, type TimelapseMedia } from '@/lib/timelapseMedia';
import Ionicons from '@/components/Ionicons';
import { useCachedVideo } from '@/lib/videoCache';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

type Props = {
  media: TimelapseMedia;
  cover?: string | null;
  playback?: { playing: boolean; onChange: (playing: boolean) => void };
  onDoubleTap?: (at: TapPoint) => void; // the feed: double tap reacts ❤️, with a heart where you tapped (a single tap then waits a moment to be sure)
  held?: boolean; // the feed: loaded ahead but off screen, so paused without the play button
};
const DOUBLE_TAP_MS = 260;
export type TapPoint = { pageX: number; pageY: number };
type FrameSeek = { sequence: FrameSequence; index: number };
const surface = { width: '100%', height: '100%', objectFit: 'cover', display: 'block' } as const;

export function TimelapsePlayer({ media, cover, playback, onDoubleTap, held = false }: Props) {
  const styles = useStyles();
  const fill = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const [frameSeek, setFrameSeek] = useState<FrameSeek>();
  const [localPlaying, setPlaying] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const playing = playback?.playing ?? localPlaying;
  const onChange = playback?.onChange ?? setPlaying;
  const onError = useCallback(() => setFailed(true), []);
  // a posted video: kept on the phone after the first time (videoCache.ts), so it isn't downloaded again
  const src = useCachedVideo('video' in media ? media.video : undefined, attempt);
  const progress = useCallback((value: number) => {
    if (fill.current) fill.current.style.transform = `scaleX(${value})`;
    if (slider.current) slider.current.value = String(value * 100);
  }, []);

  function seek(fraction: number) {
    if ('video' in media) {
      const v = video.current;
      if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
      v.currentTime = fraction * v.duration;
    } else {
      setFrameSeek({ sequence: media, index: Math.round(fraction * (media.frames.length - 1)) });
    }
    progress(fraction);
  }

  // Plays on its own, muted, on a loop. A phone can refuse to start a video by itself (iPhones in
  // Low Power Mode, or before you've touched the page): that isn't you pausing it, so it tries again
  // when it can play, on your next tap or key anywhere, and when you come back to the tab.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (!playing || held || scrubbing) {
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
  }, [playing, held, scrubbing, media, attempt, src]);

  // With a double tap: the second touch counts the moment your finger comes down (not when it
  // lifts), so the heart shows right away. A single tap waits a moment to make sure it's single.
  const pendingTap = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastDown = useRef<{ at: number; x: number; y: number }>(undefined);
  const skipPress = useRef(false); // the double tap already happened on touch down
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
    skipPress.current = false; // a double tap that turned into a scroll never got its press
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
    const v = video.current;
    if (!failed && playing && v?.paused) {
      v.play().catch(() => {}); // it was meant to be playing but the phone held it: this tap starts it
      return;
    }
    if (failed) {
      setScrubbing(false);
      setFailed(false);
      setAttempt((n) => n + 1);
      onChange(true);
    } else onChange(!playing);
  }

  return (
    <View style={styles.frame}>
      {'video' in media ? (
        src ? (
          <video key={attempt} ref={video} src={src} poster={cover ?? undefined} style={surface} loop muted playsInline preload="auto"
            onError={onError} onTimeUpdate={({ currentTarget: v }) => progress(Number.isFinite(v.duration) && v.duration > 0 ? v.currentTime / v.duration : 0)} />
        ) : (
          // while it downloads (at most a couple of seconds: then it streams)
          <View style={styles.center}>
            {cover && <img alt="" src={cover} style={{ ...surface, position: 'absolute', inset: 0 }} />}
            <ActivityIndicator color="#FFFFFF" accessibilityLabel="Loading timelapse" />
          </View>
        )
      ) : (
        <>
          {cover && <img alt="" src={cover} style={{ ...surface, position: 'absolute' }} />}
          <SequenceCanvas key={attempt} sequence={media} seek={frameSeek} playing={playing && !held && !scrubbing} progress={progress} onError={onError} />
        </>
      )}
      {failed ? (
        <View style={styles.center}>
          <AppText weight="bold" color="#FFFFFF">Tap to retry timelapse</AppText>
        </View>
      ) : (
        <PauseGlass paused={!playing && !held} />
      )}
      <Pressable onPress={press} onPressIn={down} style={[StyleSheet.absoluteFill, { touchAction: 'manipulation' } as ViewStyle]} accessibilityRole="button" accessibilityLabel={failed ? 'Retry timelapse' : playing ? 'Pause timelapse' : 'Play timelapse'} />
      <View style={styles.track} pointerEvents="none">
        <div ref={fill} style={{ height: '100%', background: 'white', transformOrigin: 'left', transform: 'scaleX(0)' }} />
      </View>
      {/* The native slider handles dragging and arrow keys over the existing four-pixel track. */}
      {!failed && (
        <input ref={slider} type="range" aria-label="Timelapse playback position" min={0} max={100} step={0.1} defaultValue={0}
          style={{ position: 'absolute', left: 12, bottom: 0, width: 'calc(100% - 24px)', height: 28, margin: 0, opacity: 0, touchAction: 'none', cursor: 'pointer' }}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            clearTimeout(pendingTap.current);
            lastDown.current = undefined;
            e.currentTarget.setPointerCapture(e.pointerId);
            setScrubbing(true);
          }}
          onLostPointerCapture={() => setScrubbing(false)}
          onInput={(e) => seek(e.currentTarget.valueAsNumber / 100)}
        />
      )}
    </View>
  );
}

// Paused: the picture dims a touch and a round glass ▶ springs in, like iOS. Playing again: the ▶
// turns into ⏸ and floats up and away. Touches go through it to the video.
function PauseGlass({ paused }: { paused: boolean }) {
  const [phase, setPhase] = useState<'hidden' | 'shown' | 'leaving'>(paused ? 'shown' : 'hidden');
  const [was, setWas] = useState(paused);
  if (was !== paused) {
    setWas(paused);
    setPhase(paused ? 'shown' : 'leaving');
  }
  useEffect(() => {
    if (phase !== 'leaving') return;
    const t = setTimeout(() => setPhase('hidden'), 320);
    return () => clearTimeout(t);
  }, [phase]);

  // in: a keyframe animation as it appears (springs up from small); out: a transition, then it goes
  const glass = phase === 'leaving'
    ? { opacity: 0, transform: 'scale(1.25)', transition: 'opacity 260ms ease-out, transform 300ms cubic-bezier(0.3, 0, 0.4, 1)' }
    : { opacity: 1, transform: 'scale(1)', animation: 'dormant-pause-in 480ms cubic-bezier(0.2, 1.45, 0.35, 1) backwards' };
  return (
    <div aria-hidden style={{
      position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none',
      backgroundColor: paused ? 'rgba(0,0,0,0.14)' : 'rgba(0,0,0,0)', transition: 'background-color 280ms ease',
    }}>
      <style>{PAUSE_CSS}</style>
      {phase !== 'hidden' && (
        <div style={{
          width: 76, height: 76, borderRadius: 38, display: 'flex', alignItems: 'center', justifyContent: 'center',
          backgroundColor: 'rgba(24,28,26,0.32)', backdropFilter: 'blur(18px) saturate(180%)', WebkitBackdropFilter: 'blur(18px) saturate(180%)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.3), inset 0 0 0 0.5px rgba(255,255,255,0.22), 0 10px 28px rgba(0,0,0,0.2)',
          ...glass,
        }}>
          {/* ▶ sits a little right of center so it looks centered */}
          <Ionicons name={paused ? 'play' : 'pause'} size={34} color="#FFFFFF" style={{ marginLeft: paused ? 4 : 0 }} />
        </div>
      )}
    </div>
  );
}

const PAUSE_CSS = `
@keyframes dormant-pause-in { from { opacity: 0; transform: scale(0.55); } 40% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { @keyframes dormant-pause-in { from { opacity: 0; } } }
`;

function SequenceCanvas({ sequence, seek, playing, progress, onError }: {
  sequence: FrameSequence; seek?: FrameSeek; playing: boolean; progress: (value: number) => void; onError: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef(0);
  useEffect(() => { shown.current = seek?.sequence === sequence ? seek.index : 0; }, [sequence, seek]);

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
      await eachOf(decodedFrames(sequence, index, true, playing ? 8 : 1), async (image) => {
        if (!active) return false;
        if (!image) {
          missed += 1;
          if (missed >= n) { onError(); return false; }
        } else {
          missed = 0;
          // Align paints to the display clock. A slow download holds the last clear picture.
          while (performance.now() + 1 < deadline && active) {
            await new Promise<void>((resolve) => { wake = resolve; raf = requestAnimationFrame(() => resolve()); });
          }
          if (!active) return false;
          ctx!.drawImage(image, 0, 0, FRAME_WIDTH, FRAME_HEIGHT);
          shown.current = index;
          progress(n === 1 ? 1 : index / (n - 1));
          if (!playing || n === 1) return false;
          const now = performance.now();
          deadline = deadline && now - deadline < period ? deadline + period : now + period;
        }
        index = (index + 1) % n;
      });
    }
    void run().catch(() => { if (active) onError(); });
    return () => { active = false; cancelAnimationFrame(raf); wake?.(); };
  }, [sequence, seek, playing, progress, onError]);
  return <canvas ref={canvas} width={FRAME_WIDTH} height={FRAME_HEIGHT} style={{ ...surface, position: 'relative' }} />;
}

// for await, as a call (the React Compiler can't compile a component with a for-await loop):
// stops, and closes the source, when `each` returns false
async function eachOf<T>(source: AsyncIterable<T>, each: (item: T) => Promise<boolean | void>) {
  for await (const item of source) {
    if ((await each(item)) === false) break;
  }
}

const useStyles = makeStyles((colors) => ({
  frame: { width: '100%', aspectRatio: 3 / 4, ...squircle(16), overflow: 'hidden', backgroundColor: colors.pine },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  track: { position: 'absolute', left: 12, right: 12, bottom: 12, height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.3)' },
}));
