import { ErrorMessage } from '@/components/ErrorMessage';
import { useColors } from '@/constants/theme';
import { ComponentRef, useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';

// The spinner at the end of a list: coming into view (or nearly) loads the next page, so there's
// no Show more to tap. Key it by how many are loaded, so each page gets a fresh one (one that's
// still in view after a short page loads the next right away).
export function LoadMoreWhenSeen({ error, onLoad }: { error?: Error; onLoad: () => void }) {
  const colors = useColors();
  const spot = useRef<ComponentRef<typeof View>>(null);
  const load = useRef(onLoad);
  useEffect(() => {
    load.current = onLoad;
  });
  useEffect(() => {
    if (error) return; // wait for Try again
    const node = spot.current as unknown as Element | null;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) load.current();
    }, { rootMargin: '600px' });
    watch.observe(node);
    return () => watch.disconnect();
  }, [error]);
  return (
    <View ref={spot} style={{ minHeight: 56, alignItems: 'center', justifyContent: 'center' }}>
      {error ? <ErrorMessage error={error} onRetry={onLoad} /> : <ActivityIndicator color={colors.forest} />}
    </View>
  );
}
