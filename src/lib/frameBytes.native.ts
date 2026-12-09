// The iOS app's version of frameBytes.ts. A photo is a file on the phone: its bytes are read
// straight from it. Supabase uploads bytes reliably from the app; a fetched Blob can arrive empty.
import { File } from 'expo-file-system';

export async function frameBytes(frame: Blob | string): Promise<{ body: Blob | ArrayBuffer; type: string; size: number }> {
  if (typeof frame !== 'string') return { body: frame, type: frame.type || 'image/jpeg', size: frame.size };
  const bytes = frame.startsWith('file:')
    ? await new File(frame).bytes()
    : new Uint8Array(await (await fetch(frame)).arrayBuffer());
  return { body: bytes.buffer as ArrayBuffer, type: 'image/jpeg', size: bytes.byteLength };
}
