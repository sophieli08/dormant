import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { makeTimelapseGif } from '@/lib/gif';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { View } from 'react-native';

// "Export GIF" → builds the GIF (with a percentage) → opens the share sheet (Save Image, Messages, Instagram, ...)
export function ExportGifButton({ frames }: { frames: string[] }) {
  const [progress, setProgress] = useState<number>(); // undefined = not exporting
  const [error, setError] = useState<Error>();

  async function handleExport() {
    setError(undefined);
    setProgress(0);
    try {
      const uri = await makeTimelapseGif(frames, setProgress);
      await Sharing.shareAsync(uri, { mimeType: 'image/gif', UTI: 'com.compuserve.gif', dialogTitle: 'Share your timelapse' });
    } catch (e) {
      setError(e as Error);
    } finally {
      setProgress(undefined);
    }
  }

  const exporting = progress !== undefined;
  return (
    <View>
      <Button
        title={exporting ? `Making GIF… ${Math.round(progress * 100)}%` : 'Export GIF'}
        icon={exporting ? undefined : 'share-outline'}
        onPress={handleExport}
        disabled={exporting}
      />
      <ErrorMessage error={error} />
    </View>
  );
}
