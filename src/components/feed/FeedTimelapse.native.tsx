import { AppText } from '@/components/AppText';
import { TimelapsePlayer, type TapPoint } from '@/components/timelapse/TimelapsePlayer';
import { makeStyles, squircle } from '@/constants/theme';
import { getSharedTimelapse } from '@/lib/api';
import type { TimelapseMedia } from '@/lib/timelapseMedia';
import type { FeedPost } from '@/types';
import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Dimensions, Image, Pressable, StyleSheet, View } from 'react-native';

// The iOS app's version of FeedTimelapse.tsx: same props, same behavior. The website watches where
// the post is with IntersectionObserver; native views have none, so here the post measures where it
// is on the screen a few times a second instead.
//   on screen (a quarter of it showing): plays
//   most of a screen below: loads, so it's ready when you reach it (one ahead, not a screen's worth:
//   each download counts against the Supabase plan's bandwidth)
//   scrolled past: let go
type Cache = { id: string; count: number; media: TimelapseMedia; expiresAt: number };
const VISIBLE_FRACTION = 0.25;
const NEAR_BELOW = 0.75; // of the screen's height
const CHECK_EVERY = 250;

export function FeedTimelapse({ post, active, onDoubleTap, onShowingChange }: { post: FeedPost; active: boolean; onDoubleTap?: (at: TapPoint) => void; onShowingChange?: (showing: boolean) => void }) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const cache = useRef<Cache | null>(null);
  const [inView, setInView] = useState(false);
  const [near, setNear] = useState(false);
  // Always playing as you scroll: a tap pauses it, and it plays again once you scroll back to it
  const [playing, setPlaying] = useState(true);

  const loadSharedMedia = useCallback(async (id: string, count: number) => {
    const saved = cache.current;
    if (saved?.id === id && saved.count === count && saved.expiresAt > Date.now()) return saved.media;
    if (post.video && post.linksUntil > Date.now()) return { video: post.video };
    const media = await getSharedTimelapse(id);
    cache.current = { id, count, media, expiresAt: Date.now() + 50 * 60_000 };
    return media;
  }, [post.video, post.linksUntil]);

  // where it is on the screen. Only while the feed is showing: another tab's feed is still
  // mounted, and checking every card 4 times a second there is work nobody sees.
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    const check = () => {
      box.current?.measureInWindow((_x, y, _width, height) => {
        if (stopped || !height) return;
        const screen = Dimensions.get('window').height;
        const showing = Math.max(0, Math.min(y + height, screen) - Math.max(y, 0)) / height;
        const visible = showing >= VISIBLE_FRACTION;
        setInView((was) => {
          if (visible && !was) setPlaying(true); // back on screen: plays again
          return visible;
        });
        setNear(y < screen * (1 + NEAR_BELOW) && y + height > 0);
      });
    };
    check();
    const timer = setInterval(check, CHECK_EVERY);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [active]);

  const showing = active && inView && playing;
  const report = useRef(onShowingChange);
  useEffect(() => {
    report.current = onShowingChange;
  });
  useEffect(() => {
    report.current?.(showing);
  }, [showing]);

  return (
    <View ref={box} collapsable={false} style={{ width: '100%' }}>
      {post.session.sharedFrames && (near || (active && inView)) ? (
        <VisibleTimelapse
          key={post.session.sharedFrames}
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
    </View>
  );
}

// Your own timelapse that isn't posted yet lives in the browser that recorded it, so the app only
// has posted ones (shared frames) to play.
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

  useEffect(() => {
    let cancelled = false;
    if (!sharedFrames) return;
    loadSharedMedia(id, sharedFrames).then(
      (media) => { if (!cancelled) setResult({ media }); },
      () => { if (!cancelled) setResult({ error: true }); },
    );
    return () => { cancelled = true; };
  }, [attempt, loadSharedMedia, id, sharedFrames]);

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
      {cover && <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />}
      {children}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  cover: { width: '100%', aspectRatio: 3 / 4, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.pine, ...squircle(16) },
  retry: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.surface, borderRadius: 999 },
}));
