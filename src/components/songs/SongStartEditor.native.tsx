// The iOS app's version of SongStartEditor.tsx: the same editor, with the same exports. The website
// reads the preview's length from an <audio> element and uses a range input; here expo-audio loads
// the preview to read its length, and the slider is drawn (drag or tap along it; VoiceOver swipes
// up and down by a second).
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useId, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { useColors } from '@/constants/theme';
import { playSong, stopSong, toggleSong, useSongPlayer } from '@/lib/songPlayer';
import { previewFrom, previewStart } from '@/lib/songs';

export function timestamp(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const THUMB = 26;

export function StartEditor({ url, onSave }: { url: string; onSave: (url: string) => void }) {
  const colors = useColors();
  const owner = useId();
  const player = useSongPlayer();
  const playing = player.owner === owner && player.playing;
  useEffect(() => () => stopSong(owner), [owner]);
  const [start, setStart] = useState(previewStart(url));

  // only to read the preview's length (the song plays through songPlayer, like everywhere else)
  const probe = useAudioPlayer(previewFrom(url, 0));
  const status = useAudioPlayerStatus(probe);
  const duration = status.isLoaded && status.duration > 0 ? status.duration : 0;
  const error = status.error ? 'Couldn’t load this song preview. Close and try again.' : '';
  const max = Math.max(0, Math.floor(duration) - 1);
  const shown = Math.min(start, max);

  function choose(seconds: number) {
    const next = Math.min(max, Math.max(0, Math.round(seconds)));
    if (next === shown) return;
    setStart(next);
    if (player.owner === owner) playSong(previewFrom(url, next), owner);
  }

  // the slider: where along the track your finger is, as seconds
  const [width, setWidth] = useState(1);
  const at = (x: number) => (Math.min(width, Math.max(0, x)) / width) * max;
  const fraction = max ? shown / max : 0;

  return (
    <View style={{ gap: 12 }}>
      <AppText weight="semibold">Start at {timestamp(shown)}</AppText>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Song preview start time"
        accessibilityValue={{ text: timestamp(shown) }}
        accessibilityState={{ disabled: !duration }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => choose(shown + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        onLayout={(e) => setWidth(Math.max(1, e.nativeEvent.layout.width - THUMB))}
        onStartShouldSetResponder={() => !!duration}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => choose(at(e.nativeEvent.locationX - THUMB / 2))}
        onResponderMove={(e) => choose(at(e.nativeEvent.locationX - THUMB / 2))}
        style={{ height: 36, justifyContent: 'center', opacity: duration ? 1 : 0.4 }}
      >
        <View pointerEvents="none" style={{ marginHorizontal: THUMB / 2, height: 4, borderRadius: 2, backgroundColor: colors.ink(0.12) }}>
          <View style={{ width: `${fraction * 100}%`, height: 4, borderRadius: 2, backgroundColor: colors.primary }} />
        </View>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute', left: fraction * width, width: THUMB, height: THUMB, borderRadius: THUMB / 2,
            backgroundColor: '#FFFFFF', boxShadow: '0 1px 4px rgba(0,0,0,0.25)',
          }}
        />
      </View>
      <AppText size={13} color={colors.mutedStrong}>
        {error || (duration ? `Preview length · ${timestamp(Math.round(duration))}` : 'Loading preview…')}
      </AppText>
      <Button outline title={playing ? 'Pause preview' : 'Play from here'} onPress={() => toggleSong(previewFrom(url, shown), owner)} disabled={!duration} />
      <Button title="Use this start" disabled={!duration} onPress={() => onSave(previewFrom(url, shown))} />
    </View>
  );
}
