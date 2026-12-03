import { AppText } from '@/components/AppText';
import { Appear } from '@/components/Appear';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Squishy } from '@/components/Squishy';
import { makeStyles, size, squircle, useColors } from '@/constants/theme';
import { getFeed } from '@/lib/api';
import type { FeedPost } from '@/types';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { PostCard } from './PostCard';

// Home → Feed: your friends' timelapses, newest first (yours are on your session pages). Each
// session's timelapse is posted when it ends. Bigger and more visual than Friends → Friend activity, which is a quick
// text list of who did what. `version` changes when Home is pulled to refresh or opened again.
export function FeedSection({ version, loading, onLoaded }: { version: number; loading: boolean; onLoaded: (version: number) => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [posts, setPosts] = useState<FeedPost[]>();
  const [next, setNext] = useState<string | null>(null);
  const [loadingMoreVersion, setLoadingMoreVersion] = useState<number>();
  const [error, setError] = useState<Error>();
  const loadMore = useRef<AbortController | null>(null);
  const loadingMore = loadingMoreVersion === version;

  // first page (again on every refresh)
  useEffect(() => {
    let cancelled = false;
    getFeed()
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
  }, [version, onLoaded]);

  async function more() {
    if (!next || loading || loadMore.current) return;
    const request = new AbortController();
    loadMore.current = request;
    setLoadingMoreVersion(version);
    try {
      const page = await getFeed(next);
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
    <View style={{ gap: 14 }}>
      <View>
        <AppText weight="bold" size={size.h2}>
          Feed
        </AppText>
        <AppText size={14} color={colors.mutedStrong}>
          Timelapses from your friends’ sessions
        </AppText>
      </View>
      <ErrorMessage error={error} />
      {!posts && !error && <ActivityIndicator color={colors.forest} style={{ alignSelf: 'flex-start' }} />}
      {posts?.length === 0 && (
        <AppText color={colors.mutedStrong}>
          Nothing yet. When a friend finishes a session with a timelapse, it shows up here.
        </AppText>
      )}
      {/* posts arrive one after another (only the first few are staggered) */}
      {posts?.map((p, i) => (
        <Appear key={p.session.id} delay={Math.min(i, 3) * 70}>
          <PostCard post={p} />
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
  more: { height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, ...squircle(14) },
}));
