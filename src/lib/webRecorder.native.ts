// The iOS app takes its photos in TimelapseCamera.native.tsx (nativeFrames.ts saves them).
export { flushCapture } from './nativeFrames';

/** The website's recorder reads a <video>; the app never calls this. */
export function recordCamera() {
  return () => {};
}
