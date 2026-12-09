// A timelapse photo's bytes, to upload: a Blob as it is, or a link fetched (a posted photo).
// frameBytes.native.ts reads the iOS app's photo files instead.
export async function frameBytes(frame: Blob | string): Promise<{ body: Blob | ArrayBuffer; type: string; size: number }> {
  const blob = typeof frame === 'string' ? await (await fetch(frame)).blob() : frame;
  return { body: blob, type: blob.type, size: blob.size };
}
