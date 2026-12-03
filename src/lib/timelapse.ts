// The timelapse's photos, kept in the browser's storage (webFrames.ts), and how they're recorded
// (webRecorder.ts). Nothing is uploaded unless you tap "Share with friends" (shareTimelapse in api.ts).
import { forgetRecorder } from './webRecorder';
import { deleteFrames, listFrameUrls } from './webFrames';

/** The browser can record one: it has a camera API and storage (every current browser does). */
export const timelapseSupported =
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof indexedDB !== 'undefined';

/** Links to a session's photos, in order. Empty if there's no timelapse. */
export const listFrames = (sessionId: string) => listFrameUrls(sessionId).catch(() => [] as string[]);

export function deleteTimelapse(sessionId: string) {
  forgetRecorder(sessionId);
  return deleteFrames(sessionId).catch(() => {});
}
