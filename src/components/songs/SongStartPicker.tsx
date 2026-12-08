import { useEffect, useId, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { BottomSheet } from '@/components/BottomSheet';
import { useColors } from '@/constants/theme';
import { playSong, stopSong, toggleSong, useSongPlayer } from '@/lib/songPlayer';
import { previewFrom, previewStart } from '@/lib/songs';

function timestamp(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

type Props = { url: string; disabled: boolean; onOpen: () => void; onSave: (url: string) => void };

export function SongStartPicker({ url, disabled, onOpen, onSave }: Props) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={() => {
          onOpen();
          setOpen(true);
        }}
        style={{ alignSelf: 'flex-start', paddingVertical: 8 }}
      >
        <AppText size={14} weight="semibold" color={colors.forest}>Choose song start · {timestamp(previewStart(url))}</AppText>
      </Pressable>
      <BottomSheet visible={open} title="Choose song start" onClose={() => setOpen(false)}>
        {open && (
          <StartEditor url={url} onSave={(next) => {
            onSave(next);
            setOpen(false);
          }} />
        )}
      </BottomSheet>
    </>
  );
}

function StartEditor({ url, onSave }: { url: string; onSave: (url: string) => void }) {
  const colors = useColors();
  const owner = useId();
  const player = useSongPlayer();
  const playing = player.owner === owner && player.playing;
  useEffect(() => () => stopSong(owner), [owner]);
  const [start, setStart] = useState(previewStart(url));
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState('');
  const max = Math.max(0, Math.floor(duration) - 1);
  return (
    <View style={{ gap: 12 }}>
      <audio src={previewFrom(url, 0)} preload="metadata"
        onLoadedMetadata={({ currentTarget }) => {
          const length = currentTarget.duration;
          if (Number.isFinite(length) && length > 0) {
            setDuration(length);
            setStart((s) => Math.min(s, Math.max(0, Math.floor(length) - 1)));
          }
        }}
        onError={() => setError('Couldn’t load this song preview. Close and try again.')} />
      <AppText weight="semibold">Start at {timestamp(start)}</AppText>
      <input type="range" aria-label="Song preview start time" aria-valuetext={timestamp(start)}
        min={0} max={max} step={1} value={start} disabled={!duration}
        onChange={(event) => {
          const seconds = event.currentTarget.valueAsNumber;
          setStart(seconds);
          if (player.owner === owner) playSong(previewFrom(url, seconds), owner);
        }}
        style={{ width: '100%', margin: 0, height: 36, accentColor: colors.primary }} />
      <AppText size={13} color={colors.mutedStrong}>
        {error || (duration ? `Preview length · ${timestamp(Math.round(duration))}` : 'Loading preview…')}
      </AppText>
      <Button outline title={playing ? 'Pause preview' : 'Play from here'} onPress={() => toggleSong(previewFrom(url, start), owner)} disabled={!duration} />
      <Button title="Use this start" disabled={!duration} onPress={() => onSave(previewFrom(url, start))} />
    </View>
  );
}
