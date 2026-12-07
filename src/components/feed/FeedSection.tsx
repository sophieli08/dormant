import { AppText } from '@/components/AppText';
import { Appear } from '@/components/Appear';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Heading } from '@/components/Heading';
import { LoadMoreWhenSeen } from '@/components/LoadMoreWhenSeen';
import { makeStyles, size, spacing, useColors } from '@/constants/theme';
import { getFeed, type FeedCursor } from '@/lib/api';
import { countFrames } from '@/lib/webFrames';
import type { FeedPost } from '@/types';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { PostCard } from './PostCard';
import { attempt } from '@/lib/attempt';

type FeedItem = FeedPost & { localTimelapse?: boolean };

export function useFeedRefresh() {
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState(-1);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { version, loading: version !== loaded, onLoaded: setLoaded, reload };
}

async function loadFeed(own: boolean, next?: FeedCursor, userId?: string) {
  const page = await getFeed(own, next, userId);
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

// own: Sessions tab (all your sessions). userId: a friend's profile (all their sessions, the same
// cards: videos and the ones without). Otherwise: Home's feed of friends' timelapses.
export function FeedSection({ own = false, userId, name, version, loading, onLoaded, reload }: ReturnType<typeof useFeedRefresh> & { own?: boolean; userId?: string; name?: string }) {
  const colors = useColors();
  const styles = useStyles();
  const focused = useIsFocused();
  const visible = useSyncExternalStore(subscribeVisibility, () => document.visibilityState === 'visible', () => false);
  const [posts, setPosts] = useState<FeedItem[]>();
  const [next, setNext] = useState<FeedCursor | null>(null);
  const [error, setError] = useState<Error>();
  const [moreError, setMoreError] = useState<Error>(); // loading the next page failed: Try again at the bottom
  const loadMore = useRef<AbortController | null>(null);

  // first page (again on every refresh)
  useEffect(() => {
    let cancelled = false;
    loadFeed(own, undefined, userId)
      .then((page) => {
        if (cancelled) return;
        setPosts(page.posts);
        setNext(page.next);
        setError(undefined);
        setMoreError(undefined);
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
  }, [own, userId, version, onLoaded]);

  async function more() {
    if (!next || loading || loadMore.current) return;
    const request = new AbortController();
    loadMore.current = request;
    setMoreError(undefined);
    return await attempt(async () => {
      const page = await loadFeed(own, next, userId);
      if (request.signal.aborted) return;
      setPosts((old) => [...(old ?? []), ...page.posts]);
      setNext(page.next);
    }, (e) => {
      if (!request.signal.aborted) setMoreError(e as Error);
    }, () => {
      if (loadMore.current === request) loadMore.current = null;
    });
  }

  return (
    <View style={styles.feed}>
      <View>
        <Heading level={2} mobileSize={size.h2}>
          {own ? 'Your feed' : userId ? 'Sessions' : 'Feed'}
        </Heading>
      </View>
      <ErrorMessage error={error} onRetry={reload} />
      {!posts && !error && <ActivityIndicator color={colors.forest} style={{ alignSelf: 'flex-start' }} />}
      {posts?.length === 0 && (
        <AppText color={colors.mutedStrong}>
          {own ? 'No sessions yet. Lock in!' : userId ? `${name ?? 'They'} hasn’t finished a session yet.` : 'Nothing yet. Friends’ sessions show up here.'}
        </AppText>
      )}
      {posts?.map((p) => (
        <Appear key={p.session.id}>
          <PostCard post={p} localTimelapse={p.localTimelapse} feedActive={focused && visible} />
        </Appear>
      ))}
      {/* reaching the bottom loads the next page; a fresh one per page and per refresh */}
      {posts && next && <LoadMoreWhenSeen key={`${version}-${posts.length}-${loading}`} error={moreError} onLoad={() => void more()} />}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  feed: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: spacing.section },
}));
