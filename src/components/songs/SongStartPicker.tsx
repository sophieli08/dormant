// The part of a song that plays: a small waveform in the song's card, with the part that plays
// boxed (so it's plain you can change it), that opens the chooser (SongStartEditor.tsx).
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import Ionicons from '@/components/Ionicons';
import { useColors, radius } from '@/constants/theme';
import { previewEnd, previewStart, type Song } from '@/lib/songs';
import { StartEditor, timestamp, waveform } from './SongStartEditor';

type Props = {
  song: Song & { preview: string };
  open: boolean;
  disabled: boolean;
  onOpen: () => void;
  onClose: () => void;
  onSave: (url: string) => void;
  partSeconds?: number; // how long the timelapse plays: the part is that long
};

const MINI_BARS = 44;
const PREVIEW_SECONDS = 30; // song previews are about 30 seconds: enough to place the box in the strip

export function SongStartPicker({ song, open, disabled, onOpen, onClose, onSave, partSeconds }: Props) {
  const colors = useColors();
  const start = previewStart(song.preview);
  const bars = waveform(song.preview.split('#')[0], MINI_BARS);
  const span = (previewEnd(song.preview) ?? start + (partSeconds ?? 10)) - start; // the part's length
  const width = Math.min(1, span / PREVIEW_SECONDS);
  const from = Math.min(start / PREVIEW_SECONDS, 1 - width);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Choose the part of the song that plays. Now from ${timestamp(start)}`}
        disabled={disabled}
        onPress={onOpen}
        style={({ pressed }) => [
          { flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, paddingHorizontal: 12, borderRadius: radius.input, backgroundColor: colors.ink(0.06) },
          pressed && { opacity: 0.6 },
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, height: 26, borderRadius: 13, backgroundColor: colors.primary }}>
          <Ionicons name="musical-notes" size={12} color={colors.onPrimary} aria-hidden />
          <AppText size={13} weight="bold" color={colors.onPrimary} style={{ fontVariant: ['tabular-nums'] }}>{timestamp(start)}</AppText>
        </View>
        <View style={{ flex: 1, height: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }} aria-hidden>
          {bars.map((h, i) => {
            const at = i / MINI_BARS;
            const inside = at >= from && at < from + width;
            return <View key={i} style={{ width: 2, height: 4 + h * 20, borderRadius: 1, backgroundColor: inside ? colors.primary : colors.ink(0.22) }} />;
          })}
          <View style={{ position: 'absolute', left: `${from * 100}%`, width: `${width * 100}%`, top: 0, bottom: 0, borderWidth: 2, borderColor: colors.primary, borderRadius: 7 }} />
        </View>
        <AppText size={13} weight="semibold" color={colors.forest}>Choose part</AppText>
        <Ionicons name="chevron-forward" size={16} color={colors.mutedStrong} aria-hidden />
      </Pressable>
      <BottomSheet visible={open} title="Choose the part that plays" onClose={onClose}>
        {open && <StartEditor song={song} onSave={onSave} partSeconds={partSeconds} />}
      </BottomSheet>
    </>
  );
}
