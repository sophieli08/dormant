// Dormant's own native module (iOS): turns timelapse photos into an MP4 with the phone's video
// encoder (AVAssetWriter), as the website does with the browser's (src/lib/video.ts).
// Used by src/lib/video.native.ts.
import { requireNativeModule, type EventSubscription } from 'expo-modules-core';

type DormantVideo = {
  /** Writes `frames` (photo file links, in order) as an H.264 MP4 at `output`. Resolves with `output`. */
  makeVideo(frames: string[], fps: number, width: number, height: number, bitrate: number, output: string): Promise<string>;
  addListener(event: 'onProgress', listener: (event: { fraction: number }) => void): EventSubscription;
};

export default requireNativeModule<DormantVideo>('DormantVideo');
