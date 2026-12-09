// The small live picture your other device shows while this one records (handoff.ts): on the
// website, a frame from the camera stream every second, mirrored like the recording.
import { isComputer } from './device';
import { every } from './ticker';
import { cameraStream } from './webCamera';

const W = 210;
const H = 280;

/** Calls send with a picture (a JPEG data URL) about every second while ready() says so. Returns the stop. */
export function startPreview(_sessionId: string, ready: () => boolean, send: (image: string) => void): () => void {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const stop = every(() => {
    const stream = cameraStream();
    if (!stream || !ready() || (document.visibilityState !== 'visible' && !isComputer())) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
      video.play().catch(() => {});
    }
    if (video.readyState < 2 || !video.videoWidth) return;
    // like the recording (webRecorder.ts): mirrored, a sideways camera whole with black bars
    const wide = video.videoWidth > video.videoHeight;
    const scale = (wide ? Math.min : Math.max)(W / video.videoWidth, H / video.videoHeight);
    const w = video.videoWidth * scale;
    const h = video.videoHeight * scale;
    ctx.setTransform(-1, 0, 0, 1, W, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(video, (W - w) / 2, (H - h) / 2, w, h);
    send(canvas.toDataURL('image/jpeg', 0.6));
  }, 1000);
  return () => {
    stop();
    video.srcObject = null;
  };
}
