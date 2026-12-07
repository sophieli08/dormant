import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import type { FrameSequence } from '@/lib/timelapseMedia';
import { videoToSave } from '@/lib/api';
import { videoSupported } from '@/lib/video';
import { shareFileOnWeb } from '@/lib/webShare';
import { useState } from 'react';
import { View } from 'react-native';
import { attempt } from '@/lib/attempt';

// "Save video" → the MP4 of the timelapse (with a percentage) → the share sheet (Save Video,
// Messages, Instagram...) or a download. The posted video when there is one (videoToSave), so it
// isn't made twice. Hidden in browsers that can't make videos.
export function SaveVideoButton({ sessionId, sequence, shared, name }: { sessionId: string; sequence?: FrameSequence; shared: boolean; name?: string }) {
  const [progress, setProgress] = useState<number>(); // undefined = not making one
  const [error, setError] = useState<Error>();

  // the photos here, or (they're deleted from the phone once posted) the posted video to download
  if (!videoSupported || (!sequence?.frames.length && !shared)) return null;

  async function save() {
    setError(undefined);
    setProgress(0);
    await attempt(async () => {
      const video = await videoToSave(sessionId, sequence, shared, setProgress);
      await shareFileOnWeb(video, name);
    }, (e) => {
      setError(e as Error);
    }, () => {
      setProgress(undefined);
    });
  }

  const making = progress !== undefined;
  return (
    <View>
      <Button
        title={making ? `Getting video ready… ${Math.round(progress * 100)}%` : 'Save video'}
        icon={making ? undefined : 'videocam-outline'}
        onPress={save}
        disabled={making}
      />
      <ErrorMessage error={error} />
    </View>
  );
}
