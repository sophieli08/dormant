import { AppText } from '@/components/AppText';
import { TimelapsePlayer } from '@/components/timelapse/TimelapsePlayer';
import { makeStyles, squircle } from '@/constants/theme';
import { getSharedTimelapse } from '@/lib/api';
import { readFrameBlobs } from '@/lib/webFrames';
import type { FeedPost } from '@/types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';

type Cache = { count: number; urls: string[]; expiresAt: number };
const VISIBLE_FRACTION = 0.25;

export function FeedTimelapse({ post, active }: { post: FeedPost; active: boolean }) {
  const media = useRef<HTMLDivElement>(null);
  const cache = useRef<Cache | null>(null);
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');
  const [playing, setPlaying] = useState(() => typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const loadSharedFrames = useCallback(async (id: string, count: number) => {
    const saved = cache.current;
    if (saved?.count === count && saved.expiresAt > Date.now()) return saved.urls;
    const urls = await getSharedTimelapse(id);
    cache.current = { count, urls, expiresAt: Date.now() + 50 * 60_000 };
    return urls;
  }, []);

  useEffect(() => {
    if (!media.current || typeof IntersectionObserver === 'undefined') return;
    // Watch the actual media so the clip starts once a useful portion is on screen.
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.intersectionRatio >= VISIBLE_FRACTION),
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
          loadSharedFrames={loadSharedFrames}
          playing={playing}
          onPlayingChange={setPlaying}
        />
      ) : (
        <Cover cover={post.cover} />
      )}
    </div>
  );
}

function VisibleTimelapse({ post, loadSharedFrames, playing, onPlayingChange }: {
  post: FeedPost;
  loadSharedFrames: (id: string, count: number) => Promise<string[]>;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
}) {
  const styles = useStyles();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ urls: string[] } | { error: true }>();
  const { id, sharedFrames } = post.session;
  const own = post.author.isYou;

  useEffect(() => {
    let cancelled = false;
    let localUrls: string[] = [];

    async function load() {
      if (sharedFrames) {
        try {
          return await loadSharedFrames(id, sharedFrames);
        } catch (error) {
          if (!own) throw error;
        }
      }
      const frames = own && !cancelled ? await readFrameBlobs(id) : [];
      if (!cancelled) localUrls = frames.map((frame) => URL.createObjectURL(frame));
      return localUrls;
    }

    load().then(
      (urls) => { if (!cancelled) setResult(urls.length ? { urls } : { error: true }); },
      () => { if (!cancelled) setResult({ error: true }); },
    );
    return () => {
      cancelled = true;
      localUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [attempt, loadSharedFrames, id, own, sharedFrames]);

  if (result && 'urls' in result) {
    return <TimelapsePlayer frames={result.urls} cover={post.cover} playback={{ playing, onChange: onPlayingChange }} />;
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
