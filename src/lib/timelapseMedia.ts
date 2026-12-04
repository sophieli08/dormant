// Old photo sequences were recorded for 24 fps. Newly captured sessions use 60 distinct pictures per second of playback.
export const PLAYBACK_FPS = 60;
export const LEGACY_FPS = 24;
export const CAPTURE_MS = 100;
// At most 30 seconds of video (1800 pictures at 60 a second): longer sessions keep every other picture
// each time they fill up (webFrames.ts). Was 2400 (40 s) before December 4, 2026.
export const MAX_FRAMES = 1800;
// Size of each photo and of the video (portrait 3:4). Was 480 × 640 before December 2026: too soft on a phone screen.
export const FRAME_WIDTH = 720;
export const FRAME_HEIGHT = 960;

export type FrameSequence = { frames: Blob[] | string[]; fps: number };
export type TimelapseMedia = FrameSequence | { video: string };

// size: decode straight to this size (making a video: older, smaller photos come out the video's size
// without a canvas). Browsers that ignore it give the photo's own size; video.ts checks.
type Size = { width: number; height: number };

export async function decodeFrame(frame: Blob | string, size?: Size) {
  if (typeof frame !== 'string' && typeof createImageBitmap === 'function') {
    const bitmap = size
      ? await createImageBitmap(frame, { resizeWidth: size.width, resizeHeight: size.height, resizeQuality: 'high' })
      : await createImageBitmap(frame);
    return { image: bitmap, close: () => bitmap.close() };
  }
  const img = new Image();
  const url = typeof frame === 'string' ? frame : URL.createObjectURL(frame);
  try {
    img.src = url;
    await img.decode();
    return { image: img, close: () => img.removeAttribute('src') };
  } finally {
    if (typeof frame !== 'string') URL.revokeObjectURL(url);
  }
}

// Decode a small window concurrently, consume in capture order, and release outstanding pictures on exit.
export async function* decodedFrames(sequence: FrameSequence, start = 0, loop = false, ahead = 8, size?: Size) {
  const n = sequence.frames.length;
  if (!n) return;
  const pending: Promise<Awaited<ReturnType<typeof decodeFrame>> | null>[] = [];
  let next = start;
  function enqueue() {
    pending.push(decodeFrame(sequence.frames[next % n], size).catch(() => null));
    next++;
  }
  try {
    for (let i = 0; i < Math.min(ahead, n); i++) enqueue();
    while (pending.length) {
      const picture = await pending.shift()!;
      try {
        yield picture?.image ?? null;
      } finally {
        picture?.close();
      }
      if (loop || next < n) enqueue();
    }
  } finally {
    pending.forEach((p) => { void p.then((picture) => picture?.close()); });
  }
}
