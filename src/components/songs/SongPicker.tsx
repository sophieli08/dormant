import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import Ionicons from '@/components/Ionicons';
import { PillButton } from '@/components/PillButton';
import { SearchBar } from '@/components/SearchBar';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { artworkAt, searchSongs, type Song } from '@/lib/songs';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, TextInput, View } from 'react-native';

// One preview playing at a time, anywhere on the page
let playing: { audio: HTMLAudioElement; stop: () => void } | null = null;
function usePreview() {
  const [on, setOn] = useState<string | null>(null); // the preview URL playing
  const mine = useRef<HTMLAudioElement | null>(null);
  // leaving the page stops the preview this picker started
  useEffect(() => () => {
    if (playing && playing.audio === mine.current) playing.stop();
  }, []);
  function toggle(url: string | null) {
    if (!url) return;
    const wasThis = on === url;
    playing?.stop();
    if (wasThis) return;
    const audio = new Audio(url);
    mine.current = audio;
    const stop = () => {
      audio.pause();
      setOn((cur) => (cur === url ? null : cur));
      if (playing?.audio === audio) playing = null;
    };
    audio.addEventListener('ended', stop);
    playing = { audio, stop };
    setOn(url);
    audio.play().catch(stop);
  }
  return { on, toggle };
}

function PlayButton({ song, preview }: { song: Song; preview: ReturnType<typeof usePreview> }) {
  const colors = useColors();
  if (!song.preview) return null;
  const on = preview.on === song.preview;
  return (
    <Pressable
      onPress={() => preview.toggle(song.preview)}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={on ? `Stop ${song.title}` : `Play a bit of ${song.title}`}
      style={({ pressed }) => [{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink(0.07) }, pressed && { opacity: 0.6 }]}
    >
      <Ionicons name={on ? 'pause' : 'play'} size={16} color={colors.forest} aria-hidden />
    </Pressable>
  );
}

// After a session ends (the recap, before Done): "Add a song", like Latent. Optional: with no song
// picked, Done just closes. `song` is the pick so far; the recap saves it when you tap Done.
export function SongPicker({ song, onChange, disabled = false }: { song: Song | null; onChange: (song: Song | null) => void; disabled?: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const preview = usePreview();

  return (
    <>
      {song ? (
        <View style={styles.card}>
          {song.artwork ? <Image source={{ uri: artworkAt(song, 160) ?? undefined }} style={styles.cover} /> : <View style={[styles.cover, styles.noCover]} />}
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText weight="bold" size={16} numberOfLines={1}>{song.title}</AppText>
            <AppText size={14} color={colors.mutedStrong} numberOfLines={1}>{song.artist}</AppText>
          </View>
          <PlayButton song={song} preview={preview} />
          <PillButton onPress={() => setOpen(true)} disabled={disabled} accessibilityRole="button" accessibilityLabel="Change the song" style={styles.chip}>
            <AppText weight="semibold" size={13}>Change</AppText>
          </PillButton>
          <Pressable onPress={() => onChange(null)} disabled={disabled} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove the song" style={({ pressed }) => [pressed && { opacity: 0.6 }]}>
            <Ionicons name="close" size={20} color={colors.mutedStrong} aria-hidden />
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={() => setOpen(true)} disabled={disabled} accessibilityRole="button" style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}>
          <View style={[styles.cover, styles.noCover]}>
            <Ionicons name="musical-notes" size={22} color={colors.forest} aria-hidden />
          </View>
          <View style={{ flex: 1 }}>
            <AppText weight="bold" size={16}>Add a song</AppText>
            <AppText size={14} color={colors.mutedStrong}>What were you listening to?</AppText>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.mutedStrong} aria-hidden />
        </Pressable>
      )}
      <SongSearchSheet
        visible={open}
        onClose={() => setOpen(false)}
        onPick={(picked) => {
          onChange(picked);
          setOpen(false);
        }}
        preview={preview}
      />
    </>
  );
}

function SongSearchSheet({ visible, onClose, onPick, preview }: { visible: boolean; onClose: () => void; onPick: (song: Song) => void; preview: ReturnType<typeof usePreview> }) {
  const colors = useColors();
  const styles = useStyles();
  const [query, setQuery] = useState('');
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  // put the cursor in the search box when the sheet opens
  useEffect(() => {
    if (visible) setTimeout(() => input.current?.focus(), 250);
  }, [visible]);
  // each answer remembers the words it was for, so a stale one never shows
  const [answer, setAnswer] = useState<{ term: string; songs?: Song[]; error?: Error }>();
  const term = query.trim();
  const current = answer?.term === term ? answer : undefined;
  const results = term ? current?.songs : undefined;
  const error = term ? current?.error : undefined;
  const searching = !!term && !current;

  // search as you type (a moment after you stop)
  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    const wait = setTimeout(() => {
      searchSongs(term, controller.signal)
        .then((songs) => setAnswer({ term, songs }))
        .catch((e) => {
          if ((e as Error).name !== 'AbortError') setAnswer({ term, error: e as Error });
        });
    }, 300);
    return () => {
      clearTimeout(wait);
      controller.abort();
    };
  }, [term]);

  return (
    <BottomSheet visible={visible} title="Add a song" onClose={onClose}>
      <View style={{ gap: 12 }}>
        <SearchBar ref={input} value={query} onChangeText={setQuery} placeholder="Search songs or artists" />
        {searching && <ActivityIndicator color={colors.forest} />}
        <ErrorMessage error={error} />
        <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
          {results?.length === 0 && !searching && (
            <AppText color={colors.mutedStrong} style={{ textAlign: 'center', paddingVertical: 16 }}>
              No songs found for “{query.trim()}”.
            </AppText>
          )}
          {results?.map((s) => (
            <View key={`${s.appleId ?? s.title}-${s.artist}`} style={styles.result}>
              <Pressable
                onPress={() => onPick(s)}
                accessibilityRole="button"
                accessibilityLabel={`${s.title} by ${s.artist}`}
                style={({ pressed }) => [styles.resultMain, pressed && { opacity: 0.6 }]}
              >
                {s.artwork ? <Image source={{ uri: s.artwork }} style={styles.smallCover} /> : <View style={[styles.smallCover, styles.noCover]} />}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText weight="semibold" size={15} numberOfLines={1}>{s.title}</AppText>
                  <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>{s.artist}</AppText>
                </View>
              </Pressable>
              <PlayButton song={s} preview={preview} />
            </View>
          ))}
        </ScrollView>
        <AppText size={12} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
          Songs from Apple Music
        </AppText>
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, backgroundColor: colors.surface, ...squircle(18) },
  cover: { width: 52, height: 52, borderRadius: 10 },
  noCover: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sageTint },
  chip: { height: 30, paddingHorizontal: 12, justifyContent: 'center' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  resultMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 },
  smallCover: { width: 44, height: 44, borderRadius: 8 },
}));
