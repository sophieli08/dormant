import { decodedFrames, FRAME_HEIGHT as HEIGHT, FRAME_WIDTH as WIDTH, type FrameSequence } from './timelapseMedia';

// Every video frame is a different photo (60 a second), so it needs far more than a normal clip:
// 1.8 Mbps left ~4 KB a frame and looked grainy. The longest clip (1800 frames = 30 s) is ~19 MB.
const BITRATE = 5_000_000;
const TYPES = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm'];

function recorderType() {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined' ||
      !HTMLCanvasElement.prototype.captureStream) return;
  return TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

export const videoSupported = typeof VideoEncoder !== 'undefined' || !!recorderType();

type Progress = (done: number) => void;
type Codec = 'avc' | 'vp8';
type Encoder = { codec: Codec; hardwareAcceleration: 'prefer-hardware' | 'no-preference' };

// The phone's video chip if the browser offers it for this size, otherwise whatever it has.
// Same settings either way, so the video looks the same. Checked once.
const encoders = new Map<string, Promise<Encoder | null>>();
function findEncoder(fps: number, codecs: Codec[]) {
  const key = `${fps}:${codecs}`;
  let found = encoders.get(key);
  if (!found) {
    found = (async () => {
      if (typeof VideoEncoder === 'undefined') return null;
      const { canEncodeVideo, Quality } = await import('mediabunny');
      const quality = new Quality({ bitrate: BITRATE });
      for (const codec of codecs) {
        for (const hardwareAcceleration of ['prefer-hardware', 'no-preference'] as const) {
          const ok = await canEncodeVideo(codec, { width: WIDTH, height: HEIGHT, quality, frameRate: fps, hardwareAcceleration }).catch(() => false);
          if (ok) return { codec, hardwareAcceleration };
        }
      }
      return null;
    })();
    encoders.set(key, found);
  }
  return found;
}

// Encodes the photos into `output` (already set up with a format and target). Each photo is decoded
// straight to the video's size and handed to the encoder as is; only an odd-sized one (a browser
// that ignored the size) is drawn on a canvas first.
async function encodeFrames(
  sequence: FrameSequence,
  progress: Progress,
  encoder: Encoder,
  output: import('mediabunny').Output,
  signal?: AbortSignal,
) {
  const { VideoSampleSource, VideoSample, Quality } = await import('mediabunny');
  const { fps, frames } = sequence;
  const source = new VideoSampleSource({ ...encoder, quality: new Quality({ bitrate: BITRATE }), keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: fps });
  let canvas: HTMLCanvasElement | undefined;
  try {
    await output.start();
    let i = 0;
    for await (const image of decodedFrames(sequence, 0, false, 8, { width: WIDTH, height: HEIGHT })) {
      signal?.throwIfAborted();
      if (!image) throw new Error('Couldn’t read a photo of this timelapse.');
      let picture: CanvasImageSource = image;
      if (image.width !== WIDTH || image.height !== HEIGHT) {
        if (!canvas) {
          canvas = document.createElement('canvas');
          canvas.width = WIDTH;
          canvas.height = HEIGHT;
        }
        canvas.getContext('2d', { alpha: false })!.drawImage(image, 0, 0, WIDTH, HEIGHT);
        picture = canvas;
      }
      const sample = new VideoSample(picture, { timestamp: i / fps, duration: 1 / fps });
      try {
        await source.add(sample);
      } finally {
        sample.close();
      }
      i++;
      progress(i / frames.length * 0.99);
    }
    source.close();
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  }
}

async function encode(sequence: FrameSequence, progress: Progress) {
  if (!sequence.frames.length) throw new Error('This session has no timelapse.');

  const encoder = await findEncoder(sequence.fps, ['avc', 'vp8']).catch(() => null);
  if (encoder) {
    try {
      const { Output, BufferTarget, Mp4OutputFormat, WebMOutputFormat } = await import('mediabunny');
      const format = encoder.codec === 'avc' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat();
      const output = new Output({ format, target: new BufferTarget() });
      await encodeFrames(sequence, progress, encoder, output);
      return new Blob([output.target.buffer!], { type: format.mimeType });
    } catch (error) {
      if (!recorderType()) throw error;
    }
  }
  return recordWithMediaRecorder(sequence, progress);
}

// Older browsers: play the photos into a canvas and record it in real time.
async function recordWithMediaRecorder(sequence: FrameSequence, progress: Progress) {
  const mimeType = recorderType();
  if (!mimeType) throw new Error('This browser can’t make a video.');
  const { fps, frames } = sequence;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const stream = canvas.captureStream(fps);
  try {
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: BITRATE });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const finished = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => chunks.length ? resolve(new Blob(chunks, { type: mimeType.split(';')[0] })) : reject(new Error('The video was empty.'));
      recorder.onerror = () => reject(new Error('Couldn’t make the video. Try again.'));
    });
    void finished.catch(() => {}); // The recorder can fail before the drawing loop finishes.
    let deadline = 0;
    try {
      let i = 0;
      for await (const image of decodedFrames(sequence)) {
        if (!image) throw new Error('Couldn’t read a photo of this timelapse.');
        ctx.drawImage(image, 0, 0, WIDTH, HEIGHT);
        if (!i) {
          recorder.start();
          deadline = performance.now();
          ctx.drawImage(canvas, 0, 0); // Deliver the first painted frame after the stream starts.
        }
        if (recorder.state === 'inactive') throw new Error('Video recording stopped early.');
        deadline = Math.max(deadline + 1000 / fps, performance.now() + 1);
        await new Promise((resolve) => setTimeout(resolve, deadline - performance.now()));
        i++;
        progress(i / frames.length * 0.99);
      }
    } finally {
      if (recorder.state !== 'inactive') recorder.stop();
    }
    return await finished;
  } finally {
    stream.getTracks().forEach((track) => track.stop());
  }
}

/**
 * Posting: makes an MP4 and hands over its bytes as they're made, in order, so they can upload while
 * the rest is still encoding. It's a "fragmented" MP4 (the video in 1-second pieces, each with its
 * own index), which Safari and Chrome play and loop like any other. Throws StreamUnsupported when
 * this browser can't make one (no H.264 encoder): post the normal way then.
 * `write` can return a promise to slow the encoder down when the upload falls behind.
 */
export class StreamUnsupported extends Error {}

export async function streamTimelapseVideo(
  sequence: FrameSequence,
  progress: Progress,
  write: (bytes: Uint8Array) => Promise<void> | void,
  signal?: AbortSignal,
) {
  if (!sequence.frames.length) throw new Error('This session has no timelapse.');
  const encoder = await findEncoder(sequence.fps, ['avc']).catch(() => null);
  if (!encoder || typeof WritableStream === 'undefined') throw new StreamUnsupported();
  const { Output, AppendOnlyStreamTarget, Mp4OutputFormat } = await import('mediabunny');
  const target = new AppendOnlyStreamTarget(new WritableStream<Uint8Array>({ write: (bytes) => write(bytes) }));
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'fragmented', minimumFragmentDuration: 1 }), target });
  await encodeFrames(sequence, progress, encoder, output, signal);
  return 'video/mp4';
}

// Saving and the fallback post from the same recap share one encode, including simultaneous requests.
// The sequence and its finished clip can be collected together when the screen closes.
type Job = { result: Promise<Blob>; listeners: Set<Progress>; percent: number };
const jobs = new WeakMap<FrameSequence, Job>();

export async function makeTimelapseVideo(sequence: FrameSequence, onProgress: Progress) {
  let job = jobs.get(sequence);
  if (!job) {
    const listeners = new Set<Progress>();
    const fresh: Job = { listeners, percent: 0, result: encode(sequence, (fraction) => {
      const percent = Math.floor(fraction * 100);
      if (fresh.percent === percent) return;
      fresh.percent = percent;
      listeners.forEach((listener) => listener(percent / 100));
    }) };
    job = fresh;
    jobs.set(sequence, job);
  }
  job.listeners.add(onProgress);
  onProgress(job.percent / 100);
  try {
    const blob = await job.result;
    job.percent = 100;
    onProgress(1);
    return blob;
  } catch (error) {
    if (jobs.get(sequence) === job) jobs.delete(sequence);
    throw error;
  } finally {
    job.listeners.delete(onProgress);
  }
}

/**
 * Saving a clip that was already made (the posted one): a posted clip is a "fragmented" MP4 (made
 * for uploading while encoding), so this repacks it as an ordinary MP4 that any app or Photos takes.
 * Copies the video as is: no re-encoding, a few hundredths of a second. Anything else comes back as is.
 */
export async function plainMp4(clip: Blob): Promise<Blob> {
  if (clip.type !== 'video/mp4') return clip;
  try {
    const { Input, Output, BlobSource, BufferTarget, Mp4OutputFormat, ALL_FORMATS, Conversion } = await import('mediabunny');
    const input = new Input({ source: new BlobSource(clip), formats: ALL_FORMATS });
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    const conversion = await Conversion.init({ input, output });
    if (!conversion.isValid) return clip;
    await conversion.execute();
    return new Blob([output.target.buffer!], { type: 'video/mp4' });
  } catch {
    return clip;
  }
}
