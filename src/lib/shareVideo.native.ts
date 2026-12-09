// The iOS app: share a timelapse's video through the iPhone's share sheet (Save Video, Instagram,
// Messages, ...). A posted one is downloaded once into the cache; one made on this phone (a file
// link) is shared as it is.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export async function shareVideoFile(url: string, sessionId: string): Promise<void> {
  if (url.startsWith('file:')) return Sharing.shareAsync(url, { mimeType: 'video/mp4', UTI: 'public.mpeg-4' });
  const file = new File(Paths.cache, `dormant-${sessionId}.mp4`);
  if (!file.exists || !file.size) {
    if (file.exists) file.delete();
    await File.downloadFileAsync(url, file);
  }
  await Sharing.shareAsync(file.uri, { mimeType: 'video/mp4', UTI: 'public.mpeg-4' });
}
