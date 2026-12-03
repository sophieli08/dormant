import { appendFrame } from './webFrames';
import { CAPTURE_MS } from './timelapseMedia';

const WIDTH = 480;
const HEIGHT = 640;
const writes = new Map<string, Promise<number>>();

export async function flushCapture(sessionId: string) {
  await writes.get(sessionId)?.catch(() => {});
}

export function recordCamera(sessionId: string, video: HTMLVideoElement, onStorageFull: () => void) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  ctx.setTransform(-1, 0, 0, 1, WIDTH, 0);
  let legacyInterval = 500;
  try { legacyInterval = Number(localStorage.getItem(`dormant.timelapse.${sessionId}`)) || 500; } catch {}
  let active = true;
  let timer: ReturnType<typeof setTimeout>;
  let lastVideoTime = -1;

  async function capture(time: number) {
    const scale = Math.max(WIDTH / video.videoWidth, HEIGHT / video.videoHeight);
    const w = video.videoWidth * scale;
    const h = video.videoHeight * scale;
    ctx.drawImage(video, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.65));
    return blob ? appendFrame(sessionId, time, blob, legacyInterval) : time + CAPTURE_MS;
  }

  async function tick() {
    const now = Date.now();
    let next = now + CAPTURE_MS;
    const track = (video.srcObject as MediaStream | null)?.getVideoTracks()[0];
    if (document.visibilityState === 'visible' && video.readyState >= 2 && video.videoWidth &&
        track?.readyState === 'live' && !track.muted && lastVideoTime !== video.currentTime) {
      const pending = writes.get(sessionId);
      const work = pending ?? capture(now);
      writes.set(sessionId, work);
      try {
        next = await work;
        lastVideoTime = video.currentTime;
      } catch (error) {
        if ((error as Error)?.name === 'QuotaExceededError') {
          if (active) onStorageFull();
          return;
        }
      } finally {
        if (writes.get(sessionId) === work) writes.delete(sessionId);
      }
    }
    if (active) timer = setTimeout(tick, Math.max(1, next - Date.now()));
  }
  void tick();
  return () => { active = false; clearTimeout(timer); };
}
