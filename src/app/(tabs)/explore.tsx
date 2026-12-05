import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { FilterChips } from '@/components/FilterChips';
import { Heading } from '@/components/Heading';
import { Screen } from '@/components/Screen';
import { SearchBar } from '@/components/SearchBar';
import { SpotCard } from '@/components/SpotCard';
import { size, spacing, useColors, useDesktopLayout } from '@/constants/theme';
import { getSpots } from '@/lib/api';
import { useLiveSpotCounts } from '@/lib/live';
import { useApi } from '@/lib/useApi';
import { useRefreshOnReturn } from '@/lib/useRefreshOnReturn';
import { useMyLocation } from '@/lib/useMyLocation';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { onScrollForTabBar, TAB_BAR_SPACE } from '@/lib/tabBarScroll';
import { matchesFilters, withDistances } from '@/lib/spots';
import type { Spot, SpotFilter } from '@/types';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';

const FILTERS: { value: SpotFilter; label: string }[] = [
  { value: 'open_now', label: 'Open now' },
  { value: 'quiet', label: 'Quiet' },
  { value: 'outlets', label: 'Outlets' },
  { value: 'group_rooms', label: 'Group rooms' },
];

export default function Explore() {
  const colors = useColors();
  const desktop = useDesktopLayout();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<SpotFilter[]>([]);
  const query = search.trim().toLowerCase();
  const spotsApi = useApi(() => getSpots());
  const { data: allSpots, error, reload } = spotsApi;
  const refresh = usePullToRefresh([spotsApi]); // pull down: fresh "N studying" counts
  useLiveSpotCounts(reload); // ...and they update by themselves when someone locks in or ends
  useRefreshOnReturn(reload); // back from a spot you removed: it's gone
  const here = useMyLocation(); // for "0.3 mi" and closest-first
  const spots = allSpots && withDistances(allSpots, here).filter((s) => matchesFilters(s, filters) &&
    (s.name.toLowerCase().includes(query) || s.shortName.toLowerCase().includes(query))); // instant: no waiting for the network
  const list = useRef<FlatList<Spot>>(null);

  // new filters → start from the top of the list
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filters]);

  function emptyMessage() {
    if (query && filters.length) return `No study spots match "${query}" with these filters`;
    if (filters.length) return 'No study spots match these filters';
    return `No study spots match "${query}"`;
  }

  return (
    <Screen desktopWidth="wide" style={{ paddingTop: 12 }}>
      <Heading mobileSize={size.logo}>Explore</Heading>

      <SearchBar value={search} onChangeText={setSearch} placeholder="Search study spots on campus" />
      <FilterChips options={FILTERS} selected={filters} onChange={setFilters} />
      {/* above the list: at the bottom it would sit behind the floating tab bar */}
      <ErrorMessage error={error} onRetry={reload} />

      <FlatList
        key={desktop ? 'grid' : 'list'}
        ref={list}
        numColumns={desktop ? 2 : 1}
        data={spots}
        keyExtractor={(spot) => spot.id}
        renderItem={({ item }) => {
          const card = <SpotCard spot={item} onPress={() => router.push(`/spot/${item.id}`)} />;
          return desktop ? <View style={{ width: '49%' }}>{card}</View> : card;
        }}
        columnWrapperStyle={desktop ? { justifyContent: 'space-between' } : undefined}
        contentContainerStyle={{ gap: desktop ? 20 : spacing.section, paddingBottom: TAB_BAR_SPACE }}
        onScroll={onScrollForTabBar}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled" // tap a card while the keyboard is open
        keyboardDismissMode="on-drag"       // scrolling hides the keyboard
        refreshControl={
          <RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.onRefresh} tintColor={colors.forest} colors={[colors.forest]} />
        }
        ListEmptyComponent={
          !spots ? (
            error ? undefined : <ActivityIndicator color={colors.forest} style={{ marginTop: 40 }} />
          ) : (
            <AppText size={18} color={colors.mutedStrong} style={{ textAlign: 'center', marginTop: 40 }}>
              {emptyMessage()}
            </AppText>
          )
        }
      />
    </Screen>
  );
}
