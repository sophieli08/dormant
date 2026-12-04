import { AppText } from '@/components/AppText';
import { TimelapsePlayer } from '@/components/timelapse/TimelapsePlayer';
import { makeStyles, squircle } from '@/constants/theme';
import { getSharedTimelapse } from '@/lib/api';
import { takeDoubleTapHint } from '@/lib/doubleTapHint';
import type { TimelapseMedia } from '@/lib/timelapseMedia';
import { readFrames } from '@/lib/webFrames';
import type { FeedPost } from '@/types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';

type Cache = { id: string; count: number; media: TimelapseMedia; expiresAt: number };
const VISIBLE_FRACTION = 0.25;
// The video loads about a screen before it scrolls into view and stays loaded (paused) until it's
// about a screen away again, so it's ready when you reach it and when you scroll back to it.
// (Not further: a 30-second clip is several megabytes, and phones only play so many videos at once.)
const NEAR = '100% 0px';

// The box that scrolls (Home's list is its own scroll box, not the page): "near" is measured in it
function scrollBox(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if (overflowY === 'auto' || overflowY === 'scroll') return p;
  }
  return null;
}

export function FeedTimelapse({ post, active, onDoubleTap }: { post: FeedPost; active: boolean; onDoubleTap?: () => void }) {
  const media = useRef<HTMLDivElement>(null);
  const cache = useRef<Cache | null>(null);
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  // Always playing as you scroll: a tap pauses it, and it plays again once you scroll back to it
  const [playing, setPlaying] = useState(true);
  // "Double-tap to ❤️" (see doubleTapHint): once the video has played a moment, on one video a visit
  const [hint, setHint] = useState<'waiting' | 'showing' | 'done'>('waiting');
  const canHint = !!onDoubleTap && active && inView && playing && hint !== 'done';
  useEffect(() => {
    if (!canHint) return;
    let hide: ReturnType<typeof setTimeout> | undefined;
    const show = setTimeout(() => {
      if (!takeDoubleTapHint()) return setHint('done');
      setHint('showing');
      hide = setTimeout(() => setHint('done'), 4500);
    }, 1500);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
      setHint((h) => (h === 'showing' ? 'done' : h)); // scrolled away or paused: it's been seen
    };
  }, [canHint]);
  const doubleTap = onDoubleTap && (() => {
    setHint('done');
    onDoubleTap();
  });

  const loadSharedMedia = useCallback(async (id: string, count: number) => {
    const saved = cache.current;
    if (saved?.id === id && saved.count === count && saved.expiresAt > Date.now()) return saved.media;
    // the feed already signed this post's video: no need to ask again
    if (post.video && post.linksUntil > Date.now()) return { video: post.video };
    const media = await getSharedTimelapse(id);
    cache.current = { id, count, media, expiresAt: Date.now() + 50 * 60_000 };
    return media;
  }, [post.video, post.linksUntil]);

  useEffect(() => {
    if (!media.current || typeof IntersectionObserver === 'undefined') return;
    // Watch the actual media so the clip starts once a useful portion is on screen.
    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = entry.intersectionRatio >= VISIBLE_FRACTION;
        setInView(visible);
        if (visible) setPlaying(true);
      },
      { threshold: VISIBLE_FRACTION },
    );
    observer.observe(media.current);
    const nearby = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { root: scrollBox(media.current), rootMargin: NEAR });
    nearby.observe(media.current);
    return () => {
      observer.disconnect();
      nearby.disconnect();
    };
  }, []);

  return (
    <div ref={media} style={{ width: '100%', position: 'relative' }}>
      {near || (active && inView) ? (
        <VisibleTimelapse
          key={post.session.sharedFrames ?? 'local'}
          post={post}
          loadSharedMedia={loadSharedMedia}
          playing={playing}
          held={!(active && inView)}
          onPlayingChange={setPlaying}
          onDoubleTap={doubleTap}
        />
      ) : (
        <Cover cover={post.cover} />
      )}
      {hint !== 'waiting' && <DoubleTapHint visible={hint === 'showing'} />}
    </div>
  );
}

// held: loaded but not playing (just off screen, or the feed is covered): no play button over it
function VisibleTimelapse({ post, loadSharedMedia, playing, held, onPlayingChange, onDoubleTap }: {
  post: FeedPost;
  held: boolean;
  onDoubleTap?: () => void;
  loadSharedMedia: (id: string, count: number) => Promise<TimelapseMedia>;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
}) {
  const styles = useStyles();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ media: TimelapseMedia } | { error: true }>();
  const { id, sharedFrames } = post.session;
  const own = post.author.isYou;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (sharedFrames) {
        try {
          return await loadSharedMedia(id, sharedFrames);
        } catch (error) {
          if (!own) throw error;
        }
      }
      if (own && !cancelled) {
        const sequence = await readFrames(id);
        if (sequence.frames.length) return sequence;
      }
      throw new Error('No timelapse available.');
    }

    load().then(
      (media) => { if (!cancelled) setResult({ media }); },
      () => { if (!cancelled) setResult({ error: true }); },
    );
    return () => { cancelled = true; };
  }, [attempt, loadSharedMedia, id, own, sharedFrames]);

  if (result && 'media' in result) {
    return <TimelapsePlayer media={result.media} cover={post.cover} playback={{ playing, onChange: onPlayingChange }} held={held} onDoubleTap={onDoubleTap} />;
  }

  return (
    <Cover cover={post.cover}>
      {result ? (
        <Pressable
          onPress={() => {
            setResult(undefined);
            setAttempt((n) => n + 1);
          }}
          accessibilityRole="button"
          style={styles.retry}
        >
          <AppText weight="bold">Retry timelapse</AppText>
        </Pressable>
      ) : (
        <ActivityIndicator color="#FFFFFF" size="large" accessibilityLabel="Loading timelapse" />
      )}
    </Cover>
  );
}

// A small dark glass pill over the bottom of the video, its ❤️ bumping twice like a double tap.
// It ignores touches, so double tapping right on it works.
function DoubleTapHint({ visible }: { visible: boolean }) {
  return (
    <div aria-hidden style={{ position: 'absolute', left: 0, right: 0, bottom: 28, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <style>{HINT_CSS}</style>
      <div
        className="dormant-hint"
        style={{
          display: 'flex', alignItems: 'center', gap: 7, padding: '8px 14px 8px 11px', borderRadius: 999,
          backgroundColor: 'rgba(20,24,22,0.42)', backdropFilter: 'blur(16px) saturate(180%)', WebkitBackdropFilter: 'blur(16px) saturate(180%)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22), inset 0 0 0 0.5px rgba(255,255,255,0.18), 0 6px 18px rgba(0,0,0,0.18)',
          color: '#FFFFFF', font: '600 14px/18px -apple-system, BlinkMacSystemFont, system-ui, sans-serif', whiteSpace: 'nowrap',
          opacity: visible ? 1 : 0, transform: visible ? 'none' : 'translateY(6px) scale(0.96)',
          transition: 'opacity 320ms ease, transform 320ms ease',
        }}
      >
        <span className="dormant-hint-heart" style={{ display: 'inline-block', fontSize: 16 }}>❤️</span>
        Double-tap to like
      </div>
    </div>
  );
}

const HINT_CSS = `
@keyframes dormant-hint-in { from { opacity: 0; transform: translateY(10px) scale(0.9); } }
@keyframes dormant-hint-tap { 0%, 36%, 100% { transform: scale(1); } 9%, 27% { transform: scale(1.32); } 18% { transform: scale(0.95); } }
.dormant-hint { animation: dormant-hint-in 480ms cubic-bezier(0.2, 1.3, 0.4, 1) backwards; }
.dormant-hint-heart { animation: dormant-hint-tap 1.6s ease-in-out 500ms infinite; }
@media (prefers-reduced-motion: reduce) { .dormant-hint, .dormant-hint-heart { animation: none; } }
`;

function Cover({ cover, children }: { cover: string | null; children?: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.cover}>
      {cover && <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
      {children}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  cover: { width: '100%', aspectRatio: 3 / 4, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.pine, ...squircle(16) },
  retry: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.surface, ...squircle(10) },
}));
