import { flushCapture } from './webRecorder';
import { countFrames, deleteFrames } from './webFrames';

export const timelapseSupported =
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof indexedDB !== 'undefined';

export async function hasTimelapse(sessionId: string) {
  await flushCapture(sessionId);
  return (await countFrames(sessionId).catch(() => 0)) > 0;
}

export async function deleteTimelapse(sessionId: string) {
  await flushCapture(sessionId);
  await deleteFrames(sessionId);
  try { localStorage.removeItem(`dormant.timelapse.${sessionId}`); } catch {}
}
