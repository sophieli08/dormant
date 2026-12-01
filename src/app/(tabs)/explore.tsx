import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { FilterChips } from '@/components/FilterChips';
import { Screen } from '@/components/Screen';
import { SearchBar } from '@/components/SearchBar';
import { SpotCard } from '@/components/SpotCard';
import { colors, size } from '@/constants/theme';
import { getSpots } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { onScrollForTabBar, TAB_BAR_SPACE } from '@/lib/tabBarScroll';
import { useDebounce } from '@/lib/useDebounce';
import type { SpotFilter } from '@/types';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList } from 'react-native';

const FILTERS: { value: SpotFilter; label: string }[] = [
  { value: 'open_now', label: 'Open now' },
  { value: 'quiet', label: 'Quiet' },
  { value: 'outlets', label: 'Outlets' },
  { value: 'group_rooms', label: 'Group rooms' },
];

export default function Explore() {
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<SpotFilter[]>([]);
  const query = useDebounce(search); // waits until you stop typing
  const { data: spots, error, reload } = useApi(() => getSpots(query, filters), [query, filters]);

  function emptyMessage() {
    if (query && filters.length) return `No study spots match "${query}" with these filters`;
    if (filters.length) return 'No study spots match these filters';
    return `No study spots match "${query}"`;
  }

  return (
    <Screen style={{ paddingTop: 12 }}>
      <AppText weight="bold" size={size.logo}>
        Explore
      </AppText>

      <SearchBar value={search} onChangeText={setSearch} placeholder="Search study spots on campus" />
      <FilterChips options={FILTERS} selected={filters} onChange={setFilters} />

      <FlatList
        data={spots}
        keyExtractor={(spot) => spot.id}
        renderItem={({ item }) => <SpotCard spot={item} onPress={() => router.push(`/spot/${item.id}`)} />}
        contentContainerStyle={{ gap: 28, paddingTop: 8, paddingBottom: TAB_BAR_SPACE }}
        onScroll={onScrollForTabBar}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled" // tap a card while the keyboard is open
        keyboardDismissMode="on-drag"       // scrolling hides the keyboard
        ListEmptyComponent={
          !spots ? (
            <ActivityIndicator color={colors.forest} style={{ marginTop: 40 }} animating={!error} />
          ) : (
            <AppText size={18} color={colors.sage} style={{ textAlign: 'center', marginTop: 40 }}>
              {emptyMessage()}
            </AppText>
          )
        }
      />

      <ErrorMessage error={error} onRetry={reload} />
    </Screen>
  );
}