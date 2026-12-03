// The website's timelapse: the same functions as timelapse.ts, but the photos are kept in the
// browser's storage (webFrames.ts) instead of files. The camera saves them itself
// (TimelapseCamera.web.tsx), so saveFrame here is only for completeness.
import { forgetRecorder } from './webRecorder';
import { deleteFrames, listFrameUrls, saveFrameBlob } from './webFrames';

export const timelapseSupported =
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof indexedDB !== 'undefined';

export async function saveFrame(sessionId: string, photoUri: string) {
  await saveFrameBlob(sessionId, await (await fetch(photoUri)).blob());
  return photoUri;
}

export const listFrames = (sessionId: string) => listFrameUrls(sessionId).catch(() => [] as string[]);
export const deleteTimelapse = (sessionId: string) => {
  forgetRecorder(sessionId);
  return deleteFrames(sessionId).catch(() => {});
};

// When the last photo was taken for each session (see timelapse.ts)
const lastShot = new Map<string, number>();
export const getLastShot = (sessionId: string) => lastShot.get(sessionId) ?? 0;
export const setLastShot = (sessionId: string, time: number) => lastShot.set(sessionId, time);
