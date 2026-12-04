import { decodedFrames, FRAME_HEIGHT as HEIGHT, FRAME_WIDTH as WIDTH, type FrameSequence } from './timelapseMedia';

// Every video frame is a different photo (60 a second), so it needs far more than a normal clip:
// 1.8 Mbps left ~4 KB a frame and looked grainy. The longest clip (2400 frames = 40 s) is ~25 MB; the bucket takes 50.
const BITRATE = 5_000_000;
const TYPES = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm'];

function recorderType() {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined' ||
      !HTMLCanvasElement.prototype.captureStream) return;
  return TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

export const videoSupported = typeof VideoEncoder !== 'undefined' || !!recorderType();

type Progress = (done: number) => void;

async function encode(sequence: FrameSequence, progress: Progress) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const { fps, frames } = sequence;
  if (!frames.length) throw new Error('This session has no timelapse.');

  async function drawFrames(write: (index: number) => Promise<void>) {
    let i = 0;
    for await (const image of decodedFrames(sequence)) {
      if (!image) throw new Error('Couldn’t read a photo of this timelapse.');
      ctx.drawImage(image, 0, 0, WIDTH, HEIGHT);
      await write(i++);
      progress(i / frames.length * 0.99);
    }
  }

  // Set presentation times explicitly. JPEG decoding and the encoder run as fast as the device allows.
  if (typeof VideoEncoder !== 'undefined') {
    try {
      const { Output, BufferTarget, Mp4OutputFormat, WebMOutputFormat, CanvasSource, Quality, canEncodeVideo } = await import('mediabunny');
      const quality = new Quality({ bitrate: BITRATE });
      for (const codec of ['avc', 'vp8'] as const) {
        if (!await canEncodeVideo(codec, { width: WIDTH, height: HEIGHT, quality, frameRate: fps })) continue;
        const format = codec === 'avc' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat();
        const output = new Output({ format, target: new BufferTarget() });
        const source = new CanvasSource(canvas, { codec, quality, keyFrameInterval: 2 });
        output.addVideoTrack(source, { frameRate: fps });
        try {
          await output.start();
          await drawFrames((index) => source.add(index / fps, 1 / fps));
          source.close();
          await output.finalize();
          return new Blob([output.target.buffer!], { type: format.mimeType });
        } catch (error) {
          await output.cancel().catch(() => {});
          if (!recorderType() && codec === 'vp8') throw error;
        }
      }
    } catch (error) {
      if (!recorderType()) throw error;
    }
  }

  const mimeType = recorderType();
  if (!mimeType) throw new Error('This browser can’t make a video.');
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
      await drawFrames(async (i) => {
        if (!i) {
          recorder.start();
          deadline = performance.now();
          ctx.drawImage(canvas, 0, 0); // Deliver the first painted frame after the stream starts.
        }
        if (recorder.state === 'inactive') throw new Error('Video recording stopped early.');
        deadline = Math.max(deadline + 1000 / fps, performance.now() + 1);
        await new Promise((resolve) => setTimeout(resolve, deadline - performance.now()));
      });
    } finally {
      if (recorder.state !== 'inactive') recorder.stop();
    }
    return await finished;
  } finally {
    stream.getTracks().forEach((track) => track.stop());
  }
}

// Posting and saving from the same recap share one encode, including simultaneous requests.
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
