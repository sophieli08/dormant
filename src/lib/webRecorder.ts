// Website only: how the timelapse is recorded, the way the iPhone's own Time-lapse does it.
//
//   - The camera is looked at twice a second, all the time (a "look").
//   - Each saved photo is a blend of every look since the last saved photo, like a long exposure:
//     movement comes out as a soft blur instead of jumping, so even long sessions play smoothly.
//   - Photos are saved 2 a second at first. Whenever there are MAX_FRAMES of them (30 seconds of
//     video), every other one is deleted and photos are saved half as often from then on.
//
// So a 5-minute session and a 3-hour one both play back as a smooth 15–30 second video, and a
// session never takes more than ~720 photos (~20 MB) of the browser's storage.
// TimelapseCamera.web.tsx calls look() every LOOK_MS while recording.
import { countFrames, saveFrameBlob, thinFrames } from './webFrames';

export const LOOK_MS = 500;
const MAX_FRAMES = 720; // 30 seconds at 24 photos a second
const PHOTO_W = 480; // 3:4 portrait, like the phone app's photos
const PHOTO_H = 640;
const QUALITY = 0.6;

type Recorder = {
  sessionId: string;
  everyMs: number; // how often a photo is saved now: 500, 1000, 2000, ...
  count: number | null; // photos saved (null until read from storage)
  looks: number; // looks blended into the photo being built
  since: number; // when the photo being built started
  canvas: HTMLCanvasElement;
  thinning: boolean;
};

const recorders = new Map<string, Recorder>();
const savedKey = (sessionId: string) => `dormant.timelapse.${sessionId}`;

function recorder(sessionId: string): Recorder {
  let r = recorders.get(sessionId);
  if (!r) {
    const canvas = document.createElement('canvas');
    canvas.width = PHOTO_W;
    canvas.height = PHOTO_H;
    // the saving rate survives a reload of the tab
    const saved = Number(localStorage.getItem(savedKey(sessionId)));
    r = { sessionId, everyMs: saved >= LOOK_MS ? saved : LOOK_MS, count: null, looks: 0, since: Date.now(), canvas, thinning: false };
    recorders.set(sessionId, r);
    const rec = r;
    countFrames(sessionId)
      .then((n) => {
        rec.count = n;
        return thin(rec);
      })
      .catch(() => (rec.count = 0));
  }
  return r;
}

// Too many photos: drop every other one and save half as often (repeats if a reload left many more)
async function thin(r: Recorder) {
  if (r.thinning || r.count === null) return;
  r.thinning = true;
  try {
    while (r.count >= MAX_FRAMES) {
      r.count = await thinFrames(r.sessionId);
      r.everyMs *= 2;
      localStorage.setItem(savedKey(r.sessionId), String(r.everyMs));
    }
  } finally {
    r.thinning = false;
  }
}

/** One look at the camera: blend it into the photo being built, and save that photo when it's time. */
export function look(sessionId: string, video: HTMLVideoElement, onStorageFull: () => void) {
  const r = recorder(sessionId);
  const ctx = r.canvas.getContext('2d')!;

  // blend: the nth look counts for 1/n, which keeps the photo the average of all its looks
  r.looks += 1;
  ctx.globalAlpha = 1 / r.looks;
  // fill the 3:4 photo from the middle of the camera picture, mirrored like the preview
  const scale = Math.max(PHOTO_W / video.videoWidth, PHOTO_H / video.videoHeight);
  const w = video.videoWidth * scale;
  const h = video.videoHeight * scale;
  ctx.setTransform(-1, 0, 0, 1, PHOTO_W, 0);
  ctx.drawImage(video, (PHOTO_W - w) / 2, (PHOTO_H - h) / 2, w, h);

  const now = Date.now();
  if (now - r.since < r.everyMs - LOOK_MS / 2) return; // not time yet
  r.looks = 0;
  r.since = now;
  r.canvas.toBlob(
    (blob) => {
      if (!blob) return;
      saveFrameBlob(sessionId, blob)
        .then(() => {
          if (r.count === null) return;
          r.count += 1;
          if (r.count >= MAX_FRAMES) thin(r);
        })
        .catch((e) => {
          if ((e as Error)?.name === 'QuotaExceededError') onStorageFull();
          // anything else: a missed photo isn't worth interrupting the session for
        });
    },
    'image/jpeg',
    QUALITY,
  );
}

/** The session ended or its timelapse was deleted: forget its saving rate. */
export function forgetRecorder(sessionId: string) {
  recorders.delete(sessionId);
  try {
    localStorage.removeItem(savedKey(sessionId));
  } catch {}
}
