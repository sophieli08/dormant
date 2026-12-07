import { AppText } from '@/components/AppText';
import { TimelapsePlayer, type TapPoint } from '@/components/timelapse/TimelapsePlayer';
import { makeStyles, squircle } from '@/constants/theme';
import { getSharedTimelapse } from '@/lib/api';
import { forPlayback, type TimelapseMedia } from '@/lib/timelapseMedia';
import { readFrames } from '@/lib/webFrames';
import type { FeedPost } from '@/types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';

type Cache = { id: string; count: number; media: TimelapseMedia; expiresAt: number };
const VISIBLE_FRACTION = 0.25;
// The next video loads when it's most of a screen below, so it's ready when you reach it: one ahead,
// not a screen's worth (each download counts against the Supabase plan's bandwidth). Ones you've
// scrolled past are let go; scrolling back plays them from the phone (videoCache.ts).
const NEAR = '0px 0px 75% 0px';

// The box that scrolls (Home's list is its own scroll box, not the page): "near" is measured in it
function scrollBox(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if (overflowY === 'auto' || overflowY === 'scroll') return p;
  }
  return null;
}

// onShowingChange: whether it's playing on screen right now (the post's song plays along: PostCard)
export function FeedTimelapse({ post, active, onDoubleTap, onShowingChange }: { post: FeedPost; active: boolean; onDoubleTap?: (at: TapPoint) => void; onShowingChange?: (showing: boolean) => void }) {
  const media = useRef<HTMLDivElement>(null);
  const cache = useRef<Cache | null>(null);
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  // Always playing as you scroll: a tap pauses it, and it plays again once you scroll back to it
  const [playing, setPlaying] = useState(true);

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

  const showing = active && inView && playing;
  const report = useRef(onShowingChange);
  useEffect(() => {
    report.current = onShowingChange;
  });
  useEffect(() => {
    report.current?.(showing);
  }, [showing]);

  return (
    <div ref={media} style={{ width: '100%' }}>
      {near || (active && inView) ? (
        <VisibleTimelapse
          key={post.session.sharedFrames ?? 'local'}
          post={post}
          loadSharedMedia={loadSharedMedia}
          playing={playing}
          held={!(active && inView)}
          onPlayingChange={setPlaying}
          onDoubleTap={onDoubleTap}
        />
      ) : (
        <Cover cover={post.cover} />
      )}
    </div>
  );
}

// held: loaded but not playing (just off screen, or the feed is covered): no play button over it
function VisibleTimelapse({ post, loadSharedMedia, playing, held, onPlayingChange, onDoubleTap }: {
  post: FeedPost;
  held: boolean;
  onDoubleTap?: (at: TapPoint) => void;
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
        if (sequence.frames.length) return forPlayback(sequence);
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
  retry: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.surface, borderRadius: 999 },
}));
