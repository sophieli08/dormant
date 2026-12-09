// The iOS app's version of songLength.ts: expo-audio loads the preview only to read its length
// (the song itself plays through songPlayer, like everywhere else).
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { previewFrom } from './songs';

export function useSongLength(url: string) {
  const probe = useAudioPlayer(previewFrom(url, 0));
  const status = useAudioPlayerStatus(probe);
  return { length: status.isLoaded && status.duration > 0 ? status.duration : 0, error: !!status.error };
}
