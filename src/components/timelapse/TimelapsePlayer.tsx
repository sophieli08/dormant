import { AppText } from '@/components/AppText';
import { makeStyles, squircle } from '@/constants/theme';
import { decodedFrames, type FrameSequence, type TimelapseMedia } from '@/lib/timelapseMedia';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

type Props = {
  media: TimelapseMedia;
  cover?: string | null;
  playback?: { playing: boolean; onChange: (playing: boolean) => void };
};
const surface = { width: '100%', height: '100%', objectFit: 'cover', display: 'block' } as const;

export function TimelapsePlayer({ media, cover, playback }: Props) {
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

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let active = true;
    if (playing) v.play().catch((error) => {
      if (active && error.name !== 'AbortError') onChange(false);
    });
    else v.pause();
    return () => { active = false; };
  }, [playing, media, attempt, onChange]);

  function tap() {
    if (failed) {
      setFailed(false);
      setAttempt((n) => n + 1);
      onChange(true);
    } else onChange(!playing);
  }

  return (
    <Pressable onPress={tap} style={styles.frame} accessibilityRole="button" accessibilityLabel={failed ? 'Retry timelapse' : playing ? 'Pause timelapse' : 'Play timelapse'}>
      {'video' in media ? (
        <video key={attempt} ref={video} src={media.video} poster={cover ?? undefined} style={surface} loop muted playsInline preload={playing ? 'auto' : 'metadata'}
          onError={onError} onTimeUpdate={({ currentTarget: v }) => progress(Number.isFinite(v.duration) && v.duration > 0 ? v.currentTime / v.duration : 0)} />
      ) : (
        <>
          {cover && <img alt="" src={cover} style={{ ...surface, position: 'absolute' }} />}
          <SequenceCanvas key={attempt} sequence={media} playing={playing} progress={progress} onError={onError} />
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
          ctx!.drawImage(image, 0, 0, 480, 640);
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
  return <canvas ref={canvas} width={480} height={640} style={{ ...surface, position: 'relative' }} />;
}

const useStyles = makeStyles((colors) => ({
  frame: { width: '100%', aspectRatio: 3 / 4, ...squircle(16), overflow: 'hidden', backgroundColor: colors.pine },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  play: { textShadowColor: 'rgba(0,0,0,0.85)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } },
  track: { position: 'absolute', left: 12, right: 12, bottom: 12, height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.3)' },
}));
