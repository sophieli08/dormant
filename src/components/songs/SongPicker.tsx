import { SongStartPicker } from './SongStartPicker';
import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import Ionicons from '@/components/Ionicons';
import { PillButton } from '@/components/PillButton';
import { SearchBar } from '@/components/SearchBar';
import { makeStyles, squircle, useColors, radius } from '@/constants/theme';
import { artworkAt, searchSongs, type Song } from '@/lib/songs';
import { playSong, stopSong, toggleSong, useSongPlayer } from '@/lib/songPlayer';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, TextInput, View } from 'react-native';

// The app's one song player (songPlayer.ts): one song at a time, anywhere
const PICKER = 'song-picker';
function usePreview() {
  const player = useSongPlayer();
  const on = player.owner === PICKER && player.playing ? player.url : null; // the preview URL playing
  // leaving the page stops the song this picker started
  useEffect(() => () => stopSong(PICKER), []);
  return { on, toggle: (url: string | null) => toggleSong(url, PICKER) };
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
// autoplay: the session's page plays its song when it opens.
// partSeconds: how long the session's timelapse plays (the song's part is that long)
export function SongPicker({ song, onChange, disabled = false, autoplay = false, partSeconds }: { song: Song | null; onChange: (song: Song | null) => void; disabled?: boolean; autoplay?: boolean; partSeconds?: number }) {
  const colors = useColors();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [choosingStart, setChoosingStart] = useState(false);
  const preview = usePreview();
  // picking a song opens the part chooser next, like Instagram (once the search sheet has gone)
  const [openStartSoon, setOpenStartSoon] = useState(false);
  useEffect(() => {
    if (!openStartSoon) return;
    const wait = setTimeout(() => {
      setOpenStartSoon(false);
      setChoosingStart(true);
    }, 250);
    return () => clearTimeout(wait);
  }, [openStartSoon]);
  const [autoplayed] = useState(song?.preview); // only the song it opened with, not one you just picked
  useEffect(() => {
    if (autoplay && autoplayed) playSong(autoplayed, PICKER);
  }, [autoplay, autoplayed]);

  return (
    <>
      {song ? (
        <View style={[styles.card, { flexDirection: 'column', alignItems: 'stretch' }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {song.artwork ? <Image source={{ uri: artworkAt(song, 160) ?? undefined }} style={styles.cover} /> : <View style={[styles.cover, styles.noCover]} />}
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText weight="bold" size={16} numberOfLines={1}>{song.title}</AppText>
            <AppText size={14} color={colors.mutedStrong} numberOfLines={1}>{song.artist}</AppText>
          </View>
          <PlayButton song={song} preview={preview} />
          <PillButton onPress={() => setOpen(true)} disabled={disabled} accessibilityRole="button" accessibilityLabel="Change the song" style={styles.chip}>
            <AppText weight="semibold" size={13}>Change</AppText>
          </PillButton>
          <Pressable onPress={() => { stopSong(PICKER); onChange(null); }} disabled={disabled} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove the song" style={({ pressed }) => [pressed && { opacity: 0.6 }]}>
            <Ionicons name="close" size={20} color={colors.mutedStrong} aria-hidden />
          </Pressable>
        </View>
        {song.preview && (
          <SongStartPicker song={{ ...song, preview: song.preview }} open={choosingStart} disabled={disabled} partSeconds={partSeconds}
            onOpen={() => { stopSong(PICKER); setChoosingStart(true); }}
            onClose={() => setChoosingStart(false)}
            onSave={(url) => { onChange({ ...song, preview: url }); setChoosingStart(false); }} />
        )}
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
          stopSong(PICKER);
          onChange(picked);
          setOpen(false);
          if (picked.preview) setOpenStartSoon(true);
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
  cover: { width: 52, height: 52, borderRadius: radius.small },
  noCover: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sageTint },
  chip: { height: 30, paddingHorizontal: 12, justifyContent: 'center' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  resultMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 },
  smallCover: { width: 44, height: 44, borderRadius: radius.small },
}));
