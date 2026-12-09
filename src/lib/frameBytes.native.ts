// The iOS app's version of frameBytes.ts. A photo is a file on the phone: its bytes are read
// straight from it. Supabase uploads bytes reliably from the app; a fetched Blob can arrive empty.
import { File } from 'expo-file-system';

export async function frameBytes(frame: Blob | string): Promise<{ body: Blob | ArrayBuffer; type: string; size: number }> {
  if (typeof frame !== 'string') {
    // a file made on this phone (a video from video.native.ts, a cropped photo): read its bytes
    const uri = (frame as { uri?: unknown }).uri;
    if (typeof uri === 'string' && uri.startsWith('file:')) {
      const bytes = await new File(uri).bytes();
      const type = frame.type || (uri.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg');
      return { body: bytes.buffer as ArrayBuffer, type, size: bytes.byteLength };
    }
    return { body: frame, type: frame.type || 'image/jpeg', size: frame.size };
  }
  const bytes = frame.startsWith('file:')
    ? await new File(frame).bytes()
    : new Uint8Array(await (await fetch(frame)).arrayBuffer());
  return { body: bytes.buffer as ArrayBuffer, type: 'image/jpeg', size: bytes.byteLength };
}
