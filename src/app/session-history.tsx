import { AppText } from '@/components/AppText';
import { BackButton } from '@/components/IconButton';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Heading } from '@/components/Heading';
import { SessionRow } from '@/components/sessions/SessionRow';
import { desktopLayout, makeStyles, screenPadding, size, useColors, useDesktopLayout } from '@/constants/theme';
import { getSessionHistory } from '@/lib/api';
import type { StudySession } from '@/types';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { attempt } from '@/lib/attempt';

// A month heading ("November 2026") or a session
type Item = { kind: 'month'; key: string; label: string } | { kind: 'session'; key: string; session: StudySession };

// Every finished session, newest first, grouped by month. Loads 20 more as you reach the bottom.
// ?user=<id>&name=<first name>: a friend's sessions (from their profile) instead of yours.
export default function SessionHistory() {
  const colors = useColors();
  const styles = useStyles();
  const desktop = useDesktopLayout();
  const { user: friendId, name: friendName } = useLocalSearchParams<{ user?: string; name?: string }>();
  const [sessions, setSessions] = useState<StudySession[]>();
  const [next, setNext] = useState<string | null>(null); // where the next page starts; null = no more
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<Error>();
  const loading = useRef(false); // stops two pages loading at once

  async function load(fromStart: boolean) {
    if (loading.current) return;
    loading.current = true;
    setError(undefined);
    await attempt(async () => {
      const page = await getSessionHistory(fromStart ? undefined : (next ?? undefined), friendId);
      setSessions((old) => (fromStart || !old ? page.sessions : [...old, ...page.sessions]));
      setNext(page.next);
    }, (e) => {
      setError(e as Error);
    }, () => {
      loading.current = false;
    });
  }

  // first page, and again when coming back from a session you edited or deleted
  // the latest load, without loading again whenever it changes
  const latestLoad = useRef(load);
  useEffect(() => {
    latestLoad.current = load;
  });
  useFocusEffect(
    useCallback(() => {
      latestLoad.current(true);
    }, []),
  );

  async function loadMore() {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    await load(false);
    setLoadingMore(false);
  }

  async function refresh() {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  }

  // add a month heading before the first session of each month
  const items: Item[] = [];
  let lastMonth = '';
  for (const s of sessions ?? []) {
    const label = new Date(s.startedAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    if (label !== lastMonth) items.push({ kind: 'month', key: `m-${label}`, label });
    lastMonth = label;
    items.push({ kind: 'session', key: s.id, session: s });
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={['top']}>
      <View style={{ flex: 1 }} {...{ dataSet: { motion: 'page' } }}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.key}
        contentContainerStyle={[
          { paddingHorizontal: screenPadding, paddingTop: 8, paddingBottom: 40 },
          desktop && { width: '100%', maxWidth: desktopLayout.detail, alignSelf: 'center', paddingTop: 24 },
        ]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={{ gap: 16, marginBottom: 4 }}>
            <BackButton />
            <Heading mobileSize={size.logo}>
              {friendId ? `${friendName ?? 'Their'}’s sessions` : 'All sessions'}
            </Heading>
            <ErrorMessage error={error} onRetry={() => load(!sessions)} />
          </View>
        }
        renderItem={({ item, index }) =>
          item.kind === 'month' ? (
            <AppText weight="bold" size={18} color={colors.mutedStrong} style={styles.month}>
              {item.label}
            </AppText>
          ) : (
            <>
              {items[index - 1]?.kind === 'session' && <View style={styles.divider} />}
              <SessionRow session={item.session} friendName={friendId ? (friendName ?? 'Friend') : undefined} />
            </>
          )
        }
        ListEmptyComponent={
          !sessions ? (
            error ? undefined : <ActivityIndicator color={colors.forest} style={{ marginTop: 40 }} />
          ) : (
            <AppText color={colors.mutedStrong} style={{ marginTop: 20 }}>
              {friendId ? 'No sessions yet.' : 'No sessions yet. Lock in!'}
            </AppText>
          )
        }
        ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.forest} style={{ marginVertical: 16 }} /> : undefined}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.forest} colors={[colors.forest]} />}
      />
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors) => ({
  month: { marginTop: 16, marginBottom: 2 },
  divider: { height: 1, backgroundColor: colors.line },
}));
