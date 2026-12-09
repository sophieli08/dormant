// The iOS app's version of handoffPreview.ts: the camera is a CameraView there (no stream to draw),
// so the picture is the newest timelapse photo, made small, every 2 seconds.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { newestFrameUri } from './nativeFrames';

export function startPreview(sessionId: string, ready: () => boolean, send: (image: string) => void): () => void {
  let active = true;
  let last: string | null = null;
  let busy = false;
  const timer = setInterval(async () => {
    if (busy || !ready()) return;
    const uri = newestFrameUri(sessionId);
    if (!uri || uri === last) return;
    busy = true;
    try {
      const image = await ImageManipulator.manipulate(uri).resize({ width: 210, height: 280 }).renderAsync();
      try {
        const small = await image.saveAsync({ compress: 0.6, format: SaveFormat.JPEG, base64: true });
        if (active && small.base64) {
          last = uri;
          send(`data:image/jpeg;base64,${small.base64}`);
        }
      } finally {
        image.release();
      }
    } catch {
      // that photo was thinned out meanwhile: the next one
    } finally {
      busy = false;
    }
  }, 2000);
  return () => {
    active = false;
    clearInterval(timer);
  };
}
