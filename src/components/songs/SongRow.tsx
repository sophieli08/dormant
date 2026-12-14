import { AppText } from '@/components/AppText';
import Ionicons from '@/components/Ionicons';
import { makeStyles, squircle, useColors, radius } from '@/constants/theme';
import { setSongSound, toggleSong, useSongPlayer } from '@/lib/songPlayer';
import { artworkAt, type Song } from '@/lib/songs';
import { Image, Pressable, View } from 'react-native';

// A session's song on a post: cover, title and artist. It plays by itself while the post's timelapse
// is on screen (PostCard); tap it to play or stop it, and the speaker turns songs' sound on or off everywhere.
export function SongRow({ song, owner }: { song: Song; owner: string }) {
  const colors = useColors();
  const styles = useStyles();
  const player = useSongPlayer();
  const mine = player.owner === owner && player.url === song.preview;
  const sounding = mine && player.playing;

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => toggleSong(song.preview, owner)}
        disabled={!song.preview}
        accessibilityRole="button"
        accessibilityLabel={sounding ? `Stop ${song.title} by ${song.artist}` : `Play ${song.title} by ${song.artist}`}
        style={({ pressed }) => [styles.song, pressed && { opacity: 0.7 }]}
      >
        {song.artwork ? <Image source={{ uri: artworkAt(song, 100) ?? undefined }} style={styles.cover} /> : (
          <View style={[styles.cover, styles.noCover]}>
            <Ionicons name="musical-notes" size={14} color={colors.forest} aria-hidden />
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText weight="semibold" size={14} numberOfLines={1}>{song.title}</AppText>
          <AppText size={12} color={colors.mutedStrong} numberOfLines={1}>{song.artist}</AppText>
        </View>
        {song.preview && <Ionicons name={sounding ? 'pause' : 'play'} size={14} color={colors.forest} aria-hidden />}
      </Pressable>
      {song.preview && (
        <Pressable
          onPress={() => setSongSound(!player.soundOn)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={player.soundOn ? 'Mute songs' : 'Turn on song sound'}
          style={({ pressed }) => [styles.speaker, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name={player.soundOn ? 'volume-high-outline' : 'volume-mute-outline'} size={18} color={colors.forest} aria-hidden />
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  song: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 12,
    ...squircle(14),
    backgroundColor: colors.ink(0.05),
  },
  cover: { width: 32, height: 32, borderRadius: radius.small },
  noCover: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink(0.07) },
  speaker: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink(0.05) },
}));
