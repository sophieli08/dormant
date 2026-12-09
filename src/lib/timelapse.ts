import { Platform } from 'react-native';
import { flushCapture } from './webRecorder';
import { countFrames, deleteFrames } from './webFrames';

// The iOS app records with its own camera and keeps the photos as files (TimelapseCamera.native.tsx)
export const timelapseSupported = Platform.OS !== 'web' ||
  (typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof indexedDB !== 'undefined');

export async function hasTimelapse(sessionId: string) {
  await flushCapture(sessionId);
  return (await countFrames(sessionId).catch(() => 0)) > 0;
}

export async function deleteTimelapse(sessionId: string) {
  await flushCapture(sessionId);
  await deleteFrames(sessionId);
  try { localStorage.removeItem(`dormant.timelapse.${sessionId}`); } catch {}
}
