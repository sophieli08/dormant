// The iOS app's version of video.ts: the same exports, with the phone's own video encoder
// (modules/dormant-video, AVAssetWriter) instead of the browser's. Photos → an ordinary MP4 file.
// No streaming while encoding here (that's the browser's upload path): posting makes the whole
// video, then uploads it (api.ts).
import { File, Paths } from 'expo-file-system';
import DormantVideo from '../../modules/dormant-video';
import { FRAME_HEIGHT, FRAME_WIDTH, type FrameSequence } from './timelapseMedia';

const BITRATE = 5_000_000; // the same as the website's (video.ts)

export const videoSupported = true;

export class StreamUnsupported extends Error {}

export async function streamTimelapseVideo(..._args: unknown[]): Promise<string> {
  throw new StreamUnsupported();
}

// What makeTimelapseVideo gives: the MP4 on the phone. It stands in for a Blob (frameBytes.native.ts
// reads its bytes for uploading; shareVideo.native.ts shares it by its link).
export type VideoFile = { uri: string; type: 'video/mp4'; size: number };

type Progress = (done: number) => void;

// One video at a time (one encoder), and saving and posting the same timelapse share one
const jobs = new WeakMap<FrameSequence, { result: Promise<VideoFile>; listeners: Set<Progress> }>();
let queue: Promise<unknown> = Promise.resolve();

export async function makeTimelapseVideo(sequence: FrameSequence, onProgress: Progress): Promise<Blob> {
  let job = jobs.get(sequence);
  if (!job) {
    const listeners = new Set<Progress>();
    const result = queue.catch(() => {}).then(() => encode(sequence, (f) => listeners.forEach((l) => l(f))));
    queue = result;
    job = { result, listeners };
    jobs.set(sequence, job);
  }
  job.listeners.add(onProgress);
  try {
    const video = await job.result;
    onProgress(1);
    return video as unknown as Blob;
  } catch (error) {
    jobs.delete(sequence);
    throw error;
  } finally {
    job.listeners.delete(onProgress);
  }
}

async function encode(sequence: FrameSequence, progress: Progress): Promise<VideoFile> {
  const frames = sequence.frames.filter((f): f is string => typeof f === 'string');
  if (!frames.length || frames.length !== sequence.frames.length) throw new Error('This session has no timelapse on this phone.');
  const output = new File(Paths.cache, `dormant-timelapse-${Date.now()}.mp4`);
  const listening = DormantVideo.addListener('onProgress', ({ fraction }) => progress(fraction));
  try {
    await DormantVideo.makeVideo(frames, Math.round(sequence.fps), FRAME_WIDTH, FRAME_HEIGHT, BITRATE, output.uri);
  } catch (error) {
    if (/space|full/i.test(String((error as Error)?.message))) throw new Error('Your phone is out of space, so the video couldn’t be made. Free up some space and try again.');
    throw new Error('Couldn’t make the video. Try again.');
  } finally {
    listening.remove();
  }
  return { uri: output.uri, type: 'video/mp4', size: new File(output.uri).size ?? 0 };
}

/** A video made here is already an ordinary MP4. */
export async function plainMp4(clip: Blob): Promise<Blob> {
  return clip;
}
