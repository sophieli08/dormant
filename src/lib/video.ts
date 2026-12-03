import { Platform } from 'react-native';

// Website only: turns the timelapse photos into a real video file (MP4 on iPhones and recent
// Chrome, WebM elsewhere). The photos are drawn one by one onto a hidden canvas while the browser's
// own recorder films it, so it takes as long as the video plays (30 s at most). Recording already
// keeps a session to 720 photos, blended so it plays smoothly (webRecorder.ts).

const VIDEO_FPS = 24; // photos per second, like the player
const MAX_FRAMES = 720; // longest video: 720 / 24 = 30 seconds (all of a timelapse's photos)
const HOLD_LAST_MS = 600; // the last photo stays up a moment, so the video doesn't end abruptly

// The best format this browser can record: MP4 if it can (plays everywhere, saves to Photos)
const TYPES = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];

function recordableType() {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined') return undefined;
  if (!('captureStream' in HTMLCanvasElement.prototype)) return undefined;
  return TYPES.find((t) => MediaRecorder.isTypeSupported(t));
}

export const videoSupported = Platform.OS === 'web' && !!recordableType();

// Pick `max` photos spread evenly across the whole session
function sample(frames: string[], max: number) {
  if (frames.length <= max) return frames;
  return Array.from({ length: max }, (_, i) => frames[Math.floor((i * frames.length) / max)]);
}

function load(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Couldn’t read a photo of this timelapse.'));
    img.src = url;
  });
}

const sleepUntil = (t: number) => new Promise((resolve) => setTimeout(resolve, Math.max(0, t - performance.now())));

/** Makes the video. Returns a blob: link to it and its file type and extension. onProgress gets 0 → 1. */
export async function makeTimelapseVideo(frames: string[], onProgress: (done: number) => void) {
  const mimeType = recordableType();
  if (!mimeType) throw new Error('This browser can’t make videos. Try Safari or Chrome.');
  const picked = sample(frames, MAX_FRAMES);
  if (picked.length === 0) throw new Error('This session has no timelapse');

  // 1. read all the photos first, so drawing them later never waits (that would stutter the video)
  const images: HTMLImageElement[] = [];
  for (const url of picked) {
    images.push(await load(url));
    onProgress((images.length / picked.length) * 0.2);
  }

  // 2. a canvas the size of the photos (even numbers: video encoders need them)
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(images[0].naturalWidth / 2) * 2;
  canvas.height = Math.floor(images[0].naturalHeight / 2) * 2;
  const ctx = canvas.getContext('2d')!;
  const draw = (img: HTMLImageElement) => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  draw(images[0]); // so the video doesn't start black

  // 3. film the canvas while showing each photo for 1/24 s
  const recorder = new MediaRecorder(canvas.captureStream(VIDEO_FPS), { mimeType, videoBitsPerSecond: 2_500_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const finished = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('Couldn’t make the video. Try again.'));
  });

  recorder.start(1000);
  const start = performance.now();
  const frameMs = 1000 / VIDEO_FPS;
  for (let i = 0; i < images.length; i++) {
    draw(images[i]);
    onProgress(0.2 + ((i + 1) / images.length) * 0.8);
    await sleepUntil(start + (i + 1) * frameMs);
  }
  // hold the last photo (redrawn each frame: the recorder only films the canvas when it's drawn on)
  const holdFrames = Math.round(HOLD_LAST_MS / frameMs);
  for (let i = 1; i <= holdFrames; i++) {
    draw(images[images.length - 1]);
    await sleepUntil(start + (images.length + i) * frameMs);
  }
  recorder.stop();
  await finished;

  const type = mimeType.split(';')[0];
  const blob = new Blob(chunks, { type });
  return { url: URL.createObjectURL(blob), type, ext: type === 'video/mp4' ? 'mp4' : 'webm' };
}
