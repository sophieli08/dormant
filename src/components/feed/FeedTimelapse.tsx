import { AppText } from '@/components/AppText';
import { TimelapsePlayer } from '@/components/timelapse/TimelapsePlayer';
import { makeStyles, squircle } from '@/constants/theme';
import { getSharedTimelapse } from '@/lib/api';
import type { TimelapseMedia } from '@/lib/timelapseMedia';
import { readFrames } from '@/lib/webFrames';
import type { FeedPost } from '@/types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';

type Cache = { id: string; count: number; media: TimelapseMedia; expiresAt: number };
const VISIBLE_FRACTION = 0.25;

export function FeedTimelapse({ post, active, onDoubleTap }: { post: FeedPost; active: boolean; onDoubleTap?: () => void }) {
  const media = useRef<HTMLDivElement>(null);
  const cache = useRef<Cache | null>(null);
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');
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
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={media} style={{ width: '100%' }}>
      {active && inView ? (
        <VisibleTimelapse
          key={post.session.sharedFrames ?? 'local'}
          post={post}
          loadSharedMedia={loadSharedMedia}
          playing={playing}
          onPlayingChange={setPlaying}
          onDoubleTap={onDoubleTap}
        />
      ) : (
        <Cover cover={post.cover} />
      )}
    </div>
  );
}

function VisibleTimelapse({ post, loadSharedMedia, playing, onPlayingChange, onDoubleTap }: {
  post: FeedPost;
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
    return <TimelapsePlayer media={result.media} cover={post.cover} playback={{ playing, onChange: onPlayingChange }} onDoubleTap={onDoubleTap} />;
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
  retry: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.surface, ...squircle(10) },
}));
