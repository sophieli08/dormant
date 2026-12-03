import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { SearchBar } from '@/components/SearchBar';
import { makeStyles, useColors } from '@/constants/theme';
import { findGifs } from '@/lib/giphy';
import { useApi } from '@/lib/useApi';
import { useDebounce } from '@/lib/useDebounce';
import type { Gif } from '@/types';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

type Props = { visible: boolean; onClose: () => void; onPick: (gif: Gif) => void };

// Pick a GIF: trending ones first, or search. Two columns, each GIF at its own height (like iMessage).
export function GifSheet({ visible, onClose, onPick }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const [search, setSearch] = useState('');
  const query = useDebounce(search);
  const gifs = useApi(() => (visible ? findGifs(query) : Promise.resolve(null)), [visible, query]);

  // two columns, each GIF going into the shorter one so they stay even
  const columns: Gif[][] = [[], []];
  const heights = [0, 0];
  for (const g of gifs.data ?? []) {
    const shorter = heights[0] <= heights[1] ? 0 : 1;
    columns[shorter].push(g);
    heights[shorter] += g.height / g.width;
  }

  return (
    <BottomSheet visible={visible} title="GIFs" onClose={onClose}>
      <SearchBar value={search} onChangeText={setSearch} placeholder="Search GIFs" />
      {/* a fixed height, so the sheet doesn't jump while GIFs load */}
      <View style={{ height: Math.round(height * 0.55), marginTop: 10 }}>
        {gifs.error ? (
          <ErrorMessage error={gifs.error} onRetry={gifs.reload} />
        ) : !gifs.data ? (
          <ActivityIndicator color={colors.forest} style={{ marginTop: 24 }} />
        ) : gifs.data.length === 0 ? (
          <AppText size="caption" color={colors.mutedStrong}>
            No GIFs for “{query}”. Try another word.
          </AppText>
        ) : (
          <ScrollView contentContainerStyle={styles.grid} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {columns.map((col, i) => (
              <View key={i} style={styles.column}>
                {col.map((g) => (
                  <Pressable
                    key={g.url}
                    onPress={() => onPick(g)}
                    accessibilityRole="button"
                    accessibilityLabel={`Send GIF: ${g.title || 'GIF'}`}
                    style={({ pressed }) => [pressed && { opacity: 0.7 }]}
                  >
                    <Image source={{ uri: g.url }} style={[styles.gif, { aspectRatio: g.width / g.height }]} />
                  </Pressable>
                ))}
              </View>
            ))}
          </ScrollView>
        )}
      </View>
      {/* GIPHY's terms ask for this wherever people search */}
      <AppText size="caption" weight="semibold" color={colors.mutedStrong} style={{ textAlign: 'center', marginTop: 8 }}>
        Powered by GIPHY
      </AppText>
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  grid: { flexDirection: 'row', gap: 6, paddingBottom: 8 },
  column: { flex: 1, gap: 6 },
  gif: { width: '100%', borderRadius: 10, backgroundColor: colors.ink(0.06) },
}));
