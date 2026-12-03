import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { makeTimelapseVideo, videoSupported } from '@/lib/video';
import { shareFileOnWeb } from '@/lib/webShare';
import { useState } from 'react';
import { View } from 'react-native';

// Website only: "Save video" → makes an MP4 of the timelapse (with a percentage) → the share sheet
// (Save Video, Messages, Instagram...) or a download. Hidden in the phone app and in browsers that can't.
export function SaveVideoButton({ frames }: { frames: string[] }) {
  const [progress, setProgress] = useState<number>(); // undefined = not making one
  const [error, setError] = useState<Error>();

  if (!videoSupported || frames.length === 0) return null;

  async function save() {
    setError(undefined);
    setProgress(0);
    try {
      const video = await makeTimelapseVideo(frames, setProgress);
      await shareFileOnWeb(video.url, `dormant-timelapse.${video.ext}`, video.type);
    } catch (e) {
      setError(e as Error);
    } finally {
      setProgress(undefined);
    }
  }

  const making = progress !== undefined;
  return (
    <View>
      <Button
        title={making ? `Making video… ${Math.round(progress * 100)}%` : 'Save video'}
        icon={making ? undefined : 'videocam-outline'}
        onPress={save}
        disabled={making}
      />
      <ErrorMessage error={error} />
    </View>
  );
}
