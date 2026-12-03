import { AppText } from '@/components/AppText';
import { Appear } from '@/components/Appear';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Heading } from '@/components/Heading';
import { Squishy } from '@/components/Squishy';
import { makeStyles, size, squircle, useColors } from '@/constants/theme';
import { getFeed, type FeedCursor } from '@/lib/api';
import { countFrames } from '@/lib/webFrames';
import type { FeedPost } from '@/types';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { PostCard } from './PostCard';

type FeedItem = FeedPost & { localTimelapse?: boolean };

export function useFeedRefresh() {
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState(-1);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { version, loading: version !== loaded, onLoaded: setLoaded, reload };
}

async function loadFeed(own: boolean, next?: FeedCursor) {
  const page = await getFeed(own, next);
  if (!own) return page;
  const posts = await Promise.all(page.posts.map(async (post): Promise<FeedItem> => {
    if (post.session.sharedFrames) return post;
    const localTimelapse = (await countFrames(post.session.id).catch(() => 0)) > 0;
    return { ...post, localTimelapse };
  }));
  return { ...page, posts };
}

function subscribeVisibility(listener: () => void) {
  document.addEventListener('visibilitychange', listener);
  return () => document.removeEventListener('visibilitychange', listener);
}

export function FeedSection({ own = false, version, loading, onLoaded, reload }: ReturnType<typeof useFeedRefresh> & { own?: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  const focused = useIsFocused();
  const visible = useSyncExternalStore(subscribeVisibility, () => document.visibilityState === 'visible', () => false);
  const [posts, setPosts] = useState<FeedItem[]>();
  const [next, setNext] = useState<FeedCursor | null>(null);
  const [loadingMoreVersion, setLoadingMoreVersion] = useState<number>();
  const [error, setError] = useState<Error>();
  const loadMore = useRef<AbortController | null>(null);
  const loadingMore = loadingMoreVersion === version;

  // first page (again on every refresh)
  useEffect(() => {
    let cancelled = false;
    loadFeed(own)
      .then((page) => {
        if (cancelled) return;
        setPosts(page.posts);
        setNext(page.next);
        setError(undefined);
      })
      .catch((e) => !cancelled && setError(e as Error))
      .finally(() => {
        if (!cancelled) onLoaded(version);
      });
    return () => {
      cancelled = true;
      loadMore.current?.abort();
      loadMore.current = null;
    };
  }, [own, version, onLoaded]);

  async function more() {
    if (!next || loading || loadMore.current) return;
    const request = new AbortController();
    loadMore.current = request;
    setLoadingMoreVersion(version);
    try {
      const page = await loadFeed(own, next);
      if (request.signal.aborted) return;
      setPosts((old) => [...(old ?? []), ...page.posts]);
      setNext(page.next);
    } catch (e) {
      if (!request.signal.aborted) setError(e as Error);
    } finally {
      if (loadMore.current === request) {
        loadMore.current = null;
        setLoadingMoreVersion(undefined);
      }
    }
  }

  return (
    <View style={styles.feed}>
      <View>
        <Heading level={2} mobileSize={size.h2}>
          {own ? 'Your feed' : 'Feed'}
        </Heading>
        {!own && <AppText size={14} color={colors.mutedStrong}>Timelapses from your friends’ sessions</AppText>}
      </View>
      <ErrorMessage error={error} onRetry={reload} />
      {!posts && !error && <ActivityIndicator color={colors.forest} style={{ alignSelf: 'flex-start' }} />}
      {posts?.length === 0 && (
        <AppText color={colors.mutedStrong}>
          {own ? 'No sessions yet. Lock in!' : 'Nothing yet. When a friend finishes a session with a timelapse, it shows up here.'}
        </AppText>
      )}
      {/* posts arrive one after another (only the first few are staggered) */}
      {posts?.map((p, i) => (
        <Appear key={p.session.id} delay={Math.min(i, 3) * 70}>
          <PostCard post={p} localTimelapse={p.localTimelapse} feedActive={focused && visible} />
        </Appear>
      ))}
      {next && (
        <Squishy onPress={more} disabled={loading || loadingMore} squish={0.95} accessibilityRole="button" style={styles.more}>
          {loadingMore ? (
            <ActivityIndicator color={colors.forest} />
          ) : (
            <AppText weight="semibold" size={15}>
              Show more
            </AppText>
          )}
        </Squishy>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  feed: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: 14 },
  more: { height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, ...squircle(14) },
}));
